import { describe, expect, it } from 'vitest';
import type { EntryNeighborhood, NewRelationInput, WorldRelationTypes } from '../src/shared/api';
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
  const network = async (id: string, mentions = false): Promise<EntryNeighborhood> => {
    const result = await s.call('GET', `${s.base}/entries/${id}/network${mentions ? '?mentions=1' : ''}`);
    expect(result.status).toBe(200);
    return result.body;
  };
  const mention = (id: string) => ({ type: 'mention', attrs: { id, mentionSuggestionChar: '@' } });
  const write = async (id: string, content: unknown[]) => {
    const result = await s.call('PUT', `${s.base}/entries/${id}/text`, { text: { type: 'doc', content: [{ type: 'paragraph', content }] } });
    expect(result.status).toBe(200);
  };
  const names = (n: EntryNeighborhood) => n.entries.map((entry) => entry.name);
  return { ...s, catalog, connect, network, mention, write, names };
}

describe('Network: neighbors of an Entry', () => {
  it('gives the Entry, its neighbors over Relations and the Relations between all of them', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const mara = await s.create('Mara');
    const rebellion = await s.create('Rebellion', 'organization');
    const kethra = await s.create('Kethra IV', 'place');
    const tovan = await s.create('Tovan');
    const parent = await s.connect('parent-of', mara.id, kira.id, { parentage: 'adopted' });
    const member = await s.connect('member-of', kira.id, rebellion.id, { certainty: 'rumor', role: 'Commander' });
    await s.connect('comes-from', kira.id, kethra.id);
    // Between two neighbors: shown too, so the picture is complete from the start.
    const maraMember = await s.connect('member-of', mara.id, rebellion.id);
    // Only a neighbor of a neighbor: not part of Kira's network yet.
    await s.connect('member-of', tovan.id, rebellion.id);

    const n = await s.network(kira.id);
    expect(n.entryId).toBe(kira.id);
    expect(s.names(n)).toEqual(['Kethra IV', 'Kira', 'Mara', 'Rebellion']);
    expect(n.entries.find((entry) => entry.id === rebellion.id)).toEqual({ id: rebellion.id, typeId: 'organization', name: 'Rebellion' });
    expect(n.lines).toHaveLength(4);
    expect(n.lines).toContainEqual({
      kind: 'relation', id: member.id, typeId: member.typeId, sourceId: kira.id, targetId: rebellion.id,
      certainty: 'rumor', role: 'Commander', parentage: null, appliesAtPresent: true,
    });
    expect(n.lines).toContainEqual(expect.objectContaining({ id: parent.id, sourceId: mara.id, targetId: kira.id, parentage: 'adopted' }));
    expect(n.lines).toContainEqual(expect.objectContaining({ id: maraMember.id }));

    const fromRebellion = await s.network(rebellion.id);
    expect(s.names(fromRebellion)).toEqual(['Kira', 'Mara', 'Rebellion', 'Tovan']);
  });

  it('adds Mentions in both directions only when asked', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const saga = await s.create('Saga', 'note');
    const ship = await s.create('Vigilant', 'vehicle');
    const mara = await s.create('Mara');
    await s.connect('parent-of', mara.id, kira.id);
    await s.write(saga.id, [s.mention(kira.id), s.mention(mara.id)]);
    await s.write(kira.id, [s.mention(ship.id), s.mention(mara.id)]);

    expect(s.names(await s.network(kira.id))).toEqual(['Kira', 'Mara']);
    const n = await s.network(kira.id, true);
    expect(s.names(n)).toEqual(['Kira', 'Mara', 'Saga', 'Vigilant']);
    const mentions = n.lines.filter((line) => line.kind === 'mention');
    expect(mentions).toHaveLength(4);
    expect(mentions).toContainEqual({ kind: 'mention', sourceId: saga.id, targetId: kira.id });
    expect(mentions).toContainEqual({ kind: 'mention', sourceId: kira.id, targetId: ship.id });
    // Between two neighbors, like Relations.
    expect(mentions).toContainEqual({ kind: 'mention', sourceId: saga.id, targetId: mara.id });
  });

  it('leaves out Entries in the Trash and brings them back when restored', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const mara = await s.create('Mara');
    const saga = await s.create('Saga', 'note');
    await s.connect('parent-of', mara.id, kira.id);
    await s.write(saga.id, [s.mention(kira.id)]);
    await s.call('POST', `${s.base}/entries/${mara.id}/trash`);
    await s.call('POST', `${s.base}/entries/${saga.id}/trash`);

    const n = await s.network(kira.id, true);
    expect(s.names(n)).toEqual(['Kira']);
    expect(n.lines).toEqual([]);
    expect((await s.call('GET', `${s.base}/entries/${mara.id}/network`)).status).toBe(404);

    await s.call('POST', `${s.base}/entries/${mara.id}/restore`);
    expect(s.names(await s.network(kira.id, true))).toEqual(['Kira', 'Mara']);
  });

  it('answers 404 for an Entry that does not exist', async () => {
    const s = await setup();
    expect((await s.call('GET', `${s.base}/entries/nope/network`)).status).toBe(404);
  });
});
