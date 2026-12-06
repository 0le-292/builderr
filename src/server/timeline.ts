// The Timeline (M3.2, M3.4): all dated Characters, Events, Organizations and States in their
// groups, the Relations with a Time Span as a group of their own, sorted, plus the Undated
// Entries, in one answer. Entries in the Trash and their Relations are left out.

import type { BaseType, Certainty, Timeline, TimelineEntry, TimelineGroupId, TimelineHighlight, TimelineRelation, TimelineRow } from '../shared/api';
import { TIMELINE_GROUPS } from '../shared/api';
import type { WorldDate } from '../shared/calendar';
import { referenceValue, type TimeSpan } from '../shared/time-span';
import en from '../renderer/src/i18n/en.json';
import { timeSpanFromRow, type TimeSpanRow } from './db/time-span-columns';
import type { WorldDb } from './db/world-db';

const GROUP_OF: Partial<Record<BaseType, Exclude<TimelineGroupId, 'relations'>>> = {
  event: 'events',
  character: 'lifespans',
  organization: 'organizations-states',
  state: 'organizations-states',
};

/** The Base Types with a time of their own (ADR 0007), all of them on the Timeline. */
const ON_TIMELINE = Object.keys(GROUP_OF) as BaseType[];

/** Where a row sorts: its start, else its known end; null goes last. */
function sortValue(span: TimeSpan): number | null {
  if (span.start.kind === 'date') return referenceValue(span.start);
  if (span.end?.kind === 'date') return referenceValue(span.end);
  return null;
}

export function timeline(db: WorldDb, present: WorldDate, highlightId: string | null): Timeline {
  const rows = db.prepare(
    `SELECT e.id, e.type_id, e.name, t.base_type, s.*
     FROM entry e
     JOIN entry_type t ON t.id = e.type_id
     LEFT JOIN entry_time_span s ON s.entry_id = e.id
     WHERE e.trashed_at IS NULL AND t.base_type IN (${ON_TIMELINE.map(() => '?').join(', ')})`,
  ).all(...ON_TIMELINE) as unknown as Array<TimeSpanRow & { id: string; type_id: string; name: string; base_type: BaseType; entry_id: string | null }>;

  const order = new Intl.Collator(en.app.locale, { sensitivity: 'base', numeric: true });
  const byName = (a: TimelineEntry, b: TimelineEntry) => order.compare(a.name, b.name) || a.id.localeCompare(b.id);
  // Relations that start together: by the names of both Entries, then by id.
  const byRow = (a: TimelineRow, b: TimelineRow) => {
    if (a.kind === 'entry' && b.kind === 'entry') return byName(a.entry, b.entry);
    if (a.kind === 'relation' && b.kind === 'relation') {
      return order.compare(a.relation.source.name, b.relation.source.name)
        || order.compare(a.relation.target.name, b.relation.target.name)
        || a.relation.id.localeCompare(b.relation.id);
    }
    return 0;
  };

  type Sorted = { row: TimelineRow; sort: number | null };
  const grouped = new Map<TimelineGroupId, Sorted[]>(TIMELINE_GROUPS.map((id) => [id, []]));
  const undated: TimelineEntry[] = [];
  for (const row of rows) {
    const entry: TimelineEntry = { id: row.id, typeId: row.type_id, name: row.name };
    if (row.entry_id === null) {
      undated.push(entry);
      continue;
    }
    const timeSpan = timeSpanFromRow(row);
    grouped.get(GROUP_OF[row.base_type]!)!.push({ row: { kind: 'entry', entry, timeSpan }, sort: sortValue(timeSpan) });
  }
  for (const row of datedRelations(db)) grouped.get('relations')!.push({ row, sort: sortValue(row.timeSpan) });

  const groups = TIMELINE_GROUPS.map((id) => ({
    id,
    rows: grouped.get(id)!
      .sort((a, b) => {
        if (a.sort !== b.sort) {
          if (a.sort === null) return 1;
          if (b.sort === null) return -1;
          return a.sort - b.sort;
        }
        return byRow(a.row, b.row);
      })
      .map(({ row }) => row),
  }));

  return { present, groups, undated: undated.sort(byName), highlight: highlight(db, highlightId) };
}

/** A Relation is on the Timeline when it has a Time Span and neither Entry is in the Trash (`r`, `s`, `t` in the query). */
const ON_TIMELINE_RELATION = 'r.start_kind IS NOT NULL AND s.trashed_at IS NULL AND t.trashed_at IS NULL';

type RelationRow = TimeSpanRow & {
  id: string;
  certainty: Certainty;
  type_id: string;
  type_key: string | null;
  forward_name: string | null;
  backward_name: string | null;
  source_id: string;
  source_type_id: string;
  source_name: string;
  target_id: string;
  target_type_id: string;
  target_name: string;
};

/** Relations with a Time Span between two Entries outside the Trash; timeless ones stay off the Timeline. */
function datedRelations(db: WorldDb): Array<Extract<TimelineRow, { kind: 'relation' }>> {
  const rows = db.prepare(
    `SELECT r.*, rt.key AS type_key, rt.forward_name, rt.backward_name,
            s.type_id AS source_type_id, s.name AS source_name,
            t.type_id AS target_type_id, t.name AS target_name
     FROM relation r
     JOIN relation_type rt ON rt.id = r.type_id
     JOIN entry s ON s.id = r.source_id
     JOIN entry t ON t.id = r.target_id
     WHERE ${ON_TIMELINE_RELATION}`,
  ).all() as unknown as RelationRow[];
  return rows.map((row) => {
    const relation: TimelineRelation = {
      id: row.id,
      type: { id: row.type_id, key: row.type_key, forwardName: row.forward_name, backwardName: row.backward_name },
      source: { id: row.source_id, typeId: row.source_type_id, name: row.source_name },
      target: { id: row.target_id, typeId: row.target_type_id, name: row.target_name },
      certainty: row.certainty,
    };
    return { kind: 'relation', relation, timeSpan: timeSpanFromRow(row) };
  });
}

function highlight(db: WorldDb, entryId: string | null): TimelineHighlight | null {
  const entry = entryId ? db.prepare('SELECT name FROM entry WHERE id = ? AND trashed_at IS NULL').get(entryId) as { name: string } | undefined : undefined;
  if (!entryId || !entry) return null;
  const events = db.prepare(
    `SELECT r.target_id AS id FROM relation r
     JOIN relation_type rt ON rt.id = r.type_id
     JOIN entry e ON e.id = r.target_id
     WHERE rt.key = 'took-part-in' AND r.source_id = ? AND e.trashed_at IS NULL
     ORDER BY r.created_at, r.id`,
  ).all(entryId) as Array<{ id: string }>;
  const relations = db.prepare(
    `SELECT r.id FROM relation r
     JOIN entry s ON s.id = r.source_id
     JOIN entry t ON t.id = r.target_id
     WHERE (r.source_id = ? OR r.target_id = ?) AND ${ON_TIMELINE_RELATION}
     ORDER BY r.created_at, r.id`,
  ).all(entryId, entryId) as Array<{ id: string }>;
  return { entryId, name: entry.name, eventIds: events.map((row) => row.id), relationIds: relations.map((row) => row.id) };
}
