// Canon Status (M12, spec docs/specs/m12-canon-status.md): Idea, Draft, Canon or Discarded on every Entry.
// While a World uses it, Discarded Entries are left out of the special views, Needs Work and the
// Dashboard counts. While it does not, every stored value stays, but nothing of it shows.

import type { WorldDb } from './db/world-db';

export function canonStatusEnabled(db: WorldDb): boolean {
  const row = db.prepare('SELECT canon_status_enabled AS enabled FROM world WHERE singleton = 1').get() as { enabled: number } | undefined;
  return row?.enabled === 1;
}

/**
 * SQL condition: the Entry `alias` is not hidden as Discarded. Needs no parameter, so it fits into any query.
 * Discarded Entries count as shown while the World does not use Canon Status.
 */
export const notDiscarded = (alias: string) =>
  `(${alias}.canon_status <> 'discarded' OR (SELECT canon_status_enabled FROM world WHERE singleton = 1) = 0)`;
