import {
  STRUCTURE_MAX_DEPTH,
  type BaseType, type Certainty, type ChoiceOption, type ConnectionEntry, type NetworkEntry,
  type StructureData, type StructureDetailRelation, type StructureDetails, type StructureLine, type StructureView,
} from '../shared/api';
import type { WorldDate } from '../shared/calendar';
import { compareRelationStarts, relationAppliesAtPresent, relationHasEnded } from '../shared/relations';
import en from '../renderer/src/i18n/en.json';
import { notDiscarded } from './canon-status';
import { optionalTimeSpanFromRow, type TimeSpanRow } from './db/time-span-columns';
import type { WorldDb } from './db/world-db';
import { TemplateStore } from './template-store';
import { WorldError } from './world-store';

const names = new Intl.Collator(en.app.locale, { sensitivity: 'base', numeric: true });
const compareEntries = (a: ConnectionEntry, b: ConnectionEntry) => names.compare(a.name, b.name) || a.id.localeCompare(b.id);

export function asStructureView(raw: unknown): StructureView | null {
  if (!raw || typeof raw !== 'object') return null;
  const { above, below, hideUncertain } = raw as Record<string, unknown>;
  const depth = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= STRUCTURE_MAX_DEPTH;
  return depth(above) && depth(below) && typeof hideUncertain === 'boolean' ? { above, below, hideUncertain } : null;
}

export function requireStructureEntry(db: WorldDb, id: string) {
  const entry = db.prepare(`
    SELECT 1 FROM entry e JOIN entry_type t ON t.id = e.type_id
    WHERE e.id = ? AND e.trashed_at IS NULL AND t.base_type IN ('state', 'organization')
  `).get(id);
  if (!entry) throw new WorldError('entry_not_found');
}

export function structure(db: WorldDb, present: WorldDate, entryId: string, view: StructureView): StructureData {
  requireStructureEntry(db, entryId);
  const relations = (db.prepare(`
    SELECT r.*, r.source_id AS sourceId, r.target_id AS targetId, rt.key AS kind
    FROM relation r JOIN relation_type rt ON rt.id = r.type_id
    JOIN entry s ON s.id = r.source_id AND s.trashed_at IS NULL AND (s.id = $center OR ${notDiscarded('s')})
    JOIN entry_type st ON st.id = s.type_id AND st.base_type IN ('state', 'organization')
    JOIN entry t ON t.id = r.target_id AND t.trashed_at IS NULL AND (t.id = $center OR ${notDiscarded('t')})
    JOIN entry_type tt ON tt.id = t.type_id AND tt.base_type IN ('state', 'organization')
    WHERE rt.key IN ('part-of', 'vassal-of') AND ($hideUncertain = 0 OR r.certainty = 'confirmed')
    ORDER BY r.created_at, r.id
  `).all({ center: entryId, hideUncertain: Number(view.hideUncertain) }) as unknown as Array<TimeSpanRow & Omit<StructureLine, 'ended'>>)
    .map((row): StructureLine => ({
      id: row.id, sourceId: row.sourceId, targetId: row.targetId, kind: row.kind, certainty: row.certainty,
      ended: relationHasEnded(optionalTimeSpanFromRow(row), present),
    }));

  const lines = new Map<string, StructureLine>();
  const below = walk(entryId, relations, 'targetId', 'sourceId', view.below, lines);
  const levels = new Map(below);
  for (const [id, steps] of walk(entryId, relations, 'sourceId', 'targetId', view.above, lines)) {
    if (steps) levels.set(id, -steps);
  }

  // Complete each descendant's parent lines without starting another walk.
  const additionalParents = new Map<string, number>();
  for (const line of relations) {
    if (!below.get(line.sourceId)) continue;
    if (!levels.has(line.targetId)) {
      const level = levels.get(line.sourceId)! - 1;
      additionalParents.set(line.targetId, Math.min(additionalParents.get(line.targetId) ?? Infinity, level));
    }
    lines.set(line.id, line);
  }
  for (const [parent, level] of additionalParents) levels.set(parent, level);
  assignLevels(levels, [...lines.values()], entryId);
  // Keep the remaining links between entries already placed on different rows.
  for (const line of relations) {
    const child = levels.get(line.sourceId);
    const parent = levels.get(line.targetId);
    if (child !== undefined && parent !== undefined && parent < child) lines.set(line.id, line);
  }

  const ids = JSON.stringify([...levels.keys()]);
  const rows = db.prepare(`
    SELECT e.id, e.type_id AS typeId, e.name, span.*
    FROM entry e LEFT JOIN entry_time_span span ON span.entry_id = e.id
    WHERE e.id IN (SELECT value FROM json_each(?))
  `).all(ids) as unknown as Array<TimeSpanRow & NetworkEntry>;
  const categories = readCategories(db, ids);
  const leaders = new Map<string, Map<string, NetworkEntry>>();
  for (const row of readDetails(db, ids, true, view.hideUncertain)) {
    if (!relationAppliesAtPresent(optionalTimeSpanFromRow(row), present)) continue;
    const people = leaders.get(row.ownId) ?? new Map<string, NetworkEntry>();
    people.set(row.entryId, entryOf(row));
    leaders.set(row.ownId, people);
  }
  const entries = rows.sort(compareEntries).map((row) => {
    const { id, name, typeId } = row;
    const existence = optionalTimeSpanFromRow(row);
    const people = [...leaders.get(id)?.values() ?? []].sort(compareEntries);
    const [leader] = people;
    return {
      id, name, typeId, existence, level: levels.get(id)!, ended: relationHasEnded(existence, present),
      categories: categories.get(id) ?? [],
      leader: leader ? { id: leader.id, name: leader.name, additional: people.length - 1 } : null,
    };
  });
  return { entryId, view, entries, lines: [...lines.values()] };
}

