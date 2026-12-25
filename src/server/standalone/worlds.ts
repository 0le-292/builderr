// Which Worlds the server has, who may use them, and opening their files when needed.

import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { CreateWorldInput, WorldInfo } from '../../shared/api';
import type { Account, ServerWorld, WorldAccess, WorldMembers } from '../../shared/server-api';
import { accountWritingAuthor } from '../author-list';
import { now } from '../change-log';
import { WorldError, type WorldStore } from '../world-store';
import type { Accounts } from './accounts';

export const WORLDS_DIR_NAME = 'worlds';

interface WorldRow {
  id: string;
  folder: string;
  owner_id: string;
  deleted_at: string | null;
}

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
    for (const row of this.rows()) {
      const access = this.accessTo(row, account);
      if (!access) continue;
      // One damaged World file must not hide all the others.
      this.attempt(row, () => {
        this.open(row);
        list.push({
          id: row.id,
          name: this.worlds.info(row.id).name,
          owner: this.accounts.ref(row.owner_id),
          canManageMembers: this.mayManage(row, account),
          access,
        });
      });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Opens the World for a request and tells what the Account may do. To a foreign Account it does not exist. */
  openFor(worldId: string, account: Account): WorldAccess {
    const { row, access } = this.usable(worldId, account);
    this.open(row);
    return access;
  }

  /** What the Account may do in the World, or null if it does not exist for it. */
  access(worldId: string, account: Identity): WorldAccess | null {
    const row = this.row(worldId);
    return row ? this.accessTo(row, account) : null;
  }

  /** An Account that owns Worlds cannot be deactivated: nobody but Server Admins could manage them. */
  requireOwnsNone(accountId: string): void {
    const rows = this.rows().filter((row) => row.owner_id === accountId && !row.deleted_at);
    if (rows.length === 0) return;
    const worlds = rows.map((row) => {
      // A damaged World file still counts, only without its name.
      let name = row.id;
      this.attempt(row, () => {
        this.open(row);
        name = this.worlds.info(row.id).name;
      });
      return { id: row.id, name };
    });
    throw new WorldError('account_owns_worlds', { worlds: worlds.sort((a, b) => a.name.localeCompare(b.name)) });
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
    for (const row of this.rows()) {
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
    const access = row && this.accessTo(row, account);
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

  private row(worldId: string): WorldRow | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM world WHERE id = ?`).get(worldId) as WorldRow | undefined;
  }

  private rows(): WorldRow[] {
    return this.db.prepare(`SELECT ${COLUMNS} FROM world`).all() as unknown as WorldRow[];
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
