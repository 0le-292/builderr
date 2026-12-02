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

  // 2: Entries, their types and Aliases, and each Author's Favorites (M1.2)
  (db) => {
    db.exec(`
      -- Entry Types are data (ADR 0005). The Base Types are added here as built-in
      -- rows without a name of their own; own types (M1.3) add rows with a name.
      CREATE TABLE entry_type (
        id        TEXT PRIMARY KEY,
        base_type TEXT NOT NULL,
        name      TEXT,
        position  INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE entry (
        id         TEXT PRIMARY KEY,
        type_id    TEXT NOT NULL REFERENCES entry_type(id),
        name       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL,
        -- Trash: the Entry stays complete, only these are set (restore view in M5).
        trashed_at TEXT,
        trashed_by TEXT
      ) STRICT;
      CREATE INDEX entry_by_type ON entry(type_id, trashed_at);

      CREATE TABLE entry_alias (
        entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        name     TEXT NOT NULL,
        PRIMARY KEY (entry_id, position)
      ) STRICT;

      -- Favorites belong to an Author, not to the World. Stored in the World so
      -- they travel with the folder (Handover) and work the same in Server Mode.
      CREATE TABLE favorite (
        author     TEXT NOT NULL,
        entry_id   TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (author, entry_id)
      ) STRICT;
    `);
    // Written out instead of using BASE_TYPES: a released step must never change.
    const baseTypes = ['character', 'life-form', 'place', 'organization', 'state', 'event', 'vehicle', 'item', 'technology', 'culture', 'concept', 'note'];
    const insert = db.prepare('INSERT INTO entry_type (id, base_type, name, position) VALUES (?, ?, NULL, ?)');
    baseTypes.forEach((t, i) => insert.run(t, t, i));
  },
];
