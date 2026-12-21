import type { BaseType, Certainty, PlaceOverviewData, PlaceOverviewRelation, PlaceTreeEntry } from '../shared/api';
import type { WorldDate } from '../shared/calendar';
import { compareCurrentSingleTarget, compareRelationStarts, relationAppliesAtPresent, relationHasEnded } from '../shared/relations';
import type { TimeSpan } from '../shared/time-span';
import en from '../renderer/src/i18n/en.json';
import { notDiscarded } from './canon-status';
import { optionalTimeSpanFromRow, type TimeSpanRow } from './db/time-span-columns';
import type { WorldDb } from './db/world-db';
import { TemplateStore } from './template-store';
import { WorldError } from './world-store';

const names = new Intl.Collator(en.app.locale, { sensitivity: 'base', numeric: true });

type PlaceRelationRow = TimeSpanRow & { id: string; sourceId: string; targetId: string };

interface PlaceTreeOptions {
  /** The Place a page is about: shown even when Discarded. */
  keep?: string;
  /** For the sidebar, which hides or dims Discarded Places itself. */
  includeDiscarded?: boolean;
}

/**
 * Every Place with its current parent. Discarded Places stay out (M12); Places inside one move up to the
 * next Place that is shown, or to the top.
 */
export function placeTree(db: WorldDb, present: WorldDate, { keep, includeDiscarded = false }: PlaceTreeOptions = {}): PlaceTreeEntry[] {
  const rows = db.prepare(`
    SELECT e.id, e.name, (? OR e.id = ? OR ${notDiscarded('e')}) AS shown
    FROM entry e JOIN entry_type t ON t.id = e.type_id
    WHERE e.trashed_at IS NULL AND t.base_type = 'place'
  `).all(Number(includeDiscarded), keep ?? null) as unknown as Array<{ id: string; name: string; shown: number }>;
  const shownIds = new Set(rows.filter((row) => row.shown).map((row) => row.id));
  const places: PlaceTreeEntry[] = rows.map(({ id, name }) => ({ id, name, parentId: null }));
  places.sort((a, b) => names.compare(a.name, b.name) || a.id.localeCompare(b.id));
  const byId = new Map(places.map((place) => [place.id, place]));
  const locations = db.prepare(`
    SELECT r.*, r.source_id AS sourceId, r.target_id AS targetId
    FROM relation r
    JOIN relation_type rt ON rt.id = r.type_id
    JOIN entry t ON t.id = r.target_id
    JOIN entry_type tt ON tt.id = t.type_id AND tt.base_type = 'place'
    WHERE rt.key = 'located-in'
  `).all() as unknown as PlaceRelationRow[];

  const currentLocations = new Map<string, { id: string; timeSpan: TimeSpan | null }>();
  for (const row of locations) {
    const place = byId.get(row.sourceId);
    if (!place) continue;
    const timeSpan = optionalTimeSpanFromRow(row);
    if (!relationAppliesAtPresent(timeSpan, present)) continue;
    const candidate = { id: row.id, timeSpan };
    const previous = currentLocations.get(place.id);
    if (previous && compareCurrentSingleTarget(candidate, previous) >= 0) continue;
    currentLocations.set(place.id, candidate);
    place.parentId = byId.has(row.targetId) ? row.targetId : null;
  }

  // Authors can relax relation rules. Break any resulting cycle so every Place is reachable.
  const visited = new Set<string>();
  for (const place of places) {
    const path = new Set<string>();
    let current: PlaceTreeEntry | undefined = place;
    while (current && !visited.has(current.id)) {
      if (path.has(current.id)) {
        current.parentId = null;
        break;
      }
      path.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    for (const id of path) visited.add(id);
  }

  const parents = new Map(places.map((place) => [place.id, place.parentId]));
  const shown = places.filter((place) => shownIds.has(place.id));
  for (const place of shown) {
    while (place.parentId && !shownIds.has(place.parentId)) place.parentId = parents.get(place.parentId) ?? null;
  }
  return shown;
}

export function atlasPlaceTree(db: WorldDb, present: WorldDate) {
  const places = placeTree(db, present);
  const { values, kinds } = placeKinds(db);
  for (const place of places) {
    const id = values.get(place.id);
    if (id) place.kind = kinds.get(id);
  }
  return places;
}

export function placeOverview(db: WorldDb, present: WorldDate, entryId: string): PlaceOverviewData {
  const places = placeTree(db, present, { keep: entryId });
  const byId = new Map(places.map((place) => [place.id, place]));
  const root = byId.get(entryId);
  if (!root) throw new WorldError('entry_not_found');

  const children = new Map<string, PlaceTreeEntry[]>();
  for (const place of places) {
    if (!place.parentId) continue;
    const siblings = children.get(place.parentId) ?? [];
    siblings.push(place);
    children.set(place.parentId, siblings);
  }
  const descendants = new Set([entryId]);
  for (const id of descendants) {
    for (const child of children.get(id) ?? []) descendants.add(child.id);
  }

  const ancestors = new Set([entryId]);
  for (let parentId = root.parentId; parentId; parentId = byId.get(parentId)!.parentId) ancestors.add(parentId);

  const inside = insideGroups(db, places.filter((place) => place.id !== entryId && descendants.has(place.id)), byId);
  const lifeForms: PlaceOverviewRelation[] = [];
  const controls = new Map<string, PlaceOverviewRelation[]>();
  const rows = db.prepare(`
    SELECT r.*, r.source_id AS sourceId, r.target_id AS targetId,
           s.name, st.base_type AS baseType, rt.key AS kind
    FROM relation r
    JOIN relation_type rt ON rt.id = r.type_id
    JOIN entry s ON s.id = r.source_id AND s.trashed_at IS NULL AND ${notDiscarded('s')}
    JOIN entry_type st ON st.id = s.type_id
    WHERE (rt.key = 'comes-from' AND st.base_type = 'life-form')
       OR (rt.key = 'controls' AND st.base_type IN ('organization', 'state'))
  `).all() as unknown as Array<PlaceRelationRow & {
    name: string;
    baseType: BaseType;
    kind: 'comes-from' | 'controls';
    certainty: Certainty;
  }>;

  for (const row of rows) {
    if (!(row.kind === 'comes-from' ? descendants : ancestors).has(row.targetId)) continue;
    const place = byId.get(row.targetId)!;
    const timeSpan = optionalTimeSpanFromRow(row);
    const relation: PlaceOverviewRelation = {
      id: row.id,
      entry: { id: row.sourceId, name: row.name },
      baseType: row.baseType,
      place: { id: place.id, name: place.name },
      certainty: row.certainty,
      timeSpan,
      ended: relationHasEnded(timeSpan, present),
    };
    if (row.kind === 'comes-from') lifeForms.push(relation);
    else {
      const group = controls.get(place.id) ?? [];
      group.push(relation);
      controls.set(place.id, group);
    }
  }

  const byNameAndTime = (a: PlaceOverviewRelation, b: PlaceOverviewRelation) =>
    Number(a.ended) - Number(b.ended) || names.compare(a.entry.name, b.entry.name)
    || compareRelationStarts(a.timeSpan, b.timeSpan)
    || a.id.localeCompare(b.id);
  lifeForms.sort((a, b) => Number(a.place.id !== entryId) - Number(b.place.id !== entryId) || byNameAndTime(a, b));
  const controlledBy = [...ancestors].flatMap((id) => controls.get(id)?.sort(byNameAndTime) ?? []);
  return { inside, lifeForms, controlledBy };
}

function placeKinds(db: WorldDb) {
  const list = new TemplateStore(db).lists().find((list) => list.builtin === 'place-kind');
  const kinds = new Map((list?.options ?? []).map((kind) => [kind.id, kind]));
  const values = new Map<string, string>();
  if (list) {
    const rows = db.prepare(`
      SELECT v.entry_id AS entryId, v.value
      FROM field f JOIN field_value v ON v.field_id = f.id
      WHERE f.list_id = ?
      ORDER BY (f.key = 'place-kind') DESC, (f.type_id IS NOT NULL) DESC, f.position, f.id
    `).all(list.id) as unknown as Array<{ entryId: string; value: string }>;
    for (const { entryId, value } of rows) {
      if (values.has(entryId)) continue;
      const chosen: string[] = JSON.parse(value);
      const kindId = chosen.find((id) => kinds.has(id));
      if (kindId) values.set(entryId, kindId);
    }
  }

  return { kinds, values };
}

function insideGroups(db: WorldDb, places: PlaceTreeEntry[], byId: ReadonlyMap<string, PlaceTreeEntry>): PlaceOverviewData['inside'] {
  if (places.length === 0) return [];
  const { kinds, values } = placeKinds(db);
  const groups = new Map<string | null, PlaceOverviewData['inside'][number]['places']>();
  for (const { id, name, parentId } of places) {
    const parent = byId.get(parentId!)!;
    const kind = values.get(id) ?? null;
    const items = groups.get(kind) ?? [];
    items.push({ entry: { id, name }, parent: { id: parent.id, name: parent.name } });
    groups.set(kind, items);
  }
  return [...kinds.keys(), null].flatMap((id) => {
    const places = groups.get(id);
    return places ? [{ kind: id === null ? null : kinds.get(id)!, places }] : [];
  });
}
