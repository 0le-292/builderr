// Relation Types, Relation Groups and Relations (M2.1). Everything is called the way
// the interface calls the internal server.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS } from '../src/server/db/migrations';
import type { FieldDef, RelationTypeInfo, WorldRelationTypes, WorldTypes } from '../src/shared/api';
import { testServer, worldServer } from './helpers';

type S = Awaited<ReturnType<typeof worldServer>>;

const relationTypes = async (s: S): Promise<WorldRelationTypes> => (await s.call('GET', `${s.base}/relation-types`)).body;
const typeByKey = (rt: WorldRelationTypes, key: string): RelationTypeInfo => rt.types.find((ty) => ty.key === key)!;

describe('start list', () => {
  it('a new world comes with eight groups in order', async () => {
    const s = await worldServer();
    const rt = await relationTypes(s);
    expect(rt.groups.map((g) => g.key)).toEqual(['family', 'personal', 'organization', 'places', 'economy', 'diplomacy', 'events', 'general']);
    expect(rt.groups.every((g) => g.name === null)).toBe(true);
  });

  it('has directed and two-way types with their rules', async () => {
    const s = await worldServer();
    const rt = await relationTypes(s);
    const family = rt.groups.find((g) => g.key === 'family')!;
    expect(rt.types.filter((ty) => ty.groupId === family.id).map((ty) => ty.key)).toEqual(['parent-of', 'married-to', 'partner-of', 'sibling-of']);
    expect(typeByKey(rt, 'parent-of')).toMatchObject({
      directed: true,
      sourceTypes: ['character'],
      targetTypes: ['character'],
      noCycles: true,
      singleTarget: false,
      hasParentage: true,
      forwardName: null,
      backwardName: null,
      relationCount: 0,
    });
    expect(typeByKey(rt, 'allied-with')).toMatchObject({ directed: false, sourceTypes: ['organization', 'state'], targetTypes: ['organization', 'state'] });
    expect(typeByKey(rt, 'located-in')).toMatchObject({ noCycles: true, singleTarget: true, hasParentage: false });
    expect(typeByKey(rt, 'has-capital')).toMatchObject({ noCycles: false, singleTarget: true });
    expect(typeByKey(rt, 'owns').targetTypes).toEqual(['place', 'organization', 'vehicle', 'item']);
    const successor = typeByKey(rt, 'successor-of');
    expect(successor.sourceTypes).toHaveLength(11);
    expect(successor.sourceTypes).not.toContain('note');
    expect(rt.types).toHaveLength(34);
  });

  it('characters, places and states get their start Reference Fields', async () => {
    const s = await worldServer();
    const types: WorldTypes = (await s.call('GET', `${s.base}/types`)).body;
    const rt = await relationTypes(s);
    const refs = (typeId: string) =>
      types.fields
        .filter((f: FieldDef) => f.typeId === typeId && f.kind === 'reference')
        .map((f) => [f.key, rt.types.find((ty) => ty.id === f.relationTypeId)!.key, f.direction]);
    expect(refs('character')).toEqual([
      ['species', 'is-a', 'source'],
      ['homeworld', 'comes-from', 'source'],
    ]);
    expect(refs('place')).toEqual([['located-in', 'located-in', 'source']]);
    expect(refs('state')).toEqual([['capital', 'has-capital', 'source']]);
    expect(typeByKey(rt, 'is-a').fieldCount).toBe(1);
  });
});

