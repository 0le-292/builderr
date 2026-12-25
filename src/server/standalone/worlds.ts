// Which Worlds the server has, who may use them, and opening their files when needed.

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CreateWorldInput, WorldInfo } from '../../shared/api';
import {
  DELETED_WORLD_DAYS, type Account, type DeletedWorld, type ManagedWorld, type ManagedWorlds, type ServerWorld, type WorldAccess, type WorldMembers,
} from '../../shared/server-api';
import { accountWritingAuthor } from '../author-list';
import { now } from '../change-log';
import { transaction } from '../db/transaction';
import { WORLD_FILE_NAME } from '../db/world-db';
import { WorldError, type WorldStore } from '../world-store';
import type { Accounts } from './accounts';
import { folderSize } from './folder-size';

export const WORLDS_DIR_NAME = 'worlds';

interface WorldRow {
  id: string;
  folder: string;
  owner_id: string;
  deleted_at: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Folders on their way out. Hidden, so neither backups nor anything else takes them for Worlds. */
const REMOVED_PREFIX = '.removed-';

const COLUMNS = 'id, folder, owner_id, deleted_at';

/** The part of an Account that decides what it may do in a World. */
type Identity = Pick<Account, 'id' | 'isServerAdmin'>;

export class ServerWorlds {
  constructor(
    private readonly db: DatabaseSync,
    private readonly accounts: Accounts,
    private readonly worlds: WorldStore,
    /** Holds one folder per World. */
    private readonly dir: string,
  ) {
    mkdirSync(dir, { recursive: true });
  }

  /** Whoever creates a World becomes its Owner. Needs "Can create worlds". */
  create(account: Account, input: Omit<CreateWorldInput, 'parentDir'>): WorldInfo {
    this.requireCreator(account.id);
    const id = randomUUID();
    const world = this.worlds.createInFolder(() => join(this.dir, id), input, accountWritingAuthor(account), id);
    this.db.prepare('INSERT INTO world (id, folder, owner_id, created_at) VALUES (?, ?, ?, ?)').run(id, id, account.id, now());
    return world;
  }

  /** Asks the server database again: an upload takes long enough for the right to be taken away meanwhile. */
  requireCreator(accountId: string): void {
    const account = this.accounts.managed(accountId);
    if (!(account.isServerAdmin || account.canCreateWorlds) || account.deactivatedAt) throw new WorldError('forbidden');
  }

  wasUploaded(id: string, account: Account): boolean {
    const row = this.row(id);
    if (!row) return false;
    if (row.owner_id !== account.id) throw new WorldError('transfer_conflict');
    return true;
  }

  publishUpload(id: string, account: Account, stagedFolder: string): void {
    this.requireCreator(account.id);
    const folder = join(this.dir, id);
    // An orphaned folder can only be left by publication interrupted before the Server DB insert.
    rmSync(folder, { recursive: true, force: true });
    renameSync(stagedFolder, folder);
    try {
      this.db.prepare('INSERT INTO world (id, folder, owner_id, created_at) VALUES (?, ?, ?, ?)')
        .run(id, id, account.id, now());
    } catch (error) {
      rmSync(folder, { recursive: true, force: true });
      throw error;
    }
  }

  /** Worlds the Account owns or is a Member of; a Server Admin gets all. */
  list(account: Account): ServerWorld[] {
    const list: ServerWorld[] = [];
    for (const row of this.usableRows()) {
      const access = this.accessTo(row, account);
      if (!access) continue;
      // One damaged World file must not hide all the others.
      this.attempt(row, () => {
        this.open(row);
        list.push(this.listed(row, account, access));
      });
    }
    return byName(list);
  }

