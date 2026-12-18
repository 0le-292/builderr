import { notOnMapYet } from '../src/renderer/src/atlas/layout';
import { describe, expect, it, vi } from 'vitest';
import type { EntryConnections, NewRelationInput, PlaceOverviewData, PlaceTreeEntry, WorldTypes } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import { worldServer } from './helpers';

const year = (value: number) => {
  const date = parseWorldDate(String(value));
  if ('error' in date) throw new Error(`Invalid test year ${value}`);
  return { kind: 'date', date: date.value, precision: 'exact' } as const;
};
const open = { kind: 'open' } as const;
type TestWorld = Awaited<ReturnType<typeof worldServer>>;

async function relate(s: TestWorld, typeId: string, sourceId: string, targetId: string, extra?: Partial<NewRelationInput>) {
  const result = await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, ...extra });
  expect(result.status).toBe(201);
}

describe('Place Tree and Place Overview', () => {
  it('uses the present location and shows descendants, life forms and controllers', async () => {
    const s = await worldServer();
    const { base } = s;
    expect((await s.call('PATCH', base, { present: '50260' })).status).toBe(200);
    const ids = new Map<string, string>();
    const cityNames = ['Ashgate', 'Port Vale', ...Array.from({ length: 10 }, (_, i) => `City ${i + 1}`)];
    for (const [name, kind, parent] of [
      ['Andara Galaxy', 'galaxy'],
      ['Kethra System', 'system', 'Andara Galaxy'],
      ['Kethra IV', 'planet', 'Kethra System'],
      ['Varn Station', 'station'],
      ['Halcyon Gate', 'station'],
      ['Ashfall Region', 'region', 'Kethra IV'],
      ...cityNames.map((name) => [name, 'city', 'Ashfall Region'] as const),
      ['Harbor District', 'district', 'Port Vale'],
      ['Vale Dockworks', 'building', 'Harbor District'],
    ] as const) {
      const { id } = await s.create(name, 'place');
      ids.set(name, id);
      if (['station', 'region', 'city', 'district', 'building'].includes(kind)) {
        expect((await s.call('PUT', `${base}/entries/${id}/fields/place.place-kind`, { value: [`place-kind.${kind}`] })).status).toBe(200);
      }
      if (parent) await relate(s, 'located-in', id, ids.get(parent)!);
    }
    const id = (name: string) => ids.get(name)!;
    await relate(s, 'located-in', id('Halcyon Gate'), id('Kethra System'), { timeSpan: { start: year(50189), end: year(50232) } });
    await relate(s, 'located-in', id('Halcyon Gate'), id('Kethra IV'), { timeSpan: { start: year(50232), end: open } });
    await relate(s, 'comes-from', (await s.create('Human', 'life-form')).id, id('Kethra IV'));
    await relate(s, 'comes-from', (await s.create('Ash glasswing', 'life-form')).id, id('Ashfall Region'));
    await relate(s, 'controls', (await s.create('Free Vale Front', 'organization')).id, id('Port Vale'), {
      timeSpan: { start: year(50252), end: open }, certainty: 'rumor',
    });
    await relate(s, 'controls', (await s.create('Kethran Republic', 'state')).id, id('Kethra IV'), {
      timeSpan: { start: year(50179), end: open },
    });
    await relate(s, 'controls', (await s.create('Varn Protectorate', 'state')).id, id('Kethra IV'), {
      timeSpan: { start: year(50130), end: year(50178) },
    });
    const tree = async () => (await s.call('GET', `${base}/place-tree`)).body as PlaceTreeEntry[];
    const overview = async (name: string) =>
      (await s.call('GET', `${base}/entries/${ids.get(name)}/place-overview`)).body as PlaceOverviewData;
    const station = async () => (await tree()).find(({ name }) => name === 'Halcyon Gate');

    expect(await station()).toMatchObject({ parentId: ids.get('Kethra IV') });
    expect((await tree()).filter(({ parentId }) => parentId === null).map(({ name }) => name)).toEqual(['Andara Galaxy', 'Varn Station']);

    const missing = async () => notOnMapYet(await tree(), id('Kethra IV'), [{ entryId: id('Ashfall Region') }]);
    // Ashfall Region is marked here. Its cities are one level too deep.
    expect((await missing()).map(p => p.name)).toEqual(['Halcyon Gate']);
    expect(notOnMapYet(await tree(), id('Kethra IV'), []).map(p => p.name)).toEqual(['Ashfall Region', 'Halcyon Gate']);
    const planet = await overview('Kethra IV');
    expect(planet.inside.map(({ kind }) => kind?.key)).toEqual(['station', 'region', 'city', 'district', 'building']);
    const cities = planet.inside.find(({ kind }) => kind?.key === 'city')?.places;
    expect(cities).toHaveLength(12);
    expect(cities?.[0]?.entry.name).toBe('Ashgate');
    expect(planet.inside.find(({ kind }) => kind?.key === 'building')?.places).toEqual([{
      entry: { id: ids.get('Vale Dockworks'), name: 'Vale Dockworks' },
      parent: { id: ids.get('Harbor District'), name: 'Harbor District' },
    }]);
    expect(planet.lifeForms.map(({ entry, place }) => [entry.name, place.name])).toEqual([
      ['Human', 'Kethra IV'], ['Ash glasswing', 'Ashfall Region'],
    ]);

    const port = await overview('Port Vale');
    expect(port.lifeForms).toEqual([]);
    expect(port.controlledBy.map(({ entry, place, certainty, ended }) => [entry.name, place.name, certainty, ended])).toEqual([
      ['Free Vale Front', 'Port Vale', 'rumor', false],
      ['Kethran Republic', 'Kethra IV', 'confirmed', false],
      ['Varn Protectorate', 'Kethra IV', 'confirmed', true],
    ]);
    expect(port.controlledBy.every(({ timeSpan }) => timeSpan)).toBe(true);

    expect((await s.call('PATCH', base, { present: '50231' })).status).toBe(200);
    expect(await station()).toMatchObject({ parentId: ids.get('Kethra System') });
    expect(await missing()).toEqual([]);
    expect((await s.call('PATCH', base, { present: '50232' })).status).toBe(200);
    expect(await station()).toMatchObject({ parentId: ids.get('Kethra IV') });
  });

  it('agrees on the ongoing location at a handover when both spans start at the Present', async () => {
    const s = await worldServer();
    const zenith = await s.create('Zenith', 'place');
    const alpha = await s.create('Alpha', 'place');
    const station = await s.create('Station', 'place');
    const oldController = await s.create('Old controller', 'state');
    const newController = await s.create('New controller', 'state');
    const handover = year(50214);
    // Keep creation order distinct even on machines that finish both writes in a millisecond.
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
      await relate(s, 'located-in', station.id, zenith.id, { timeSpan: { start: handover, end: handover } });
      vi.setSystemTime(new Date('2026-01-01T10:00:01Z'));
      await relate(s, 'located-in', station.id, alpha.id, { timeSpan: { start: handover, end: open } });
    } finally {
      vi.useRealTimers();
    }
    await relate(s, 'controls', oldController.id, zenith.id);
    await relate(s, 'controls', newController.id, alpha.id);

    const field = (await s.call('GET', `${s.base}/entries/${station.id}/connections`)).body as EntryConnections;
    const reference = field.references['place.located-in'];
    expect(reference?.current.map(({ entry }) => entry.name)).toEqual(['Alpha']);
    expect(reference?.others.map(({ entry }) => entry.name)).toEqual(['Zenith']);

    const tree = (await s.call('GET', `${s.base}/place-tree`)).body as PlaceTreeEntry[];
    expect(tree.find(({ id }) => id === station.id)?.parentId).toBe(alpha.id);
    const overview = async (id: string) => (await s.call('GET', `${s.base}/entries/${id}/place-overview`)).body as PlaceOverviewData;
    expect((await overview(zenith.id)).inside).toEqual([]);
    expect((await overview(alpha.id)).inside.flatMap(({ places }) => places.map(({ entry }) => entry.name))).toEqual(['Station']);
    expect((await overview(station.id)).controlledBy.map(({ entry, place }) => [entry.name, place.name]))
      .toEqual([['New controller', 'Alpha']]);

    expect((await s.call('PATCH', `${s.base}/entries/${alpha.id}`, { name: 'Zürich' })).status).toBe(200);
    const renamed = (await s.call('GET', `${s.base}/entries/${station.id}/connections`)).body as EntryConnections;
    expect(renamed.references['place.located-in']?.current.map(({ entry }) => entry.id)).toEqual([alpha.id]);
  });

  it('keeps own Place types and roots without a current parent, and excludes trashed Places and old parents', async () => {
    const s = await worldServer();
    const result = await s.call('POST', `${s.base}/types`, { name: 'Outpost', baseType: 'place' });
    const { types, fields } = result.body as WorldTypes;
    const typeId = types.find(({ name }) => name === 'Outpost')!.id;
    const kindField = fields.find((field) => field.typeId === typeId && field.key === 'place-kind')!;
    const root = await s.create('Planet', 'place');
    const trashed = await s.create('Trashed region', 'place');
    const orphan = await s.create('Orphan outpost', typeId);
    const current = await s.create('Current outpost', typeId);
    const other = await s.create('No kind', 'place');
    const future = await s.create('Future outpost', typeId);
    const former = await s.create('Former outpost', typeId);
    const life = await s.create('Former resident', 'life-form');
    const missing = await s.create('Trashed life form', 'life-form');
    const spans = {
      past: { start: year(50100), end: year(50200) },
      future: { start: year(50220), end: open },
    };
    await relate(s, 'located-in', trashed.id, root.id);
    await relate(s, 'located-in', orphan.id, trashed.id);
    await relate(s, 'located-in', current.id, root.id);
    await relate(s, 'located-in', other.id, root.id);
    await relate(s, 'located-in', future.id, root.id, { timeSpan: spans.future });
    await relate(s, 'located-in', former.id, root.id, { timeSpan: spans.past });
    await relate(s, 'comes-from', life.id, current.id, { timeSpan: spans.past });
    await relate(s, 'comes-from', missing.id, root.id);
    expect((await s.call('PUT', `${s.base}/entries/${current.id}/fields/${kindField.id}`, { value: ['place-kind.station'] })).status).toBe(200);
    expect((await s.call('PATCH', `${s.base}/lists/place-kind/options/place-kind.station`, { name: 'Orbital platforms' })).status).toBe(200);
    expect((await s.call('DELETE', `${s.base}/fields/${kindField.id}`)).status).toBe(200);
    for (const id of [trashed.id, missing.id]) {
      expect((await s.call('POST', `${s.base}/entries/${id}/trash`)).status).toBe(200);
    }

    const tree = (await s.call('GET', `${s.base}/place-tree`)).body as PlaceTreeEntry[];
    expect(tree.map(({ name, parentId }) => [name, parentId])).toEqual([
      ['Current outpost', root.id], ['Former outpost', null], ['Future outpost', null],
      ['No kind', root.id], ['Orphan outpost', null], ['Planet', null],
    ]);
    expect(tree.find(place => place.id === current.id)?.kind?.name).toBe('Orbital platforms');
    const resultOverview = (await s.call('GET', `${s.base}/entries/${root.id}/place-overview`)).body as PlaceOverviewData;
    expect(resultOverview.inside.map(({ kind, places }) => [kind?.name, places.map(({ entry }) => entry.name)]))
      .toEqual([['Orbital platforms', ['Current outpost']], [undefined, ['No kind']]]);
    expect(resultOverview.lifeForms).toEqual([
      expect.objectContaining({ entry: { id: life.id, name: 'Former resident' }, ended: true }),
    ]);
    for (const id of [trashed.id, life.id]) {
      expect((await s.call('GET', `${s.base}/entries/${id}/place-overview`)).status).toBe(404);
    }
  });
});