describe('a world from M1', () => {
  /** Writes a World file exactly as M1 (structure version 6) saved it, with an own type and changed Templates. */
  function m1World(dir: string): string {
    const path = join(dir, 'Old');
    mkdirSync(path);
    const db = new DatabaseSync(join(path, 'world.sqlite'));
    MIGRATIONS.slice(0, 6).forEach((step, v) => {
      step(db);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
    const t = '2026-12-01T10:00:00.000Z';
    db.prepare(`INSERT INTO world VALUES (1, 'old-world', 'Old', 'GZ', 50214, 'Mara', ?, ?)`).run(t, t);
    db.prepare(`INSERT INTO entry_type VALUES ('droid', 'character', 'Droid', 12)`).run();
    db.prepare(`INSERT INTO field (id, type_id, entry_id, key, name, kind, list_id, multiple, unit, position)
                VALUES ('droid.gender', 'droid', NULL, 'gender', NULL, 'text', NULL, 0, '', 0)`).run();
    db.prepare(`UPDATE field SET name = 'Rank' WHERE id = 'character.title'`).run();
    db.prepare(`INSERT INTO field (id, type_id, entry_id, key, name, kind, list_id, multiple, unit, position)
                VALUES ('own-species', 'character', NULL, NULL, 'Species', 'text', NULL, 0, '', 3)`).run();
    db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by) VALUES ('kira', 'character', 'Kira', ?, 'Mara', ?, 'Mara')`).run(t, t);
    db.prepare(`INSERT INTO field_value VALUES ('kira', 'own-species', '"Human"')`).run();
    db.close();
    return path;
  }

  it('gets the start list and the start Reference Fields, and keeps its own Templates and values', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const opened = await s.call('POST', '/api/worlds/open', { path: m1World(s.worldsDir) });
    expect(opened.status).toBe(200);
    const base = `/api/worlds/${opened.body.id}`;

    const rt: WorldRelationTypes = (await s.call('GET', `${base}/relation-types`)).body;
    expect(rt.groups).toHaveLength(8);
    expect(rt.types).toHaveLength(34);

    const types: WorldTypes = (await s.call('GET', `${base}/types`)).body;
    const template = (typeId: string) => types.fields.filter((f) => f.typeId === typeId).map((f) => f.name ?? f.key);
    expect(template('character')).toEqual(['gender', 'occupation', 'Rank', 'Species', 'species', 'homeworld']);
    expect(template('droid')).toEqual(['gender', 'species', 'homeworld']);
    expect(template('state')).toEqual(['government', 'population', 'currency', 'capital']);

    const kira = (await s.call('GET', `${base}/entries/kira`)).body;
    expect(kira.values).toEqual({ 'own-species': 'Human' });
    expect((await s.call('GET', `${base}/search?q=Human`)).body.hits.map((h: { entry: { name: string } }) => h.entry.name)).toEqual(['Kira']);
  });
});

/** A world with a few Entries and a helper to connect them by Relation Type key. */
async function cast(author = 'Mara') {
  const s = await worldServer(author);
  const rt = await relationTypes(s);
  const id = (key: string) => typeByKey(rt, key).id;
  const connect = (key: string, sourceId: string, targetId: string, extra: Record<string, unknown> = {}) =>
    s.call('POST', `${s.base}/relations`, { typeId: id(key), sourceId, targetId, ...extra });
  const relationsOf = async (entryId: string) => (await s.call('GET', `${s.base}/entries/${entryId}/relations`)).body;
  const entry = async (entryId: string) => (await s.call('GET', `${s.base}/entries/${entryId}`)).body;
  return { ...s, rt, id, connect, relationsOf, entry };
}

describe('creating a Relation', () => {
  it('stores it once and both Entries see it', async () => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    const res = await s.connect('parent-of', mara.id, kira.id, { parentage: 'adopted' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ sourceId: mara.id, targetId: kira.id, certainty: 'confirmed', role: '', parentage: 'adopted', createdBy: 'Mara' });
    expect(await s.relationsOf(kira.id)).toEqual([res.body]);
    expect(await s.relationsOf(mara.id)).toEqual([res.body]);
  });

  it('fills in certainty, role and parentage', async () => {
    const s = await cast();
    const kira = await s.create('Kira');
    const rebellion = await s.create('Rebellion', 'organization');
    const member = await s.connect('member-of', kira.id, rebellion.id, { role: '  Commander ', certainty: 'rumor' });
    expect(member.body).toMatchObject({ role: 'Commander', certainty: 'rumor', parentage: null });
    const mara = await s.create('Mara');
    expect((await s.connect('parent-of', mara.id, kira.id)).body.parentage).toBe('biological');
  });

  it('counts as an edit of both Entries', async () => {
    const s = await cast('Mara');
    const a = await s.create('Ilya');
    const b = await s.create('Aren');
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    await s.connect('friend-of', a.id, b.id);
    expect((await s.entry(a.id)).updatedBy).toBe('Jonas');
    expect((await s.entry(b.id)).updatedBy).toBe('Jonas');
  });

  it('own Entry Types count as their Base Type', async () => {
    const s = await cast();
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Droid', baseType: 'character' })).body;
    const droid = types.types.find((ty: { name: string | null }) => ty.name === 'Droid');
    const r2 = await s.create('R2', droid.id);
    const rebellion = await s.create('Rebellion', 'organization');
    expect((await s.connect('member-of', r2.id, rebellion.id)).status).toBe(201);
  });

  it('a two-way Relation is the same from both sides', async () => {
    const s = await cast();
    const a = await s.create('Andara', 'state');
    const b = await s.create('Velmar', 'state');
    const first = await s.connect('allied-with', b.id, a.id);
    expect(first.status).toBe(201);
    expect((await s.connect('allied-with', a.id, b.id)).body.error.code).toBe('relation_duplicate');
    expect((await s.connect('allied-with', b.id, a.id)).body.error.code).toBe('relation_duplicate');
  });

  it.each([
    ['member-of', 'organization', 'character', 'relation_type_not_allowed'],
    ['parent-of', 'character', 'note', 'relation_type_not_allowed'],
    ['allied-with', 'state', 'character', 'relation_type_not_allowed'],
  ])('%s from a %s to a %s is refused', async (key, from, to, code) => {
    const s = await cast();
    const a = await s.create('A', from);
    const b = await s.create('B', to);
    expect((await s.connect(key, a.id, b.id)).body.error.code).toBe(code);
  });

  it('refuses an Entry with itself, the same Relation twice and unknown things', async () => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    expect((await s.connect('friend-of', mara.id, mara.id)).body.error.code).toBe('relation_self');
    await s.connect('parent-of', mara.id, kira.id);
    expect((await s.connect('parent-of', mara.id, kira.id)).body.error.code).toBe('relation_duplicate');
    const unknownType = await s.call('POST', `${s.base}/relations`, { typeId: 'nope', sourceId: mara.id, targetId: kira.id });
    expect(unknownType).toEqual({ status: 404, body: { error: { code: 'relation_type_not_found' } } });
    expect((await s.connect('friend-of', mara.id, 'nope')).body.error.code).toBe('entry_not_found');
  });

  it.each([
    [{ certainty: 'maybe' }, 'invalid_input'],
    [{ role: 'x'.repeat(61) }, 'role_too_long'],
    [{ parentage: 'cloned' }, 'invalid_input'],
  ])('refuses %o', async (extra, code) => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    expect((await s.connect('parent-of', mara.id, kira.id, extra)).body.error.code).toBe(code);
  });

  it('a parentage only fits "parent of"', async () => {
    const s = await cast();
    const a = await s.create('Ilya');
    const b = await s.create('Aren');
    expect((await s.connect('friend-of', a.id, b.id, { parentage: 'adopted' })).body.error.code).toBe('invalid_input');
  });
});

describe('rules of a Relation Type', () => {
  it('"no circles" refuses a Relation that leads back to where it started', async () => {
    const s = await cast();
    const [a, b, c] = [await s.create('Ada'), await s.create('Bo'), await s.create('Cy')];
    await s.connect('parent-of', a.id, b.id);
    await s.connect('parent-of', b.id, c.id);
    expect((await s.connect('parent-of', c.id, a.id)).body.error.code).toBe('relation_cycle');
    expect((await s.connect('parent-of', b.id, a.id)).body.error.code).toBe('relation_cycle');
    // Other types do not count: a circle of "loves" is fine.
    await s.connect('loves', a.id, b.id);
    expect((await s.connect('loves', b.id, a.id)).status).toBe(201);
  });

  it('Entries in the Trash count for circles, so restoring them cannot make one', async () => {
    const s = await cast();
    const [a, b] = [await s.create('Ada'), await s.create('Bo')];
    const c = await s.create('Cy');
    await s.connect('parent-of', a.id, b.id);
    await s.connect('parent-of', b.id, c.id);
    await s.call('POST', `${s.base}/entries/${b.id}/trash`);
    expect((await s.connect('parent-of', c.id, a.id)).body.error.code).toBe('relation_cycle');
  });

  it('"only one target" names the current target and can replace it', async () => {
    const s = await cast();
    const kethra = await s.create('Kethra IV', 'place');
    const andara = await s.create('Andara System', 'place');
    const velmar = await s.create('Velmar System', 'place');
    const first = (await s.connect('located-in', kethra.id, andara.id)).body;
    const refused = await s.connect('located-in', kethra.id, velmar.id);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toEqual({
      code: 'relation_single_target',
      existing: { id: first.id, typeId: first.typeId, sourceId: kethra.id, sourceName: 'Kethra IV', targetId: andara.id, targetName: 'Andara System' },
    });
    const replaced = await s.connect('located-in', kethra.id, velmar.id, { replace: true });
    expect(replaced.status).toBe(201);
    expect((await s.relationsOf(kethra.id)).map((r: { targetId: string }) => r.targetId)).toEqual([velmar.id]);
    expect(await s.relationsOf(andara.id)).toEqual([]);
    // The target may well contain several Places.
    const moon = await s.create('Kethra Minor', 'place');
    expect((await s.connect('located-in', moon.id, velmar.id)).status).toBe(201);
  });

  it('replacing still refuses a circle', async () => {
    const s = await cast();
    const [a, b, c] = [await s.create('A', 'place'), await s.create('B', 'place'), await s.create('C', 'place')];
    await s.connect('located-in', a.id, b.id);
    await s.connect('located-in', b.id, c.id);
    expect((await s.connect('located-in', c.id, a.id, { replace: true })).body.error.code).toBe('relation_cycle');
  });
});

describe('the Trash', () => {
  it('hides Relations to an Entry in the Trash and brings them back on restore', async () => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    const rebellion = await s.create('Rebellion', 'organization');
    await s.connect('parent-of', mara.id, kira.id);
    await s.connect('member-of', kira.id, rebellion.id);
    await s.call('POST', `${s.base}/entries/${kira.id}/trash`);
    expect(await s.relationsOf(mara.id)).toEqual([]);
    expect(await s.relationsOf(rebellion.id)).toEqual([]);
    await s.call('POST', `${s.base}/entries/${kira.id}/restore`);
    expect(await s.relationsOf(mara.id)).toHaveLength(1);
    expect(await s.relationsOf(rebellion.id)).toHaveLength(1);
  });

  it('an Entry in the Trash cannot get new Relations', async () => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    await s.call('POST', `${s.base}/entries/${kira.id}/trash`);
    expect((await s.connect('parent-of', mara.id, kira.id)).body.error.code).toBe('entry_not_found');
  });

  it('deleting an Entry for good deletes its Relations', async () => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    await s.connect('parent-of', mara.id, kira.id);
    // There is no button for this yet (Trash view in M5); the World file must still clean up.
    const path = s.world.path;
    s.worlds.closeAll();
    const db = new DatabaseSync(join(path, 'world.sqlite'));
    db.prepare('DELETE FROM entry WHERE id = ?').run(kira.id);
    db.close();
    const opened = await s.call('POST', '/api/worlds/open', { path });
    expect((await s.call('GET', `/api/worlds/${opened.body.id}/entries/${mara.id}/relations`)).body).toEqual([]);
    expect((await s.call('GET', `/api/worlds/${opened.body.id}/relation-types`)).body.types.find((t: RelationTypeInfo) => t.key === 'parent-of').relationCount).toBe(0);
  });
});

describe('changing and deleting a Relation', () => {
  it('changes certainty, role and parentage and counts as an edit of both Entries', async () => {
    const s = await cast('Mara');
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    const rel = (await s.connect('parent-of', mara.id, kira.id)).body;
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const res = await s.call('PATCH', `${s.base}/relations/${rel.id}`, { certainty: 'disputed', role: 'Guardian', parentage: 'foster' });
    expect(res.body).toMatchObject({ id: rel.id, certainty: 'disputed', role: 'Guardian', parentage: 'foster', createdBy: 'Mara', updatedBy: 'Jonas' });
    expect((await s.entry(mara.id)).updatedBy).toBe('Jonas');
    expect((await s.entry(kira.id)).updatedBy).toBe('Jonas');
  });

  it('saving without a real change does not claim the Entries as edited', async () => {
    const s = await cast('Mara');
    const a = await s.create('Ilya');
    const b = await s.create('Aren');
    const rel = (await s.connect('friend-of', a.id, b.id, { role: 'Pilot' })).body;
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect((await s.call('PATCH', `${s.base}/relations/${rel.id}`, { role: ' Pilot ' })).body.updatedBy).toBe('Mara');
    expect((await s.entry(a.id)).updatedBy).toBe('Mara');
  });

  it('never changes type or Entries', async () => {
    const s = await cast();
    const a = await s.create('Ilya');
    const b = await s.create('Aren');
    const c = await s.create('Cy');
    const rel = (await s.connect('friend-of', a.id, b.id)).body;
    const res = await s.call('PATCH', `${s.base}/relations/${rel.id}`, { targetId: c.id, typeId: s.id('enemy-of') });
    expect(res.body).toMatchObject({ targetId: rel.targetId, typeId: rel.typeId });
    expect((await s.call('PATCH', `${s.base}/relations/${rel.id}`, { parentage: 'adopted' })).body.error.code).toBe('invalid_input');
  });

  it('deletes a Relation and Undo brings it back as it was', async () => {
    const s = await cast('Mara');
    const kira = await s.create('Kira');
    const rebellion = await s.create('Rebellion', 'organization');
    const rel = (await s.connect('member-of', kira.id, rebellion.id, { role: 'Commander', certainty: 'rumor' })).body;
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const gone = await s.call('DELETE', `${s.base}/relations/${rel.id}`);
    expect(gone.body).toEqual(rel);
    expect(await s.relationsOf(kira.id)).toEqual([]);
    expect((await s.entry(rebellion.id)).updatedBy).toBe('Jonas');

    const back = await s.call('POST', `${s.base}/relations/restore`, { relation: gone.body });
    expect(back.status).toBe(201);
    expect(back.body).toMatchObject({ id: rel.id, role: 'Commander', certainty: 'rumor', createdBy: 'Mara', updatedBy: 'Jonas' });
    expect(await s.relationsOf(kira.id)).toEqual([back.body]);
  });

  it('Undo checks the rules again', async () => {
    const s = await cast();
    const kethra = await s.create('Kethra IV', 'place');
    const andara = await s.create('Andara System', 'place');
    const velmar = await s.create('Velmar System', 'place');
    const old = (await s.call('DELETE', `${s.base}/relations/${(await s.connect('located-in', kethra.id, andara.id)).body.id}`)).body;
    await s.connect('located-in', kethra.id, velmar.id);
    expect((await s.call('POST', `${s.base}/relations/restore`, { relation: old })).body.error.code).toBe('relation_single_target');
  });

  it('a Relation to an Entry in the Trash cannot be changed or deleted', async () => {
    const s = await cast();
    const mara = await s.create('Mara');
    const kira = await s.create('Kira');
    const rel = (await s.connect('parent-of', mara.id, kira.id)).body;
    await s.call('POST', `${s.base}/entries/${kira.id}/trash`);
    expect((await s.call('PATCH', `${s.base}/relations/${rel.id}`, { role: 'x' })).status).toBe(404);
    expect((await s.call('DELETE', `${s.base}/relations/${rel.id}`)).body.error.code).toBe('relation_not_found');
  });
});

describe('Relation Groups in the settings', () => {
  it('creates, renames and reorders groups', async () => {
    const s = await cast();
    let rt = (await s.call('POST', `${s.base}/relation-groups`, { name: 'Crime' })).body;
    const crime = rt.groups.at(-1)!;
    expect(crime).toMatchObject({ key: null, name: 'Crime' });
    rt = (await s.call('PATCH', `${s.base}/relation-groups/family`, { name: 'Kin' })).body;
    expect(rt.groups[0]).toMatchObject({ key: 'family', name: 'Kin' });
    const ids = rt.groups.map((g: { id: string }) => g.id);
    rt = (await s.call('PUT', `${s.base}/relation-groups/order`, { ids: [crime.id, ...ids.slice(0, -1)] })).body;
    expect(rt.groups[0].id).toBe(crime.id);
  });

  it('renaming a start group back to its own name keeps it in the language file', async () => {
    const s = await cast();
    await s.call('PATCH', `${s.base}/relation-groups/family`, { name: 'Kin' });
    const rt = (await s.call('PATCH', `${s.base}/relation-groups/family`, { name: 'Family' })).body;
    expect(rt.groups[0]).toMatchObject({ key: 'family', name: null });
  });

  it('refuses a name twice, also against a start group', async () => {
    const s = await cast();
    expect((await s.call('POST', `${s.base}/relation-groups`, { name: ' family ' })).body.error.code).toBe('relation_group_name_duplicate');
    expect((await s.call('POST', `${s.base}/relation-groups`, { name: '' })).body.error.code).toBe('name_required');
  });

  it('deletes only empty groups', async () => {
    const s = await cast();
    expect((await s.call('DELETE', `${s.base}/relation-groups/family`)).body.error.code).toBe('relation_group_not_empty');
    const crime = (await s.call('POST', `${s.base}/relation-groups`, { name: 'Crime' })).body.groups.at(-1);
    const rt = (await s.call('DELETE', `${s.base}/relation-groups/${crime.id}`)).body;
    expect(rt.groups).toHaveLength(8);
  });
});

describe('Relation Types in the settings', () => {
  const smuggles = { groupId: 'economy', directed: true, forwardName: 'smuggles for', backwardName: 'uses smuggler', sourceTypes: ['character', 'vehicle'], targetTypes: ['organization'] };

  it('creates an own directed type at the end of its group', async () => {
    const s = await cast();
    const rt = (await s.call('POST', `${s.base}/relation-types`, smuggles)).body;
    const economy = rt.types.filter((ty: RelationTypeInfo) => ty.groupId === 'economy');
    expect(economy.at(-1)).toMatchObject({ key: null, ...smuggles, noCycles: false, singleTarget: false, hasParentage: false, relationCount: 0 });
    const own = economy.at(-1);
    const kira = await s.create('Kira');
    const guild = await s.create('Guild', 'organization');
    expect((await s.call('POST', `${s.base}/relations`, { typeId: own.id, sourceId: kira.id, targetId: guild.id })).status).toBe(201);
  });

  it('a two-way type has one label and the same types on both sides', async () => {
    const s = await cast();
    const rt = (
      await s.call('POST', `${s.base}/relation-types`, {
        groupId: 'personal',
        directed: false,
        forwardName: 'crewmate of',
        backwardName: 'ignored',
        sourceTypes: ['character'],
        targetTypes: ['place'],
        noCycles: true,
      })
    ).body;
    expect(rt.types.find((ty: RelationTypeInfo) => ty.forwardName === 'crewmate of')).toMatchObject({
      directed: false,
      backwardName: null,
      sourceTypes: ['character'],
      targetTypes: ['character'],
      noCycles: false,
    });
  });

  it.each([
    [{ forwardName: 'parent of' }, 'relation_label_duplicate'],
    [{ backwardName: 'Home of' }, 'relation_label_duplicate'],
    [{ backwardName: 'smuggles for' }, 'relation_label_duplicate'],
    [{ backwardName: '' }, 'name_required'],
    [{ sourceTypes: [] }, 'relation_types_required'],
    [{ sourceTypes: ['robot'] }, 'invalid_input'],
    [{ groupId: 'nope' }, 'relation_group_not_found'],
  ])('refuses %o', async (change, code) => {
    const s = await cast();
    expect((await s.call('POST', `${s.base}/relation-types`, { ...smuggles, ...change })).body.error.code).toBe(code);
  });

  it('renames labels of start types; their own name again goes back to the language file', async () => {
    const s = await cast();
    let rt = (await s.call('PATCH', `${s.base}/relation-types/${s.id('parent-of')}`, { forwardName: 'begat', backwardName: 'child of' })).body;
    expect(typeByKey(rt, 'parent-of')).toMatchObject({ forwardName: 'begat', backwardName: null });
    rt = (await s.call('PATCH', `${s.base}/relation-types/${s.id('parent-of')}`, { forwardName: 'parent of' })).body;
    expect(typeByKey(rt, 'parent-of')).toMatchObject({ forwardName: null });
  });

  it('moves a type to another group and reorders types in a group', async () => {
    const s = await cast();
    let rt = (await s.call('PATCH', `${s.base}/relation-types/${s.id('sibling-of')}`, { groupId: 'general' })).body;
    expect(rt.types.filter((ty: RelationTypeInfo) => ty.groupId === 'general').map((ty: RelationTypeInfo) => ty.key)).toEqual(['is-a', 'successor-of', 'sibling-of']);
    const family = rt.types.filter((ty: RelationTypeInfo) => ty.groupId === 'family').map((ty: RelationTypeInfo) => ty.id);
    rt = (await s.call('PUT', `${s.base}/relation-groups/family/order`, { ids: [...family].reverse() })).body;
    expect(rt.types.filter((ty: RelationTypeInfo) => ty.groupId === 'family').map((ty: RelationTypeInfo) => ty.key)).toEqual(['partner-of', 'married-to', 'parent-of']);
    expect((await s.call('PUT', `${s.base}/relation-groups/family/order`, { ids: family.slice(1) })).body.error.code).toBe('invalid_input');
  });
});

describe('changing a Relation Type that is in use', () => {
  it('narrowing the allowed types lists the Relations that would break and changes nothing', async () => {
    const s = await cast();
    const kira = await s.create('Kira');
    const velmar = await s.create('Velmar', 'state');
    const guild = await s.create('Guild', 'organization');
    const rel = (await s.connect('member-of', kira.id, velmar.id)).body;
    await s.connect('member-of', kira.id, guild.id);
    const res = await s.call('PATCH', `${s.base}/relation-types/${s.id('member-of')}`, { targetTypes: ['organization'] });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'relation_rule_violated',
      conflicts: [{ id: rel.id, typeId: rel.typeId, sourceId: kira.id, sourceName: 'Kira', targetId: velmar.id, targetName: 'Velmar' }],
    });
    expect(typeByKey(await relationTypes(s), 'member-of').targetTypes).toEqual(['organization', 'state']);
    // Widening is always fine.
    const wider = await s.call('PATCH', `${s.base}/relation-types/${s.id('member-of')}`, { targetTypes: ['organization', 'state', 'culture'] });
    expect(typeByKey(wider.body, 'member-of').targetTypes).toEqual(['organization', 'state', 'culture']);
  });

  it('"only one target" can be switched on only when no source has several', async () => {
    const s = await cast();
    const kira = await s.create('Kira');
    const [a, b] = [await s.create('Kethra IV', 'place'), await s.create('Andara', 'place')];
    await s.connect('lives-in', kira.id, a.id);
    await s.connect('lives-in', kira.id, b.id);
    const res = await s.call('PATCH', `${s.base}/relation-types/${s.id('lives-in')}`, { singleTarget: true });
    expect(res.body.error.conflicts).toHaveLength(2);
    expect((await s.call('PATCH', `${s.base}/relation-types/${s.id('works-for')}`, { singleTarget: true })).status).toBe(200);
  });

  it('"no circles" can be switched on only when there is no circle', async () => {
    const s = await cast();
    const [a, b] = [await s.create('Ilya'), await s.create('Aren')];
    await s.connect('loves', a.id, b.id);
    await s.connect('loves', b.id, a.id);
    const res = await s.call('PATCH', `${s.base}/relation-types/${s.id('loves')}`, { noCycles: true });
    expect(res.body.error.conflicts.map((c: { sourceName: string }) => c.sourceName)).toEqual(['Ilya', 'Aren']);
  });

  it('one-way or two-way only changes while the type is unused', async () => {
    const s = await cast();
    const [a, b] = [await s.create('Ilya'), await s.create('Aren')];
    await s.connect('loves', a.id, b.id);
    expect((await s.call('PATCH', `${s.base}/relation-types/${s.id('loves')}`, { directed: false })).body.error.code).toBe('relation_direction_locked');
    expect((await s.call('PATCH', `${s.base}/relation-types/${s.id('is-a')}`, { directed: false })).body.error.code).toBe('relation_direction_locked');
    const twoWay = (await s.call('PATCH', `${s.base}/relation-types/${s.id('hates')}`, { directed: false })).body;
    expect(typeByKey(twoWay, 'hates')).toMatchObject({ directed: false, backwardName: null, targetTypes: ['character'] });
    // A start type that came two-way has no second label: it must be given.
    const friend = s.id('friend-of');
    expect((await s.call('PATCH', `${s.base}/relation-types/${friend}`, { directed: true })).body.error.code).toBe('name_required');
    const oneWay = (await s.call('PATCH', `${s.base}/relation-types/${friend}`, { directed: true, backwardName: 'befriended by' })).body;
    expect(typeByKey(oneWay, 'friend-of')).toMatchObject({ directed: true, forwardName: null, backwardName: 'befriended by' });
  });

  it('deleting a used type first tells how many Relations go with it', async () => {
    const s = await cast('Mara');
    const [a, b, c] = [await s.create('Ilya'), await s.create('Aren'), await s.create('Cy')];
    await s.connect('rival-of', a.id, b.id);
    await s.connect('rival-of', a.id, c.id);
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const asked = await s.call('DELETE', `${s.base}/relation-types/${s.id('rival-of')}`);
    expect(asked).toEqual({ status: 409, body: { error: { code: 'relation_type_in_use', count: 2 } } });
    const done = await s.call('DELETE', `${s.base}/relation-types/${s.id('rival-of')}?force=1`);
    expect(done.body.types.find((ty: RelationTypeInfo) => ty.key === 'rival-of')).toBeUndefined();
    expect(await s.relationsOf(a.id)).toEqual([]);
    expect((await s.entry(c.id)).updatedBy).toBe('Jonas');
    // Unused types go without asking.
    expect((await s.call('DELETE', `${s.base}/relation-types/${s.id('enemy-of')}`)).status).toBe(200);
  });

  it('a type with a Reference Field cannot be deleted while the field exists', async () => {
    const s = await cast();
    expect((await s.call('DELETE', `${s.base}/relation-types/${s.id('has-capital')}?force=1`)).body.error.code).toBe('relation_type_has_field');
    await s.call('DELETE', `${s.base}/fields/state.capital`);
    expect((await s.call('DELETE', `${s.base}/relation-types/${s.id('has-capital')}`)).status).toBe(200);
  });
});

describe('Reference Fields until M2.3', () => {
  it('hold no value of their own and deleting one keeps its Relations', async () => {
    const s = await cast();
    const kira = await s.create('Kira');
    const human = await s.create('Human', 'life-form');
    expect((await s.call('PUT', `${s.base}/entries/${kira.id}/fields/character.species`, { value: human.id })).body.error.code).toBe('field_value_invalid');
    await s.connect('is-a', kira.id, human.id);
    const types = (await s.call('DELETE', `${s.base}/fields/character.species`)).body;
    expect(types.fields.find((f: FieldDef) => f.id === 'character.species')).toBeUndefined();
    expect((await s.entry(kira.id)).extraFields).toEqual([]);
    expect(await s.relationsOf(kira.id)).toHaveLength(1);
  });

  it('own types copy them from their Base Type', async () => {
    const s = await cast();
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Droid', baseType: 'character' })).body as WorldTypes;
    const droid = types.types.find((ty) => ty.name === 'Droid')!;
    const refs = types.fields.filter((f) => f.typeId === droid.id && f.kind === 'reference');
    expect(refs.map((f) => [f.key, f.relationTypeId, f.direction])).toEqual([
      ['species', s.id('is-a'), 'source'],
      ['homeworld', s.id('comes-from'), 'source'],
    ]);
  });
});
