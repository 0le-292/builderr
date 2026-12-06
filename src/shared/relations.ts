import type { NewRelationInput, RelationEnd } from './api';
import { calendarYear } from './calendar';
import { referenceValue, type TimeBoundary, type TimeSpan } from './time-span';

export function relationSide(end: RelationEnd): 'forward' | 'backward' {
  return end === 'source' ? 'forward' : 'backward';
}

export function relationEndpoints(entryId: string, otherEntryId: string, end: RelationEnd): Pick<NewRelationInput, 'sourceId' | 'targetId'> {
  return end === 'source'
    ? { sourceId: entryId, targetId: otherEntryId }
    : { sourceId: otherEntryId, targetId: entryId };
}

export function datedBoundaryValue(boundary: TimeBoundary | undefined): number | undefined {
  if (boundary?.kind === 'date') return referenceValue(boundary);
}

export function relationHasEnded(span: TimeSpan | null, presentYear: number): boolean {
  const end = span?.end;
  return end?.kind === 'unknown' || (end?.kind === 'date' && calendarYear(referenceValue(end)) < presentYear);
}

export function relationStartsAfterPresent(span: TimeSpan | null, presentYear: number): boolean {
  const start = span?.start;
  return start?.kind === 'date' && calendarYear(referenceValue(start)) > presentYear;
}

export function relationAppliesAtPresent(span: TimeSpan | null, presentYear: number): boolean {
  return !relationStartsAfterPresent(span, presentYear) && !relationHasEnded(span, presentYear);
}

/** Compare only the part that is known to be covered. An unknown boundary adds no extent. */
export function relationSpansOverlap(a: TimeSpan | null, b: TimeSpan | null): boolean {
  if (!a || !b) return true;
  const aEnd = a.end?.kind === 'open' ? Infinity : datedBoundaryValue(a.end);
  const bEnd = b.end?.kind === 'open' ? Infinity : datedBoundaryValue(b.end);
  const aStart = datedBoundaryValue(a.start) ?? aEnd;
  const bStart = datedBoundaryValue(b.start) ?? bEnd;
  return aStart !== undefined && bStart !== undefined && aStart <= (bEnd ?? bStart) && bStart <= (aEnd ?? aStart);
}
