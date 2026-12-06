import { describe, expect, it } from 'vitest';
import { formatTimeBoundary } from '../src/renderer/src/i18n/time-span';
import { formatWorldDate, parsePresentDate, parseWorldDate } from '../src/shared/calendar';
import { ageOf, dateRange, referenceValue, type DateBoundary, type TimeSpan } from '../src/shared/time-span';

function worldDate(input: string) {
  const result = parseWorldDate(input);
  if ('error' in result) throw new Error(`${input}: ${result.error}`);
  return result.value;
}

function exact(input: string): DateBoundary {
  return { kind: 'date', date: worldDate(input), precision: 'exact' };
}

function between(first: string, last: string): DateBoundary {
  return { kind: 'date', date: worldDate(first), precision: 'between', date2: worldDate(last) };
}

describe('World Dates', () => {
  it.each([
    ['50214', 'year', 1584600796800],
    ['3.50214', 'month', 1584605894400],
    ['12.3.50214', 'day', 1584606844800],
    ['12.3.50214 14:30', 'minute', 1584606897000],
    ['-3000000', 'year', -94670856000000],
    ['-50', 'year', -1577836800],
    ['31.12.-1 23:59', 'minute', -60],
    ['0', 'year', 0],
    ['-250000000', 'year', -7889238000000000],
    ['31.12.250000000 23:59', 'minute', 7889238031622340],
  ] as const)('round trips %s through its numeric value', (text, granularity, value) => {
    const date = { value, granularity };
    expect(parseWorldDate(`  ${text}  `)).toEqual({ value: date });
    expect(parseWorldDate(`${text} GZ`, 'GZ')).toEqual({ value: date });
    expect(formatWorldDate(date)).toBe(text);
    const boundary = { kind: 'date', date, precision: 'exact' } as const;
    expect(formatTimeBoundary(boundary, 'GZ')).toBe(`${text} GZ`);
  });

  it.each([50000, 0, -400, 50204])('applies Gregorian leap years to %d', (year) => {
    const leap = worldDate(`29.2.${year}`);
    expect(leap.value - worldDate(`28.2.${year}`).value).toBe(86400);
    expect(worldDate(`1.3.${year}`).value - leap.value).toBe(86400);
    expect(formatWorldDate(leap)).toBe(`29.2.${year}`);
  });

  it.each([
    '', 'Year 2', '50214 GZ', '29.2.50100', '29.2.-100', '31.2.50214', '31.4.50214', '13.50214',
    '0.1.50214', '4.0.50214', '12.3.50214 24:00', '12.3.50214 12:60', '50214 14:30', '3.50214 14:30', '12.3.50214 14:3',
    '250,000,000', '-1.000.000', '2 000', '1.000', '050214', '-0', '-050', '3.050214',
  ])('rejects invalid input %s', (text) => {
    expect(parseWorldDate(text)).toEqual({ error: 'date_invalid' });
  });

  it.each(['250000001', '1.1.-250000001', '999999999999999999999999'])('reports %s outside the Calendar range', (text) => {
    expect(parseWorldDate(text)).toEqual({ error: 'date_out_of_range' });
  });

  it('normalizes leading zeroes on day and month and preserves minutes', () => {
    expect(formatWorldDate(worldDate('02.03.-9 01:04'))).toBe('2.3.-9 01:04');
  });
});

describe('date ranges and references', () => {
  it.each([
    ['50161', '50159', '50163'],
    ['1.0', '11.-1', '3.0'],
    ['12.-1', '10.-1', '2.0'],
    ['28.2.0', '26.2.0', '1.3.0'],
    ['31.12.-1 14:30', '29.12.-1 14:30', '2.1.0 14:30'],
  ])('expands circa %s by two Calendar units', (input, min, max) => {
    const boundary = { ...exact(input), precision: 'circa' } as const;
    expect(dateRange(boundary)).toEqual({ start: worldDate(min).value, end: worldDate(max).value });
    expect(referenceValue(boundary)).toBe(worldDate(input).value);
  });

  it('uses the first date for comparisons, including on an open side of a range', () => {
    const date = worldDate('50175');
    const date2 = worldDate('3.50177');
    const before: DateBoundary = { kind: 'date', date, precision: 'before' };
    const after: DateBoundary = { kind: 'date', date, precision: 'after' };
    const between: DateBoundary = { kind: 'date', date, precision: 'between', date2 };
    expect(dateRange(exact('50175'))).toEqual({ start: date.value, end: date.value });
    expect(dateRange(before)).toEqual({ start: null, end: date.value });
    expect(dateRange(after)).toEqual({ start: date.value, end: null });
    expect(dateRange(between)).toEqual({ start: date.value, end: date2.value });
    for (const boundary of [exact('50175'), before, after, between]) expect(referenceValue(boundary)).toBe(date.value);
  });
});

