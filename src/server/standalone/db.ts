// The server database: Accounts, sign-ins, which Worlds exist and who may write in them.
// Its own file next to the Worlds, with its own upgrade steps; World files stay as they are.

import { DatabaseSync } from 'node:sqlite';
import { transaction } from '../db/transaction';

export const SERVER_DB_FILE_NAME = 'server.sqlite';

const MIGRATIONS: ReadonlyArray<(db: DatabaseSync) => void> = [
  (db) => db.exec(`
    CREATE TABLE account (
      id TEXT PRIMARY KEY,
      writer_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      is_server_admin INTEGER NOT NULL,
      created_at TEXT NOT NULL
    ) STRICT;
    -- One row per sign-in. Only a hash of the key is kept: a copied backup signs nobody in.
    CREATE TABLE session (
      token_hash TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES account (id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    ) STRICT;
    CREATE TABLE world (
      id TEXT PRIMARY KEY,
      folder TEXT NOT NULL UNIQUE,
      owner_id TEXT NOT NULL REFERENCES account (id),
      created_at TEXT NOT NULL
    ) STRICT;
    -- Members besides the Owner. 'read' is not used yet.
    CREATE TABLE member (
      world_id TEXT NOT NULL REFERENCES world (id) ON DELETE CASCADE,
      account_id TEXT NOT NULL REFERENCES account (id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('write', 'read')),
      PRIMARY KEY (world_id, account_id)
    ) STRICT;
  `),
  // M13: rights per Account, Deactivated Accounts, Deleted Worlds (used from M13.2 on), registration.
  (db) => db.exec(`
    ALTER TABLE account ADD COLUMN can_create_worlds INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE account ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE account ADD COLUMN deactivated_at TEXT;
    ALTER TABLE world ADD COLUMN deleted_at TEXT;
    CREATE TABLE server_setting (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      registration_open INTEGER NOT NULL
    ) STRICT;
    INSERT INTO server_setting (singleton, registration_open) VALUES (1, 1);
  `),
];

export function openServerDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true });
  try {
    db.exec('PRAGMA synchronous = FULL');
    // The reset-password command writes while the server runs.
    db.exec('PRAGMA busy_timeout = 3000');
    transaction(db, () => {
      const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
      if (version > MIGRATIONS.length) throw new Error(`Server database version ${version} is newer than this server`);
      if (version === MIGRATIONS.length) return;
      for (const migrate of MIGRATIONS.slice(version)) migrate(db);
      db.exec(`PRAGMA user_version = ${MIGRATIONS.length}`);
    });
    return db;
  } catch (err) {
    db.close();
    throw err;
  }
}
