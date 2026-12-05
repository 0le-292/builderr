import { describe, expect, it } from 'vitest';
import type { EntryConnections, NewRelationInput, WorldRelationTypes, WorldTypes } from '../src/shared/api';
import { worldServer } from './helpers';

async function setup() {
  const s = await worldServer();
  const catalog: WorldRelationTypes = (await s.call('GET', `${s.base}/relation-types`)).body;
  const connect = async (type: string, sourceId: string, targetId: string, options: Partial<NewRelationInput> = {}) => {
    const typeId = catalog.types.find((t) => t.key === type)!.id;
    const result = await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, ...options });
    expect(result.status).toBe(201);
    return result.body;
  };
  const entryPath = (id: string) => `${s.base}/entries/${id}`;
  const view = async (id: string, fields: string[] = []): Promise<EntryConnections> => {
    const query = fields.map((field) => `referenceField=${encodeURIComponent(field)}`).join('&');
    const result = await s.call('GET', `${entryPath(id)}/connections?${query}`);
    expect(result.status).toBe(200);
    return result.body;
  };
  return { ...s, catalog, connect, entryPath, view };
}

describe('Connections on the entry page', () => {
  it('groups both directions by settings order, heading and Entry name', async () => {
    const s = await setup();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    const sena = await s.create('Sena');
    const kethra = await s.create('Kethra IV', 'place');
    const colony = await s.create('Station', 'place');
    const rebellion = await s.create('Rebellion', 'organization');
    const alliance = await s.create('Alliance', 'organization');

    await s.connect('parent-of', mara.id, kira.id, { parentage: 'adopted' });
    await s.connect('parent-of', kira.id, sena.id);
    await s.connect('member-of', kira.id, rebellion.id, { role: 'Commander', certainty: 'rumor' });
    await s.connect('member-of', kira.id, alliance.id);
    await s.connect('comes-from', kira.id, kethra.id);
    await s.connect('located-in', colony.id, kethra.id);
    const order = s.catalog.groups.map((g) => g.id);
    expect((await s.call('PUT', `${s.base}/relation-groups/order`, { ids: [order[3], ...order.filter((_, i) => i !== 3)] })).status).toBe(200);

    const groups = (await s.view(kira.id)).groups;
    expect(groups.map((g) => [g.label, g.sections.map((section) => [section.label, section.connections.map((c) => c.entry.name)])])).toEqual([
      ['Places', [['Comes from', ['Kethra IV']]]],
      ['Family', [['Children', ['Sena']], ['Parents', ['Mara']]]],
      ['Organization', [['Member of', ['Alliance', 'Rebellion']]]],
    ]);
    expect(groups[1]!.sections[1]!.connections[0]).toMatchObject({ kind: 'relation', relation: { parentage: 'adopted' } });
    expect(groups[2]!.sections[0]!.connections[1]).toMatchObject({ kind: 'relation', relation: { role: 'Commander', certainty: 'rumor' } });
    expect((await s.view(kethra.id)).groups[0]!.sections.map((section) => section.label)).toEqual(['Contains', 'Home of']);
    expect((await s.view(rebellion.id)).groups[0]!.sections[0]).toMatchObject({ label: 'Has member', connections: [{ entry: { name: 'Kira' } }] });

    const types: WorldTypes = (await s.call('GET', `${s.base}/types`)).body;
    const homeworld = types.fields.find((field) => field.key === 'homeworld')!.id;
    expect((await s.view(kira.id, [homeworld])).groups.map((g) => g.label)).toEqual(['Family', 'Organization']);
    expect((await s.view(kethra.id, [homeworld])).groups[0]!.sections.map((section) => section.label)).toEqual(['Contains', 'Home of']);
    const locatedIn = types.fields.find((field) => field.key === 'located-in')!.id;
    expect((await s.view(kethra.id, [locatedIn])).groups[0]!.sections.map((section) => section.label)).toEqual(['Contains', 'Home of']);
    expect((await s.view(colony.id, [locatedIn])).groups).toEqual([]);

    await s.call('POST', `${s.entryPath(kira.id)}/trash`);
    expect((await s.view(mara.id)).groups).toEqual([]);
    expect((await s.view(rebellion.id)).groups).toEqual([]);
    expect((await s.view(kira.id)).groups).toEqual([]);
    await s.call('POST', `${s.entryPath(kira.id)}/restore`);
    expect((await s.view(rebellion.id)).groups[0]!.sections[0]!.connections[0]!.entry.name).toBe('Kira');
    expect((await s.view(mara.id)).groups[0]!.sections[0]!.connections[0]!.entry.name).toBe('Kira');
  });

  it('derives Siblings in both directions when they have the same sole Parent', async () => {
    const s = await setup();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    const sena = await s.create('Sena');
    await s.connect('parent-of', mara.id, kira.id);
    await s.connect('parent-of', mara.id, sena.id);

    for (const [child, sibling] of [[kira, sena], [sena, kira]]) {
      const family = (await s.view(child.id)).groups.find((group) => group.label === 'Family');
      expect(family?.sections.find((section) => section.label === 'Siblings')?.connections).toEqual([
        { kind: 'sibling', entry: { id: sibling.id, name: sibling.name }, half: false },
      ]);
    }
  });

  it('derives Siblings and half-Siblings once, in both directions, using active Parents', async () => {
    const s = await setup();
    const mara = await s.create('Mara');
    const neri = await s.create('Neri');
    const kira = await s.create('Kira');
    const sena = await s.create('Sena');
    const zed = await s.create('Zed');
    const ari = await s.create('Ari');
    await s.connect('parent-of', mara.id, kira.id, { parentage: 'adopted' });
    await s.connect('parent-of', neri.id, kira.id);
    await s.connect('parent-of', mara.id, sena.id);
    await s.connect('parent-of', neri.id, sena.id);
    await s.connect('parent-of', mara.id, zed.id);
    await s.connect('sibling-of', kira.id, zed.id);
    await s.connect('sibling-of', kira.id, ari.id);
    const siblings = async (id: string) => (await s.view(id)).groups
      .find((group) => group.label === 'Family')?.sections.find((section) => section.label === 'Siblings')?.connections ?? [];

    expect(await siblings(kira.id)).toMatchObject([
      { kind: 'relation', entry: { name: 'Ari' } },
      { kind: 'sibling', entry: { name: 'Sena' }, half: false },
      { kind: 'sibling', entry: { name: 'Zed' }, half: true },
    ]);
    expect(await siblings(sena.id)).toMatchObject([
      { kind: 'sibling', entry: { name: 'Kira' }, half: false },
      { kind: 'sibling', entry: { name: 'Zed' }, half: true },
    ]);
    expect(await siblings(zed.id)).toMatchObject([
      { kind: 'sibling', entry: { name: 'Kira' }, half: true },
      { kind: 'sibling', entry: { name: 'Sena' }, half: true },
    ]);
    await s.call('POST', `${s.entryPath(sena.id)}/trash`);
    expect((await siblings(kira.id)).map((c) => c.entry.name)).toEqual(['Ari', 'Zed']);
    await s.call('POST', `${s.entryPath(mara.id)}/trash`);
    expect(await siblings(kira.id)).toMatchObject([
      { kind: 'relation', entry: { name: 'Ari' } },
      { kind: 'relation', entry: { name: 'Zed' } },
    ]);
    await s.call('POST', `${s.entryPath(mara.id)}/restore`);
    expect((await siblings(kira.id))[1]).toMatchObject({ kind: 'sibling', entry: { name: 'Zed' }, half: true });
  });

  it('lists active Entries that mention this Entry once each and follows text edits', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const saga = await s.create('Saga', 'note');
    const archive = await s.create('Archive', 'note');
    const mention = { type: 'mention', attrs: { id: kira.id, mentionSuggestionChar: '@' } };
    const save = async (id: string, content: unknown[]) => {
      const result = await s.call('PUT', `${s.entryPath(id)}/text`, { text: { type: 'doc', content: [{ type: 'paragraph', content }] } });
      expect(result.status).toBe(200);
    };
    await save(saga.id, [mention, mention]);
    await save(archive.id, [mention]);
    expect((await s.view(kira.id)).mentionedIn).toEqual([{ id: archive.id, name: 'Archive' }, { id: saga.id, name: 'Saga' }]);

    await s.call('POST', `${s.entryPath(archive.id)}/trash`);
    expect((await s.view(kira.id)).mentionedIn).toEqual([{ id: saga.id, name: 'Saga' }]);
    await s.call('POST', `${s.entryPath(archive.id)}/restore`);
    expect((await s.view(kira.id)).mentionedIn).toHaveLength(2);
    await save(saga.id, []);
    expect((await s.view(kira.id)).mentionedIn).toEqual([{ id: archive.id, name: 'Archive' }]);
  });
});
