import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';

// These are computer timestamps. World Dates use the calendar in ADR 0003.
export const now = () => new Date().toISOString();

type ChangeKind = 'text' | 'field' | 'alias' | 'image' | 'relation' | 'trash' | 'restore'
  | 'delete_forever' | 'settings' | 'create' | 'rename';

/** Called within the same transaction as the change. A text save updates its Revision's log row for each affected kind. */
export function recordChange(
  db: WorldDb, authorId: string, kind: ChangeKind, entryId: string | null = null, at = now(), revisionId: number | null = null,
): void {
  db.prepare(`
    INSERT INTO change_log (changed_at, author_id, entry_id, kind, revision_id)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (revision_id, kind) DO UPDATE SET changed_at = excluded.changed_at
  `).run(at, authorId, entryId, kind, revisionId);
}

/** Keep "last edited by" and the Change Log together for edits to an existing Entry. */
export function editEntry(
  db: WorldDb, authorId: string, entryId: string, kinds: readonly ChangeKind[], at = now(), revisionId?: number,
): void {
  db.prepare('UPDATE entry SET updated_at = ?, updated_by = ? WHERE id = ?').run(at, authorId, entryId);
  for (const kind of kinds) recordChange(db, authorId, kind, entryId, at, revisionId);
}

/** Settings can update several tables. Log the operation once, if it wrote anything. */
export function changeSettings<T>(db: WorldDb, authorId: string, change: () => T): T {
  return transaction(db, () => {
    const count = db.prepare('SELECT total_changes() AS count');
    const before = count.get()!.count;
    const result = change();
    if (count.get()!.count !== before) recordChange(db, authorId, 'settings');
    return result;
  });
}
