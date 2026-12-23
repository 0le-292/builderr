/**
 * SQL for the id of an Entry's last applied Revision: the one that is its text. Rescued texts ("Not applied") do not count.
 * `entryId` and `before` are SQL expressions; with `before`, the last one older than that Revision.
 */
export function lastAppliedRevision(entryId: string, before?: string): string {
  return `(SELECT max(id) FROM entry_revision WHERE entry_id = ${entryId} AND applied = 1${before ? ` AND id < ${before}` : ''})`;
}
