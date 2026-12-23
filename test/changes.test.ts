// M11.3 Changes: what the World file keeps about every change of an Entry, reading it and restoring a text.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseWorldDate } from '../src/shared/calendar';
import type { EntryChange } from '../src/shared/changes';
import { testServer, worldServer, writeLegacyWorld } from './helpers';

const text = (words: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] });

/**
 * A World file as M12 left it (version 15). "ilya" was written before the Change Log existed (M6),
 * "kira" afterwards on a server, which also rescued a text of Jonas that was never applied.
 */
function m12World(dir: string): string {
  const path = join(dir, 'm12');
  mkdirSync(path);
  writeLegacyWorld(join(path, 'world.sqlite'), 15, (db) => {
    db.exec("INSERT INTO author_list (id, name) VALUES ('mara-id', 'Mara'), ('jonas-id', 'Jonas')");
    db.exec(`INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
      VALUES (1, 'm12', 'Kethra', 'GZ', 0, 'mara-id', '2026-12-01T10:00:00.000Z', '2026-12-01T10:00:00.000Z')`);
    const entry = db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
      VALUES (?, 'character', ?, ?, 'mara-id', ?, 'mara-id')`);
    entry.run('ilya', 'Ilya', '2026-12-01T10:00:00.000Z', '2026-12-02T10:00:00.000Z');
    entry.run('kira', 'Kira', '2026-12-09T10:00:00.000Z', '2026-12-09T12:00:00.000Z');
    const revision = db.prepare('INSERT INTO entry_revision (id, entry_id, doc, author, started_at, saved_at) VALUES (?, ?, ?, ?, ?, ?)');
    const saved = (id: number, entryId: string, words: string, author: string, at: string) =>
      revision.run(id, entryId, JSON.stringify(text(words)), author, at, at);
    saved(1, 'ilya', 'A pilot.', 'mara-id', '2026-12-01T10:00:00.000Z');
    saved(2, 'ilya', 'A retired pilot.', 'mara-id', '2026-12-02T10:00:00.000Z');
    saved(3, 'kira', 'A smuggler.', 'mara-id', '2026-12-09T11:00:00.000Z');
    saved(4, 'kira', 'Written offline.', 'jonas-id', '2026-12-09T11:30:00.000Z');
    saved(5, 'kira', 'A smuggler from Kethra.', 'mara-id', '2026-12-09T12:00:00.000Z');
    const current = db.prepare('INSERT INTO entry_text (entry_id, doc, plain) VALUES (?, ?, ?)');
    current.run('ilya', JSON.stringify(text('A retired pilot.')), 'A retired pilot.');
    current.run('kira', JSON.stringify(text('A smuggler from Kethra.')), 'A smuggler from Kethra.');
    const log = db.prepare(`INSERT INTO change_log (id, changed_at, author_id, entry_id, kind, revision_id, old_value, new_value)
      VALUES (?, ?, 'mara-id', ?, ?, ?, ?, ?)`);
    log.run(1, '2026-12-08T09:00:00.000Z', null, 'settings', null, null, null);
    log.run(2, '2026-12-09T10:00:00.000Z', 'kira', 'create', null, null, null);
    log.run(3, '2026-12-09T11:00:00.000Z', 'kira', 'text', 3, null, null);
    log.run(4, '2026-12-09T12:00:00.000Z', 'kira', 'text', 5, null, null);
    log.run(5, '2026-12-09T12:00:00.000Z', 'kira', 'canon_status', null, 'draft', 'canon');
  });
  return path;
}

async function openedM12World() {
  const s = testServer();
  await s.call('PUT', '/api/app/author', { name: 'Mara' });
  const path = m12World(s.worldsDir);
  expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(200);
  return { ...s, base: '/api/worlds/m12', db: s.worlds.db('m12') };
}

describe('World file (migration 16)', () => {
  it('tells rescued Revisions from those older than the Change Log and changes no row or text', async () => {
    const { db } = await openedM12World();
    expect(db.prepare('SELECT id, applied, restored_from FROM entry_revision ORDER BY id').all()).toEqual([
      { id: 1, applied: 1, restored_from: null },
      { id: 2, applied: 1, restored_from: null },
      { id: 3, applied: 1, restored_from: null },
      { id: 4, applied: 0, restored_from: null },
      { id: 5, applied: 1, restored_from: null },
    ]);
    expect(db.prepare('SELECT id, entry_id, doc, saved_at FROM entry_revision ORDER BY id').all()).toEqual([
      { id: 1, entry_id: 'ilya', doc: JSON.stringify(text('A pilot.')), saved_at: '2026-12-01T10:00:00.000Z' },
      { id: 2, entry_id: 'ilya', doc: JSON.stringify(text('A retired pilot.')), saved_at: '2026-12-02T10:00:00.000Z' },
      { id: 3, entry_id: 'kira', doc: JSON.stringify(text('A smuggler.')), saved_at: '2026-12-09T11:00:00.000Z' },
      { id: 4, entry_id: 'kira', doc: JSON.stringify(text('Written offline.')), saved_at: '2026-12-09T11:30:00.000Z' },
      { id: 5, entry_id: 'kira', doc: JSON.stringify(text('A smuggler from Kethra.')), saved_at: '2026-12-09T12:00:00.000Z' },
    ]);
    expect(db.prepare('SELECT entry_id, plain FROM entry_text ORDER BY entry_id').all()).toEqual([
      { entry_id: 'ilya', plain: 'A retired pilot.' }, { entry_id: 'kira', plain: 'A smuggler from Kethra.' },
    ]);
    expect(db.prepare('SELECT id, entry_id, kind, revision_id, old_value, new_value, details FROM change_log ORDER BY id').all()).toEqual([
      { id: 1, entry_id: null, kind: 'settings', revision_id: null, old_value: null, new_value: null, details: null },
      { id: 2, entry_id: 'kira', kind: 'create', revision_id: null, old_value: null, new_value: null, details: null },
      { id: 3, entry_id: 'kira', kind: 'text', revision_id: 3, old_value: null, new_value: null, details: null },
      { id: 4, entry_id: 'kira', kind: 'text', revision_id: 5, old_value: null, new_value: null, details: null },
      { id: 5, entry_id: 'kira', kind: 'canon_status', revision_id: null, old_value: 'draft', new_value: 'canon', details: null },
    ]);
    expect(db.prepare('SELECT count(*) AS n FROM ignored_link_suggestion').get()).toEqual({ n: 0 });
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('keeps every Revision applied in a World whose Change Log is still empty', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const path = m12World(s.worldsDir);
    const { DatabaseSync } = await import('node:sqlite');
    const file = new DatabaseSync(join(path, 'world.sqlite'));
    file.exec('DELETE FROM change_log');
    file.close();
    await s.call('POST', '/api/worlds/open', { path });
    expect(s.worlds.db('m12').prepare('SELECT count(*) AS n FROM entry_revision WHERE applied = 1').get()).toEqual({ n: 5 });
  });
});

type World = Awaited<ReturnType<typeof worldServer>>;
const changesOf = async (s: Pick<World, 'call' | 'base'>, id: string): Promise<EntryChange[]> => {
  const res = await s.call('GET', `${s.base}/entries/${id}/changes`);
  expect(res.status).toBe(200);
  return res.body.rows;
};
/** What the newest changes say, newest first. */
const newest = async (s: World, id: string, count = 1) => (await changesOf(s, id)).slice(0, count).map((c) => c.details);
const exact = (words: string) => {
  const date = parseWorldDate(words);
  if ('error' in date) throw new Error(`${words}: ${date.error}`);
  return { kind: 'date' as const, date: date.value, precision: 'exact' as const };
};

describe('Old and new values', () => {
  it('names and Aliases', async () => {
    const s = await worldServer('Mara');
    const kael = await s.create('Kael Varos');
    await s.switchAuthor('Jonas');
    await s.call('PATCH', `${s.base}/entries/${kael.id}`, { name: 'Kael Corrin', aliases: ['The Baron'] });
    await s.call('PATCH', `${s.base}/entries/${kael.id}`, { aliases: ['The Baron', 'Red Kael'] });
    expect((await changesOf(s, kael.id)).map(({ kind, authorName, details }) => ({ kind, authorName, details }))).toEqual([
      { kind: 'alias', authorName: 'Jonas', details: { type: 'aliases', old: ['The Baron'], new: ['The Baron', 'Red Kael'] } },
      { kind: 'alias', authorName: 'Jonas', details: { type: 'aliases', old: [], new: ['The Baron'] } },
      { kind: 'rename', authorName: 'Jonas', details: { type: 'name', old: 'Kael Varos', new: 'Kael Corrin' } },
      { kind: 'create', authorName: 'Mara', details: null },
    ]);
  });

  it('Lifespan, Existence and Event date', async () => {
    const s = await worldServer();
    const first = { start: exact('50161'), end: { kind: 'open' } };
    const second = { start: exact('50161'), end: exact('3.50210') };
    for (const [typeId, time] of [['character', 'lifespan'], ['state', 'existence'], ['event', 'eventDate']] as const) {
      const entry = await s.create(`Some ${typeId}`, typeId);
      const path = `${s.base}/entries/${entry.id}/time-span`;
      expect((await s.call('PUT', path, first)).status).toBe(200);
      expect((await s.call('PUT', path, second)).status).toBe(200);
      expect((await s.call('DELETE', path)).status).toBe(200);
      expect(await newest(s, entry.id, 3)).toEqual([
        { type: 'time', time, old: second, new: null },
        { type: 'time', time, old: first, new: second },
        { type: 'time', time, old: null, new: first },
      ]);
    }
  });

  it('Field values, with the names of the options and the unit', async () => {
    const s = await worldServer();
    const kethra = await s.create('Kethra', 'place');
    const types = (await s.call('GET', `${s.base}/types`)).body;
    const kind = types.fields.find((f: { typeId: string; key: string }) => f.typeId === 'place' && f.key === 'place-kind');
    const options = types.lists.find((l: { id: string }) => l.id === kind.listId).options;
    const [planet, moon] = ['planet', 'moon'].map((key) => options.find((o: { key: string }) => o.key === key));
    const path = `${s.base}/entries/${kethra.id}/fields/${kind.id}`;
    await s.call('PUT', path, { value: [planet.id] });
    await s.call('PUT', path, { value: [moon.id] });
    const field = { id: kind.id, key: kind.key, name: null, kind: 'choice', unit: '' };
    expect(await newest(s, kethra.id, 2)).toEqual([
      { type: 'field_value', field, old: [{ id: planet.id, key: 'planet', name: null }], new: [{ id: moon.id, key: 'moon', name: null }] },
      { type: 'field_value', field, old: null, new: [{ id: planet.id, key: 'planet', name: null }] },
    ]);
  });

  it('an Extra Field stays readable after it was deleted with its options', async () => {
    const s = await worldServer();
    const kael = await s.create('Kael');
    const path = `${s.base}/entries/${kael.id}/fields`;
    const added = (await s.call('POST', path, { name: 'Mood', kind: 'choice', options: ['Calm', 'Angry'], onAllOfType: false })).body.entry;
    const mood = added.extraFields[0];
    const options = s.worlds.db(s.world.id).prepare('SELECT id, name FROM choice_option WHERE list_id = ? ORDER BY position')
      .all(mood.listId) as Array<{ id: string; name: string }>;
    const angry = { id: options[1]!.id, key: null, name: 'Angry' };
    await s.call('PUT', `${path}/${mood.id}`, { value: [angry.id] });
    await s.call('PATCH', `${path}/${mood.id}`, { name: 'Temper' });
    await s.call('DELETE', `${path}/${mood.id}`);
    const before = { id: mood.id, key: null, name: 'Mood', kind: 'choice', unit: '' };
    const after = { ...before, name: 'Temper' };
    expect(await newest(s, kael.id, 4)).toEqual([
      { type: 'field_deleted', field: after, old: [angry] },
      { type: 'field_changed', old: before, new: after },
      { type: 'field_value', field: before, old: null, new: [angry] },
      { type: 'field_added', field: before },
    ]);
    const mass = (await s.call('POST', path, { name: 'Mass', kind: 'number', unit: 'kg', onAllOfType: false })).body.entry.extraFields[0];
    await s.call('PUT', `${path}/${mass.id}`, { value: 80 });
    await s.call('PATCH', `${path}/${mass.id}`, { unit: 't' });
    const inKg = { id: mass.id, key: null, name: 'Mass', kind: 'number', unit: 'kg' };
    expect(await newest(s, kael.id, 2)).toEqual([
      { type: 'field_changed', old: inKg, new: { ...inKg, unit: 't' } },
      { type: 'field_value', field: inKg, old: null, new: 80 },
    ]);
  });
});

describe('Old and new values of Relations', () => {
  const plain = { certainty: 'confirmed', role: '', parentage: null, timeSpan: null };

  it('one row at each Entry from its side: added, changed, deleted', async () => {
    const s = await worldServer();
    const kael = await s.create('Kael');
    const navy = await s.create('Kethran Navy', 'organization');
    const relation = (await s.call('POST', `${s.base}/relations`, { typeId: 'member-of', sourceId: kael.id, targetId: navy.id })).body;
    await s.call('PATCH', `${s.base}/relations/${relation.id}`, { role: 'Commander', certainty: 'rumor' });
    await s.call('DELETE', `${s.base}/relations/${relation.id}`);
    const commander = { ...plain, role: 'Commander', certainty: 'rumor' };
    const seenBy = (side: string, entry: { id: string; name: string }) => {
      const head = { type: 'relation', relationId: relation.id, relationType: { id: 'member-of', key: 'member-of', name: null, side },
        entry: { id: entry.id, name: entry.name } };
      return [{ ...head, old: commander, new: null }, { ...head, old: plain, new: commander }, { ...head, old: null, new: plain }];
    };
    expect(await newest(s, kael.id, 3)).toEqual(seenBy('forward', navy));
    expect(await newest(s, navy.id, 3)).toEqual(seenBy('backward', kael));
  });

  it('a two-way Relation reads the same on both sides, and a replaced one is logged as deleted', async () => {
    const s = await worldServer();
    const [kael, mira] = [await s.create('Kael'), await s.create('Mira')];
    await s.call('POST', `${s.base}/relations`, { typeId: 'friend-of', sourceId: kael.id, targetId: mira.id });
    for (const id of [kael.id, mira.id]) expect(await newest(s, id)).toMatchObject([{ relationType: { side: 'forward' } }]);

    const [port, kethra, andara] = [await s.create('Port Vale', 'place'), await s.create('Kethra', 'place'), await s.create('Andara', 'place')];
    await s.call('POST', `${s.base}/relations`, { typeId: 'located-in', sourceId: port.id, targetId: kethra.id });
    await s.call('POST', `${s.base}/relations`, { typeId: 'located-in', sourceId: port.id, targetId: andara.id, replace: true });
    expect(await newest(s, port.id, 2)).toMatchObject([
      { entry: { name: 'Andara' }, old: null, new: plain }, { entry: { name: 'Kethra' }, old: plain, new: null },
    ]);
    expect(await newest(s, kethra.id)).toMatchObject([{ entry: { name: 'Port Vale' }, old: plain, new: null }]);
  });

  it('stays readable after the Relation Type and the other Entry are gone', async () => {
    const s = await worldServer();
    const [kael, mira] = [await s.create('Kael'), await s.create('Mira')];
    const types = (await s.call('POST', `${s.base}/relation-types`, {
      groupId: 'personal', directed: true, forwardName: 'owes', backwardName: 'is owed by', sourceTypes: ['character'], targetTypes: ['character'],
    })).body.types;
    const owes = types.find((type: { forwardName: string }) => type.forwardName === 'owes');
    await s.call('POST', `${s.base}/relations`, { typeId: owes.id, sourceId: kael.id, targetId: mira.id });
    await s.call('DELETE', `${s.base}/relation-types/${owes.id}?force=1`);
    await s.call('POST', `${s.base}/entries/${mira.id}/trash`);
    await s.call('DELETE', `${s.base}/trash/${mira.id}`);
    const seen = { relationType: { id: owes.id, key: null, name: 'owes', side: 'forward' }, entry: { id: mira.id, name: 'Mira' } };
    expect(await newest(s, kael.id, 2)).toMatchObject([{ ...seen, old: plain, new: null }, { ...seen, old: null, new: plain }]);
  });
});