  /** All Worlds of the server with their Deleted Worlds, for the Server Settings. */
  async managed(): Promise<ManagedWorlds> {
    const rows = this.rows();
    const [worlds, deleted] = await Promise.all([
      Promise.all(rows.filter((row) => !row.deleted_at).map(async (row) => {
        const lastEditedAt = this.peek(row, (db) => (db.prepare(`
          SELECT max(updated_at, coalesce((SELECT max(changed_at) FROM change_log), '')) AS at FROM world WHERE singleton = 1
        `).get() as { at: string }).at);
        return { ...await this.described(row), lastEditedAt };
      })),
      this.describeDeleted(rows.filter((row) => row.deleted_at)),
    ]);
    return { worlds: byName(worlds), deleted };
  }

  /** Opens the World for a request and tells what the Account may do. To a foreign Account it does not exist. */
  openFor(worldId: string, account: Account): WorldAccess {
    const { row, access } = this.usable(worldId, account);
    this.open(row);
    return access;
  }

  /** What the Account may do in the World, or why it cannot use it. */
  standing(worldId: string, account: Identity): WorldAccess | 'access_removed' | 'world_deleted' {
    const row = this.row(worldId);
    if (row?.deleted_at) return 'world_deleted';
    return (row && this.accessTo(row, account)) ?? 'access_removed';
  }

  /** An Account that owns Worlds cannot be deactivated: nobody but Server Admins could manage them. */
  requireOwnsNone(accountId: string): void {
    const rows = this.usableRows().filter((row) => row.owner_id === accountId);
    if (rows.length === 0) return;
    // A damaged World file still counts, only without its name.
    const worlds = rows.map((row) => ({ id: row.id, name: this.nameOf(row) }));
    throw new WorldError('account_owns_worlds', { worlds: byName(worlds) });
  }

  /**
   * Makes it a Deleted World: it does not exist for anyone any more, but its folder and Members stay.
   * The caller tells the open programs and then closes the World file.
   */
  delete(worldId: string, account: Account, typedName: string): void {
    const row = this.managedRow(worldId, account);
    if (typedName.trim().normalize('NFC') !== this.nameOf(row).normalize('NFC')) throw new WorldError('world_name_mismatch');
    this.db.prepare('UPDATE world SET deleted_at = ? WHERE id = ?').run(now(), row.id);
  }

  /** The Deleted Worlds this Account owned. Server Admins find all of them in the Server Settings. */
  deletedOf(account: Account): Promise<DeletedWorld[]> {
    return this.describeDeleted(this.rows().filter((row) => row.deleted_at && row.owner_id === account.id));
  }

  /** Brings a Deleted World back with its Members. If its Owner is deactivated by now, it goes to whoever restores it. */
  restore(worldId: string, account: Account): ServerWorld {
    const row = this.row(worldId);
    if (!row?.deleted_at || !this.mayManage(row, account)) throw new WorldError('world_not_found');
    // First of all: a World that cannot be opened stays among the deleted ones.
    this.open(row);
    transaction(this.db, () => {
      this.db.prepare('UPDATE world SET deleted_at = NULL WHERE id = ?').run(row.id);
      if (this.accounts.managed(row.owner_id).deactivatedAt) this.handOver(row, account.id);
    });
    return this.listed(this.row(row.id)!, account, 'write');
  }

  /** Removes Worlds deleted more than 30 days ago for good. What fails is tried again with the next run. */
  removeExpired(): void {
    for (const row of this.rows()) {
      if (row.deleted_at && removalTime(row) <= Date.now()) this.attempt(row, () => this.remove(row));
    }
    for (const name of readdirSync(this.dir)) {
      if (!name.startsWith(REMOVED_PREFIX)) continue;
      try {
        rmSync(join(this.dir, name), { recursive: true, force: true });
      } catch (error) {
        console.error(`Could not clean up ${name}`, error);
      }
    }
  }

  /** The folder leaves in one step, so a World is never left half removed. Its files go afterwards. */
  private remove(row: WorldRow): void {
    const name = this.nameOf(row);
    this.worlds.close(row.id);
    const folder = join(this.dir, row.folder);
    const removed = join(this.dir, REMOVED_PREFIX + row.id);
    const moved = existsSync(folder);
    if (moved) renameSync(folder, removed);
    try {
      this.db.prepare('DELETE FROM world WHERE id = ?').run(row.id);
    } catch (error) {
      if (moved) renameSync(removed, folder);
      throw error;
    }
    console.info(`Deleted World removed for good: ${name} (${row.id})`);
  }

