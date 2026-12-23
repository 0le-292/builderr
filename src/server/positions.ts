import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { WorldError } from './world-store';

/** Tables whose rows an Author can put in order. */
type Ordered = 'field' | 'choice_option' | 'relation_group' | 'relation_type';

/** The position after the last one. `sql` selects MAX(position) AS m. */
export function nextPosition(db: WorldDb, sql: string, ...params: string[]): number {
  const row = db.prepare(sql).get(...params) as { m: number | null };
  return (row.m ?? -1) + 1;
}

/** Stores a new order. `ids` must name each of `current` exactly once. */
export function reorder(db: WorldDb, table: Ordered, current: string[], ids: string[]): void {
  if (ids.length !== current.length || !current.every((id) => ids.includes(id))) throw new WorldError('invalid_input');
  transaction(db, () => {
    const update = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ? AND position <> ?`);
    ids.forEach((id, i) => update.run(i, id, i));
  });
}
