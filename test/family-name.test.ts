import { describe, expect, it } from 'vitest';
import type { ConnectionEntry, NewRelationInput, SearchResult } from '../src/shared/api';
import { changesFamilyName } from '../src/shared/family-name';
import { worldServer } from './helpers';

async function setup() {
  const s = await worldServer();
  const root = await s.create('Kael Varos');
  const path = (id: string) => `${s.base}/entries/${id}`;
  const family = path(root.id) + '/family-name';
  const connect = async (typeId: string, a: ConnectionEntry, b: ConnectionEntry, options: Partial<NewRelationInput> = {}) => {
    const response = await s.call('POST', s.base + '/relations', { typeId, sourceId: a.id, targetId: b.id, ...options });
    expect(response.status).toBe(201);
  };
  const entry = async (id: string) => (await s.call('GET', path(id))).body;
  const log = () => s.worlds.db(s.world.id).prepare("SELECT entry_id FROM change_log WHERE kind = 'rename' ORDER BY rowid").all();
  return { ...s, root, path, family, connect, entry, log };
}

describe('Family Name', () => {
  it('only considers a different last word on a multi-word Character name', () => {
    for (const [from, to] of [
      ['Kael', 'Kael Varos'], ['Kael Varos', 'Kael'], ['Kael Varos', 'Neri Varos'],
      ['Kael Varos', ' Kael   VARÓS '], ['Kael Varo\u0301s', 'Kael varos'],
    ] as const) expect(changesFamilyName('character', from, to)).toBe(false);
    expect(changesFamilyName('place', 'Kael Varos', 'Kael Varosh')).toBe(false);
    expect(changesFamilyName('character', 'Kael van Varos', 'Neri Varosh')).toBe(true);
  });

  it('takes the shortest Family path in either direction, across other names, cycles and past rumors', async () => {
    const s = await setup();
    const mira = await s.create('Mira Tannen');
    const lio = await s.create('Lio Aren VÁROS');
    const parent = await s.create('Aren Varos');
    const hidden = await s.create('Hidden Varos');
    const place = await s.create('Port Varos', 'place');
    const outsider = await s.create('Other Varos');
    const visitor = await s.create('Varos');
    await s.connect('married-to', mira, s.root, {
      certainty: 'rumor', timeSpan: { start: { kind: 'unknown' }, end: { kind: 'unknown' } },
    });
    await s.connect('parent-of', mira, lio, { certainty: 'disputed' });
    await s.connect('sibling-of', mira, parent);
    await s.connect('parent-of', parent, s.root);
    await s.connect('parent-of', lio, visitor);
    await s.connect('partner-of', s.root, hidden);
    await s.connect('parent-of', hidden, outsider);
    await s.call('POST', s.path(hidden.id) + '/trash');
    await s.connect('friend-of', s.root, outsider);
    expect((await s.call('PATCH', s.base + '/relation-types/lives-in', { groupId: 'family' })).status).toBe(200);
    await s.connect('lives-in', s.root, place);
    await s.connect('lives-in', outsider, place);
    expect((await s.call('GET', s.family)).body).toEqual([
      { id: parent.id, name: parent.name, relation: 'parent of', certainty: 'confirmed', via: s.root.name },
      { id: lio.id, name: lio.name, relation: 'child of', certainty: 'disputed', via: mira.name },
    ]);
  });

  it('follows the current Relation Group and custom labels, keeping Mentions searchable through Undo', async () => {
    const s = await setup();
    const relative = await s.create('Vera Varos');
    const note = await s.create('Archive', 'note');
    await s.connect('mentor-of', s.root, relative);
    expect((await s.call('GET', s.family)).body).toEqual([]);
    await s.call('PATCH', s.base + '/relation-types/mentor-of', { groupId: 'family', backwardName: 'ward of' });
    expect((await s.call('GET', s.family)).body).toMatchObject([{ id: relative.id, relation: 'ward of' }]);
    const content = [s.root, relative].map(({ id }) => ({ type: 'mention', attrs: { id, mentionSuggestionChar: '@' } }));
    await s.call('PUT', s.path(note.id) + '/text', { text: { type: 'doc', content: [{ type: 'paragraph', content }] } });
    const search = async () => (await s.call('GET', s.base + '/search?q=Varosh')).body as SearchResult;
    const input = { from: s.root.name, to: 'Kael Varosh', relatives: [{ id: relative.id, name: relative.name }] };
    expect((await s.call('POST', s.family, input)).status).toBe(200);
    const excerpt = (await search()).hits.find((h) => h.entry.id === note.id)?.excerpt;
    expect(excerpt).toContain('Kael Varosh');
    expect(excerpt).toContain('Vera Varosh');
    expect((await s.call('POST', s.family, { ...input, undo: true })).status).toBe(200);
    expect((await search()).hits).toEqual([]);
  });

  it('keeps middle names and Aliases, records every edit and restores original spellings together', async () => {
    const s = await setup();
    const lio = await s.create('Lio  Aren Város');
    const other = await s.create('Neri Varos');
    await s.connect('parent-of', s.root, lio);
    await s.connect('sibling-of', lio, other);
    await s.call('PATCH', s.path(lio.id), { aliases: ['Lio Varos'] });
    await s.switchAuthor('Tarin');
    const input = { from: s.root.name, to: 'Kael Varosh', relatives: [{ id: lio.id, name: lio.name }] };
    expect((await s.call('POST', s.family, input)).status).toBe(200);
    expect(await s.entry(s.root.id)).toMatchObject({ name: input.to, updatedBy: 'Tarin' });
    expect(await s.entry(lio.id)).toMatchObject({ name: 'Lio  Aren Varosh', aliases: ['Lio Varos'], updatedBy: 'Tarin' });
    expect((await s.entry(other.id)).name).toBe(other.name);
    expect(s.log()).toEqual([{ entry_id: s.root.id }, { entry_id: lio.id }]);
    expect((await s.call('POST', s.family, { ...input, undo: true })).status).toBe(200);
    expect((await s.entry(s.root.id)).name).toBe(s.root.name);
    expect((await s.entry(lio.id)).name).toBe(lio.name);
    expect(s.log()).toHaveLength(4);
  });

  it('rolls back stale selections, alias collisions and Undo after a later rename', async () => {
    const s = await setup();
    const child = await s.create('Lio Varos');
    const input = { from: s.root.name, to: 'Kael Varosh', relatives: [{ id: child.id, name: child.name }] };
    expect((await s.call('POST', s.family, input)).status).toBe(409);
    await s.connect('parent-of', s.root, child);
    await s.call('PATCH', s.path(child.id), { aliases: ['Lio Varosh'] });
    expect((await s.call('POST', s.family, input)).body.error.code).toBe('alias_same_as_name');
    expect((await s.entry(s.root.id)).name).toBe(s.root.name);
    expect(s.log()).toEqual([]);
    await s.call('PATCH', s.path(child.id), { aliases: [] });
    expect((await s.call('POST', s.family, input)).status).toBe(200);
    await s.call('PATCH', s.path(child.id), { name: 'Lee Varosh' });
    expect((await s.call('POST', s.family, { ...input, undo: true })).status).toBe(409);
    expect((await s.entry(s.root.id)).name).toBe(input.to);
    expect((await s.entry(child.id)).name).toBe('Lee Varosh');
  });
});
