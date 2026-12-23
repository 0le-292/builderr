import type {
  ActivityCalendar, CalendarMonths, DashboardCounts, DashboardPage, NeedsWork, NotCanonYet, RecentlyEdited,
} from '../shared/dashboard';
import { canonStatusEnabled, notDiscarded, USES_CANON_STATUS } from './canon-status';
import type { WorldDb } from './db/world-db';

const PAGE_SIZE = 20;
const DAY_MS = 86_400_000;

export interface DashboardCursor {
  time: string;
  id: string;
}

export function dashboardCursor(raw: string): DashboardCursor | null {
  const [time, id, extra] = raw.split('/');
  return time && id && extra === undefined && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time)
    ? { time, id }
    : null;
}

/** `rows` holds one more than fits on a page when there is a next one. */
export function page<T>(rows: T[], cursor: (row: T) => string, size = PAGE_SIZE): DashboardPage<T> {
  return {
    nextCursor: rows.length > size ? cursor(rows[size - 1]!) : null,
    rows: rows.slice(0, size),
  };
}

export function recentlyEdited(db: WorldDb, after?: DashboardCursor): DashboardPage<RecentlyEdited> {
  type Group = RecentlyEdited & { logId: number };
  type Change = Omit<Group, 'kinds'> & { kind: RecentlyEdited['kinds'][number] };
  const changes = db.prepare(`
    SELECT e.id AS entryId, e.name AS entryName, e.type_id AS typeId,
           a.id AS authorId, a.name AS authorName, c.changed_at AS changedAt, c.kind, c.id AS logId
    FROM change_log c
    JOIN entry e ON e.id = c.entry_id
    JOIN author_list a ON a.id = c.author_id
    WHERE e.trashed_at IS NULL AND c.kind NOT IN ('settings', 'trash', 'delete_forever')
      -- Canon Status changes stay hidden while the World does not use Canon Status (spec M12).
      AND (c.kind <> 'canon_status' OR ${USES_CANON_STATUS})
    ORDER BY c.changed_at DESC, c.id DESC
  `).iterate() as Iterable<Change>;

  const rows: Group[] = [];
  let previous: Group | undefined;
  for (const { kind, ...change } of changes) {
    if (previous?.entryId === change.entryId && previous.authorId === change.authorId) {
      if (!previous.kinds.includes(kind)) previous.kinds.push(kind);
      continue;
    }
    previous = { ...change, kinds: [kind] };
    // Compare the newest change in each group so a page never starts inside that group.
    if (after && (change.changedAt > after.time || (change.changedAt === after.time && change.logId >= Number(after.id)))) continue;
    rows.push(previous);
    if (rows.length > PAGE_SIZE) break;
  }
  const result = page(rows, ({ changedAt, logId }) => `${changedAt}/${logId}`);
  return { ...result, rows: result.rows.map(({ logId: _, ...row }) => row) };
}

export function activityDateFormat(timeZone: string): (date: Date) => string {
  const format = new Intl.DateTimeFormat('en', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (date) => {
    const parts = format.formatToParts(date);
    const year = parts.find((part) => part.type === 'year')!.value.padStart(4, '0');
    const month = parts.find((part) => part.type === 'month')!.value;
    const day = parts.find((part) => part.type === 'day')!.value;
    return `${year}-${month}-${day}`;
  };
}

export function activityCalendar(
  db: WorldDb, months: CalendarMonths, localDate: (date: Date) => string, now = new Date(),
): ActivityCalendar {
  const through = localDate(now);
  // Compute a calendar-month boundary on the local date. Clamp to the last day of the
  // target month when it is shorter. UTC here is just arithmetic on year/month/day.
  const start = new Date(`${through}T00:00:00.000Z`);
  const day = start.getUTCDate();
  start.setUTCMonth(start.getUTCMonth() - months, 1);
  const lastDay = new Date(start);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  start.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  // The calendar draws whole weeks, so the range starts on the Monday of that week.
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  const from = start.toISOString().slice(0, 10);

  type Change = { entryId: string; authorId: string; authorName: string; changedAt: string };
  const rows = db.prepare(`
    SELECT c.entry_id AS entryId, a.id AS authorId, a.name AS authorName, c.changed_at AS changedAt
    FROM change_log c JOIN author_list a ON a.id = c.author_id
    WHERE c.kind <> 'settings' AND c.entry_id IS NOT NULL AND c.changed_at BETWEEN ? AND ?
  `).iterate(new Date(start.getTime() - DAY_MS).toISOString(), now.toISOString()) as Iterable<Change>;

  const days = new Map<string, { entries: Set<string>; authors: Map<string, { name: string; entries: Set<string> }> }>();
  for (const change of rows) {
    const date = localDate(new Date(change.changedAt));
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
    days: [...days].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, { entries, authors }]) => ({
      date,
      entryCount: entries.size,
      authors: [...authors].map(([authorId, author]) => ({
        authorId, authorName: author.name, entryCount: author.entries.size,
      })).sort((a, b) => a.authorName.localeCompare(b.authorName) || a.authorId.localeCompare(b.authorId)),
    })),
  };
}

