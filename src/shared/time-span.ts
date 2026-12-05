// The Time Span shared by Entries and Relations.
import type { BaseType } from './api';
import { calendarYear, offsetCalendarDate, readWorldDate, type DateError, type WorldDate } from './calendar';

export const DATE_PRECISIONS = ['exact', 'circa', 'between', 'before', 'after'] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

export type DateBoundary =
  | { kind: 'date'; date: WorldDate; precision: Exclude<DatePrecision, 'between'> }
  | { kind: 'date'; date: WorldDate; precision: 'between'; date2: WorldDate };

export type TimeSpanStart = DateBoundary | { kind: 'unknown' };
export type TimeSpanEnd = TimeSpanStart | { kind: 'open' };

export interface TimeSpan {
  start: TimeSpanStart;
  /** Only a single-date Event omits its end. */
  end?: TimeSpanEnd;
}

const TIMED_BASE_TYPES = ['character', 'organization', 'state', 'event'] as const;
export type TimedBaseType = (typeof TIMED_BASE_TYPES)[number];

export function hasEntryTime(baseType: BaseType | undefined): baseType is TimedBaseType {
  return TIMED_BASE_TYPES.some((type) => type === baseType);
}

export function dateReference(boundary: DateBoundary): number {
  return boundary.date.value;
}

/** Boundary positions for drawing on the Timeline. Null is unbounded on that side. */
export function dateRange(boundary: DateBoundary): { start: number | null; end: number | null } {
  const value = dateReference(boundary);
  switch (boundary.precision) {
    case 'exact': return { start: value, end: value };
    case 'circa': return { start: offsetCalendarDate(boundary.date, -2), end: offsetCalendarDate(boundary.date, 2) };
    case 'between': return { start: value, end: boundary.date2.value };
    case 'before': return { start: null, end: value };
    case 'after': return { start: value, end: null };
  }
}

function readBoundary(input: unknown): { value: TimeSpanEnd } | { error: DateError } {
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
  if (start.value.kind === 'date' && end.value.kind === 'date' && dateReference(end.value) < dateReference(start.value)) {
    return { error: 'time_span_end_before_start' };
  }
  return { value: { start: start.value, end: end.value } };
}

function ageYear(boundary: DateBoundary): number | null {
  const year = calendarYear(dateReference(boundary));
  if (boundary.precision === 'between' && calendarYear(boundary.date2.value) !== year) return null;
  return year;
}

export function ageOf(span: TimeSpan, presentYear: number): { years: number; approximate: boolean; deceased: boolean } | null {
  const { start, end } = span;
  if (start.kind !== 'date' || !end || end.kind === 'unknown') return null;
  const born = ageYear(start);
  const until = end.kind === 'date' ? ageYear(end) : presentYear;
  if (born === null || until === null || until < born) return null;
  return {
    years: until - born,
    approximate: start.precision !== 'exact' || (end.kind === 'date' && end.precision !== 'exact'),
    deceased: end.kind === 'date',
  };
}
