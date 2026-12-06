import { describe, expect, it } from 'vitest';
import { parseWorldDate } from '../src/shared/calendar';
import type { DateBoundary, DatePrecision, TimeSpan } from '../src/shared/time-span';
import { timeSpanMarks } from '../src/renderer/src/timeline/marks';

function date(text: string, precision: Exclude<DatePrecision, 'between'> = 'exact'): DateBoundary {
  const parsed = parseWorldDate(text);
  if ('error' in parsed) throw new Error(`${text}: ${parsed.error}`);
  return { kind: 'date', date: parsed.value, precision };
}

function between(first: string, second: string): DateBoundary {
  const a = date(first);
  const b = date(second);
  return { kind: 'date', precision: 'between', date: a.date, date2: b.date };
}

// 10 pixels per year from 50100: 50150 lies at 500, the Present 50214 at 1140.
const view = { left: 50100, ppy: 10 };
const present = (date('50214').date).value;
const FADE_PX = 32;
const marks = (span: TimeSpan) => timeSpanMarks(span, present, view, { fade: FADE_PX, arrowGap: 4, minBar: 2 });

describe('Timeline marks', () => {
  it('draws a known Time Span as a full bar', () => {
    expect(marks({ start: date('50150'), end: date('50170') })).toEqual([{ kind: 'core', x: 500, width: 200 }]);
  });

  it('hatches uncertain boundaries: circa ±2 units, between from the first to the second date', () => {
    expect(marks({ start: between('50175', '50177'), end: date('50189', 'circa') })).toEqual([
      { kind: 'fuzz', x: 750, width: 20 },
      { kind: 'fuzz', x: 870, width: 40 },
      { kind: 'core', x: 770, width: 100 },
    ]);
  });

  it('lets before and after run out with a fixed width on their open side', () => {
    expect(marks({ start: date('50140', 'before'), end: date('50186', 'after') })).toEqual([
      { kind: 'fuzz', x: 400 - FADE_PX, width: FADE_PX, fade: 'left' },
      { kind: 'fuzz', x: 860, width: FADE_PX, fade: 'right' },
      { kind: 'core', x: 400, width: 460 },
    ]);
  });

  it('draws an open end as a bar with an arrow up to the Present', () => {
    expect(marks({ start: date('50161', 'circa'), end: { kind: 'open' } })).toEqual([
      { kind: 'fuzz', x: 590, width: 40 },
      { kind: 'core', x: 630, width: 1140 - 630 - 4 },
      { kind: 'arrow', x: 1140 },
    ]);
  });

  it('draws an open span that begins after the Present as a short bar with the arrow right behind it (#62)', () => {
    // Starts 50230 (x 1300), the Present is 50214 (x 1140): nothing may point back to the Present.
    const result = marks({ start: date('50230'), end: { kind: 'open' } });
    expect(result).toEqual([
      { kind: 'core', x: 1300, width: FADE_PX },
      { kind: 'arrow', x: 1300 + FADE_PX + 4 },
    ]);
    expect(Math.min(...result.map((m) => m.x))).toBeGreaterThanOrEqual(1300);
    // Uncertain start after the Present: hatching first, then bar and arrow.
    expect(marks({ start: date('50230', 'circa'), end: { kind: 'open' } })).toEqual([
      { kind: 'fuzz', x: 1280, width: 40 },
      { kind: 'core', x: 1320, width: FADE_PX },
      { kind: 'arrow', x: 1320 + FADE_PX + 4 },
    ]);
  });

  it('draws an unknown end as a short bar, hatching and a dashed edge, and an unknown start mirrored', () => {
    // Like the design: it existed for a while, then nobody knows. The lengths are fixed pixels.
    expect(marks({ start: date('50164'), end: { kind: 'unknown' } })).toEqual([
      { kind: 'core', x: 640, width: FADE_PX },
      { kind: 'fuzz', x: 640 + FADE_PX, width: FADE_PX },
      { kind: 'edge', x: 640 + 2 * FADE_PX },
    ]);
    expect(marks({ start: { kind: 'unknown' }, end: date('50170') })).toEqual([
      { kind: 'edge', x: 700 - 2 * FADE_PX },
      { kind: 'fuzz', x: 700 - 2 * FADE_PX, width: FADE_PX },
      { kind: 'core', x: 700 - FADE_PX, width: FADE_PX },
    ]);
    expect(marks({ start: { kind: 'unknown' }, end: { kind: 'unknown' } })).toEqual([]);
  });

  it('draws a single date as a short stroke, with hatching when it is uncertain', () => {
    expect(marks({ start: date('50171') })).toEqual([{ kind: 'tick', x: 710 }]);
    expect(marks({ start: date('50190', 'circa') })).toEqual([{ kind: 'fuzz', x: 880, width: 40 }, { kind: 'tick', x: 900 }]);
    expect(marks({ start: between('50175', '50177') })).toEqual([{ kind: 'fuzz', x: 750, width: 20 }]);
  });

  it('keeps a span within one year visible', () => {
    expect(marks({ start: date('3.50150'), end: date('50150') })).toEqual([{ kind: 'core', x: expect.closeTo(500 + 590 / 365, 6), width: 2 }]);
  });
});
