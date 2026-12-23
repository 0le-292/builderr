import { REVISION_SESSION_MS, type EntryChange } from '../../../shared/changes';

/** Newest first. A Revision may cover more than ten minutes of continuous typing. */
export function writingSessions(rows: EntryChange[]): EntryChange[][] {
  const groups: EntryChange[][] = [];
  let start = 0;
  for (const row of rows) {
    const group = groups.at(-1);
    const time = Date.parse(row.changedAt);
    const since = row.revision ? Date.parse(row.revision.startedAt) : time;
    if (!group || group[0]!.authorId !== row.authorId || start - time >= REVISION_SESSION_MS) {
      groups.push([row]);
      start = since;
    } else {
      group.push(row);
      start = Math.min(start, since);
    }
  }
  return groups;
}
