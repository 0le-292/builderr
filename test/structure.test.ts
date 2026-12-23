import { describe, expect, it } from 'vitest';
import { STRUCTURE_DEFAULT_VIEW, type NewRelationInput, type StructureData, type StructureDetails } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import { createApp } from '../src/server/app';
import { visibleNetwork } from '../src/renderer/src/network/graph';
import { TOKEN, track, worldServer } from './helpers';

type TestWorld = Awaited<ReturnType<typeof worldServer>>;
const entryPath = (base: string, id: string) => `${base}/entries/${id}`;
const year = (year: number) => {
  const result = parseWorldDate(String(year));
  if ('error' in result) throw new Error(`Invalid fixture year ${year}`);
  return { kind: 'date', date: result.value, precision: 'exact' } as const;
};
const span = (start: number, end?: number) => ({ start: year(start), end: end === undefined ? { kind: 'open' } as const : year(end) });

async function relate(s: TestWorld, typeId: string, sourceId: string, targetId: string, options?: Partial<NewRelationInput>) {
  const response = await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, ...options });
  expect(response.status).toBe(201);
  return response.body.id as string;
}

describe('Structure (M4.4)', () => {
  it('shows both parents of a shared entry without following the additional parent', async () => {
    const s = await worldServer();
    const k = await s.create('K', 'state');
    const v = await s.create('V', 'state');
    const j = await s.create('J', 'organization');
    const parent = await s.create('Parent of V', 'state');
    const otherChild = await s.create('Other child of V', 'organization');
    const toK = await relate(s, 'part-of', j.id, k.id);
    const toV = await relate(s, 'part-of', j.id, v.id);
    await relate(s, 'part-of', v.id, parent.id);
    await relate(s, 'part-of', otherChild.id, v.id);

    for (const [center, childLevel] of [[k, 1], [j, 0]] as const) {
      const { body } = await s.call('GET', `${entryPath(s.base, center.id)}/structure`);
      const data = body as StructureData;
      expect(data.entries.map(({ name, level }) => [name, level])).toEqual([
        ['J', childLevel], ['K', childLevel - 1], ['V', childLevel - 1],
      ]);
      expect(data.lines).toHaveLength(2);
      expect(data.lines).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: toK, sourceId: j.id, targetId: k.id }),
        expect.objectContaining({ id: toV, sourceId: j.id, targetId: v.id }),
      ]));
    }

    const collapsed = await s.call('PUT', `${entryPath(s.base, k.id)}/structure`, { ...STRUCTURE_DEFAULT_VIEW, below: 0 });
    expect(collapsed.body.entries.map(({ name }: { name: string }) => name)).toEqual(['K']);
  });

  it('filters an additional parent reached only through a disputed vassal Relation', async () => {
    const s = await worldServer();
    const k = await s.create('K', 'state');
    const v = await s.create('V', 'state');
    const j = await s.create('J', 'state');
    const confirmed = await relate(s, 'part-of', j.id, k.id);
    const disputed = await relate(s, 'vassal-of', j.id, v.id, { certainty: 'disputed' });

    const url = `${entryPath(s.base, k.id)}/structure`;
    const shown = (await s.call('GET', url)).body as StructureData;
    expect(shown.entries.map(({ name }) => name)).toEqual(['J', 'K', 'V']);
    expect(shown.lines).toContainEqual(expect.objectContaining({ id: disputed, kind: 'vassal-of', certainty: 'disputed' }));

    const hidden = (await s.call('PUT', url, { ...shown.view, hideUncertain: true })).body as StructureData;
    expect(hidden.entries.map(({ name }) => name)).toEqual(['J', 'K']);
    expect(hidden.lines).toEqual([expect.objectContaining({ id: confirmed })]);
  });

  it('shows a shared authority once, with both parents, and keeps only structural Relations', async () => {
    const s = await worldServer();
    const republic = await s.create('Kethran Republic', 'state');
    const empire = await s.create('Andara Prime', 'state');
    const varn = await s.create('Varn Protectorate', 'state');
    const joint = await s.create('Joint Border Authority', 'organization');
    const harbor = await s.create('Harbor Commission', 'organization');
    const distant = await s.create('Old Union', 'state');
    const rumor = await s.create('Rumored Province', 'state');
    const disputed = await s.create('Disputed Commission', 'organization');
    const trash = await s.create('Trashed authority', 'organization');
    const outsider = await s.create('Allied state', 'state');

    const jointDirect = await relate(s, 'part-of', joint.id, republic.id);
    const jointOther = await relate(s, 'part-of', joint.id, varn.id);
    const vassal = await relate(s, 'vassal-of', varn.id, republic.id);
    await relate(s, 'part-of', harbor.id, varn.id, { timeSpan: span(50187, 50203) });
    await relate(s, 'part-of', republic.id, empire.id);
    await relate(s, 'part-of', empire.id, distant.id);
    await relate(s, 'part-of', rumor.id, republic.id, { certainty: 'rumor' });
    await relate(s, 'part-of', disputed.id, rumor.id, { certainty: 'disputed' });
    await relate(s, 'part-of', trash.id, republic.id);
    await relate(s, 'allied-with', outsider.id, republic.id);
    await relate(s, 'at-war-with', republic.id, varn.id);
    expect((await s.call('POST', `${entryPath(s.base, trash.id)}/trash`)).status).toBe(200);
    expect((await s.call('PUT', `${entryPath(s.base, harbor.id)}/time-span`, span(50187, 50203))).status).toBe(200);

    const url = `${entryPath(s.base, republic.id)}/structure`;
    const data = (await s.call('GET', url)).body as StructureData;
    expect(data.view).toEqual(STRUCTURE_DEFAULT_VIEW);
    expect(data.entries.filter(({ id }) => id === joint.id)).toEqual([expect.objectContaining({ level: 2 })]);
    expect(data.lines.filter(({ sourceId }) => sourceId === joint.id).map(({ id }) => id).sort()).toEqual([jointDirect, jointOther].sort());
    expect(data.lines).toContainEqual(expect.objectContaining({ id: vassal, kind: 'vassal-of' }));
    expect(data.entries.find(({ id }) => id === harbor.id)).toMatchObject({ ended: true, existence: span(50187, 50203) });
    expect(data.lines.find(({ sourceId }) => sourceId === harbor.id)).toMatchObject({ ended: true });
    expect(data.entries.map(({ name }) => name)).toEqual([
      'Andara Prime', 'Disputed Commission', 'Harbor Commission', 'Joint Border Authority',
      'Kethran Republic', 'Rumored Province', 'Varn Protectorate',
    ]);
    expect(data.lines).toHaveLength(7);

    const varnUrl = `${entryPath(s.base, varn.id)}/structure`;
    const varnStructure = (await s.call('GET', varnUrl)).body as StructureData;
    expect(varnStructure.view).toEqual(STRUCTURE_DEFAULT_VIEW);
    expect(varnStructure.entries.filter(({ id }) => id === joint.id)).toHaveLength(1);
    expect(varnStructure.lines.filter(({ sourceId }) => sourceId === joint.id).map(({ id }) => id).sort())
      .toEqual([jointDirect, jointOther].sort());

    const repRelation = `${s.base}/relations/${jointDirect}`;
    expect((await s.call('PATCH', repRelation, { certainty: 'rumor' })).status).toBe(200);
    const varnHidden = (await s.call('PUT', varnUrl, { ...STRUCTURE_DEFAULT_VIEW, hideUncertain: true })).body as StructureData;
    expect(varnHidden.entries.map(({ id }) => id)).toEqual(expect.arrayContaining([joint.id, republic.id, varn.id]));
    expect(varnHidden.lines.filter(({ sourceId }) => sourceId === joint.id).map(({ id }) => id)).toEqual([jointOther]);
    expect((await s.call('PATCH', repRelation, { certainty: 'confirmed' })).status).toBe(200);

    const jointStructure = (await s.call('GET', `${entryPath(s.base, joint.id)}/structure`)).body as StructureData;
    expect(jointStructure.lines.map(({ id }) => id).sort()).toEqual([jointDirect, jointOther].sort());
    expect(jointStructure.entries.filter(({ level }) => level === -1).map(({ id }) => id)).toEqual([republic.id, varn.id]);

    const hidden = (await s.call('PUT', url, { above: 2, below: 1, hideUncertain: true })).body as StructureData;
    expect(hidden.entries.map(({ name }) => name)).toEqual(['Andara Prime', 'Joint Border Authority', 'Kethran Republic', 'Old Union', 'Varn Protectorate']);
    expect(hidden.lines.filter(({ sourceId }) => sourceId === joint.id).map(({ id }) => id).sort())
      .toEqual([jointDirect, jointOther].sort());
    expect(hidden.lines.every(({ certainty }) => certainty === 'confirmed')).toBe(true);
    expect((await s.call('PUT', url, { above: 21, below: 2, hideUncertain: false })).status).toBe(400);
    expect((await s.call('GET', `${entryPath(s.base, trash.id)}/structure`)).status).toBe(404);

    s.worlds.closeAll();
    const reopened = track(createApp({ appDataDir: s.appDataDir, defaultWorldsDir: s.worldsDir, token: TOKEN }));
    const call = (path: string, body?: unknown) => reopened.app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { host: '127.0.0.1', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect((await call('/api/worlds/open', { path: s.world.path })).status).toBe(200);
    expect(await (await call(url)).json()).toMatchObject({ view: { above: 2, below: 1, hideUncertain: true } });
  });

  it('reads current leaders and categories for a custom type and groups all side details', async () => {
    const s = await worldServer();
    const catalog = (await s.call('POST', `${s.base}/types`, { baseType: 'organization', name: 'Fleet' })).body;
    const typeId = catalog.types.find(({ name }: { name: string }) => name === 'Fleet').id;
    const fieldId = catalog.fields.find((field: { typeId: string; key: string }) => field.typeId === typeId && field.key === 'categories').id;
    const navy = await s.create('Kethran Navy', typeId);
    const [alys, oren, aren, tessaly, future, trashed, pilot] = await Promise.all(
      ['Alys Venn', 'Oren Tal', 'Aren Corrin', 'Tessaly Venn', 'Future captain', 'Aardvark', 'Ilya Corrin'].map((name) => s.create(name)),
    );
    const port = await s.create('Halcyon Gate', 'place');
    const ship = await s.create('Picket cutter', 'vehicle');
    const path = entryPath(s.base, navy.id);
    expect((await s.call('PUT', `${path}/fields/${fieldId}`, { value: ['organization-category.military'] })).status).toBe(200);
    for (const [person, timeSpan, certainty] of [
      [alys, span(50200), 'confirmed'], [oren, span(50210), 'confirmed'], [tessaly, span(50210), 'rumor'],
      [aren, span(50162, 50179), 'confirmed'], [future, span(50250), 'confirmed'], [trashed, span(50200), 'confirmed'],
    ] as const) {
      await relate(s, 'leads', person.id, navy.id, { role: 'Admiral', timeSpan, certainty });
    }
    await relate(s, 'member-of', pilot.id, navy.id, { role: 'Pilot', timeSpan: span(50180, 50200) });
    await relate(s, 'works-for', alys.id, navy.id);
    await relate(s, 'controls', navy.id, port.id, { certainty: 'rumor', timeSpan: span(50201) });
    await relate(s, 'produces', navy.id, ship.id, { timeSpan: span(50201) });
    await s.call('POST', `${entryPath(s.base, trashed.id)}/trash`);

    const cards = (await s.call('GET', `${path}/structure`)).body as StructureData;
    expect(cards.entries).toEqual([expect.objectContaining({
      typeId, categories: [expect.objectContaining({ key: 'military' })],
      leader: { id: alys.id, name: 'Alys Venn', additional: 2 },
    })]);
    const details = (await s.call('GET', `${path}/structure-details`)).body as StructureDetails;
    expect(details.members.map(({ label }) => label)).toEqual(['Admiral', 'Pilot', 'works for']);
    const admirals = details.members.find(({ label }) => label === 'Admiral')?.relations;
    expect(admirals?.map(({ entry, ended }) => [entry.name, ended])).toEqual([
      ['Alys Venn', false], ['Future captain', false], ['Oren Tal', false], ['Tessaly Venn', false], ['Aren Corrin', true],
    ]);
    expect(admirals?.at(-1)?.timeSpan).toEqual(span(50162, 50179));
    expect(details.territory).toEqual([expect.objectContaining({ entry: expect.objectContaining({ id: port.id }), certainty: 'rumor', timeSpan: span(50201) })]);
    expect(details.products).toEqual([expect.objectContaining({ entry: expect.objectContaining({ id: ship.id }), timeSpan: span(50201) })]);

    const hidden = (await s.call('PUT', `${path}/structure`, { ...STRUCTURE_DEFAULT_VIEW, hideUncertain: true })).body as StructureData;
    expect(hidden.entries[0]?.leader).toMatchObject({ name: 'Alys Venn', additional: 1 });
    expect((await s.call('GET', `${path}/structure-details?hideUncertain=1`)).body.territory).toEqual([]);
  });

  it('keeps the existing Network arrangement and saves both filter groups without Mentions', async () => {
    const s = await worldServer();
    const navy = await s.create('Kethran Navy', 'organization');
    const other = await s.create('Joint Border Authority', 'organization');
    const ship = await s.create('Picket cutter', 'vehicle');
    const galley = await s.create('Halcyon Gate', 'place');
    const path = entryPath(s.base, navy.id);
    const alliance = await relate(s, 'allied-with', navy.id, other.id);
    const economy = await relate(s, 'produces', navy.id, ship.id);
    await relate(s, 'controls', navy.id, galley.id);
    const saved = { unfolded: [navy.id, other.id], positions: { [other.id]: { x: 100, y: 120, fixed: true } } };
    expect((await s.call('PUT', `${path}/network-view`, {
      ...saved, filter: { groupIds: ['places'], hideUncertain: true, mentions: true },
    })).status).toBe(204);
    expect((await s.call('POST', `${path}/structure-network`)).status).toBe(204);
    const view = (await s.call('GET', `${path}/network-view`)).body;
    expect(view).toEqual({ ...saved, filter: { groupIds: ['diplomacy', 'economy'], hideUncertain: true, mentions: false } });
    const data = (await s.call('GET', `${path}/network`)).body;
    const types = new Map([['allied-with', 'diplomacy'], ['produces', 'economy'], ['controls', 'places']]);
    const graph = visibleNetwork(navy.id, [data], view.filter, (type) => types.get(type));
    expect(graph.lines.map((line) => line.kind === 'relation' && line.id).sort()).toEqual([alliance, economy].sort());
    expect(graph.entries.map(({ name }) => name)).toEqual(['Joint Border Authority', 'Kethran Navy', 'Picket cutter']);
    expect((await s.call('GET', `${entryPath(s.base, other.id)}/network-view`)).body).toBeNull();
  });
});
