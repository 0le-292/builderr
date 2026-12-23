// Reads what Changes shows about one Entry (M11): the Change Log and the Revisions together.
// Revisions without a row in the Change Log are rows of their own: rescued texts ("Not applied"), texts
// from before the Change Log (M6) and the state a Restore had to keep first (ensureRevisionOfCurrentText).

import type { CanonStatus } from '../shared/api';
import type { ChangeDetails, EntryChange, EntryRevision, RevisionSummary, StoredChangeDetails } from '../shared/changes';
import type { Page } from '../shared/paging';
import { mentionIds, type TextDoc } from '../shared/text';
import { USES_CANON_STATUS } from './canon-status';
import type { WorldDb } from './db/world-db';
import { mentionedEntries } from './entry-store';
import { page, type PageCursor } from './paging';
import { WorldError } from './world-store';

const PAGE_SIZE = 50;
/** A row's id: where it comes from and its number there. */
const ROW_ID = /^(log|revision)-(\d{1,15})$/;

/** Columns of a RevisionSummary, for a Revision `r`. */
const REVISION_COLUMNS = `
  r.id AS revisionId, r.started_at AS startedAt, r.saved_at AS savedAt, r.applied, r.restored_from AS restoredFromId,
  (SELECT saved_at FROM entry_revision WHERE id = r.restored_from) AS restoredFromSavedAt,
  r.applied = 1 AND r.id = (SELECT max(id) FROM entry_revision WHERE entry_id = r.entry_id AND applied = 1) AS current`;

interface RevisionRow {
  revisionId: number;
  startedAt: string;
  savedAt: string;
  applied: number;
  restoredFromId: number | null;
  restoredFromSavedAt: string | null;
  current: number;
}

function revisionSummary(row: RevisionRow): RevisionSummary {
  return {
    id: row.revisionId,
    startedAt: row.startedAt,
    savedAt: row.savedAt,
    applied: row.applied === 1,
    current: row.current === 1,
    restoredFrom: row.restoredFromId === null ? null : { id: row.restoredFromId, savedAt: row.restoredFromSavedAt! },
  };
}

/** Without a Revision its columns are null. */
type ChangeRow = (RevisionRow | { [Column in keyof RevisionRow]: null }) & {
  origin: 'log' | 'revision';
  id: number;
  kind: EntryChange['kind'];
  changedAt: string;
  authorId: string;
  authorName: string;
  details: string | null;
  oldValue: CanonStatus | null;
  newValue: CanonStatus | null;
};

/** Everything about one Entry, newest first. `after`: the cursor of the page before. */
export function entryChanges(db: WorldDb, entryId: string, after?: PageCursor): Page<EntryChange> {
  if (!db.prepare('SELECT 1 FROM entry WHERE id = ?').get(entryId)) throw new WorldError('entry_not_found');
  const [, origin, id] = after ? ROW_ID.exec(after.id) ?? [] : [];
  if (after && !origin) throw new WorldError('invalid_input');
  const rows = db.prepare(`
    WITH change AS (
      SELECT 'log' AS origin, c.id, c.kind, c.changed_at AS changedAt, c.author_id AS authorId, c.details,
             c.old_value AS oldValue, c.new_value AS newValue, CASE c.kind WHEN 'text' THEN c.revision_id END AS textRevision
      FROM change_log c
      -- Canon Status changes stay hidden while the World does not use Canon Status (spec M12).
      WHERE c.entry_id = $entryId AND (c.kind <> 'canon_status' OR ${USES_CANON_STATUS})
      UNION ALL
      SELECT 'revision', r.id, 'text', r.saved_at, r.author, NULL, NULL, NULL, r.id
      FROM entry_revision r
      WHERE r.entry_id = $entryId AND NOT EXISTS (SELECT 1 FROM change_log c WHERE c.revision_id = r.id)
    )
    SELECT change.*, a.name AS authorName, ${REVISION_COLUMNS}
    FROM change JOIN author_list a ON a.id = change.authorId LEFT JOIN entry_revision r ON r.id = change.textRevision
    WHERE $time IS NULL OR (change.changedAt, change.origin, change.id) < ($time, $origin, $id)
    ORDER BY change.changedAt DESC, change.origin DESC, change.id DESC LIMIT ${PAGE_SIZE + 1}
  `).all({ entryId, time: after?.time ?? null, origin: origin ?? null, id: id === undefined ? null : Number(id) }) as unknown as ChangeRow[];
  return page(rows.map(entryChange), ({ changedAt, id }) => `${changedAt}/${id}`, PAGE_SIZE);
}

function entryChange(row: ChangeRow): EntryChange {
  const { origin, id, kind, changedAt, authorId, authorName } = row;
  return {
    id: `${origin}-${id}`, kind, changedAt, authorId, authorName,
    details: detailsOf(row),
    revision: row.revisionId === null ? null : revisionSummary(row),
  };
}

function detailsOf({ kind, details, oldValue, newValue }: ChangeRow): ChangeDetails | null {
  if (kind === 'canon_status') return oldValue && newValue ? { type: 'canon_status', old: oldValue, new: newValue } : null;
  return details === null ? null : (JSON.parse(details) as StoredChangeDetails);
}

/** One Revision with its text. */
export function entryRevision(db: WorldDb, entryId: string, revisionId: number): EntryRevision {
  const row = db.prepare(`
    SELECT ${REVISION_COLUMNS}, r.doc, r.author AS authorId, a.name AS authorName,
           (SELECT max(id) FROM entry_revision WHERE entry_id = r.entry_id AND applied = 1 AND id < r.id) AS previousId
    FROM entry_revision r JOIN author_list a ON a.id = r.author WHERE r.entry_id = ? AND r.id = ?
  `).get(entryId, revisionId) as unknown as (RevisionRow & Pick<EntryRevision, 'authorId' | 'authorName' | 'previousId'> & { doc: string }) | undefined;
  if (!row) throw new WorldError('revision_not_found');
  const text = JSON.parse(row.doc) as TextDoc;
  const { authorId, authorName, previousId } = row;
  return { ...revisionSummary(row), authorId, authorName, text, mentioned: mentionedEntries(db, mentionIds(text)), previousId };
}
