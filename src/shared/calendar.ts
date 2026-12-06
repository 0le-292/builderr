// Proleptic Gregorian Calendar, including year zero (ADR 0003).
import { LIMITS } from './api';

export const SECONDS_PER_DAY = 86_400;
const DAYS_PER_CYCLE = 146_097;
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const GRANULARITIES = ['year', 'month', 'day', 'minute'] as const;

export type DateGranularity = (typeof GRANULARITIES)[number];
export type DateError = 'date_invalid' | 'date_out_of_range';
export type DateResult = { value: WorldDate } | { error: DateError };
type PresentDateResult = { value: WorldDate } | { error: 'present_date_invalid' | 'date_out_of_range' };

export interface WorldDate {
  /** Seconds since 1 January of year zero. */
  value: number;
  granularity: DateGranularity;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  return month === 2 && isLeapYear(year) ? 29 : MONTH_LENGTHS[month - 1]!;
}

function daysBeforeYear(year: number): number {
  // Floor division counts the leap years consistently on both sides of year zero.
  return 365 * year + Math.floor((year + 3) / 4) - Math.floor((year + 99) / 100) + Math.floor((year + 399) / 400);
}

/** Start of the given year, or of a month within it. */
export function calendarStart(year: number, month = 1): number {
  let days = daysBeforeYear(year);
  for (let m = 1; m < month; m++) days += daysInMonth(year, m);
  return days * SECONDS_PER_DAY;
}

function calendarParts(value: number) {
  const days = Math.floor(value / SECONDS_PER_DAY);
  const seconds = value - days * SECONDS_PER_DAY;
  const cycle = Math.floor(days / DAYS_PER_CYCLE);
  const dayInCycle = days - cycle * DAYS_PER_CYCLE;
  // Ignoring leap days can only overshoot by one year within a 400-year cycle.
  let year = cycle * 400 + Math.min(399, Math.floor(dayInCycle / 365));
  if (days < daysBeforeYear(year)) year--;
  let dayOfYear = days - daysBeforeYear(year);
  let month = 1;
  while (dayOfYear >= daysInMonth(year, month)) {
    dayOfYear -= daysInMonth(year, month);
    month++;
  }
  return { year, month, day: dayOfYear + 1, hour: Math.floor(seconds / 3600), minute: Math.floor(seconds / 60) % 60 };
}

export function calendarYear(value: number): number {
  return calendarParts(value).year;
}

const DATE_INPUT = /^(?:(?:(\d{1,2})\.)?(\d{1,2})\.)?(0|-?[1-9]\d*)(?:[ \t]+(\d{2}):(\d{2}))?$/;
const DATE_MIN = calendarStart(-LIMITS.yearAbsMax);
const DATE_LIMIT = calendarStart(LIMITS.yearAbsMax + 1);

/** Reads an input date, including its optional matching Era Suffix on pasted dates. */
export function parseWorldDate(text: string, eraSuffix = ''): DateResult {
  const input = text.trim();
  const suffix = eraSuffix && ` ${eraSuffix}`;
  const bare = DATE_INPUT.exec(input);
  const withEraRemoved = suffix && input.endsWith(suffix) ? DATE_INPUT.exec(input.slice(0, -suffix.length).trimEnd()) : null;
  // An Era Suffix can itself look like an hour; a full date with time takes precedence.
  const match = bare?.[1] && bare[4] ? bare : withEraRemoved ?? bare;
  if (!match) return { error: 'date_invalid' };

  const [, dayText, monthText, yearText, hourText, minuteText] = match;
  const year = Number(yearText);
  const month = Number(monthText ?? 1);
  const day = Number(dayText ?? 1);
  const hour = Number(hourText ?? 0);
  const minute = Number(minuteText ?? 0);
  if ((hourText && !dayText) || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    return { error: 'date_invalid' };
  }
  if (Math.abs(year) > LIMITS.yearAbsMax) return { error: 'date_out_of_range' };
  if (day > daysInMonth(year, month)) return { error: 'date_invalid' };

  const value = calendarStart(year, month) + (day - 1) * SECONDS_PER_DAY + hour * 3600 + minute * 60;
  const granularity = hourText ? 'minute' : dayText ? 'day' : monthText ? 'month' : 'year';
  return { value: { value, granularity } };
}

/** Validates the numeric form received by the server, including alignment with its granularity. */
export function readWorldDate(input: unknown): DateResult {
  if (typeof input !== 'object' || input === null) return { error: 'date_invalid' };
  const { value, granularity } = input as Partial<WorldDate>;
  if (typeof value !== 'number' || !Number.isInteger(value) || !granularity || !GRANULARITIES.includes(granularity)) {
    return { error: 'date_invalid' };
  }
  if (value < DATE_MIN || value >= DATE_LIMIT) return { error: 'date_out_of_range' };

  return value === truncateDate(value, granularity) ? { value: { value, granularity } } : { error: 'date_invalid' };
}

function presentDateResult(date: DateResult): PresentDateResult {
  if ('error' in date) return { error: date.error === 'date_out_of_range' ? date.error : 'present_date_invalid' };
  if (date.value.granularity === 'minute') return { error: 'present_date_invalid' };
  return date;
}

export function parsePresentDate(text: string, eraSuffix = ''): PresentDateResult {
  return presentDateResult(parseWorldDate(text, eraSuffix));
}

export function readPresentDate(input: unknown): PresentDateResult {
  return presentDateResult(readWorldDate(input));
}

function truncateDate(value: number, granularity: DateGranularity): number {
  switch (granularity) {
    case 'year': return calendarStart(calendarYear(value));
    case 'month': {
      const { year, month } = calendarParts(value);
      return calendarStart(year, month);
    }
    case 'day': return Math.floor(value / SECONDS_PER_DAY) * SECONDS_PER_DAY;
    case 'minute': return Math.floor(value / 60) * 60;
  }
}

/** Compares two World Dates at the coarser of their two granularities. */
export function compareAtCommonGranularity(a: WorldDate, b: WorldDate): number {
  const index = Math.min(GRANULARITIES.indexOf(a.granularity), GRANULARITIES.indexOf(b.granularity));
  const granularity = GRANULARITIES[index]!;
  return truncateDate(a.value, granularity) - truncateDate(b.value, granularity);
}

/** Full years, comparing anniversaries as closely as both dates allow. */
export function completedYearsBetween(from: WorldDate, to: WorldDate): number {
  const start = calendarParts(from.value);
  const end = calendarParts(to.value);
  const years = end.year - start.year;
  if (from.granularity === 'year' || to.granularity === 'year') return years;
  const compareDays = from.granularity !== 'month' && to.granularity !== 'month';
  const beforeAnniversary = end.month < start.month || (end.month === start.month && compareDays && end.day < start.day);
  return years - Number(beforeAnniversary);
}

export function formatWorldDate(date: WorldDate): string {
  const { year, month, day, hour, minute } = calendarParts(date.value);
  const parts: Record<DateGranularity, string> = {
    year: String(year),
    month: `${month}.${year}`,
    day: `${day}.${month}.${year}`,
    minute: `${day}.${month}.${year} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
  return parts[date.granularity];
}

/** Moves a circa date by the number of units prescribed for its granularity. */
export function offsetCalendarDate(date: WorldDate, units: number): number {
  const { year, month } = calendarParts(date.value);
  if (date.granularity === 'year') return calendarStart(year + units);
  if (date.granularity === 'month') {
    const months = month - 1 + units;
    const years = Math.floor(months / 12);
    return calendarStart(year + years, months - years * 12 + 1);
  }
  return date.value + units * SECONDS_PER_DAY;
}
