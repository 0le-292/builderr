import type { CanonStatus } from '../shared/api';
import type { ChangeKind } from '../shared/change-log';
import type { StoredChangeDetails } from '../shared/changes';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';

// These are computer timestamps. World Dates use the calendar in ADR 0003.
export const now = () => new Date().toISOString();

/** A kind alone, or a change with its values before and after (M11). */
export type LoggedChange = ChangeKind | StoredChangeDetails;

const KIND_OF_DETAILS: Record<StoredChangeDetails['type'], ChangeKind> = {
  name: 'rename',
  aliases: 'alias',
  time: 'field',
  field_value: 'field',
  field_added: 'field',
  field_changed: 'field',
  field_deleted: 'field',
  relation: 'relation',
};

/** Called within the same transaction as the change. A text save updates its Revision's log row for each affected kind. */
export function recordChange(
  db: WorldDb, authorId: string, change: LoggedChange, entryId: string | null = null, at = now(), revisionId: number | null = null,
): void {
  const [kind, details] = typeof change === 'string' ? [change, null] : [KIND_OF_DETAILS[change.type], JSON.stringify(change)];
  db.prepare(`
    INSERT INTO change_log (changed_at, author_id, entry_id, kind, revision_id, details)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (revision_id, kind) DO UPDATE SET changed_at = excluded.changed_at
  `).run(at, authorId, entryId, kind, revisionId, details);
}

/** Keep "last edited by" and the Change Log together for edits to an existing Entry. */
export function editEntry(
  db: WorldDb, authorId: string, entryId: string, changes: readonly LoggedChange[], at = now(), revisionId?: number,
): void {
  markEdited(db, authorId, entryId, at);
  for (const change of changes) recordChange(db, authorId, change, entryId, at, revisionId);
}

/** The Canon Status (M12) keeps its value before and after in columns of its own. Also counts as an edit of the Entry. */
export function editCanonStatus(db: WorldDb, authorId: string, entryId: string, oldValue: CanonStatus, newValue: CanonStatus): void {
  const at = now();
  markEdited(db, authorId, entryId, at);
  db.prepare(`INSERT INTO change_log (changed_at, author_id, entry_id, kind, old_value, new_value) VALUES (?, ?, ?, 'canon_status', ?, ?)`)
    .run(at, authorId, entryId, oldValue, newValue);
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