  /** Hands the World to another active Account. The former Owner stays as a Member with "Can edit". */
  setOwner(worldId: string, account: Account, ownerId: string): ServerWorld {
    const row = this.managedRow(worldId, account);
    if (this.accounts.managed(ownerId).deactivatedAt) throw new WorldError('account_not_found');
    if (ownerId !== row.owner_id) transaction(this.db, () => this.handOver(row, ownerId));
    // As a Member, the former Owner may still edit.
    return this.listed(this.row(row.id)!, account, 'write');
  }

  /** Only the Owner and a Server Admin see and change who is a Member. */
  members(worldId: string, account: Account): WorldMembers {
    const row = this.managedRow(worldId, account);
    const members = this.db.prepare(`SELECT account.id, account.writer_name, account.deactivated_at, member.role
      FROM member JOIN account ON account.id = member.account_id WHERE member.world_id = ?`).all(row.id) as unknown as
      Array<{ id: string; writer_name: string; deactivated_at: string | null; role: WorldAccess }>;
    return {
      owner: this.accounts.ref(row.owner_id),
      members: members.map((m) => ({
        id: m.id, writerName: m.writer_name, access: m.role, deactivated: m.deactivated_at !== null,
      })).sort((a, b) => a.writerName.localeCompare(b.writerName)),
    };
  }

  /** Adds a Member or changes its World Access. Without `access`, new ones may edit and present ones stay as they are. */
  setMember(worldId: string, account: Account, memberId: string, access?: WorldAccess): WorldMembers {
    const row = this.managedRow(worldId, account);
    const member = this.accounts.managed(memberId);
    if (member.id !== row.owner_id) {
      const present = !!this.db.prepare('SELECT 1 FROM member WHERE world_id = ? AND account_id = ?').get(row.id, member.id);
      if (!present && member.deactivatedAt) throw new WorldError('account_not_found');
      if (!present || access) {
        this.db.prepare(`INSERT INTO member (world_id, account_id, role) VALUES (?, ?, ?)
          ON CONFLICT (world_id, account_id) DO UPDATE SET role = excluded.role`).run(row.id, member.id, access ?? 'write');
      }
    }
    return this.members(worldId, account);
  }

  removeMember(worldId: string, account: Account, memberId: string): WorldMembers {
    const row = this.managedRow(worldId, account);
    this.db.prepare('DELETE FROM member WHERE world_id = ? AND account_id = ?').run(row.id, memberId);
    return this.members(worldId, account);
  }

  /**
   * Writes a changed Writer Name into every World the Account appears in, including
   * Worlds it has left. Opening a World brings its names up to date.
   */
  refreshWriterNames(): void {
    for (const row of this.usableRows()) {
      this.attempt(row, () => {
        if (this.worlds.isOpen(row.id)) this.writeNames(row.id);
        else this.open(row);
      });
    }
  }

  private mayManage(row: WorldRow, account: Identity): boolean {
    return account.isServerAdmin || row.owner_id === account.id;
  }

  private accessTo(row: WorldRow, account: Identity): WorldAccess | null {
    if (this.mayManage(row, account)) return 'write';
    const member = this.db.prepare('SELECT role FROM member WHERE world_id = ? AND account_id = ?').get(row.id, account.id) as
      | { role: WorldAccess } | undefined;
    return member?.role ?? null;
  }

  private usable(worldId: string, account: Account): { row: WorldRow; access: WorldAccess } {
    const row = this.row(worldId);
    const access = row && !row.deleted_at && this.accessTo(row, account);
    if (!access) throw new WorldError('world_not_found');
    return { row, access };
  }

  requireManager(worldId: string, account: Account): void {
    this.managedRow(worldId, account);
  }

