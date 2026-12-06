// What the Timeline draws for one Time Span (design "Timeline", legend): a full bar for what
// is known, hatching for uncertain parts, a short stroke for a single date, an arrow up to the
// Present for an open end and a dashed edge for an unknown one. An open span that only begins
// after the Present gets a short bar with the arrow right behind it ("runs on", #62). Pixel positions in the track,
// no React (test/timeline-marks.test.ts).

import { dateRange, type DateBoundary, type TimeSpan } from '../../../shared/time-span';
import { xOf, type TimelineView } from './scale';

/** Pixel sizes from the design variables (timeline-fade, timeline-arrow-gap, timeline-bar-min). */
// An unknown boundary draws a bar and hatching of one `fade` each, so it reads like the design.
export interface MarkSizes {
  /** Hatching for before, after and unknown boundaries has this fixed width at every zoom. */
  fade: number;
  /** Room between an open bar and its arrow head at the Present line. */
  arrowGap: number;
  /** A known bar is never shorter than this, so a span within one year stays visible. */
  minBar: number;
}

export type TimelineMark =
  | { kind: 'core'; x: number; width: number }
  /** `fade` runs the hatching out towards that side (before/after on the outside of a span). */
  | { kind: 'fuzz'; x: number; width: number; fade?: 'left' | 'right' }
  | { kind: 'tick'; x: number }
  | { kind: 'edge'; x: number }
  | { kind: 'arrow'; x: number };

type Side = 'start' | 'end';

/** The marks of one dated boundary and where the known bar begins (start) or ends (end). */
function boundaryMarks(boundary: DateBoundary, side: Side, view: TimelineView, fade: number): { marks: TimelineMark[]; inner: number } {
  const at = xOf(view, boundary.date.value);
  switch (boundary.precision) {
    case 'exact':
      return { marks: [], inner: at };
    case 'circa':
    case 'between': {
      const range = dateRange(boundary);
      const from = xOf(view, range.start!);
      const to = xOf(view, range.end!);
      return { marks: [{ kind: 'fuzz', x: from, width: to - from }], inner: side === 'start' ? to : from };
    }
    case 'before': {
      const fuzz: TimelineMark = { kind: 'fuzz', x: at - fade, width: fade, ...(side === 'start' ? { fade: 'left' as const } : {}) };
      return { marks: [fuzz], inner: side === 'start' ? at : at - fade };
    }
    case 'after': {
      const fuzz: TimelineMark = { kind: 'fuzz', x: at, width: fade, ...(side === 'end' ? { fade: 'right' as const } : {}) };
      return { marks: [fuzz], inner: side === 'start' ? at + fade : at };
    }
  }
}

/** A single date of an Event: a stroke at the date, hatching where it is uncertain. */
function pointMarks(boundary: DateBoundary, view: TimelineView, fade: number): TimelineMark[] {
  const at = xOf(view, boundary.date.value);
  const tick: TimelineMark = { kind: 'tick', x: at };
  switch (boundary.precision) {
    case 'exact': return [tick];
    case 'between': return boundaryMarks(boundary, 'start', view, fade).marks;
    case 'circa': return [...boundaryMarks(boundary, 'start', view, fade).marks, tick];
    case 'before': return [{ kind: 'fuzz', x: at - fade, width: fade, fade: 'left' }, tick];
    case 'after': return [{ kind: 'fuzz', x: at, width: fade, fade: 'right' }, tick];
  }
}

/** Everything to draw for a Time Span. `present` is the World Date of the Present line. */
export function timeSpanMarks(span: TimeSpan, present: number, view: TimelineView, sizes: MarkSizes): TimelineMark[] {
  const { fade, arrowGap, minBar } = sizes;
  const { start, end } = span;
  if (!end) return start.kind === 'date' ? pointMarks(start, view, fade) : [];

  const marks: TimelineMark[] = [];
  const presentX = xOf(view, present);
  let coreStart: number | null = null;
  let coreEnd: number | null = null;
  if (start.kind === 'date') {
    const side = boundaryMarks(start, 'start', view, fade);
    marks.push(...side.marks);
    coreStart = side.inner;
  }
  if (end.kind === 'date') {
    const side = boundaryMarks(end, 'end', view, fade);
    marks.push(...side.marks);
    coreEnd = side.inner;
  } else if (end.kind === 'open') {
    coreEnd = presentX - arrowGap;
  }
  const arrow: TimelineMark[] = end.kind === 'open' ? [{ kind: 'arrow', x: presentX }] : [];

  if (coreStart === null) {
    // Unknown start: a short bar before what is known, hatching and a dashed edge (fixed pixels).
    if (coreEnd === null) return [];
    return [
      { kind: 'edge', x: coreEnd - 2 * fade },
      { kind: 'fuzz', x: coreEnd - 2 * fade, width: fade },
      { kind: 'core', x: coreEnd - fade, width: fade },
      ...marks,
      ...arrow,
    ];
  }
  if (coreEnd === null) {
    // Unknown end: it existed for a while and is over, nobody knows when (design: bar, hatching, dashed edge).
    return [
      ...marks,
      { kind: 'core', x: coreStart, width: fade },
      { kind: 'fuzz', x: coreStart + fade, width: fade },
      { kind: 'edge', x: coreStart + 2 * fade },
    ];
  }
  if (end.kind === 'open' && coreStart >= coreEnd) {
    // Begins at or after the Present and lasts: no arrow back to the Present line, it runs on to the right.
    return [...marks, { kind: 'core', x: coreStart, width: fade }, { kind: 'arrow', x: coreStart + fade + arrowGap }];
  }
  return [...marks, { kind: 'core', x: coreStart, width: Math.max(minBar, coreEnd - coreStart) }, ...arrow];
}
