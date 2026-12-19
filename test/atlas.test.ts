import { describe, expect, it } from 'vitest';
import { firstMap, mapPath, markerGroups, markerHasEnded, markerToShow } from '../src/renderer/src/atlas/layout';
import { zoomDiagramAt } from '../src/renderer/src/ui/diagram-zoom';
import { parseWorldDate } from '../src/shared/calendar';
import { atlasUsesPreview, type EntryMarker, type MapMarker, type MapSummary } from '../src/shared/maps';
import type { TimeSpan } from '../src/shared/time-span';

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

  it('shows the deepest Map and breaks ties by when the Marker last changed', () => {
    const tree = [
      { id: 'planet', name: 'Kethra IV', parentId: null },
      { id: 'region', name: 'Ashfall', parentId: 'planet' },
      { id: 'city', name: 'Port Vale', parentId: 'region' },
      { id: 'town', name: 'Redbank', parentId: 'region' },
    ];
    const marker = (id: string, day: number): EntryMarker => ({
      markerId: id, mapPlaceId: id, mapPlaceName: id, updatedAt: `2026-01-0${day}T08:00:00.000Z`, x: .5, y: .5,
    });
    const planet = marker('planet', 5);
    const city = marker('city', 2);
    const town = marker('town', 3);
    expect(markerToShow([planet, town, city], tree)).toBe(town);
    expect(markerToShow([city, planet], tree)).toBe(city);
    expect(markerToShow([planet], tree)).toBe(planet);
    expect(markerToShow([], tree)).toBeUndefined();
  });

  it('fades only temporal types whose span has ended by the relation rule', () => {
    const at = (text: string) => {
      const parsed = parseWorldDate(text);
      if ('error' in parsed) throw new Error(parsed.error);
      return { kind: 'date', date: parsed.value, precision: 'exact' } as const;
    };
    const present = at('50214').date;
    const start = at('50182');
    const past: TimeSpan = { start, end: at('50189') };
    for (const baseType of ['character', 'organization', 'state', 'event'] as const) {
      expect(markerHasEnded({ baseType, timeSpan: past }, present)).toBe(true);
      expect(markerHasEnded({ baseType, timeSpan: { start, end: { kind: 'unknown' } } }, present)).toBe(true);
      expect(markerHasEnded({ baseType, timeSpan: { start, end: { kind: 'open' } } }, present)).toBe(false);
      expect(markerHasEnded({ baseType, timeSpan: { start, end: at('50214') } }, present)).toBe(false);
      expect(markerHasEnded({ baseType, timeSpan: { start, end: at('50215') } }, present)).toBe(false);
      expect(markerHasEnded({ baseType, timeSpan: null }, present)).toBe(false);
    }
    expect(markerHasEnded({ baseType: 'event', timeSpan: { start } }, present)).toBe(true);
    expect(markerHasEnded({ baseType: 'event', timeSpan: { start: at('50214') } }, present)).toBe(false);
    expect(markerHasEnded({ baseType: 'event', timeSpan: { start: at('50300') } }, present)).toBe(false);
    expect(markerHasEnded({ baseType: 'event', timeSpan: { start: { kind: 'unknown' } } }, present)).toBe(false);
    expect(markerHasEnded({ baseType: 'place', timeSpan: past }, present)).toBe(false);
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

  it('draws the preview only while it is not stretched', () => {
    // 9000 × 5400 original: 1600 px preview, 8192 px Map Version.
    expect(atlasUsesPreview(9000, 5400, 1400)).toBe(true);
    expect(atlasUsesPreview(9000, 5400, 1600)).toBe(true);
    expect(atlasUsesPreview(9000, 5400, 1601)).toBe(false);
    expect(atlasUsesPreview(9000, 5400, 4096)).toBe(false);
    // A small original has a preview of its own size.
    expect(atlasUsesPreview(1000, 800, 1000)).toBe(true);
    expect(atlasUsesPreview(1000, 800, 1200)).toBe(false);
  });
});
