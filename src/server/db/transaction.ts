import type { WorldDb } from './world-db';

const busy = new WeakSet<WorldDb>();

/** Runs `work` so that either all of its changes are saved or none. Nested calls join the outer one. */
export function transaction<T>(db: WorldDb, work: () => T): T {
  if (busy.has(db)) return work();
  busy.add(db);
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    busy.delete(db);
  }
}
