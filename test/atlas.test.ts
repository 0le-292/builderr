import { describe, expect, it } from 'vitest';
import { firstMap, mapPath, markerGroups } from '../src/renderer/src/atlas/layout';
import { zoomDiagramAt } from '../src/renderer/src/ui/diagram-zoom';
import type { MapMarker, MapSummary } from '../src/shared/maps';

describe('Atlas', () => {
  it('skips Places without Maps in the path and starts at the shallowest Map', () => {
    const tree = [
      { id: 'planet', name: 'Kethra IV', parentId: null },
      { id: 'region', name: 'Ashfall', parentId: 'planet' },
      { id: 'city', name: 'Port Vale', parentId: 'region' },
    ];
    const maps: MapSummary[] = [tree[2]!, tree[0]!].map(p => ({
      placeId: p.id, placeName: p.name, placeTypeId: 'place', imageId: 'image',
      width: 900, height: 500, markerCount: 0, updatedBy: '', updatedAt: '',
    }));
    expect(mapPath(tree, maps, 'city').map(m => m.placeId)).toEqual(['planet', 'city']);
    expect(firstMap(maps, tree)).toBe('planet');
  });

  it('prioritizes selection, Maps, Places and recency, then separates at higher zoom', () => {
    const marker = (id: string, x: number, baseType: MapMarker['baseType'], hasMap = false): MapMarker => ({
      id, x, y: .5, baseType, hasMap, entryId: id, entryName: id, entryTypeId: baseType,
      timeSpan: null, createdAt: '', createdById: '', updatedAt: '2026-01-0' + id, updatedById: '',
    });
    const markers = [marker('1', .2, 'place', true), marker('2', .21, 'place'),
      marker('3', .22, 'event'), marker('4', .23, 'character')];
    const order = (selected?: string) => markerGroups(markers, selected, 800, 600, 32)[0]!.map(m => m.id);
    expect(order()).toEqual(['1', '2', '4', '3']);
    expect(order('3')).toEqual(['3', '1', '2', '4']);
    expect(markerGroups(markers, undefined, 4000, 3000, 32)).toHaveLength(4);
  });

  it('keeps a chain of overlapping markers together when an outer member is selected', () => {
    const markers: MapMarker[] = ['Kael', 'Port', 'Front'].map((id, i) => ({
      id, entryId: id, entryName: id, entryTypeId: 'place', baseType: 'place', hasMap: id === 'Port',
      x: .492 + i * .025, y: .447, timeSpan: null, createdAt: '', createdById: '', updatedAt: '', updatedById: '',
    }));
    expect(markerGroups(markers, 'Kael', 1000, 700, 32)).toEqual([markers]);
    expect(markerGroups(markers, 'Kael', 2400, 1735, 32)).toHaveLength(3);
  });

  it('fits a large Map even below the usual diagram minimum', () => {
    const fit = 640 / 8192;
    expect(zoomDiagramAt({ x: 0, y: 0, scale: 1 }, { x: 0, y: 0 }, 10000, fit).scale).toBe(fit);
  });
});
