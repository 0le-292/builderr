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
