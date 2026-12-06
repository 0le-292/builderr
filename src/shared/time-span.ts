// The Time Span shared by Entries and Relations.
import type { BaseType } from './api';
import { compareAtCommonGranularity, completedYearsBetween, offsetCalendarDate, readWorldDate, type DateError, type WorldDate } from './calendar';

export const DATE_PRECISIONS = ['exact', 'circa', 'between', 'before', 'after'] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

export type DateBoundary =
  | { kind: 'date'; date: WorldDate; precision: Exclude<DatePrecision, 'between'> }
  | { kind: 'date'; date: WorldDate; precision: 'between'; date2: WorldDate };

export type TimeBoundary = DateBoundary | { kind: 'unknown' } | { kind: 'open' };
export type TimeSpanStart = Exclude<TimeBoundary, { kind: 'open' }>;

export interface TimeSpan {
  start: TimeSpanStart;
  /** Only a single-date Event omits its end. */
  end?: TimeBoundary;
}

const EXISTENCE_RULES = {
  title: 'existence', startLabel: 'founded', endLabel: 'dissolved', pointLabel: null, openEndLabel: 'openEnd',
  allowsNoEnd: false, showAge: false, timelineGroup: 'organizations-states',
} as const;

/** Time Span support and language keys for the fixed time section of each Base Type. */
export const ENTRY_TIME_RULES = {
  character: {
    title: 'lifespan', startLabel: 'born', endLabel: 'died', pointLabel: null, openEndLabel: 'openEnd',
    allowsNoEnd: false, showAge: true, timelineGroup: 'lifespans',
  },
  organization: EXISTENCE_RULES,
  state: EXISTENCE_RULES,
  event: {
    title: 'eventDate', startLabel: 'start', endLabel: 'end', pointLabel: 'when', openEndLabel: 'today',
    allowsNoEnd: true, showAge: false, timelineGroup: 'events',
  },
} as const;
export type EntryTimeRules = (typeof ENTRY_TIME_RULES)[keyof typeof ENTRY_TIME_RULES];

export function entryTimeRules(baseType: BaseType | undefined): EntryTimeRules | undefined {
  if (baseType && Object.hasOwn(ENTRY_TIME_RULES, baseType)) return ENTRY_TIME_RULES[baseType as keyof typeof ENTRY_TIME_RULES];
}

export function referenceValue(boundary: DateBoundary): number {
  return boundary.date.value;
}

export function isUncertainBoundary(boundary: TimeBoundary | undefined): boolean {
  return boundary?.kind === 'unknown' || (boundary?.kind === 'date' && boundary.precision !== 'exact');
}

export interface DateRange {
  start: number | null;
  end: number | null;
}

/** Boundary positions for drawing on the Timeline. Null is unbounded on that side. */
export function dateRange(boundary: DateBoundary): DateRange {
  const value = referenceValue(boundary);
  switch (boundary.precision) {
    case 'exact': return { start: value, end: value };
    case 'circa': return { start: offsetCalendarDate(boundary.date, -2), end: offsetCalendarDate(boundary.date, 2) };
    case 'between': return { start: value, end: boundary.date2.value };
    case 'before': return { start: null, end: value };
    case 'after': return { start: value, end: null };
  }
}

function readBoundary(input: unknown): { value: TimeBoundary } | { error: DateError } {
  if (typeof input !== 'object' || input === null) return { error: 'date_invalid' };
  const { kind, date, precision: rawPrecision, date2 } = input as Record<string, unknown>;
  if (kind === 'unknown' || kind === 'open') {
    if (date !== undefined || rawPrecision !== undefined || date2 !== undefined) return { error: 'date_invalid' };
    return { value: { kind } };
  }
  const precision = DATE_PRECISIONS.find((item) => item === rawPrecision);
  if (kind !== 'date' || !precision) return { error: 'date_invalid' };
  const first = readWorldDate(date);
  if ('error' in first) return first;
  if (precision !== 'between') {
    if (date2 !== undefined) return { error: 'date_invalid' };
    return { value: { kind, date: first.value, precision } };
  }
  const second = readWorldDate(date2);
  if ('error' in second) return second;
  if (second.value.value <= first.value.value) return { error: 'date_invalid' };
  return { value: { kind, date: first.value, precision, date2: second.value } };
}

export type TimeSpanResult = { value: TimeSpan } | { error: DateError | 'time_span_end_before_start' };

/** Validates and normalizes a Time Span from the API or an editor. */
export function readTimeSpan(input: unknown, allowNoEnd: boolean): TimeSpanResult {
  if (typeof input !== 'object' || input === null) return { error: 'date_invalid' };
  const draft = input as Record<string, unknown>;
  const start = readBoundary(draft.start);
  if ('error' in start) return start;
  if (start.value.kind === 'open') return { error: 'date_invalid' };
  if (allowNoEnd && draft.end === undefined) return { value: { start: start.value } };
  const end = readBoundary(draft.end);
  if ('error' in end) return end;
  if (start.value.kind === 'date' && end.value.kind === 'date' && compareAtCommonGranularity(end.value.date, start.value.date) < 0) {
    return { error: 'time_span_end_before_start' };
  }
  return { value: { start: start.value, end: end.value } };
}

function boundaryDates(boundary: DateBoundary): WorldDate[] {
  return boundary.precision === 'between' ? [boundary.date, boundary.date2] : [boundary.date];
}

export function ageOf(span: TimeSpan, present: WorldDate): { years: number; approximate: boolean; deceased: boolean } | null {
  const { start, end } = span;
  if (start.kind !== 'date' || !end || end.kind === 'unknown') return null;
  const deceased = end.kind === 'date' && compareAtCommonGranularity(end.date, present) <= 0;
  const endDates = deceased ? boundaryDates(end) : [present];
  const ages = boundaryDates(start).flatMap((birth) => endDates.map((date) => completedYearsBetween(birth, date)));
  const [years, ...otherAges] = ages;
  if (years === undefined || years < 0 || otherAges.some((age) => age !== years)) return null;
  return {
    years,
    approximate: start.precision !== 'exact' || (deceased && end.precision !== 'exact'),
    deceased,
  };
}
