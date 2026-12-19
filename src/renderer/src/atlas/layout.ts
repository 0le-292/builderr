import type { PlaceTreeEntry } from '../../../shared/api';
import type { WorldDate } from '../../../shared/calendar';
import type { EntryMarker, MapMarker, MapSummary } from '../../../shared/maps';
import { relationHasEnded } from '../../../shared/relations';
import { entryTimeRules } from '../../../shared/time-span';

// The server resolves located-in at the Present, including handovers and Trash.
export function notOnMapYet(tree: PlaceTreeEntry[], placeId: string, markers: Pick<MapMarker, 'entryId'>[]) {
  const marked = new Set(markers.map(marker => marker.entryId));
  return tree.filter(place => place.parentId === placeId && !marked.has(place.id));
}

function pathToRoot(parents: Map<string, string | null>, id: string) {
  const path: string[] = [];
  for (let current: string | null = id; current; current = parents.get(current) ?? null) path.push(current);
  return path;
}

export function mapPath(tree: PlaceTreeEntry[], maps: MapSummary[], id: string) {
  const parents = new Map(tree.map(place => [place.id, place.parentId]));
  const byId = new Map(maps.map(map => [map.placeId, map]));
  return pathToRoot(parents, id).reverse().flatMap(current => byId.get(current) ?? []);
}

export function firstMap(maps: MapSummary[], tree: PlaceTreeEntry[]) {
  const parents = new Map(tree.map(place => [place.id, place.parentId]));
  let first: string | null = null;
  let shortest = Infinity;
  for (const map of maps) {
    const length = pathToRoot(parents, map.placeId).length;
    if (length < shortest) {
      first = map.placeId;
      shortest = length;
    }
  }
  return first;
}

export function markerToShow(markers: EntryMarker[], tree: PlaceTreeEntry[]): EntryMarker | undefined {
  const parents = new Map(tree.map(place => [place.id, place.parentId]));
  let best: EntryMarker | undefined;
  let deepest = 0;
  for (const marker of markers) {
    const depth = pathToRoot(parents, marker.mapPlaceId).length;
    if (!best || depth > deepest || (depth === deepest && marker.updatedAt > best.updatedAt)) {
      best = marker;
      deepest = depth;
    }
  }
  return best;
}

export function markerHasEnded(marker: Pick<MapMarker, 'baseType' | 'timeSpan'>, present: WorldDate): boolean {
  if (!entryTimeRules(marker.baseType)) return false;
  const span = marker.timeSpan;
  // A single-date Event is over once its date lies before the Present. An unknown date never fades.
  if (span && !span.end) return span.start.kind === 'date' && relationHasEnded({ ...span, end: span.start }, present);
  return relationHasEnded(span, present);
}

export function markerGroups(markers: MapMarker[], selected: string | undefined, width: number, height: number, diameter: number) {
  const rank = (m: MapMarker) => m.id === selected ? 0 : m.hasMap ? 1 : m.baseType === 'place' ? 2 : 3;
  const priority = (a: MapMarker, b: MapMarker) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt);
  // Overlaps form connected groups. Selecting a different lead must not split a chain.
  const remaining = new Set(markers);
  const groups: [MapMarker, ...MapMarker[]][] = [];
  for (const lead of remaining) {
    remaining.delete(lead);
    const group: [MapMarker, ...MapMarker[]] = [lead];
    for (const member of group) {
      for (const other of remaining) {
        const dx = (member.x - other.x) * width;
        const dy = (member.y - other.y) * height;
        if (dx * dx + dy * dy < diameter * diameter) {
          remaining.delete(other);
          group.push(other);
        }
      }
    }
    groups.push(group.sort(priority));
  }
  return groups.sort(([a], [b]) => priority(a, b));
}
