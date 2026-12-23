import type { ChangeKind } from '../shared/change-log';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';

// These are computer timestamps. World Dates use the calendar in ADR 0003.
export const now = () => new Date().toISOString();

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
  markEdited(db, authorId, entryId, at);
  for (const kind of kinds) recordChange(db, authorId, kind, entryId, at, revisionId);
}

/** A change that keeps its value before and after, e.g. the Canon Status (M12). Also counts as an edit of the Entry. */
export function editEntryValue(
  db: WorldDb, authorId: string, entryId: string, kind: ChangeKind, oldValue: string, newValue: string,
): void {
  const at = now();
  markEdited(db, authorId, entryId, at);
  db.prepare(`INSERT INTO change_log (changed_at, author_id, entry_id, kind, old_value, new_value) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(at, authorId, entryId, kind, oldValue, newValue);
}

function markEdited(db: WorldDb, authorId: string, entryId: string, at: string): void {
  db.prepare('UPDATE entry SET updated_at = ?, updated_by = ? WHERE id = ?').run(at, authorId, entryId);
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
