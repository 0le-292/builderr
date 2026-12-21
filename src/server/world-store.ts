// Creates, opens and changes Worlds. A World is a folder with one SQLite file (ADR 0001).

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ApiErrorDetails, CreateWorldInput, ErrorCode, NewEntryCanonStatus, UpdateWorldInput, WorldInfo } from '../shared/api';
import { parsePresentDate, type WorldDate } from '../shared/calendar';
import { checkEraSuffix, checkWorldName, worldFolderName } from '../shared/validation';
import type { WritingAuthor } from './author-list';
import { now, recordChange } from './change-log';
import { DatabaseSync } from 'node:sqlite';
import { movedLocation, movedLocationAt } from './world-move';
import { transaction } from './db/transaction';
import { NotAWorldError, openWorldDb, WORLD_FILE_NAME, WorldNewerThanAppError, type WorldDb } from './db/world-db';

/** An expected problem the interface can explain to the author. */
export class WorldError extends Error {
  constructor(
    readonly code: ErrorCode,
    /** Sent along with the code, e.g. the Relation a new one would replace. */
    readonly details: ApiErrorDetails = {},
  ) {
    super(code);
  }
}

interface OpenWorld {
  db: WorldDb;
  path: string;
}

interface WorldRow {
  id: string;
  name: string;
  era_suffix: string;
  allow_ai_access: number;
  canon_status_enabled: number;
  new_entry_canon_status: NewEntryCanonStatus;
  present_value: number;
  present_granularity: WorldDate['granularity'];
}

export function readWorldInfo(db: WorldDb, path: string): WorldInfo {
  const row = db
    .prepare(`SELECT id, name, era_suffix, allow_ai_access, canon_status_enabled, new_entry_canon_status, present_value, present_granularity
              FROM world WHERE singleton = 1`)
    .get() as unknown as WorldRow;
  return {
    id: row.id,
    name: row.name,
    eraSuffix: row.era_suffix,
    allowAiAccess: row.allow_ai_access === 1,
    canonStatusEnabled: row.canon_status_enabled === 1,
    newEntryCanonStatus: row.new_entry_canon_status,
    present: { value: row.present_value, granularity: row.present_granularity },
    path,
    moved: movedLocation(db),
  };
}

export class WorldStore {
  private readonly open = new Map<string, OpenWorld>();

  /** Is there a World file in this folder? Does not open it. */
  static looksLikeWorld(path: string): boolean {
    const file = join(path, WORLD_FILE_NAME);
    return existsSync(file) && statSync(file).isFile();
  }

  /** A new World in a folder named after it, inside `input.parentDir`. */
  create(input: CreateWorldInput, author: WritingAuthor): WorldInfo {
    const parent = resolve(input.parentDir);
    return this.createInFolder(() => {
      if (!existsSync(parent) || !statSync(parent).isDirectory()) throw new WorldError('parent_dir_missing');
      return join(parent, worldFolderName(input.name.trim()));
    }, input, author);
  }