  private managedRow(worldId: string, account: Account): WorldRow {
    const { row } = this.usable(worldId, account);
    if (!this.mayManage(row, account)) throw new WorldError('forbidden');
    return row;
  }

  /** Within a transaction: the former Owner stays as a Member with "Can edit". */
  private handOver(row: WorldRow, ownerId: string): void {
    this.db.prepare('UPDATE world SET owner_id = ? WHERE id = ?').run(ownerId, row.id);
    this.db.prepare('DELETE FROM member WHERE world_id = ? AND account_id = ?').run(row.id, ownerId);
    this.db.prepare(`INSERT INTO member (world_id, account_id, role) VALUES (?, ?, 'write')`).run(row.id, row.owner_id);
  }

  private listed(row: WorldRow, account: Account, access: WorldAccess): ServerWorld {
    return {
      id: row.id,
      name: this.nameOf(row),
      owner: this.accounts.ref(row.owner_id),
      canManageMembers: this.mayManage(row, account),
      access,
    };
  }

  private async describeDeleted(rows: WorldRow[]): Promise<DeletedWorld[]> {
    return byName(await Promise.all(rows.map(async (row) => ({
      ...await this.described(row),
      deletedAt: row.deleted_at!,
      daysLeft: Math.max(0, Math.ceil((removalTime(row) - Date.now()) / DAY_MS)),
    }))));
  }

  private async described(row: WorldRow): Promise<Omit<ManagedWorld, 'lastEditedAt'>> {
    return {
      id: row.id,
      name: this.nameOf(row),
      owner: this.accounts.ref(row.owner_id),
      size: await folderSize(join(this.dir, row.folder)),
    };
  }

  /** The World's name, or its id if the file cannot be read. */
  private nameOf(row: WorldRow): string {
    return this.peek(row, (db) => (db.prepare('SELECT name FROM world WHERE singleton = 1').get() as { name: string }).name) ?? row.id;
  }

  /** Reads from the World file without keeping it open. Null if that fails. */
  private peek<T>(row: WorldRow, read: (db: DatabaseSync) => T): T | null {
    let result: T | null = null;
    this.attempt(row, () => {
      if (this.worlds.isOpen(row.id)) {
        result = read(this.worlds.db(row.id));
        return;
      }
      const db = new DatabaseSync(join(this.dir, row.folder, WORLD_FILE_NAME), { readOnly: true, timeout: 3000 });
      try {
        result = read(db);
      } finally {
        db.close();
      }
    });
    return result;
  }

  private row(worldId: string): WorldRow | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM world WHERE id = ?`).get(worldId) as WorldRow | undefined;
  }

  /** Including Deleted Worlds. */
  private rows(): WorldRow[] {
    return this.db.prepare(`SELECT ${COLUMNS} FROM world`).all() as unknown as WorldRow[];
  }

  private usableRows(): WorldRow[] {
    return this.rows().filter((row) => !row.deleted_at);
  }

  private open(row: WorldRow): void {
    if (this.worlds.isOpen(row.id)) return;
    this.worlds.openFolder(join(this.dir, row.folder), undefined, row.id);
    this.writeNames(row.id);
  }

  /** For work across several Worlds: a failing one is logged and the others go on. */
  private attempt(row: WorldRow, work: () => void): void {
    try {
      work();
    } catch (err) {
      console.error(`Could not use the World in ${row.folder}`, err);
    }
  }

  private writeNames(worldId: string): void {
    const update = this.worlds.db(worldId).prepare('UPDATE author_list SET name = ? WHERE id = ? AND name <> ?');
    for (const { id, writerName } of this.accounts.all()) update.run(writerName, id, writerName);
  }
}

const byName = <T extends { name: string }>(list: T[]) => list.sort((a, b) => a.name.localeCompare(b.name));

const removalTime = (row: WorldRow) => Date.parse(row.deleted_at!) + DELETED_WORLD_DAYS * DAY_MS;
