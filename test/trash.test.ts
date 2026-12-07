// The Trash page's server side (M5.4a): list what is in the Trash, Delete Forever
// one Entry, Empty Trash. Restore exists since M1. Called the way the interface calls it.

import { describe, expect, it } from 'vitest';
import type { TrashedEntry, WorldRelationTypes } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import type { TextDoc, TextNode } from '../src/shared/text';
import { worldServer } from './helpers';

const p = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const txt = (text: string): TextNode => ({ type: 'text', text });
const at = (id: string): TextNode => ({ type: 'mention', attrs: { id, mentionSuggestionChar: '@' } });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

async function setup(author = 'Mara') {
  const s = await worldServer(author);
  const entryPath = (id: string) => `${s.base}/entries/${id}`;
  const trash = (id: string) => s.call('POST', `${entryPath(id)}/trash`);
  const listTrash = async () => (await s.call('GET', `${s.base}/trash`)).body as TrashedEntry[];
  const trashCount = async () => (await s.call('GET', `${s.base}/trash/count`)).body.count as number;
  const deleteForever = (id: string) => s.call('DELETE', `${s.base}/trash/${id}`);
  const emptyTrash = () => s.call('DELETE', `${s.base}/trash`);
  const entry = async (id: string) => (await s.call('GET', entryPath(id))).body;
  const write = (id: string, d: TextDoc) => s.call('PUT', `${entryPath(id)}/text`, { text: d });
  const connect = async (key: string, sourceId: string, targetId: string) => {
    const rt = (await s.call('GET', `${s.base}/relation-types`)).body as WorldRelationTypes;
    const typeId = rt.types.find((t) => t.key === key)!.id;
    return s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId });
  };
  const names = async (q: string) =>
    (await s.call('GET', `${s.base}/search?q=${encodeURIComponent(q)}`)).body.hits.map((h: { entry: { name: string } }) => h.entry.name);
  return { ...s, entryPath, trash, listTrash, trashCount, deleteForever, emptyTrash, entry, write, connect, names };
}

describe('listing the Trash', () => {
  it('shows each Entry in the Trash with type, name, when and by whom, newest first, and the count', async () => {
    const s = await setup('Mara');
    const kira = await s.create('Kira');
    const kethra = await s.create('Kethra IV', 'place');
    await s.create('Aren');
    expect(await s.listTrash()).toEqual([]);
    expect(await s.trashCount()).toBe(0);

    await s.trash(kira.id);
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    await s.trash(kethra.id);

    const list = await s.listTrash();
    expect(list.map((e) => [e.id, e.typeId, e.name, e.trashedBy])).toEqual([
      [kethra.id, 'place', 'Kethra IV', 'Jonas'],
      [kira.id, 'character', 'Kira', 'Mara'],
    ]);
    expect(list[0]!.trashedAt >= list[1]!.trashedAt).toBe(true);
    expect(await s.trashCount()).toBe(2);
  });
});

describe('Delete Forever', () => {
  it('removes the Entry with its Fields, Aliases, Favorite, time and all its Relations', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const aren = await s.create('Aren');
    const guild = await s.create('Ash Guild', 'organization');
    await s.call('PATCH', s.entryPath(kira.id), { aliases: ['The Ash'] });
    await s.call('PUT', `${s.entryPath(kira.id)}/favorite`);
    const born = parseWorldDate('50120');
    if ('error' in born) throw new Error(born.error);
    const life = { start: { kind: 'date', date: born.value, precision: 'exact' }, end: { kind: 'open' } };
    expect((await s.call('PUT', `${s.entryPath(kira.id)}/time-span`, life)).status).toBe(200);
    await s.write(kira.id, doc(p(txt('Born on a ship.'))));
    expect((await s.connect('parent-of', kira.id, aren.id)).status).toBe(201);
    expect((await s.connect('member-of', kira.id, guild.id)).status).toBe(201);
    await s.trash(kira.id);

    expect((await s.deleteForever(kira.id)).status).toBe(200);

    expect((await s.call('GET', s.entryPath(kira.id))).status).toBe(404);
    expect(await s.listTrash()).toEqual([]);
    expect((await s.call('GET', `${s.entryPath(aren.id)}/relations`)).body).toEqual([]);
    expect((await s.call('GET', `${s.entryPath(guild.id)}/relations`)).body).toEqual([]);
    expect(await s.names('Ash')).toEqual(['Ash Guild']);
    expect((await s.call('GET', `${s.base}/entries`)).body.map((e: { name: string }) => e.name).sort()).toEqual(['Aren', 'Ash Guild']);
  });

  it('refuses Entries that are not in the Trash', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const res = await s.deleteForever(kira.id);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('entry_not_in_trash');
    expect((await s.entry(kira.id)).name).toBe('Kira');
    expect((await s.deleteForever('nope')).status).toBe(404);
  });
});

