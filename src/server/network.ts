// The Network (M2.4): an Entry with its direct neighbors, for the graph view. The interface
// asks again for every Entry the author unfolds. Nothing here is stored; Entries in the
// Trash and everything that touches them are left out, like everywhere else.

import type { Certainty, EntryNeighborhood, NetworkLine, NetworkEntry, Parentage } from '../shared/api';
import type { WorldDate } from '../shared/calendar';
import { relationAppliesAtPresent } from '../shared/relations';
import en from '../renderer/src/i18n/en.json';
import { notDiscarded } from './canon-status';
import { optionalTimeSpanFromRow, type TimeSpanRow } from './db/time-span-columns';
import type { WorldDb } from './db/world-db';
import { WorldError } from './world-store';

/**
 * `rootId` is the Entry whose Network is shown; the others are unfolded in it. A Discarded Entry (M12) has a
 * Network of its own, but cannot stay unfolded in another one: it counts as not found, like one in the Trash.
 *
 * The Entry, its neighbors over Relations (and Mentions in both directions when `mentions`),
 * and every Relation and Mention between any two of them.
 */
export function neighborhood(
  db: WorldDb, present: WorldDate, entryId: string, mentions: boolean, rootId = entryId,
): EntryNeighborhood {
  const shown = `(e.id = $rootId OR ${notDiscarded('e')})`;
  const ids = { id: entryId, rootId };
  if (!db.prepare(`SELECT 1 FROM entry e WHERE e.id = $id AND e.trashed_at IS NULL AND ${shown}`).get(ids)) {
    throw new WorldError('entry_not_found');
  }

  // All Entries of this network: the Entry and whoever is linked to it, active ones only.
  const members = `
    WITH linked(id) AS (
      SELECT $id
      UNION SELECT target_id FROM relation WHERE source_id = $id
      UNION SELECT source_id FROM relation WHERE target_id = $id
      ${mentions ? 'UNION SELECT target_id FROM mention WHERE entry_id = $id UNION SELECT entry_id FROM mention WHERE target_id = $id' : ''}
    ), members(id) AS (
      SELECT e.id FROM linked JOIN entry e ON e.id = linked.id WHERE e.trashed_at IS NULL AND ${shown}
    )`;

  const order = new Intl.Collator(en.app.locale);
  const entries = (db.prepare(`${members} SELECT e.id, e.type_id AS typeId, e.name FROM members JOIN entry e ON e.id = members.id`)
    .all(ids) as unknown as NetworkEntry[])
    .sort((a, b) => order.compare(a.name, b.name) || a.id.localeCompare(b.id));

  const relations = db.prepare(
    `${members} SELECT r.* FROM relation r
     WHERE r.source_id IN (SELECT id FROM members) AND r.target_id IN (SELECT id FROM members)
     ORDER BY r.created_at, r.id`,
  ).all(ids) as unknown as Array<TimeSpanRow & {
    id: string; type_id: string; source_id: string; target_id: string; certainty: string; role: string; parentage: string | null;
  }>;
  const lines: NetworkLine[] = relations.map((r) => ({
    kind: 'relation',
    id: r.id,
    typeId: r.type_id,
    sourceId: r.source_id,
    targetId: r.target_id,
    certainty: r.certainty as Certainty,
    role: r.role,
    parentage: r.parentage as Parentage | null,
    appliesAtPresent: relationAppliesAtPresent(optionalTimeSpanFromRow(r), present),
  }));

  if (mentions) {
    const rows = db.prepare(
      `${members} SELECT m.entry_id AS sourceId, m.target_id AS targetId FROM mention m
       WHERE m.entry_id <> m.target_id
         AND m.entry_id IN (SELECT id FROM members) AND m.target_id IN (SELECT id FROM members)
       ORDER BY m.entry_id, m.target_id`,
    ).all(ids) as unknown as Array<{ sourceId: string; targetId: string }>;
    for (const r of rows) lines.push({ kind: 'mention', sourceId: r.sourceId, targetId: r.targetId });
  }

  return { entryId, entries, lines };
}
