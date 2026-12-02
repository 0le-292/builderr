// Opens the SQLite file of a World and brings its structure up to date.
// Uses the SQLite built into Node/Electron (node:sqlite), so there is no
// extra native module to build for Windows, tests or the later server.

import { DatabaseSync } from 'node:sqlite';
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
    migrate(db, { create });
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

function migrate(db: WorldDb, { create }: { create: boolean }): void {
  const current = schemaVersion(db);
  if (current > MIGRATIONS.length) throw new WorldNewerThanAppError(current);
  if (current === 0 && !create) throw new NotAWorldError();
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      MIGRATIONS[v]!(db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export class NotAWorldError extends Error {
  constructor() {
    super('File is not a world');
  }
}
