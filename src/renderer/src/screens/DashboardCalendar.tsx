import { useCallback, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { CALENDAR_MONTHS, type ActivityCalendar, type CalendarMonths } from '../../../shared/dashboard';
import { api } from '../api/client';
import { useLoaded } from '../api/pages';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';
import { DashboardStatus } from './dashboard-data';

const WEEK_DAYS = 7;
const LEVELS = [0, 1, 2, 3, 4] as const;
const DAY_KEYS: Record<string, number> = { ArrowLeft: -WEEK_DAYS, ArrowRight: WEEK_DAYS, ArrowUp: -1, ArrowDown: 1 };

export function ActivityCalendarPanel({ worldId, months, revision, onChange }: {
  worldId: string; months: CalendarMonths; revision: number; onChange: (months: CalendarMonths) => void;
}) {
  const title = t('dashboard.sections.activityCalendar');
  return (
    <section className="dashboard-panel" aria-label={title}>
      <div className="dashboard-calendar-head">
        <h2 className="text-section">{title}</h2>
        <div className="dashboard-period" role="group" aria-label={t('dashboard.calendarPeriod')}>
          {CALENDAR_MONTHS.map((period) => <Button key={period} variant="ghost" size="sm"
            aria-pressed={period === months} onClick={() => onChange(period)}>
            {t('dashboard.months', { count: period })}
          </Button>)}
        </div>
      </div>
      <CalendarPeriod key={months} worldId={worldId} months={months} revision={revision} />
    </section>
  );
}

function CalendarPeriod({ worldId, months, revision }: { worldId: string; months: CalendarMonths; revision: number }) {
  const load = useCallback(() => api.activityCalendar(worldId, months), [worldId, months]);
  const { data, error } = useLoaded(load, revision);
  return (
    <>
      {data && <CalendarGrid calendar={data} />}
      <DashboardStatus pending={!data} error={error} />
    </>
  );
}

// The server already converted the timestamps to local dates. UTC arithmetic here keeps
// consecutive calendar days seven to a week even when the local clock changes.
function calendarDays({ from, through, days }: ActivityCalendar) {
  const locale = t('app.locale');
  const shortMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const start = new Date(`${from}T00:00:00Z`);
  const weekdayOffset = (start.getUTCDay() + 6) % WEEK_DAYS;
  const activityByDate = new Map(days.map((day) => [day.date, day]));
  const peak = Math.max(1, ...days.map(({ entryCount }) => entryCount));
  const result: { key: string; week: number; row: number; month: string | null; level: number; label: string }[] = [];
  for (const date = new Date(start); ; date.setUTCDate(date.getUTCDate() + 1)) {
    const key = date.toISOString().slice(0, 10);
    if (key > through) break;
    const activity = activityByDate.get(key);
    const position = result.length + weekdayOffset;
    const authors = activity?.authors.map(({ authorName, entryCount }) => t(
      entryCount === 1 ? 'dashboard.oneEntryBy' : 'dashboard.entriesBy',
      { name: authorName, count: entryCount.toLocaleString(locale) },
    ));
    const week = Math.floor(position / WEEK_DAYS) + 2;
    result.push({
      key,
      week,
      row: (position % WEEK_DAYS) + 2,
      month: (result.length === 0 || date.getUTCDate() === 1) && result[0]?.week !== week ? shortMonth.format(date) : null,
      level: Math.ceil((activity?.entryCount ?? 0) * (LEVELS.length - 1) / peak),
      label: [fullDate.format(date), ...(authors ?? [t('dashboard.noActivity')])].join(t('dashboard.activitySeparator')),
    });
  }
  // Drop the label of a month that only gets a sliver at the start, so it cannot collide with the next one.
  const [first, second] = result.filter(({ month }) => month);
  if (first && second && second.week - first.week < 3) first.month = null;
  return result;
}

/** Grid positions of the first and last week that lie outside the range, e.g. the rest of this week. */
function outsideDays(days: ReturnType<typeof calendarDays>) {
  const first = days[0];
  const last = days.at(-1);
  if (!first || !last) return [];
  return [
    ...Array.from({ length: first.row - 2 }, (_, i) => ({ week: first.week, row: i + 2 })),
    ...Array.from({ length: WEEK_DAYS + 1 - last.row }, (_, i) => ({ week: last.week, row: last.row + i + 1 })),
  ];
}

function CalendarGrid({ calendar }: { calendar: ActivityCalendar }) {
  const days = useMemo(() => calendarDays(calendar), [calendar]);
  const [hovered, setHovered] = useState<string>();
  const [focused, setFocused] = useState<string>();
  const [tabStop, setTabStop] = useState<string>();
  const grid = useRef<HTMLDivElement>(null);
  const inspected = days.find((day) => day.key === (hovered ?? focused));
  const defaultTabStop = days.some(({ key }) => key === tabStop) ? tabStop : days[0]?.key;
  const moveFocus = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Escape') {
      setFocused(undefined);
      setHovered(undefined);
      return;
    }
    const offset = DAY_KEYS[event.key];
    if (offset === undefined) return;
    const next = days[index + offset];
    event.preventDefault();
    if (next) grid.current?.querySelector<HTMLButtonElement>(`[data-date="${next.key}"]`)?.focus();
  };
  return (
    <>
      <div className="dashboard-calendar-fit">
        <div className="dashboard-calendar-grid text-caption" ref={grid}
          style={{ '--weeks': (days.at(-1)?.week ?? 1) - 1 } as CSSProperties}>
          {(['monday', 'wednesday', 'friday'] as const).map((weekday, index) => (
            <span className="dashboard-weekday dashboard-muted" key={weekday} style={{ gridRow: 2 + index * 2 }} aria-hidden>
              {t(`dashboard.weekdays.${weekday}`)}
            </span>
          ))}
          {days.map((day, index) => (
            <button type="button" className="dashboard-day" key={day.key} data-date={day.key} data-level={day.level}
              data-inspected={day.key === inspected?.key || undefined}
              style={{ gridColumn: day.week, gridRow: day.row }}
              tabIndex={day.key === defaultTabStop ? 0 : -1}
              aria-label={day.label}
              onMouseEnter={() => setHovered(day.key)}
              onMouseLeave={() => setHovered(undefined)}
              onFocus={() => { setTabStop(day.key); setFocused(day.key); }}
              onBlur={() => setFocused(undefined)}
              onKeyDown={(event) => moveFocus(event, index)}
              onClick={() => setFocused(day.key)}
            />
          ))}
          {outsideDays(days).map(({ week, row }) => (
            <span className="dashboard-day is-outside" key={`${week}-${row}`} style={{ gridColumn: week, gridRow: row }} aria-hidden />
          ))}
          {days.filter(({ month }) => month).map(({ key, week, month }) => (
            <span key={key} className="dashboard-month dashboard-muted" style={{ gridColumn: week, gridRow: 1 }} aria-hidden>{month}</span>
          ))}
        </div>
      </div>
      <div className="dashboard-calendar-foot text-caption">
        {inspected ? <span className="dashboard-calendar-tooltip wb-number" role="tooltip">{inspected.label}</span> : (
          <span className="dashboard-legend dashboard-muted">
            {t('dashboard.lessActivity')}
            {LEVELS.map((level) => <span className="dashboard-day" key={level} data-level={level} aria-hidden />)}
            {t('dashboard.moreActivity')}
          </span>
        )}
      </div>
    </>
  );
}
