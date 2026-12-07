import { describe, expect, it } from 'vitest';
import { seedKethraReach } from '../scripts/kethra-reach';
import type { PlaceOverviewData, PlaceTreeEntry, WorldTypes } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import { testServer, worldServer } from './helpers';

const year = (value: number) => {
  const date = parseWorldDate(String(value));
  if ('error' in date) throw new Error(`Invalid test year ${value}`);
  return { kind: 'date', date: date.value, precision: 'exact' } as const;
};

describe('Place Tree and Place Overview', () => {
  // Seeding the full acceptance world writes each change to disk and takes longer on Windows CI.
  it('uses the present location and shows Kethra Reach descendants, life forms and controllers', { timeout: 15_000 }, async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const { world, ids } = await seedKethraReach(async (method, path, body) => {
      const result = await s.call(method, path, body);
      expect(result.status, `${method} ${path}`).toBeLessThan(300);
      return result.body;
    }, s.worldsDir);
    const base = `/api/worlds/${world.id}`;
    const tree = async () => (await s.call('GET', `${base}/place-tree`)).body as PlaceTreeEntry[];
    const overview = async (name: string) =>
      (await s.call('GET', `${base}/entries/${ids.get(name)}/place-overview`)).body as PlaceOverviewData;
    const station = async () => (await tree()).find(({ name }) => name === 'Halcyon Gate');

    expect(await station()).toMatchObject({ parentId: ids.get('Kethra IV') });
    expect((await tree()).filter(({ parentId }) => parentId === null).map(({ name }) => name)).toEqual(['Andara Galaxy', 'Varn Station']);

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
    expect((await s.call('PATCH', base, { present: '50232' })).status).toBe(200);
    expect(await station()).toMatchObject({ parentId: ids.get('Kethra IV') });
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
      future: { start: year(50220), end: { kind: 'open' } },
    };
    const relate = async (typeId: string, sourceId: string, targetId: string, timeSpan?: unknown) => {
      expect((await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, timeSpan })).status).toBe(201);
    };
    await relate('located-in', trashed.id, root.id);
    await relate('located-in', orphan.id, trashed.id);
    await relate('located-in', current.id, root.id);
    await relate('located-in', other.id, root.id);
    await relate('located-in', future.id, root.id, spans.future);
    await relate('located-in', former.id, root.id, spans.past);
    await relate('comes-from', life.id, current.id, spans.past);
    await relate('comes-from', missing.id, root.id);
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
