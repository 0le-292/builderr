// Canon Status (M12, spec docs/specs/m12-canon-status.md): Idea, Draft, Canon or Discarded on every Entry.
// While a World uses it, Discarded Entries are left out of the special views, Needs Work and the
// Dashboard counts. While it does not, every stored value stays, but nothing of it shows.

import type { WorldDb } from './db/world-db';

/** SQL condition: the World uses Canon Status. Needs no parameter, so it fits into any query. */
export const USES_CANON_STATUS = '(SELECT canon_status_enabled FROM world WHERE singleton = 1) = 1';

export function canonStatusEnabled(db: WorldDb): boolean {
  return (db.prepare(`SELECT ${USES_CANON_STATUS} AS enabled`).get() as { enabled: number | null }).enabled === 1;
}

/**
 * SQL condition: the Entry `alias` is not hidden as Discarded.
 * Discarded Entries count as shown while the World does not use Canon Status.
 */
export const notDiscarded = (alias: string) =>
  `(${alias}.canon_status <> 'discarded' OR NOT ${USES_CANON_STATUS})`;
