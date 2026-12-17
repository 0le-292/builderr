// Which Worlds the server has, who may use them, and opening their files when needed.

import { randomUUID } from 'node:crypto';
import { mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { CreateWorldInput, WorldInfo } from '../../shared/api';
import type { Account, ServerWorld, WorldMembers } from '../../shared/server-api';
import { accountWritingAuthor } from '../author-list';
import { now } from '../change-log';
import { WorldError, type WorldStore } from '../world-store';
import type { Accounts } from './accounts';

export const WORLDS_DIR_NAME = 'worlds';

interface WorldRow {
  id: string;
  folder: string;
  owner_id: string;
}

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

  /** Any Account may create a World and becomes its Owner. */
  create(account: Account, input: Omit<CreateWorldInput, 'parentDir'>): WorldInfo {
    const id = randomUUID();
    const world = this.worlds.createInFolder(() => join(this.dir, id), input, accountWritingAuthor(account), id);
    this.db.prepare('INSERT INTO world (id, folder, owner_id, created_at) VALUES (?, ?, ?, ?)').run(id, id, account.id, now());
    return world;
  }

  wasUploaded(id: string, account: Account): boolean {
    const row = this.row(id);
    if (!row) return false;
    if (row.owner_id !== account.id) throw new WorldError('transfer_conflict');
    return true;
  }

  publishUpload(id: string, account: Account, stagedFolder: string): void {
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

  /** Worlds the Account owns or is a Member of; the Server Admin gets all. */
  list(account: Account): ServerWorld[] {
    const list: ServerWorld[] = [];
    for (const row of this.rows().filter((r) => this.mayUse(r, account))) {
      // One damaged World file must not hide all the others.
      this.attempt(row, () => {
        this.open(row);
        list.push({
          id: row.id,
          name: this.worlds.info(row.id).name,
          owner: this.accounts.ref(row.owner_id),
          canManageMembers: this.mayManage(row, account),
        });
      });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Opens the World for a request. To a foreign Account it does not exist. */
  openFor(worldId: string, account: Account): void {
    this.open(this.usableRow(worldId, account));
  }

  /** Only the Owner and the Server Admin see and change who is a Member. */
  members(worldId: string, account: Account): WorldMembers {
    const row = this.managedRow(worldId, account);
    const members = this.db.prepare('SELECT account_id FROM member WHERE world_id = ?').all(row.id) as unknown as
      Array<{ account_id: string }>;
    return {
      owner: this.accounts.ref(row.owner_id),
      members: members.map((m) => this.accounts.ref(m.account_id)).sort((a, b) => a.writerName.localeCompare(b.writerName)),
    };
  }

  addMember(worldId: string, account: Account, memberId: string): WorldMembers {
    const row = this.managedRow(worldId, account);
    const member = this.accounts.ref(memberId);
    if (member.id !== row.owner_id) {
      this.db.prepare("INSERT INTO member (world_id, account_id, role) VALUES (?, ?, 'write') ON CONFLICT DO NOTHING")
        .run(row.id, member.id);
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

  private mayManage(row: WorldRow, account: Account): boolean {
    return account.isServerAdmin || row.owner_id === account.id;
  }

  private mayUse(row: WorldRow, account: Account): boolean {
    return this.mayManage(row, account)
      || !!this.db.prepare("SELECT 1 FROM member WHERE world_id = ? AND account_id = ? AND role = 'write'").get(row.id, account.id);
  }

  private usableRow(worldId: string, account: Account): WorldRow {
    const row = this.row(worldId);
    if (!row || !this.mayUse(row, account)) throw new WorldError('world_not_found');
    return row;
  }

  requireManager(worldId: string, account: Account): void {
    this.managedRow(worldId, account);
  }

  private managedRow(worldId: string, account: Account): WorldRow {
    const row = this.usableRow(worldId, account);
    if (!this.mayManage(row, account)) throw new WorldError('forbidden');
    return row;
  }

  private row(worldId: string): WorldRow | undefined {
    return this.db.prepare('SELECT id, folder, owner_id FROM world WHERE id = ?').get(worldId) as WorldRow | undefined;
  }

  private rows(): WorldRow[] {
    return this.db.prepare('SELECT id, folder, owner_id FROM world').all() as unknown as WorldRow[];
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
