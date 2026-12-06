// Creates, opens and changes Worlds. A World is a folder with one SQLite file (ADR 0001).

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ApiErrorDetails, CreateWorldInput, ErrorCode, UpdateWorldInput, WorldInfo } from '../shared/api';
import { parsePresentDate, type WorldDate } from '../shared/calendar';
import { checkEraSuffix, checkWorldName, worldFolderName } from '../shared/validation';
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
  present_value: number;
  present_granularity: WorldDate['granularity'];
}

// Timestamps of the computer (created_at, updated_at) are bookkeeping, not
// World Dates, so JavaScript's clock is fine here (ADR 0003 is about World Dates).
export const now = () => new Date().toISOString();

export class WorldStore {
  private readonly open = new Map<string, OpenWorld>();

  /** Is there a World file in this folder? Does not open it. */
  static looksLikeWorld(path: string): boolean {
    const file = join(path, WORLD_FILE_NAME);
    return existsSync(file) && statSync(file).isFile();
  }

  create(input: CreateWorldInput, author: string): WorldInfo {
    const name = input.name.trim();
    const eraSuffix = input.eraSuffix.trim();
    const problem = checkWorldName(name) ?? checkEraSuffix(eraSuffix);
    if (problem) throw new WorldError(problem);
    const date = parsePresentDate(input.present, eraSuffix);
    if ('error' in date) throw new WorldError(date.error);
    const present = date.value;

    const parent = resolve(input.parentDir);
    if (!existsSync(parent) || !statSync(parent).isDirectory()) throw new WorldError('parent_dir_missing');
    const path = join(parent, worldFolderName(name));
    if (existsSync(path)) throw new WorldError('world_folder_exists');

    mkdirSync(path);
    try {
      const db = openWorldDb(join(path, WORLD_FILE_NAME), { create: true });
      const id = randomUUID();
      const t = now();
      db.prepare(
        `INSERT INTO world (singleton, id, name, era_suffix, present_value, present_granularity, created_by, created_at, updated_at)
         VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(id, name, eraSuffix, present.value, present.granularity, author, t, t);
      this.open.set(id, { db, path });
      return this.info(id);
    } catch (err) {
      // Leave nothing half-made behind.
      rmSync(path, { recursive: true, force: true });
      throw err;
    }
  }

  openFolder(folder: string): WorldInfo {
    const path = resolve(folder);
    for (const [id, w] of this.open) if (w.path === path) return this.info(id);
    if (!WorldStore.looksLikeWorld(path)) throw new WorldError('not_a_world');

    let db: WorldDb;
    try {
      db = openWorldDb(join(path, WORLD_FILE_NAME), { create: false });
    } catch (err) {
      if (err instanceof WorldNewerThanAppError) throw new WorldError('world_newer_than_app');
      if (err instanceof NotAWorldError) throw new WorldError('not_a_world');
      // Anything else here means the file is not a usable SQLite database.
      throw new WorldError('not_a_world');
    }
    const row = db.prepare('SELECT id FROM world WHERE singleton = 1').get() as { id: string } | undefined;
    if (!row) {
      db.close();
      throw new WorldError('not_a_world');
    }
    this.open.set(row.id, { db, path });
    return this.info(row.id);
  }

  info(id: string): WorldInfo {
    const w = this.get(id);
    const row = w.db
      .prepare('SELECT id, name, era_suffix, present_value, present_granularity FROM world WHERE singleton = 1')
      .get() as unknown as WorldRow;
    return {
      id: row.id,
      name: row.name,
      eraSuffix: row.era_suffix,
      present: { value: row.present_value, granularity: row.present_granularity },
      path: w.path,
    };
  }

  update(id: string, patch: UpdateWorldInput): WorldInfo {
    const w = this.get(id);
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
    w.db
      .prepare('UPDATE world SET name = ?, era_suffix = ?, present_value = ?, present_granularity = ?, updated_at = ? WHERE singleton = 1')
      .run(name, eraSuffix, present.value, present.granularity, now());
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

  private get(id: string): OpenWorld {
    const w = this.open.get(id);
    if (!w) throw new WorldError('world_not_open');
    return w;
  }
}
