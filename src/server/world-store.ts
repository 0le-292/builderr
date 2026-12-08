// Creates, opens and changes Worlds. A World is a folder with one SQLite file (ADR 0001).

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ApiErrorDetails, CreateWorldInput, ErrorCode, UpdateWorldInput, WorldInfo } from '../shared/api';
import { parsePresentDate, type WorldDate } from '../shared/calendar';
import { checkEraSuffix, checkWorldName, worldFolderName } from '../shared/validation';
import { registerLocalAuthor, type LocalAuthor } from './author-list';
import { now, recordChange } from './change-log';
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
  present_value: number;
  present_granularity: WorldDate['granularity'];
}

export class WorldStore {
  private readonly open = new Map<string, OpenWorld>();

  /** Is there a World file in this folder? Does not open it. */
  static looksLikeWorld(path: string): boolean {
    const file = join(path, WORLD_FILE_NAME);
    return existsSync(file) && statSync(file).isFile();
  }

  constructor(private readonly author: () => LocalAuthor) {}

  create(input: CreateWorldInput): WorldInfo {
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
    let db: WorldDb | undefined;
    try {
      const opened = openWorldDb(join(path, WORLD_FILE_NAME), { create: true });
      db = opened;
      const id = randomUUID();
      const t = now();
      const author = this.author();
      transaction(opened, () => {
        registerLocalAuthor(opened, author);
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

  openFolder(folder: string): WorldInfo {
    const path = resolve(folder);
    for (const [id, w] of this.open) if (w.path === path) {
      registerLocalAuthor(w.db, this.author());
      return this.info(id);
    }
    if (!WorldStore.looksLikeWorld(path)) throw new WorldError('not_a_world');

    let db: WorldDb | undefined;
    try {
      db = openWorldDb(join(path, WORLD_FILE_NAME), { create: false });
      const row = db.prepare('SELECT id FROM world WHERE singleton = 1').get() as { id: string } | undefined;
      if (!row) throw new NotAWorldError();
      registerLocalAuthor(db, this.author());
      this.open.get(row.id)?.db.close();
      this.open.set(row.id, { db, path });
      return this.info(row.id);
    } catch (err) {
      db?.close();
      if (err instanceof WorldNewerThanAppError) throw new WorldError('world_newer_than_app');
      throw new WorldError('not_a_world');
    }
  }

  refreshAuthor(): void {
    const author = this.author();
    for (const { db } of this.open.values()) registerLocalAuthor(db, author);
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
    if (name === current.name && eraSuffix === current.eraSuffix
      && present.value === current.present.value && present.granularity === current.present.granularity) return current;
    transaction(w.db, () => {
      const t = now();
      w.db.prepare('UPDATE world SET name = ?, era_suffix = ?, present_value = ?, present_granularity = ?, updated_at = ? WHERE singleton = 1')
        .run(name, eraSuffix, present.value, present.granularity, t);
      recordChange(w.db, this.author().id, 'settings', null, t);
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

  private get(id: string): OpenWorld {
    const w = this.open.get(id);
    if (!w) throw new WorldError('world_not_open');
    return w;
  }
}
