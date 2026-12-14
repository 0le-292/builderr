import type {
  ActivityCalendar, CalendarMonths, DashboardCounts, DashboardPage, NeedsWork, RecentlyEdited,
} from '../shared/dashboard';
import type { WorldDb } from './db/world-db';

const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;

function page<T>(rows: T[], offset: number): DashboardPage<T> {
  return {
    nextOffset: rows.length > PAGE_SIZE ? offset + PAGE_SIZE : null,
    rows: rows.slice(0, PAGE_SIZE),
  };
}

export function recentlyEdited(db: WorldDb, offset: number): DashboardPage<RecentlyEdited> {
  type Change = Omit<RecentlyEdited, 'kinds'> & { kind: RecentlyEdited['kinds'][number] };
  const changes = db.prepare(`
    SELECT e.id AS entryId, e.name AS entryName, e.type_id AS typeId,
           a.id AS authorId, a.name AS authorName, c.changed_at AS changedAt, c.kind
    FROM change_log c
    JOIN entry e ON e.id = c.entry_id
    JOIN author_list a ON a.id = c.author_id
    WHERE e.trashed_at IS NULL AND c.kind NOT IN ('settings', 'trash', 'delete_forever')
    ORDER BY c.changed_at DESC, c.id DESC
  `).iterate() as Iterable<Change>;

  const rows: RecentlyEdited[] = [];
  let previous: RecentlyEdited | undefined;
  let index = 0;
  for (const { kind, ...change } of changes) {
    if (previous?.entryId === change.entryId && previous.authorId === change.authorId) {
      if (!previous.kinds.includes(kind)) previous.kinds.push(kind);
      continue;
    }
    previous = { ...change, kinds: [kind] };
    if (index++ < offset) continue;
    rows.push(previous);
    if (rows.length > PAGE_SIZE) break;
  }
  return page(rows, offset);
}

export function activityDateFormat(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function activityCalendar(
  db: WorldDb, months: CalendarMonths, format: Intl.DateTimeFormat, now = new Date(),
): ActivityCalendar {
  const through = format.format(now);
  // Compute a calendar-month boundary on the local date. Clamp to the last day of the
  // target month when it is shorter. UTC here is just arithmetic on year/month/day.
  const start = new Date(`${through}T00:00:00.000Z`);
  const day = start.getUTCDate();
  start.setUTCMonth(start.getUTCMonth() - months, 1);
  const lastDay = new Date(start);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  start.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  const from = start.toISOString().slice(0, 10);

  type Change = { entryId: string; authorId: string; authorName: string; changedAt: string };
  const rows = db.prepare(`
    SELECT c.entry_id AS entryId, a.id AS authorId, a.name AS authorName, c.changed_at AS changedAt
    FROM change_log c JOIN author_list a ON a.id = c.author_id
    WHERE c.kind <> 'settings' AND c.entry_id IS NOT NULL AND c.changed_at BETWEEN ? AND ?
  `).iterate(new Date(start.getTime() - DAY_MS).toISOString(), now.toISOString()) as Iterable<Change>;

  const days = new Map<string, { entries: Set<string>; authors: Map<string, { name: string; entries: Set<string> }> }>();
  for (const change of rows) {
    const date = format.format(new Date(change.changedAt));
    if (date < from || date > through) continue;
    let activity = days.get(date);
    if (!activity) {
      activity = { entries: new Set(), authors: new Map() };
      days.set(date, activity);
    }
    activity.entries.add(change.entryId);

    let author = activity.authors.get(change.authorId);
    if (!author) {
      author = { name: change.authorName, entries: new Set() };
      activity.authors.set(change.authorId, author);
    }
    author.entries.add(change.entryId);
  }
  return {
    from,
    through,
    days: [...days.keys()].sort().map((date) => {
      const { entries, authors } = days.get(date)!;
      return {
        date,
        entryCount: entries.size,
        authors: [...authors].map(([authorId, author]) => ({
          authorId, authorName: author.name, entryCount: author.entries.size,
        })).sort((a, b) => a.authorName.localeCompare(b.authorName) || a.authorId.localeCompare(b.authorId)),
      };
    }),
  };
}

export function dashboardCounts(db: WorldDb): DashboardCounts {
  return db.prepare(`
    WITH active_entries AS (
      SELECT e.id, t.base_type FROM entry e JOIN entry_type t ON t.id = e.type_id
      WHERE e.trashed_at IS NULL
    )
    SELECT
      (SELECT count(*) FROM active_entries) AS entries,
      (SELECT count(*) FROM relation r JOIN active_entries s ON s.id = r.source_id
                                      JOIN active_entries t ON t.id = r.target_id) AS relations,
      (SELECT count(*) FROM active_entries WHERE base_type = 'event') AS events
  `).get() as unknown as DashboardCounts;
}

export function needsWork(db: WorldDb, offset: number): DashboardPage<NeedsWork> {
  type Candidate = Omit<NeedsWork, 'reasons'> & { noText: number; notConnected: number };
  const rows = db.prepare(`
    WITH candidates AS (
      SELECT e.id AS entryId, e.name AS entryName, e.type_id AS typeId, e.updated_at AS updatedAt,
        coalesce(x.plain, '') = '' AS noText,
        t.base_type <> 'note'
          AND NOT EXISTS (SELECT 1 FROM relation WHERE source_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM relation WHERE target_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM mention WHERE entry_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM mention WHERE target_id = e.id) AS notConnected
      FROM entry e
      JOIN entry_type t ON t.id = e.type_id
      LEFT JOIN entry_text x ON x.entry_id = e.id
      WHERE e.trashed_at IS NULL
    )
    SELECT * FROM candidates WHERE noText OR notConnected
    ORDER BY updatedAt DESC, entryId DESC LIMIT ? OFFSET ?
  `).all(PAGE_SIZE + 1, offset) as unknown as Candidate[];
  return page(rows.map(({ noText, notConnected, ...entry }) => {
    const reasons: NeedsWork['reasons'] = [];
    if (noText) reasons.push('no_text');
    if (notConnected) reasons.push('not_connected');
    return { ...entry, reasons };
  }), offset);
}
