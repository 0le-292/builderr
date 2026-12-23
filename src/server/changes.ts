// Reads what Changes shows about one Entry (M11): the Change Log and the Revisions together.
// Revisions without a row in the Change Log are lines of their own: rescued texts ("Not applied")
// and texts from before the Change Log (M6).

import type { CanonStatus } from '../shared/api';
import type { ChangeDetails, EntryChange, EntryRevision, RevisionSummary, StoredChangeDetails } from '../shared/changes';
import type { DashboardPage } from '../shared/dashboard';
import { mentionIds, type TextDoc } from '../shared/text';
import { USES_CANON_STATUS } from './canon-status';
import { page, type DashboardCursor } from './dashboard';
import type { WorldDb } from './db/world-db';
import { mentionedEntries } from './entry-store';
import { WorldError } from './world-store';

const PAGE_SIZE = 50;
/** A line's id: where it comes from and its number there. */
const LINE_ID = /^(log|revision)-(\d{1,15})$/;

/** Columns of a RevisionSummary, for a Revision `r`. */
const REVISION_COLUMNS = `
  r.id AS revisionId, r.started_at AS startedAt, r.saved_at AS savedAt, r.applied, r.restored_from AS sourceId,
  (SELECT saved_at FROM entry_revision WHERE id = r.restored_from) AS sourceSavedAt,
  r.applied = 1 AND r.id = (SELECT max(id) FROM entry_revision WHERE entry_id = r.entry_id AND applied = 1) AS current`;

interface RevisionRow {
  revisionId: number;
  startedAt: string;
  savedAt: string;
  applied: number;
  sourceId: number | null;
  sourceSavedAt: string | null;
  current: number;
}

function revisionSummary(row: RevisionRow): RevisionSummary {
  return {
    id: row.revisionId,
    startedAt: row.startedAt,
    savedAt: row.savedAt,
    applied: row.applied === 1,
    current: row.current === 1,
    restoredFrom: row.sourceId === null ? null : { id: row.sourceId, savedAt: row.sourceSavedAt! },
  };
}

interface ChangeRow extends Omit<RevisionRow, 'revisionId'> {
  source: 'log' | 'revision';
  id: number;
  kind: EntryChange['kind'];
  changedAt: string;
  authorId: string;
  authorName: string;
  details: string | null;
  oldValue: CanonStatus | null;
  newValue: CanonStatus | null;
  revisionId: number | null;
}

/** Everything about one Entry, newest first. `after`: the cursor of the page before. */
export function entryChanges(db: WorldDb, entryId: string, after?: DashboardCursor): DashboardPage<EntryChange> {
  if (!db.prepare('SELECT 1 FROM entry WHERE id = ?').get(entryId)) throw new WorldError('entry_not_found');
  const [, source, id] = after ? LINE_ID.exec(after.id) ?? [] : [];
  if (after && !source) throw new WorldError('invalid_input');
  const rows = db.prepare(`
    WITH line AS (
      SELECT 'log' AS source, c.id, c.kind, c.changed_at AS changedAt, c.author_id AS authorId, c.details,
             c.old_value AS oldValue, c.new_value AS newValue, CASE c.kind WHEN 'text' THEN c.revision_id END AS textRevision
      FROM change_log c
      -- Canon Status changes stay hidden while the World does not use Canon Status (spec M12).
      WHERE c.entry_id = $entryId AND (c.kind <> 'canon_status' OR ${USES_CANON_STATUS})
      UNION ALL
      SELECT 'revision', r.id, 'text', r.saved_at, r.author, NULL, NULL, NULL, r.id
      FROM entry_revision r
      WHERE r.entry_id = $entryId AND NOT EXISTS (SELECT 1 FROM change_log c WHERE c.revision_id = r.id)
    )
    SELECT line.*, a.name AS authorName, ${REVISION_COLUMNS}
    FROM line JOIN author_list a ON a.id = line.authorId LEFT JOIN entry_revision r ON r.id = line.textRevision
    WHERE $time IS NULL OR (line.changedAt, line.source, line.id) < ($time, $source, $id)
    ORDER BY line.changedAt DESC, line.source DESC, line.id DESC LIMIT ${PAGE_SIZE + 1}
  `).all({ entryId, time: after?.time ?? null, source: source ?? null, id: id === undefined ? null : Number(id) }) as unknown as ChangeRow[];
  return page(rows.map(change), ({ changedAt, id }) => `${changedAt}/${id}`, PAGE_SIZE);
}

function change(row: ChangeRow): EntryChange {
  const { source, id, kind, changedAt, authorId, authorName, revisionId } = row;
  return {
    id: `${source}-${id}`, kind, changedAt, authorId, authorName,
    details: detailsOf(row),
    revision: revisionId === null ? null : revisionSummary({ ...row, revisionId }),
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
