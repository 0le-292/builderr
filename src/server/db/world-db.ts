// Opens the SQLite file of a World and brings its structure up to date.
// Uses the SQLite built into Node/Electron (node:sqlite), so there is no
// extra native module to build for Windows, tests or the later server.

import { mkdtempSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { builtinNames } from '../../shared/builtin-names';
import { MIGRATIONS } from './migrations';

export const WORLD_FILE_NAME = 'world.sqlite';

export type WorldDb = DatabaseSync;

export class WorldNewerThanAppError extends Error {
  constructor(readonly fileVersion: number) {
    super(`World file has schema version ${fileVersion}, app knows ${MIGRATIONS.length}`);
  }
}

export function openWorldDb(file: string, { create }: { create: boolean }): WorldDb {
  const db = new DatabaseSync(file, { open: true, readOnly: false, enableForeignKeyConstraints: true });
  try {
    // Classic journal instead of WAL: a World folder is handed between authors
    // (Handover), maybe through a synced folder. With this mode everything is in
    // the one .sqlite file as soon as a change is saved; no -wal/-shm files to lose.
    db.exec('PRAGMA journal_mode = DELETE');
    db.exec('PRAGMA synchronous = FULL');
    db.exec('PRAGMA busy_timeout = 3000');
    migrate(db, file, { create });
    syncBuiltinNames(db);
    return db;
  } catch (err) {
    db.close();
    throw err;
  }
}

export function schemaVersion(db: WorldDb): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  return row.user_version;
}

/** Reads the version and refuses a World newer than this app, including for read-only access. */
export function supportedSchemaVersion(db: WorldDb): number {
  const version = schemaVersion(db);
  if (version > MIGRATIONS.length) throw new WorldNewerThanAppError(version);
  return version;
}

function migrate(db: WorldDb, file: string, { create }: { create: boolean }): void {
  const current = supportedSchemaVersion(db);
  if (current === 0 && !create) throw new NotAWorldError();
  if (current === MIGRATIONS.length) return;
  // Some steps rebuild tables. Foreign keys must be off outside the transaction,
  // and a write lock keeps another process from starting the same upgrade.
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.exec('BEGIN IMMEDIATE');
    try {
      const lockedVersion = supportedSchemaVersion(db);
      if (lockedVersion > 0 && lockedVersion < MIGRATIONS.length) backupBeforeMigration(file, lockedVersion);
      for (let v = lockedVersion; v < MIGRATIONS.length; v++) {
        MIGRATIONS[v]!(db);
        if (db.prepare('PRAGMA foreign_key_check').all().length > 0) throw new Error(`Migration ${v + 1} broke a reference`);
      }
      db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

/**
 * SQLite writes a consistent snapshot while the migration connection holds its write lock.
 * Publish the completed copy before replacing any previous backup.
 */
function backupBeforeMigration(file: string, version: number): void {
  const folder = dirname(resolve(file));
  const prefix = `${basename(file)}.before-v`;
  const name = `${prefix}${version}`;
  const temp = mkdtempSync(join(folder, `.${prefix}`));
  try {
    const snapshot = join(temp, name);
    const reader = new DatabaseSync(file, { readOnly: true });
    try {
      reader.exec('PRAGMA synchronous = FULL');
      reader.prepare('VACUUM INTO ?').run(snapshot);
    } finally {
      reader.close();
    }
    renameSync(snapshot, join(folder, name));
    for (const previous of readdirSync(folder, { withFileTypes: true })) {
      if (previous.name !== name && previous.isFile() && previous.name.startsWith(prefix)
        && /^\d+$/.test(previous.name.slice(prefix.length))) {
        rmSync(join(folder, previous.name));
      }
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/**
 * Copies the names of built-in Fields and options from the language file into the World
 * (table builtin_name, migration 6) and rebuilds the Field part of the search index when
 * they changed. That happens on the first open after migration 6 and after an update of
 * the app that renamed one of them. Otherwise it only compares and writes nothing.
 */
export function syncBuiltinNames(db: WorldDb): void {
  const wanted = builtinNames();
  const stored = db.prepare('SELECT kind, key, name FROM builtin_name').all() as unknown as typeof wanted;
  const have = new Map(stored.map((r) => [`${r.kind}\u0000${r.key}`, r.name]));
  if (have.size === wanted.length && wanted.every((w) => have.get(`${w.kind}\u0000${w.key}`) === w.name)) return;
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM builtin_name');
    const insert = db.prepare('INSERT INTO builtin_name (kind, key, name) VALUES (?, ?, ?)');
    for (const w of wanted) insert.run(w.kind, w.key, w.name);
    db.exec(`UPDATE entry_search SET fields = coalesce((SELECT t.text FROM entry_fields_text t
                                                        JOIN search_key k ON k.entry_id = t.entry_id
                                                        WHERE k.doc = entry_search.rowid), '')`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export class NotAWorldError extends Error {
  constructor() {
    super('File is not a world');
  }
}
