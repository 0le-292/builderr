// The Timeline (M3.2): all dated Characters, Events, Organizations and States in their
// groups, sorted, plus the Undated ones, in one answer. Entries in the Trash are left out.
// Relations with a Time Span join as their own group in M3.4.

import type { BaseType, Timeline, TimelineEntry, TimelineGroupId, TimelineHighlight, TimelineRow } from '../shared/api';
import { TIMELINE_GROUPS } from '../shared/api';
import { referenceValue, type TimeSpan } from '../shared/time-span';
import en from '../renderer/src/i18n/en.json';
import { timeSpanFromRow, type TimeSpanRow } from './db/time-span-columns';
import type { WorldDb } from './db/world-db';

const GROUP_OF: Partial<Record<BaseType, TimelineGroupId>> = {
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

export function timeline(db: WorldDb, highlightId: string | null): Timeline {
  const world = db.prepare('SELECT present_year FROM world WHERE singleton = 1').get() as { present_year: number };
  const rows = db.prepare(
    `SELECT e.id, e.type_id, e.name, t.base_type, s.*
     FROM entry e
     JOIN entry_type t ON t.id = e.type_id
     LEFT JOIN entry_time_span s ON s.entry_id = e.id
     WHERE e.trashed_at IS NULL AND t.base_type IN (${ON_TIMELINE.map(() => '?').join(', ')})`,
  ).all(...ON_TIMELINE) as unknown as Array<TimeSpanRow & { id: string; type_id: string; name: string; base_type: BaseType; entry_id: string | null }>;

  const order = new Intl.Collator(en.app.locale, { sensitivity: 'base', numeric: true });
  const byName = (a: TimelineEntry, b: TimelineEntry) => order.compare(a.name, b.name) || a.id.localeCompare(b.id);

  const grouped = new Map<TimelineGroupId, Array<TimelineRow & { sort: number | null }>>(TIMELINE_GROUPS.map((id) => [id, []]));
  const undated: TimelineEntry[] = [];
  for (const row of rows) {
    const entry: TimelineEntry = { id: row.id, typeId: row.type_id, name: row.name };
    if (row.entry_id === null) {
      undated.push(entry);
      continue;
    }
    const timeSpan = timeSpanFromRow(row);
    grouped.get(GROUP_OF[row.base_type]!)!.push({ entry, timeSpan, sort: sortValue(timeSpan) });
  }

  const groups = TIMELINE_GROUPS.map((id) => ({
    id,
    rows: grouped.get(id)!
      .sort((a, b) => {
        if (a.sort !== b.sort) {
          if (a.sort === null) return 1;
          if (b.sort === null) return -1;
          return a.sort - b.sort;
        }
        return byName(a.entry, b.entry);
      })
      .map(({ entry, timeSpan }) => ({ entry, timeSpan })),
  }));

  return { presentYear: world.present_year, groups, undated: undated.sort(byName), highlight: highlight(db, highlightId) };
}

function highlight(db: WorldDb, entryId: string | null): TimelineHighlight | null {
  if (!entryId || !db.prepare('SELECT 1 FROM entry WHERE id = ? AND trashed_at IS NULL').get(entryId)) return null;
  const events = db.prepare(
    `SELECT r.target_id AS id FROM relation r
     JOIN relation_type rt ON rt.id = r.type_id
     JOIN entry e ON e.id = r.target_id
     WHERE rt.key = 'took-part-in' AND r.source_id = ? AND e.trashed_at IS NULL
     ORDER BY r.created_at, r.id`,
  ).all(entryId) as Array<{ id: string }>;
  return { entryId, eventIds: events.map((row) => row.id) };
}