export function dashboardCounts(db: WorldDb): DashboardCounts {
  return db.prepare(`
    WITH active_entries AS (
      SELECT e.id, t.base_type FROM entry e JOIN entry_type t ON t.id = e.type_id
      WHERE e.trashed_at IS NULL AND ${notDiscarded('e')}
    )
    SELECT
      (SELECT count(*) FROM active_entries) AS entries,
      (SELECT count(*) FROM relation r JOIN active_entries s ON s.id = r.source_id
                                      JOIN active_entries t ON t.id = r.target_id) AS relations,
      (SELECT count(*) FROM active_entries WHERE base_type = 'event') AS events
  `).get() as unknown as DashboardCounts;
}

export function needsWork(db: WorldDb, after?: DashboardCursor): DashboardPage<NeedsWork> {
  type Candidate = Omit<NeedsWork, 'reasons'> & { noText: number; notConnected: number };
  const rows = db.prepare(`
    WITH last_edits AS (
      SELECT entry_id, max(changed_at) AS changed_at FROM change_log
      WHERE entry_id IS NOT NULL AND kind NOT IN ('settings', 'trash', 'delete_forever')
      GROUP BY entry_id
    ), candidates AS (
      SELECT e.id AS entryId, e.name AS entryName, e.type_id AS typeId,
        max(e.updated_at, coalesce(c.changed_at, e.updated_at)) AS updatedAt,
        coalesce(x.plain, '') = '' AS noText,
        t.base_type <> 'note'
          AND NOT EXISTS (SELECT 1 FROM relation WHERE source_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM relation WHERE target_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM mention WHERE entry_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM mention WHERE target_id = e.id) AS notConnected
      FROM entry e
      JOIN entry_type t ON t.id = e.type_id
      LEFT JOIN entry_text x ON x.entry_id = e.id
      LEFT JOIN last_edits c ON c.entry_id = e.id
      WHERE e.trashed_at IS NULL AND ${notDiscarded('e')}
    )
    SELECT * FROM candidates WHERE (noText OR notConnected)
      AND (? IS NULL OR (updatedAt, entryId) < (?, ?))
    ORDER BY updatedAt DESC, entryId DESC LIMIT ?
  `).all(after?.time ?? null, after?.time ?? null, after?.id ?? null, PAGE_SIZE + 1) as unknown as Candidate[];
  return page(rows.map(({ noText, notConnected, ...entry }) => {
    const reasons: NeedsWork['reasons'] = [];
    if (noText) reasons.push('no_text');
    if (notConnected) reasons.push('not_connected');
    return { ...entry, reasons };
  }), ({ updatedAt, entryId }) => `${updatedAt}/${entryId}`);
}

/** "Not canon yet" (M12): Ideas and Drafts, the most recently edited first. Empty while the World does not use Canon Status. */
export function notCanonYet(db: WorldDb, after?: DashboardCursor): DashboardPage<NotCanonYet> {
  if (!canonStatusEnabled(db)) return { rows: [], nextCursor: null };
  const rows = db.prepare(`
    SELECT e.id AS entryId, e.name AS entryName, e.type_id AS typeId, e.canon_status AS canonStatus, e.updated_at AS updatedAt
    FROM entry e
    WHERE e.trashed_at IS NULL AND e.canon_status IN ('idea', 'draft')
      AND (? IS NULL OR (e.updated_at, e.id) < (?, ?))
    ORDER BY e.updated_at DESC, e.id DESC LIMIT ?
  `).all(after?.time ?? null, after?.time ?? null, after?.id ?? null, PAGE_SIZE + 1) as unknown as NotCanonYet[];
  return page(rows, ({ updatedAt, entryId }) => `${updatedAt}/${entryId}`);
}
