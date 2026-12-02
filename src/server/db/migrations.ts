// Structure of a World file, one step per version. Never change a step that
// has been released; add a new one. The position in the list is the version
// stored in the file (PRAGMA user_version).

import type { WorldDb } from './world-db';

export const MIGRATIONS: ReadonlyArray<(db: WorldDb) => void> = [
  // 1: the World itself (exactly one row)
  (db) => {
    db.exec(`
      CREATE TABLE world (
        singleton    INTEGER PRIMARY KEY CHECK (singleton = 1),
        id           TEXT NOT NULL,
        name         TEXT NOT NULL,
        era_suffix   TEXT NOT NULL DEFAULT '',
        present_year INTEGER NOT NULL,
        created_by   TEXT NOT NULL,
        created_at   TEXT NOT NULL,
        updated_at   TEXT NOT NULL
      ) STRICT;
    `);
  },
];
