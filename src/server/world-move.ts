import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import type { MovedWorldLocation } from '../shared/server-api';
import { WORLD_FILE_NAME, type WorldDb } from './db/world-db';

/** Optional metadata attached only when a local World is moved. Old World layouts need no migration. */
export function movedLocation(db: WorldDb): MovedWorldLocation | undefined {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'moved_world'").get()) return;
  const row = db.prepare('SELECT address, world_id, pending FROM moved_world WHERE singleton = 1').get() as
    { address: string; world_id: string; pending: number } | undefined;
  if (row) return { address: row.address, worldId: row.world_id, ...(row.pending ? { pending: true } : {}) };
}

export function movedLocationAt(folder: string): MovedWorldLocation | undefined {
  try {
    const db = new DatabaseSync(join(folder, WORLD_FILE_NAME), { readOnly: true });
    try {
      return movedLocation(db);
    } finally {
      db.close();
    }
  } catch {
    // An unreadable recent World is reported when the Author tries to open it.
    return undefined;
  }
}

export function markMoved(db: WorldDb, location: MovedWorldLocation): void {
  db.exec(`CREATE TABLE IF NOT EXISTS moved_world (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    address TEXT NOT NULL,
    world_id TEXT NOT NULL,
    pending INTEGER NOT NULL
  ) STRICT`);
  db.prepare('INSERT OR REPLACE INTO moved_world VALUES (1, ?, ?, ?)').run(
    location.address, location.worldId, Number(!!location.pending),
  );
}