describe('Present dates', () => {
  it.each(['50214', '3.50214', '12.3.50214', '29.2.0', '2.-3000000'])('reads %s with the same Calendar and Era Suffix as Entry dates', (text) => {
    expect(parsePresentDate(text)).toEqual({ value: worldDate(text) });
    expect(parsePresentDate(`  ${text} GZ  `, 'GZ')).toEqual({ value: worldDate(text) });
  });

  it.each(['', '50.214', '13.50214', '31.2.50214', '12.3.50214 14:30', '12.3.50214 00:00'])('rejects %s', (text) => {
    expect(parsePresentDate(text)).toEqual({ error: 'present_date_invalid' });
  });

  it('reports the Calendar range separately', () => {
    expect(parsePresentDate('3.250000001')).toEqual({ error: 'date_out_of_range' });
  });
});

describe('Character age', () => {
  it('subtracts years when either date is given only as a year', () => {
    expect(ageOf({ start: exact('31.12.50161'), end: { kind: 'open' } }, worldDate('50214')))
      .toEqual({ years: 53, approximate: false, deceased: false });
    expect(ageOf({ start: exact('50161'), end: { kind: 'open' } }, worldDate('3.50214')))
      .toEqual({ years: 53, approximate: false, deceased: false });
    expect(ageOf({ start: exact('31.12.-1'), end: exact('0') }, worldDate('1')))
      .toEqual({ years: 1, approximate: false, deceased: true });
  });

  it.each([
    ['9.50161', '3.50214', 52],
    ['9.50161', '9.50214', 53],
    ['12.9.50161', '9.50214', 53],
    ['12.9.50161 14:30', '11.9.50214', 52],
    ['12.9.50161 14:30', '12.9.50214', 53],
    ['31.12.-1', '1.1.0', 0],
  ] as const)('counts completed years from %s to %s', (birth, present, years) => {
    expect(ageOf({ start: exact(birth), end: { kind: 'open' } }, worldDate(present)))
      .toEqual({ years, approximate: false, deceased: false });
  });

  it('marks a known age approximate when either boundary is uncertain', () => {
    expect(ageOf({ start: { ...exact('50161'), precision: 'circa' }, end: { kind: 'open' } }, worldDate('50214')))
      .toEqual({ years: 53, approximate: true, deceased: false });
    expect(ageOf({ start: exact('50161'), end: { ...exact('50233'), precision: 'before' } }, worldDate('50240')))
      .toEqual({ years: 72, approximate: true, deceased: true });
  });

  it('shows the age at death only once the date of death is reached', () => {
    const span: TimeSpan = { start: exact('15.9.50161'), end: { ...exact('12.3.50233'), precision: 'circa' } };
    // Still alive at the Present: only the birth decides "c.".
    expect(ageOf(span, worldDate('11.3.50233'))).toEqual({ years: 71, approximate: false, deceased: false });
    expect(ageOf(span, worldDate('12.3.50233'))).toEqual({ years: 71, approximate: true, deceased: true });
    expect(ageOf(span, worldDate('50300'))).toEqual({ years: 71, approximate: true, deceased: true });
    expect(ageOf(span, worldDate('50233'))).toEqual({ years: 71, approximate: true, deceased: true });
  });

  it('shows an approximate age only if both birth dates give the same age', () => {
    const end = { kind: 'open' } as const;
    const present = worldDate('6.50214');
    expect(ageOf({ start: between('2.50161', '11.50161'), end }, present)).toBeNull();
    expect(ageOf({ start: between('2.50161', '4.50161'), end }, present))
      .toEqual({ years: 53, approximate: true, deceased: false });
  });

  it('uses the first death date to decide if deceased and both dates for age at death', () => {
    const span = { start: exact('4.50161'), end: between('3.50214', '6.50214') };
    expect(ageOf(span, worldDate('2.50214'))).toEqual({ years: 52, approximate: false, deceased: false });
    expect(ageOf(span, worldDate('3.50214'))).toBeNull();
    expect(ageOf({ start: exact('50161'), end: between('50233', '50234') }, worldDate('50240'))).toBeNull();
  });

  it('requires all four birth and death date combinations to give the same age', () => {
    const start = between('2.50161', '4.50161');
    const present = worldDate('7.50214');
    expect(ageOf({ start, end: between('3.50214', '5.50214') }, present)).toBeNull();
    expect(ageOf({ start, end: between('6.50214', '8.50214') }, present))
      .toEqual({ years: 53, approximate: true, deceased: true });
  });

  it.each<TimeSpan>([
    { start: { kind: 'unknown' }, end: { kind: 'open' } },
    { start: exact('50300'), end: { kind: 'open' } },
    { start: exact('13.3.50214'), end: { kind: 'open' } },
  ])('hides age for %j', (span) => {
    expect(ageOf(span, worldDate('12.3.50214'))).toBeNull();
  });

  it('shows no age with an unknown death even when the birth date is exact', () => {
    expect(ageOf({ start: exact('50161'), end: { kind: 'unknown' } }, worldDate('50214'))).toBeNull();
  });
});