describe('Mentions of an Entry deleted forever', () => {
  it('keep its last name in other texts without counting as an edit, and the search still finds it', async () => {
    const s = await setup('Mara');
    const kira = await s.create('Kira');
    const log = await s.create('Ship log', 'note');
    await s.write(log.id, doc(p(txt('Captain '), at(kira.id), txt(' left.'))));
    await s.call('PATCH', s.entryPath(kira.id), { name: 'Kira Vos' });
    await s.trash(kira.id);
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const before = await s.entry(log.id);

    await s.deleteForever(kira.id);

    const after = await s.entry(log.id);
    expect(after.text.content[0].content[1]).toEqual({
      type: 'mention',
      attrs: { id: kira.id, mentionSuggestionChar: '@', deletedName: 'Kira Vos' },
    });
    expect(after.mentioned).toEqual([]);
    expect(after).toMatchObject({ updatedBy: 'Mara', updatedAt: before.updatedAt });
    expect(await s.names('Kira Vos')).toEqual(['Ship log']);
  });
});

describe('Empty Trash', () => {
  it('deletes everything in the Trash in one step and leaves other Entries alone', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const aren = await s.create('Aren');
    const keep = await s.create('Lio');
    await s.write(keep.id, doc(p(at(kira.id), txt(' and '), at(aren.id))));
    await s.connect('parent-of', kira.id, aren.id);
    await s.trash(kira.id);
    await s.trash(aren.id);
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const before = await s.entry(keep.id);

    const res = await s.emptyTrash();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: 2 });

    expect(await s.listTrash()).toEqual([]);
    expect(await s.trashCount()).toBe(0);
    expect((await s.call('GET', `${s.base}/entries`)).body.map((e: { name: string }) => e.name)).toEqual(['Lio']);
    const names = (await s.entry(keep.id)).text.content[0].content
      .filter((n: TextNode) => n.type === 'mention')
      .map((n: TextNode) => n.attrs?.deletedName);
    expect(names).toEqual(['Kira', 'Aren']);
    expect(await s.entry(keep.id)).toMatchObject({ updatedBy: 'Mara', updatedAt: before.updatedAt });
    expect(await s.names('Kira')).toEqual(['Lio']);
    expect((await s.emptyTrash()).body).toEqual({ deleted: 0 });
  });
});

describe('Restore after Delete Forever', () => {
  it('brings back another Entry from the Trash as it was, its Relations and text included', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const aren = await s.create('Aren');
    const lio = await s.create('Lio');
    await s.write(aren.id, doc(p(txt('Son of '), at(kira.id))));
    await s.connect('parent-of', aren.id, lio.id);
    await s.connect('parent-of', kira.id, aren.id);
    await s.trash(kira.id);
    await s.trash(aren.id);

    await s.deleteForever(kira.id);
    const restored = await s.call('POST', `${s.entryPath(aren.id)}/restore`);

    expect(restored.status).toBe(200);
    expect(restored.body).toMatchObject({ name: 'Aren', trashedAt: null });
    expect(restored.body.text.content[0].content[1].attrs).toMatchObject({ id: kira.id, deletedName: 'Kira' });
    const relations = (await s.call('GET', `${s.entryPath(aren.id)}/relations`)).body;
    expect(relations).toHaveLength(1);
    expect(await s.listTrash()).toEqual([]);
  });
});