// Follow each direction separately. Include every traversed Relation even when its Entry
// was already reached by a shorter path. Two parents can share the same child.
function walk(
  root: string, relations: StructureLine[], from: 'sourceId' | 'targetId', to: 'sourceId' | 'targetId',
  depth: number, lines: Map<string, StructureLine>,
) {
  const byEntry = new Map<string, StructureLine[]>();
  for (const relation of relations) {
    const group = byEntry.get(relation[from]) ?? [];
    group.push(relation);
    byEntry.set(relation[from], group);
  }
  const steps = new Map([[root, 0]]);
  for (const [id, level] of steps) {
    if (level >= depth) continue;
    for (const line of byEntry.get(id) ?? []) {
      lines.set(line.id, line);
      if (!steps.has(line[to])) steps.set(line[to], level + 1);
    }
  }
  return steps;
}

// A shortcut to a grandchild must not put it on the same row as its other parent.
// If authors allow cycles, the unresolved Entries keep their reachable levels.
function assignLevels(levels: Map<string, number>, lines: StructureLine[], root: string) {
  const children = new Map<string, string[]>();
  const incoming = new Map<string, number>();
  for (const { sourceId, targetId } of lines) {
    const group = children.get(targetId) ?? [];
    group.push(sourceId);
    children.set(targetId, group);
    incoming.set(sourceId, (incoming.get(sourceId) ?? 0) + 1);
  }
  const queue = [...levels.keys()].filter((id) => !incoming.has(id));
  for (const parent of queue) {
    for (const child of children.get(parent) ?? []) {
      levels.set(child, Math.max(levels.get(child)!, levels.get(parent)! + 1));
      const remaining = incoming.get(child)! - 1;
      incoming.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }
  const center = levels.get(root)!;
  for (const [id, level] of levels) levels.set(id, level - center);
}

function readCategories(db: WorldDb, ids: string) {
  const list = new TemplateStore(db).lists().find(({ builtin }) => builtin === 'organization-category');
  const categories = new Map<string, ChoiceOption[]>();
  if (!list) return categories;
  const options = new Map(list.options.map((option) => [option.id, option]));
  const rows = db.prepare(`
    SELECT v.entry_id AS entryId, v.value
    FROM field f JOIN field_value v ON v.field_id = f.id
    WHERE f.list_id = ? AND v.entry_id IN (SELECT value FROM json_each(?))
    ORDER BY (f.key = 'categories') DESC, (f.type_id IS NOT NULL) DESC, f.position, f.id
  `).all(list.id, ids) as unknown as Array<{ entryId: string; value: string }>;
  for (const { entryId, value } of rows) {
    const chosen = categories.get(entryId) ?? [];
    for (const id of JSON.parse(value) as string[]) {
      const option = options.get(id);
      if (option && !chosen.includes(option)) chosen.push(option);
    }
    categories.set(entryId, chosen);
  }
  return categories;
}

type DetailRow = TimeSpanRow & {
  id: string; ownId: string; entryId: string; name: string; typeId: string; baseType: BaseType;
  kind: 'leads' | 'member-of' | 'works-for' | 'controls' | 'produces';
  role: string; certainty: Certainty; relationName: string | null;
};

function readDetails(db: WorldDb, ids: string, leadersOnly: boolean, hideUncertain: boolean): DetailRow[] {
  return db.prepare(`
    WITH wanted(id) AS (SELECT value FROM json_each($ids)), related AS (
      SELECT r.*, rt.key AS kind, rt.forward_name AS relationName, r.target_id AS ownId, r.source_id AS entryId
      FROM relation r JOIN relation_type rt ON rt.id = r.type_id
      WHERE r.target_id IN wanted AND (rt.key = 'leads' OR ($leadersOnly = 0 AND rt.key IN ('member-of', 'works-for')))
      UNION ALL
      SELECT r.*, rt.key AS kind, rt.forward_name AS relationName, r.source_id AS ownId, r.target_id AS entryId
      FROM relation r JOIN relation_type rt ON rt.id = r.type_id
      WHERE $leadersOnly = 0 AND r.source_id IN wanted AND rt.key IN ('controls', 'produces')
    )
    SELECT related.*, e.name, e.type_id AS typeId, t.base_type AS baseType
    FROM related JOIN entry e ON e.id = related.entryId AND e.trashed_at IS NULL AND ${notDiscarded('e')}
    JOIN entry_type t ON t.id = e.type_id
    WHERE ($hideUncertain = 0 OR related.certainty = 'confirmed')
      AND (kind IN ('controls', 'produces') OR t.base_type = 'character')
  `).all({ ids, leadersOnly: Number(leadersOnly), hideUncertain: Number(hideUncertain) }) as unknown as DetailRow[];
}

function entryOf({ entryId, name, typeId }: DetailRow): NetworkEntry {
  return { id: entryId, name, typeId };
}

export function structureDetails(db: WorldDb, present: WorldDate, entryId: string, hideUncertain: boolean): StructureDetails {
  requireStructureEntry(db, entryId);
  const members = new Map<string, StructureDetails['members'][number]>();
  const territory: StructureDetailRelation[] = [];
  const products: StructureDetailRelation[] = [];
  for (const row of readDetails(db, JSON.stringify([entryId]), false, hideUncertain)) {
    const timeSpan = optionalTimeSpanFromRow(row);
    const relation = {
      id: row.id, entry: entryOf(row), certainty: row.certainty, timeSpan, ended: relationHasEnded(timeSpan, present),
    };
    if (row.kind === 'controls') territory.push(relation);
    else if (row.kind === 'produces') products.push(relation);
    else {
      const key = row.role ? `role:${row.role}` : row.kind;
      const label = row.role || row.relationName || en.relationTypes[row.kind].forward;
      const group = members.get(key) ?? { label, relations: [] };
      group.relations.push(relation);
      members.set(key, group);
    }
  }
  const compare = (a: StructureDetailRelation, b: StructureDetailRelation) =>
    Number(a.ended) - Number(b.ended) || compareEntries(a.entry, b.entry)
    || compareRelationStarts(a.timeSpan, b.timeSpan) || a.id.localeCompare(b.id);
  const sortedMembers = [...members.values()].sort((a, b) => names.compare(a.label, b.label));
  for (const group of sortedMembers) group.relations.sort(compare);
  return { members: sortedMembers, territory: territory.sort(compare), products: products.sort(compare) };
}