  /** A new World in the folder `folder` names. It is asked only after the World's settings are valid. */
  createInFolder(
    folder: () => string, input: Omit<CreateWorldInput, 'parentDir'>, author: WritingAuthor, id: string = randomUUID(),
  ): WorldInfo {
    const name = input.name.trim();
    const eraSuffix = input.eraSuffix.trim();
    const problem = checkWorldName(name) ?? checkEraSuffix(eraSuffix);
    if (problem) throw new WorldError(problem);
    const date = parsePresentDate(input.present, eraSuffix);
    if ('error' in date) throw new WorldError(date.error);
    const present = date.value;

    const path = folder();
    if (existsSync(path)) throw new WorldError('world_folder_exists');

    mkdirSync(path);
    let db: WorldDb | undefined;
    try {
      const opened = openWorldDb(join(path, WORLD_FILE_NAME), { create: true });
      db = opened;
      const t = now();
      transaction(opened, () => {
        author.register(opened);
        opened.prepare(
          `INSERT INTO world (singleton, id, name, era_suffix, present_value, present_granularity, created_by, created_at, updated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(id, name, eraSuffix, present.value, present.granularity, author.id, t, t);
        recordChange(opened, author.id, 'create', null, t);
      });
      this.open.set(id, { db: opened, path });
      return this.info(id);
    } catch (err) {
      db?.close();
      rmSync(path, { recursive: true, force: true });
      throw err;
    }
  }

  /**
   * `author` enters the Author List right away; without one (standalone server) that happens on the first change.
   * With `expectedId`, a file holding another World is refused instead of taking that World's place.
   */
  openFolder(folder: string, author?: WritingAuthor, expectedId?: string): WorldInfo {
    const path = resolve(folder);
    for (const [id, w] of this.open) if (w.path === path) {
      if (expectedId !== undefined && expectedId !== id) throw new WorldError('not_a_world');
      if (!movedLocation(w.db)) author?.register(w.db);
      return this.info(id);
    }
    if (!WorldStore.looksLikeWorld(path)) throw new WorldError('not_a_world');

    let db: WorldDb | undefined;
    try {
      const file = join(path, WORLD_FILE_NAME);
      const moved = movedLocationAt(path);
      if (moved && !moved.pending) {
        // As for any World, an older file is upgraded and a newer one refused. Only then read-only.
        openWorldDb(file, { create: false }).close();
        db = new DatabaseSync(file, { readOnly: true });
      } else {
        db = openWorldDb(file, { create: false });
      }
      const row = db.prepare('SELECT id FROM world WHERE singleton = 1').get() as { id: string } | undefined;
      if (!row || (expectedId !== undefined && row.id !== expectedId)) throw new NotAWorldError();
      if (expectedId !== undefined && moved) throw new NotAWorldError();
      if (!moved) author?.register(db);
      this.open.get(row.id)?.db.close();
      this.open.set(row.id, { db, path });
      return this.info(row.id);
    } catch (err) {
      db?.close();
      if (err instanceof WorldNewerThanAppError) throw new WorldError('world_newer_than_app');
      throw new WorldError('not_a_world');
    }
  }

  /** Enters the author into the Author List of every open World, e.g. after a name change. */
  registerInOpenWorlds(author: WritingAuthor): void {
    for (const { db } of this.open.values()) if (!movedLocation(db)) author.register(db);
  }

  info(id: string): WorldInfo {
    const w = this.get(id);
    return readWorldInfo(w.db, w.path);
  }

  update(id: string, patch: UpdateWorldInput, authorId: string): WorldInfo {
    const w = this.get(id);
    this.requireWritable(id);
    const current = this.info(id);
    const name = patch.name !== undefined ? patch.name.trim() : current.name;
    const eraSuffix = patch.eraSuffix !== undefined ? patch.eraSuffix.trim() : current.eraSuffix;
    const problem = checkWorldName(name) ?? checkEraSuffix(eraSuffix);
    if (problem) throw new WorldError(problem);
    const date = patch.present === undefined ? { value: current.present } : parsePresentDate(patch.present, eraSuffix);
    if ('error' in date) throw new WorldError(date.error);
    const present = date.value;
    // Renaming a World does not rename its folder: the other Author may have it
    // saved under that path, and the folder name does not matter to the app.
    const allowAiAccess = patch.allowAiAccess ?? current.allowAiAccess;
    const canonStatusEnabled = patch.canonStatusEnabled ?? current.canonStatusEnabled;
    const newEntryCanonStatus = patch.newEntryCanonStatus ?? current.newEntryCanonStatus;
    if (allowAiAccess === current.allowAiAccess && name === current.name && eraSuffix === current.eraSuffix
      && present.value === current.present.value && present.granularity === current.present.granularity
      && canonStatusEnabled === current.canonStatusEnabled && newEntryCanonStatus === current.newEntryCanonStatus) return current;
    transaction(w.db, () => {
      const t = now();
      w.db.prepare(`UPDATE world SET name = ?, allow_ai_access = ?, era_suffix = ?, present_value = ?, present_granularity = ?,
                      canon_status_enabled = ?, new_entry_canon_status = ?, updated_at = ? WHERE singleton = 1`)
        .run(name, Number(allowAiAccess), eraSuffix, present.value, present.granularity,
          Number(canonStatusEnabled), newEntryCanonStatus, t);
      recordChange(w.db, authorId, 'settings', null, t);
    });
    return this.info(id);
  }

  close(id: string): void {
    const w = this.open.get(id);
    if (!w) return;
    w.db.close();
    this.open.delete(id);
  }

  closeAll(): void {
    for (const id of [...this.open.keys()]) this.close(id);
  }

  isOpen(id: string): boolean {
    return this.open.has(id);
  }

  /** The database of an open World, for the parts that work inside a World (entries). */
  db(id: string): WorldDb {
    return this.get(id).db;
  }

  requireWritable(id: string): void {
    if (movedLocation(this.db(id))) throw new WorldError('world_moved');
  }

  private get(id: string): OpenWorld {
    const w = this.open.get(id);
    if (!w) throw new WorldError('world_not_open');
    return w;
  }
}
