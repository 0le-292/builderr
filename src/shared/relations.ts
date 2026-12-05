import type { NewRelationInput, RelationEnd } from './api';

export function relationSide(end: RelationEnd): 'forward' | 'backward' {
  return end === 'source' ? 'forward' : 'backward';
}

export function relationEndpoints(entryId: string, otherEntryId: string, end: RelationEnd): Pick<NewRelationInput, 'sourceId' | 'targetId'> {
  return end === 'source'
    ? { sourceId: entryId, targetId: otherEntryId }
    : { sourceId: otherEntryId, targetId: entryId };
}
