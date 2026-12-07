import type { NewRelationInput, RelationEnd, RelationInfo } from './api';
import { compareAtCommonGranularity, type WorldDate } from './calendar';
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

export function relationHasEnded(span: TimeSpan | null, present: WorldDate): boolean {
  const end = span?.end;
  return end?.kind === 'unknown' || (end?.kind === 'date' && compareAtCommonGranularity(end.date, present) < 0);
}

export function relationStartsAfterPresent(span: TimeSpan | null, present: WorldDate): boolean {
  const start = span?.start;
  return start?.kind === 'date' && compareAtCommonGranularity(start.date, present) > 0;
}

export function relationAppliesAtPresent(span: TimeSpan | null, present: WorldDate): boolean {
  return !relationStartsAfterPresent(span, present) && !relationHasEnded(span, present);
}

export function compareRelationStarts(a: TimeSpan | null, b: TimeSpan | null): number {
  const first = datedBoundaryValue(a?.start) ?? -Infinity;
  const second = datedBoundaryValue(b?.start) ?? -Infinity;
  return first === second ? 0 : first - second;
}

/** Orders Relations that apply at the Present, with the current single target first. */
export function compareCurrentSingleTarget(
  a: Pick<RelationInfo, 'id' | 'timeSpan'>,
  b: Pick<RelationInfo, 'id' | 'timeSpan'>,
): number {
  const byLatestStart = compareRelationStarts(b.timeSpan, a.timeSpan);
  if (byLatestStart) return byLatestStart;

  // Both spans can start at the handover when the old span also ends there.
  const aEnd = datedBoundaryValue(a.timeSpan?.end) ?? Infinity;
  const bEnd = datedBoundaryValue(b.timeSpan?.end) ?? Infinity;
  return aEnd === bEnd ? a.id.localeCompare(b.id) : bEnd - aEnd;
}

/** An unknown start reaches back without limit when there is a known or open end. */
export function relationSpansOverlap(a: TimeSpan | null, b: TimeSpan | null): boolean {
  const hasExtent = (span: TimeSpan | null) => !span || span.start.kind === 'date'
    || span.end?.kind === 'date' || span.end?.kind === 'open';
  if (!hasExtent(a) || !hasExtent(b)) return false;
  if (!a || !b) return true;
  const aKnownStart = datedBoundaryValue(a.start);
  const bKnownStart = datedBoundaryValue(b.start);
  const aEnd = a.end?.kind === 'open' ? Infinity : datedBoundaryValue(a.end);
  const bEnd = b.end?.kind === 'open' ? Infinity : datedBoundaryValue(b.end);
  const aStart = aKnownStart ?? -Infinity;
  const bStart = bKnownStart ?? -Infinity;
  // Only actual boundaries can mark a handover. Equal start and end on both spans is a shared point.
  const samePoint = aKnownStart !== undefined && aKnownStart === aEnd && aKnownStart === bKnownStart && bKnownStart === bEnd;
  if (samePoint) return true;
  if ((aEnd !== undefined && aEnd === bKnownStart) || (bEnd !== undefined && bEnd === aKnownStart)) return false;
  return aStart <= (bEnd ?? bStart) && bStart <= (aEnd ?? aStart);
}
