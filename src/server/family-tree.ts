import { FAMILY_TREE_MAX_DEPTH, type Certainty, type FamilyTree, type FamilyTreeEntry, type FamilyTreePair, type FamilyTreeParent, type FamilyTreeSibling, type FamilyTreeView, type Parentage } from '../shared/api';
import type { WorldDate } from '../shared/calendar';
import { relationHasEnded } from '../shared/relations';
import en from '../renderer/src/i18n/en.json';
import { notDiscarded } from './canon-status';
import { optionalTimeSpanFromRow, type TimeSpanRow } from './db/time-span-columns';
import type { WorldDb } from './db/world-db';
import { WorldError } from './world-store';

type FamilyRelation = FamilyTreePair | FamilyTreeParent | FamilyTreeSibling;
type RelationRow = TimeSpanRow & {
  id: string;
  sourceId: string;
  targetId: string;
  kind: FamilyRelation['kind'];
  certainty: Certainty;
  parentage: Parentage | null;
};

export function asFamilyTreeView(raw: unknown): FamilyTreeView | null {
  if (!raw || typeof raw !== 'object') return null;
  const { ancestors, descendants, hideUncertain } = raw as Record<string, unknown>;
  const depth = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= FAMILY_TREE_MAX_DEPTH;
  return depth(ancestors) && depth(descendants) && typeof hideUncertain === 'boolean'
    ? { ancestors, descendants, hideUncertain }
    : null;
}

/** Discarded Characters stay out (M12), except `center`, the Character whose Family Tree this is. */
function readFamilyRelations(db: WorldDb, present: WorldDate, center: string): FamilyRelation[] {
  const rows = db.prepare(`
    SELECT r.*, r.source_id AS sourceId, r.target_id AS targetId, rt.key AS kind
    FROM relation r
    JOIN relation_type rt ON rt.id = r.type_id
    JOIN entry s ON s.id = r.source_id AND s.trashed_at IS NULL AND (s.id = $center OR ${notDiscarded('s')})
    JOIN entry_type st ON st.id = s.type_id AND st.base_type = 'character'
    JOIN entry t ON t.id = r.target_id AND t.trashed_at IS NULL AND (t.id = $center OR ${notDiscarded('t')})
    JOIN entry_type tt ON tt.id = t.type_id AND tt.base_type = 'character'
    WHERE rt.key IN ('parent-of', 'married-to', 'partner-of', 'sibling-of')
    ORDER BY r.created_at, r.id
  `).all({ center }) as unknown as RelationRow[];
  return rows.map(({ id, sourceId, targetId, kind, certainty, parentage, ...span }) => {
    const line = { id, sourceId, targetId, certainty };
    if (kind === 'parent-of') return { ...line, kind, parentage, otherParentUnknown: false };
    if (kind === 'sibling-of') return { ...line, kind };
    const timeSpan = optionalTimeSpanFromRow(span);
    return { ...line, kind, timeSpan, ended: relationHasEnded(timeSpan, present) };
  });
}

// Index in both directions. Sets keep repeated historical Relations from counting as extra people.
function link(map: Map<string, Set<string>>, from: string, to: string) {
  const others = map.get(from);
  if (others) others.add(to);
  else map.set(from, new Set([to]));
}

function walk(root: string, links: Map<string, Set<string>>, depth = Infinity): Map<string, number> {
  const steps = new Map([[root, 0]]);
  const queue = [root];
  for (const id of queue) {
    const n = steps.get(id)! + 1;
    if (n > depth) continue;
    for (const next of links.get(id) ?? []) {
      if (steps.has(next)) continue;
      steps.set(next, n);
      queue.push(next);
    }
  }
  return steps;
}

