import type { PlaceTreeEntry } from '../../../shared/api';
import type { MapMarker, MapSummary } from '../../../shared/maps';

// The server resolves located-in at the Present, including handovers and Trash.
export function notOnMapYet(tree: PlaceTreeEntry[], placeId: string, markers: Pick<MapMarker, 'entryId'>[]) {
  const marked = new Set(markers.map(marker => marker.entryId));
  return tree.filter(place => place.parentId === placeId && !marked.has(place.id));
}

export function mapPath(tree: PlaceTreeEntry[], maps: MapSummary[], id: string) {
  const parents = new Map(tree.map(place => [place.id, place.parentId]));
  const byId = new Map(maps.map(map => [map.placeId, map]));
  const path: MapSummary[] = [];
  for (let current: string | null = id; current; current = parents.get(current) ?? null) {
    const map = byId.get(current);
    if (map) path.unshift(map);
  }
  return path;
}

export function firstMap(maps: MapSummary[], tree: PlaceTreeEntry[]) {
  const parents = new Map(tree.map(place => [place.id, place.parentId]));
  const depth = (id: string) => {
    let count = 0;
    for (let p = parents.get(id); p; p = parents.get(p)) count++;
    return count;
  };
  return [...maps].sort((a, b) => depth(a.placeId) - depth(b.placeId))[0]?.placeId ?? '';
}

export function markerGroups(markers: MapMarker[], selected: string | undefined, width: number, height: number, diameter: number) {
  const rank = (m: MapMarker) => m.id === selected ? 0 : m.hasMap ? 1 : m.baseType === 'place' ? 2 : 3;
  const ordered = [...markers].sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
  const groups: [MapMarker, ...MapMarker[]][] = [];
  for (const marker of ordered) {
    const group = groups.find(([lead]) =>
      Math.hypot((lead.x - marker.x) * width, (lead.y - marker.y) * height) < diameter);
    if (group) group.push(marker);
    else groups.push([marker]);
  }
  return groups;
}