export function familyTree(db: WorldDb, present: WorldDate, entryId: string, view: FamilyTreeView): FamilyTree {
  const rows = db.prepare(`
    SELECT e.id, e.type_id AS typeId, e.name, span.*
    FROM entry e JOIN entry_type t ON t.id = e.type_id
    LEFT JOIN entry_time_span span ON span.entry_id = e.id
    WHERE e.trashed_at IS NULL AND t.base_type = 'character' AND (e.id = ? OR ${notDiscarded('e')})
  `).all(entryId) as unknown as Array<TimeSpanRow & { id: string; typeId: string; name: string }>;
  if (!rows.some((entry) => entry.id === entryId)) throw new WorldError('entry_not_found');

  const relations = readFamilyRelations(db, present, entryId);
  const parents = new Map<string, Set<string>>();
  const children = new Map<string, Set<string>>();
  const partners = new Map<string, Set<string>>();
  const siblings = new Map<string, Set<string>>();
  for (const { kind, sourceId, targetId } of relations) {
    if (kind === 'parent-of') {
      link(parents, targetId, sourceId);
      link(children, sourceId, targetId);
    } else {
      const links = kind === 'sibling-of' ? siblings : partners;
      link(links, sourceId, targetId);
      link(links, targetId, sourceId);
    }
  }

  const selected = walk(entryId, children, view.descendants);
  const childrenInView = new Set(selected.keys());
  childrenInView.delete(entryId);
  const ancestors = walk(entryId, parents, view.ancestors);
  for (const [id, steps] of ancestors) selected.set(id, -steps);
  for (const [id, steps] of ancestors) {
    if (steps === 0) continue;
    for (const child of children.get(id) ?? []) {
      childrenInView.add(child);
      if (!selected.has(child)) selected.set(child, 1 - steps);
    }
  }

  const addNeighbors = (ids: Iterable<string>, links: Map<string, Set<string>>) => {
    for (const id of ids) {
      for (const next of links.get(id) ?? []) if (!selected.has(next)) selected.set(next, selected.get(id)!);
    }
  };
  const family = [...selected.keys()];
  addNeighbors(family, partners);
  const withPartners = new Set(selected.keys());
  addNeighbors(withPartners, siblings);
  // An explicit sibling belongs to the family, but their partner's family is not traversed.
  addNeighbors([...selected.keys()].filter((id) => !withPartners.has(id)), partners);

  const visible = relations.filter((r) => !view.hideUncertain || r.certainty === 'confirmed');
  const knownParents = new Map<string, Set<string>>();
  for (const { kind, sourceId, targetId } of visible) {
    if (kind === 'parent-of') link(knownParents, targetId, sourceId);
  }
  // Add parents after the family walks so they do not bring in another branch.
  const additionalParents = new Map<string, number>();
  for (const child of childrenInView) {
    const generation = selected.get(child)! - 1;
    for (const parent of knownParents.get(child) ?? []) {
      if (!selected.has(parent)) additionalParents.set(parent, Math.min(additionalParents.get(parent) ?? Infinity, generation));
    }
  }
  for (const [parent, generation] of additionalParents) selected.set(parent, generation);

  const links = new Map<string, Set<string>>();
  for (const { sourceId, targetId } of visible) {
    if (!selected.has(sourceId) || !selected.has(targetId)) continue;
    link(links, sourceId, targetId);
    link(links, targetId, sourceId);
  }
  const connected = walk(entryId, links);
  const pairs: FamilyTreePair[] = [];
  const lines: FamilyTree['lines'] = [];
  for (const relation of visible) {
    const { sourceId, targetId } = relation;
    if (!connected.has(sourceId) || !connected.has(targetId)) continue;
    switch (relation.kind) {
      case 'parent-of':
        lines.push({ ...relation, otherParentUnknown: knownParents.get(targetId)?.size === 1 });
        break;
      case 'sibling-of':
        if (![...knownParents.get(sourceId) ?? []].some((id) => connected.has(id) && knownParents.get(targetId)?.has(id))) {
          lines.push(relation);
        }
        break;
      default:
        pairs.push(relation);
    }
  }

  const order = new Intl.Collator(en.app.locale, { sensitivity: 'base', numeric: true });
  const entries = rows.filter((row) => connected.has(row.id))
    .sort((a, b) => order.compare(a.name, b.name) || a.id.localeCompare(b.id))
    .map(({ id, typeId, name, ...span }): FamilyTreeEntry => ({ id, typeId, name, lifespan: optionalTimeSpanFromRow(span), generation: selected.get(id)! }));
  assignGenerations(entries, lines, pairs, entryId);
  const hasFamilyRelations = relations.some((r) => r.sourceId === entryId || r.targetId === entryId);
  return { entryId, view, entries, pairs, lines, hasFamilyRelations };
}

// Partners and siblings share a row unless that would put a parent on or below a child's row.
// Work on groups so cousin marriages can merge two branches without duplicating a person.
function assignGenerations(entries: FamilyTreeEntry[], lines: FamilyTree['lines'], pairs: FamilyTreePair[], root: string) {
  const groups = new Map(entries.map(({ id }) => [id, id]));
  const members = new Map(entries.map(({ id }) => [id, [id]]));
  const below = new Map<string, Set<string>>();
  for (const line of lines) if (line.kind === 'parent-of') link(below, line.sourceId, line.targetId);

  for (const { sourceId, targetId } of [...pairs, ...lines.filter((line) => line.kind === 'sibling-of')]) {
    const a = groups.get(sourceId)!;
    const b = groups.get(targetId)!;
    if (a === b || walk(a, below).has(b) || walk(b, below).has(a)) continue;
    for (const id of members.get(b)!) {
      groups.set(id, a);
      members.get(a)!.push(id);
    }
    members.delete(b);
    for (const child of below.get(b) ?? []) link(below, a, child);
    below.delete(b);
    for (const [parent, children] of below) if (children.delete(b)) link(below, parent, a);
  }

  const generation = new Map<string, number>();
  for (const entry of entries) {
    const group = groups.get(entry.id)!;
    generation.set(group, Math.min(generation.get(group) ?? Infinity, entry.generation));
  }
  const incoming = new Map([...generation.keys()].map((group) => [group, 0]));
  for (const children of below.values()) for (const child of children) incoming.set(child, incoming.get(child)! + 1);
  const queue = [...incoming].filter(([, count]) => count === 0).map(([group]) => group);
  for (const parent of queue) {
    for (const child of below.get(parent) ?? []) {
      generation.set(child, Math.max(generation.get(child)!, generation.get(parent)! + 1));
      const count = incoming.get(child)! - 1;
      incoming.set(child, count);
      if (count === 0) queue.push(child);
    }
  }
  const center = generation.get(groups.get(root)!)!;
  for (const entry of entries) entry.generation = generation.get(groups.get(entry.id)!)! - center;
}
