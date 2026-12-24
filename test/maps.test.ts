// Maps and Markers (M10.1): saving, rules, Trash, Delete Forever, Change Log, Undo and the Map Version.
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { ImageFile } from '../src/shared/api';
import { mapVersionSize, type MapDetail, type RemovedMap } from '../src/shared/maps';
import { startStandaloneServer } from '../src/server/standalone/serve';
import { TOKEN, tempDir, testServer, worldServer, writeLegacyWorld } from './helpers';

const at = '2026-12-17T10:00:00.000Z';
const ALL_M9_KINDS = ['text', 'field', 'alias', 'image', 'relation', 'trash', 'restore', 'delete_forever', 'settings', 'create', 'rename'];

/** A World file as M9 left it (version 13), with a Change Log row of every kind. */
function m9World(parent: string, id: string) {
  const path = join(parent, id);
  mkdirSync(path);
  writeLegacyWorld(join(path, 'world.sqlite'), 13, (db) => {
    db.prepare("INSERT INTO author_list (id, name) VALUES ('mara-id', 'Mara')").run();
    db.prepare(`INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
      VALUES (1, ?, 'Kethra', 'GZ', 0, 'mara-id', ?, ?)`).run(id, at, at);
    db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
      VALUES ('kethra-iv', 'place', 'Kethra IV', ?, 'mara-id', ?, 'mara-id')`).run(at, at);
    db.prepare("INSERT INTO entry_revision VALUES (3, 'kethra-iv', '{}', 'mara-id', ?, ?)").run(at, at);
    const insert = db.prepare(`INSERT INTO change_log (id, changed_at, author_id, entry_id, kind, revision_id)
      VALUES (?, ?, 'mara-id', ?, ?, ?)`);
    ALL_M9_KINDS.forEach((kind, i) => insert.run(i + 1, at, kind === 'settings' ? null : 'kethra-iv', kind, kind === 'text' ? 3 : null));
  });
  return path;
}

describe('World file (migration 14)', () => {
  it('keeps the whole Change Log of an M9 World and allows map rows', async () => {
    const s = testServer();
    const path = m9World(s.worldsDir, 'old');
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(200);
    const db = s.worlds.db('old');
    const rows = db.prepare('SELECT id, kind, entry_id, revision_id FROM change_log ORDER BY id').all();
    expect(rows).toEqual(ALL_M9_KINDS.map((kind, i) => ({
      id: i + 1, kind, entry_id: kind === 'settings' ? null : 'kethra-iv', revision_id: kind === 'text' ? 3 : null,
    })));
    // Still one row per Revision and kind, and still bound to the Author List.
    expect(() => db.prepare("INSERT INTO change_log (changed_at, author_id, kind, revision_id) VALUES (?, 'mara-id', 'text', 3)").run(at))
      .toThrow(/UNIQUE/);
    expect(() => db.prepare("INSERT INTO change_log (changed_at, author_id, kind) VALUES (?, 'nobody', 'map')").run(at))
      .toThrow(/FOREIGN KEY/);
    expect(() => db.prepare("INSERT INTO change_log (changed_at, author_id, kind) VALUES (?, 'mara-id', 'unknown')").run(at))
      .toThrow(/CHECK/);
    const mara = db.prepare("SELECT id FROM author_list WHERE name = 'Mara'").get()!.id as string;
    db.prepare("INSERT INTO change_log (changed_at, author_id, entry_id, kind) VALUES (?, ?, 'kethra-iv', 'map')").run(at, mara);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.prepare('SELECT count(*) AS n FROM map').get()).toEqual({ n: 0 });
    expect(db.prepare('SELECT count(*) AS n FROM marker').get()).toEqual({ n: 0 });
  });
});

type TestWorld = Awaited<ReturnType<typeof worldServer>>;
const headers = { host: '127.0.0.1:1234', authorization: `Bearer ${TOKEN}` };

async function uploadImage(s: TestWorld, width = 400, height = 200, background = '#279'): Promise<ImageFile> {
  const bytes = await sharp({ create: { width, height, channels: 3, background } }).png().toBuffer();
  const response = await s.app.request(`${s.base}/images?name=map.png`, {
    method: 'POST', headers: { ...headers, 'content-type': 'image/png' }, body: bytes,
  });
  expect(response.status).toBe(201);
  return await response.json() as ImageFile;
}

/** Kethra System with Kethra IV in it, and a Map of the System. */
async function kethra() {
  const s = await worldServer();
  const system = await s.create('Kethra System', 'place');
  const planet = await s.create('Kethra IV', 'place');
  const pilot = await s.create('Ilya Voss');
  const catalog = (await s.call('GET', `${s.base}/relation-types`)).body as { types: Array<{ id: string; key: string }> };
  const locatedIn = catalog.types.find((t) => t.key === 'located-in')!.id;
  // The truth about where Kethra IV lies stays this Relation (ADR 0009), whatever happens on Maps.
  await s.call('POST', `${s.base}/relations`, { typeId: locatedIn, sourceId: planet.id, targetId: system.id });
  const image = await uploadImage(s);
  const map = await s.call('PUT', `${s.base}/entries/${system.id}/map`, { imageId: image.id, expected: null });
  expect(map.status).toBe(200);
  return { s, system, planet, pilot, image, map: map.body as MapDetail };
}

describe('Maps', () => {
  it('gives a Place one Map that everyone can list and read', async () => {
    const { s, system, image, map } = await kethra();
    expect(map).toMatchObject({
      placeId: system.id, placeName: 'Kethra System', placeTypeId: 'place',
      image: { id: image.id, width: 400, height: 200 }, createdBy: 'Mara', updatedBy: 'Mara', markers: [],
    });
    expect((await s.call('GET', `${s.base}/maps/${system.id}`)).body).toEqual(map);
    expect((await s.call('GET', `${s.base}/maps`)).body).toEqual([{
      placeId: system.id, placeName: 'Kethra System', placeTypeId: 'place', imageId: image.id,
      width: 400, height: 200, markerCount: 0, updatedAt: map.updatedAt, updatedBy: 'Mara',
    }]);
    expect((await s.call('GET', `${s.base}/maps/${(await s.create('Nowhere', 'place')).id}`)).status).toBe(404);
  });

  it('only lets Places have a Map, own Place types included', async () => {
    const { s, pilot, image } = await kethra();
    expect((await s.call('PUT', `${s.base}/entries/${pilot.id}/map`, { imageId: image.id })).body.error.code).toBe('map_not_place');
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Moon', baseType: 'place' })).body;
    const moon = await s.create('Vey', types.types.find((t: { name: string }) => t.name === 'Moon').id);
    expect((await s.call('PUT', `${s.base}/entries/${moon.id}/map`, { imageId: image.id })).status).toBe(200);
    expect((await s.call('PUT', `${s.base}/entries/${moon.id}/map`, { imageId: '00000000-0000-0000-0000-000000000000' })).status).toBe(404);
  });

  it('keeps one Map per Place: a second image replaces the first, guarded by the image last seen', async () => {
    const { s, system, image } = await kethra();
    const other = await uploadImage(s, 300, 300);
    const stale = await s.call('PUT', `${s.base}/entries/${system.id}/map`, { imageId: other.id, expected: null });
    expect(stale).toMatchObject({ status: 409, body: { error: { code: 'map_changed' } } });
    const replaced = await s.call('PUT', `${s.base}/entries/${system.id}/map`, { imageId: other.id, expected: image.id });
    expect(replaced.body.image.id).toBe(other.id);
    expect((await s.call('GET', `${s.base}/maps`)).body).toHaveLength(1);
  });
});

const relationsIn = (s: TestWorld) => s.worlds.db(s.world.id).prepare('SELECT * FROM relation ORDER BY id').all();
const lastLog = (s: TestWorld) =>
  s.worlds.db(s.world.id).prepare('SELECT kind, entry_id FROM change_log ORDER BY id DESC LIMIT 1').get();

describe('Markers', () => {
  it('counts a Marker change for its Map Place in both Dashboard sections', async () => {
    const { s, system, pilot } = await kethra();
    s.worlds.db(s.world.id).exec('DELETE FROM change_log');
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.3, y: 0.4 });

    expect((await s.call('GET', `${s.base}/dashboard/recently-edited`)).body.rows).toMatchObject([
      { entryId: system.id, kinds: ['map'] },
    ]);
    expect((await s.call('GET', `${s.base}/dashboard/activity-calendar?timeZone=UTC`)).body.days).toMatchObject([
      { entryCount: 1, authors: [{ authorName: 'Mara', entryCount: 1 }] },
    ]);
  });

  it('places, moves and removes Markers as shares of the image, logged at the Map\'s Place', async () => {
    const { s, system, planet, pilot } = await kethra();
    const markers = `${s.base}/maps/${system.id}/markers`;
    const relations = relationsIn(s);
    expect(relations).toHaveLength(1);
    const pilotBefore = (await s.call('GET', `${s.base}/entries/${pilot.id}`)).body.updatedAt;

    const added = await s.call('POST', markers, { entryId: pilot.id, x: 0.34, y: 0.61 });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ entryId: pilot.id, entryName: 'Ilya Voss', entryTypeId: 'character', baseType: 'character', x: 0.34, y: 0.61, timeSpan: null, hasMap: false });
    expect(lastLog(s)).toEqual({ kind: 'map', entry_id: system.id });
    await s.call('POST', markers, { entryId: planet.id, x: 0, y: 1 });

    const moved = await s.call('PATCH', `${markers}/${added.body.id}`, { x: 0.5, y: 0.25 });
    expect(moved.body).toMatchObject({ id: added.body.id, x: 0.5, y: 0.25 });
    const map = (await s.call('GET', `${s.base}/maps/${system.id}`)).body as MapDetail;
    expect(map.markers.map((m) => [m.entryName, m.x, m.y])).toEqual([['Ilya Voss', 0.5, 0.25], ['Kethra IV', 0, 1]]);
    expect((await s.call('GET', `${s.base}/maps`)).body[0].markerCount).toBe(2);

    const removed = await s.call('DELETE', `${markers}/${added.body.id}`);
    expect(removed.body).toMatchObject({ id: added.body.id, entryId: pilot.id, x: 0.5, y: 0.25 });
    expect((await s.call('GET', `${s.base}/maps/${system.id}`)).body.markers).toHaveLength(1);
    expect((await s.call('DELETE', `${markers}/${added.body.id}`)).status).toBe(404);

    // Never a Relation, and the Entry behind a Marker is not edited; the Map's Place is.
    expect(relationsIn(s)).toEqual(relations);
    expect((await s.call('GET', `${s.base}/entries/${pilot.id}`)).body.updatedAt).toBe(pilotBefore);
    const logged = s.worlds.db(s.world.id).prepare("SELECT max(changed_at) AS at FROM change_log WHERE kind = 'map'").get()!.at;
    expect((await s.call('GET', `${s.base}/entries/${system.id}`)).body.updatedAt).toBe(logged);
    const recent = (await s.call('GET', `${s.base}/dashboard/recently-edited`)).body.rows[0];
    expect(recent).toMatchObject({ entryId: system.id, kinds: expect.arrayContaining(['map']) });
  });

  it('tells which Markers lead to a Map of their own (map symbol, kept visible in a group)', async () => {
    const { s, system, planet, pilot, image } = await kethra();
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: planet.id, x: 0.3, y: 0.4 });
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.2 });
    const hasMap = async () => Object.fromEntries(((await s.call('GET', `${s.base}/maps/${system.id}`)).body as MapDetail)
      .markers.map((m) => [m.entryName, m.hasMap]));
    expect(await hasMap()).toEqual({ 'Ilya Voss': false, 'Kethra IV': false });
    await s.call('PUT', `${s.base}/entries/${planet.id}/map`, { imageId: image.id });
    expect(await hasMap()).toEqual({ 'Ilya Voss': false, 'Kethra IV': true });
    await s.call('DELETE', `${s.base}/entries/${planet.id}/map`);
    expect(await hasMap()).toEqual({ 'Ilya Voss': false, 'Kethra IV': false });
  });

  it('allows one Marker per Entry and Map, and one on each other Map', async () => {
    const { s, system, planet, pilot, image } = await kethra();
    expect((await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.1 })).status).toBe(201);
    const again = await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.9, y: 0.9 });
    expect(again).toMatchObject({ status: 409, body: { error: { code: 'marker_exists' } } });
    await s.call('PUT', `${s.base}/entries/${planet.id}/map`, { imageId: image.id });
    expect((await s.call('POST', `${s.base}/maps/${planet.id}/markers`, { entryId: pilot.id, x: 0.2, y: 0.2 })).status).toBe(201);
    expect((await s.call('GET', `${s.base}/entries/${pilot.id}/markers`)).body).toEqual([
      expect.objectContaining({ mapPlaceId: planet.id, mapPlaceName: 'Kethra IV', x: 0.2, y: 0.2 }),
      expect.objectContaining({ mapPlaceId: system.id, mapPlaceName: 'Kethra System', x: 0.1, y: 0.1 }),
    ]);
  });

  it('refuses positions outside the image, unknown Entries and Maps that do not exist', async () => {
    const { s, system, planet, pilot } = await kethra();
    const markers = `${s.base}/maps/${system.id}/markers`;
    for (const position of [{ x: -0.01, y: 0.5 }, { x: 0.5, y: 1.01 }, { x: '0.5', y: 0.5 }, { x: 0.5 }]) {
      expect((await s.call('POST', markers, { entryId: pilot.id, ...position })).body.error.code).toBe('invalid_input');
    }
    expect((await s.call('POST', markers, { entryId: 'missing', x: 0.5, y: 0.5 })).status).toBe(404);
    expect((await s.call('POST', `${s.base}/maps/${planet.id}/markers`, { entryId: pilot.id, x: 0.5, y: 0.5 })).body.error.code).toBe('map_not_found');
  });

  it('keeps every Marker at the same share of the image after Replace image', async () => {
    const { s, system, pilot, image } = await kethra();
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.34, y: 0.61 });
    const wider = await uploadImage(s, 1600, 400);
    const replaced = (await s.call('PUT', `${s.base}/entries/${system.id}/map`, { imageId: wider.id, expected: image.id })).body as MapDetail;
    expect(replaced.image).toMatchObject({ width: 1600, height: 400 });
    expect(replaced.markers.map((m) => [m.x, m.y])).toEqual([[0.34, 0.61]]);
  });
});

describe('Maps and Markers in the Trash', () => {
  it('hides the Map of a Place in the Trash and the Markers of trashed Entries; Restore brings all back', async () => {
    const { s, system, planet, pilot } = await kethra();
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.2 });
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: planet.id, x: 0.3, y: 0.4 });

    await s.call('POST', `${s.base}/entries/${pilot.id}/trash`);
    const map = (await s.call('GET', `${s.base}/maps/${system.id}`)).body as MapDetail;
    expect(map.markers.map((m) => m.entryName)).toEqual(['Kethra IV']);
    expect(map.totalMarkerCount).toBe(2);
    expect((await s.call('GET', `${s.base}/maps`)).body[0].markerCount).toBe(1);
    await s.call('POST', `${s.base}/entries/${pilot.id}/restore`);
    expect((await s.call('GET', `${s.base}/maps/${system.id}`)).body.markers).toHaveLength(2);

    await s.call('POST', `${s.base}/entries/${system.id}/trash`);
    expect((await s.call('GET', `${s.base}/maps`)).body).toEqual([]);
    expect((await s.call('GET', `${s.base}/maps/${system.id}`)).status).toBe(404);
    expect((await s.call('GET', `${s.base}/entries/${pilot.id}/markers`)).body).toEqual([]);
    expect((await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: (await s.create('Aren')).id, x: 0, y: 0 })).status).toBe(404);
    await s.call('POST', `${s.base}/entries/${system.id}/restore`);
    expect((await s.call('GET', `${s.base}/maps/${system.id}`)).body.markers.map((m: { x: number }) => m.x)).toEqual([0.1, 0.3]);
  });

  it('Delete Forever of a Place removes its Map and the Markers on it, but keeps the Image File', async () => {
    const { s, system, planet, pilot, image } = await kethra();
    await s.call('PUT', `${s.base}/entries/${planet.id}/map`, { imageId: image.id });
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.2 });
    await s.call('POST', `${s.base}/maps/${planet.id}/markers`, { entryId: pilot.id, x: 0.5, y: 0.5 });
    await s.call('POST', `${s.base}/entries/${system.id}/trash`);
    expect((await s.call('DELETE', `${s.base}/trash/${system.id}`)).status).toBe(200);

    const db = s.worlds.db(s.world.id);
    expect(db.prepare('SELECT place_id FROM map').all()).toEqual([{ place_id: planet.id }]);
    expect(db.prepare('SELECT map_place_id FROM marker').all()).toEqual([{ map_place_id: planet.id }]);
    expect(db.prepare('SELECT id FROM image_file').all()).toEqual([{ id: image.id }]);
    expect(existsSync(join(s.world.path, 'images', image.id))).toBe(true);
    // Only the Relation of the deleted Place itself goes, as with every Delete Forever.
    expect(relationsIn(s)).toEqual([]);
  });

  it('Delete Forever of an Entry removes its Markers from every Map', async () => {
    const { s, system, planet, pilot, image } = await kethra();
    await s.call('PUT', `${s.base}/entries/${planet.id}/map`, { imageId: image.id });
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.2 });
    await s.call('POST', `${s.base}/maps/${planet.id}/markers`, { entryId: pilot.id, x: 0.5, y: 0.5 });
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: planet.id, x: 0.7, y: 0.7 });
    await s.call('POST', `${s.base}/entries/${pilot.id}/trash`);
    expect((await s.call('DELETE', `${s.base}/trash`)).body).toEqual({ deleted: 1 });

    const db = s.worlds.db(s.world.id);
    expect(db.prepare('SELECT entry_id FROM marker').all()).toEqual([{ entry_id: planet.id }]);
    expect(db.prepare('SELECT count(*) AS n FROM map').get()).toEqual({ n: 2 });
  });
});

describe('Undo', () => {
  it('brings back a removed Map with all its Markers, also those of Entries in the Trash', async () => {
    const { s, system, planet, pilot, image } = await kethra();
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.2 });
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: planet.id, x: 0.3, y: 0.4 });
    const before = (await s.call('GET', `${s.base}/maps/${system.id}`)).body as MapDetail;
    await s.call('POST', `${s.base}/entries/${pilot.id}/trash`);

    const relations = relationsIn(s);
    const remove = (imageId: string, markerCount: number) => s.call('DELETE',
      `${s.base}/entries/${system.id}/map?imageId=${imageId}&markerCount=${markerCount}`);
    expect((await remove(image.id, 1)).body.error.code).toBe('map_changed');
    expect((await remove('old-image', 2)).body.error.code).toBe('map_changed');
    const removed = await remove(image.id, 2);
    expect(relationsIn(s)).toEqual(relations);
    expect(removed.body).toMatchObject({ placeId: system.id, imageId: image.id, markers: [expect.any(Object), expect.any(Object)] });
    expect((await s.call('GET', `${s.base}/maps`)).body).toEqual([]);
    expect(lastLog(s)).toEqual({ kind: 'map', entry_id: system.id });

    const restored = await s.call('POST', `${s.base}/entries/${system.id}/map/restore`, { map: removed.body });
    expect(restored.status).toBe(201);
    expect(restored.body).toMatchObject({ image: { id: image.id }, createdAt: before.createdAt, markers: [before.markers[1]] });
    await s.call('POST', `${s.base}/entries/${pilot.id}/restore`);
    expect((await s.call('GET', `${s.base}/maps/${system.id}`)).body.markers).toEqual(before.markers);

    expect(relationsIn(s)).toEqual(relations);
    expect((await s.call('POST', `${s.base}/entries/${system.id}/map/restore`, { map: removed.body })).body.error.code).toBe('map_exists');
    expect((await s.call('POST', `${s.base}/entries/${planet.id}/map/restore`, { map: removed.body })).body.error.code).toBe('invalid_input');
  });

  it('undoes removing and moving a Marker', async () => {
    const { s, system, pilot } = await kethra();
    const markers = `${s.base}/maps/${system.id}/markers`;
    const added = (await s.call('POST', markers, { entryId: pilot.id, x: 0.1, y: 0.2 })).body;
    await s.call('PATCH', `${markers}/${added.id}`, { x: 0.9, y: 0.9 });
    expect((await s.call('PATCH', `${markers}/${added.id}`, { x: added.x, y: added.y })).body).toMatchObject({ x: 0.1, y: 0.2 });

    const removed = (await s.call('DELETE', `${markers}/${added.id}`)).body;
    const restored = await s.call('POST', `${markers}/restore`, { marker: removed });
    expect(restored).toMatchObject({ status: 201, body: { id: added.id, entryId: pilot.id, x: 0.1, y: 0.2, createdAt: added.createdAt } });
    expect((await s.call('POST', `${markers}/restore`, { marker: removed })).body.error.code).toBe('marker_exists');
  });

  it('skips Markers that exist again or twice when Remove map is undone, instead of failing', async () => {
    const { s, system, planet, pilot, image } = await kethra();
    await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.1, y: 0.2 });
    const removed = (await s.call('DELETE', `${s.base}/entries/${system.id}/map`)).body as RemovedMap;
    // Meanwhile the same Marker was brought back onto another Map, e.g. by an older Undo.
    await s.call('PUT', `${s.base}/entries/${planet.id}/map`, { imageId: image.id });
    expect((await s.call('POST', `${s.base}/maps/${planet.id}/markers/restore`, { marker: removed.markers[0] })).status).toBe(201);
    const twice = { ...removed, markers: [...removed.markers, { ...removed.markers[0]!, id: '00000000-0000-4000-8000-000000000001' }] };
    const restored = await s.call('POST', `${s.base}/entries/${system.id}/map/restore`, { map: twice });
    expect(restored.status).toBe(201);
    expect(restored.body.markers).toMatchObject([{ id: '00000000-0000-4000-8000-000000000001', entryId: pilot.id }]);
  });
});

describe('Map Version', () => {
  it('limits the longest side to 8192 px, keeps the original and is served as WebP', async () => {
    const { s, system } = await kethra();
    const wide = await uploadImage(s, 9000, 60);
    const original = readFileSync(join(s.world.path, 'images', wide.id));
    await s.call('PUT', `${s.base}/entries/${system.id}/map`, { imageId: wide.id });
    const file = join(s.world.path, 'images', 'map', wide.id);
    const meta = await sharp(readFileSync(file)).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 8192 });
    expect({ width: meta.width, height: meta.height }).toEqual(mapVersionSize(9000, 60));
    expect(readFileSync(join(s.world.path, 'images', wide.id))).toEqual(original);

    const served = await s.app.request(`${s.base}/images/${wide.id}?map=1`, { headers });
    expect(served.headers.get('content-type')).toBe('image/webp');
    expect(Buffer.from(await served.arrayBuffer())).toEqual(readFileSync(file));
  });

  it('does not enlarge small images and makes a missing Map Version on first request', async () => {
    const { s, image } = await kethra();
    const file = join(s.world.path, 'images', 'map', image.id);
    expect(await sharp(readFileSync(file)).metadata()).toMatchObject({ width: 400, height: 200 });
    // A copy of the World without the Map Version, e.g. from before M10.
    rmSync(file);
    const served = await s.app.request(`${s.base}/images/${image.id}?map=1`, { headers });
    expect(served.status).toBe(200);
    expect(await sharp(Buffer.from(await served.arrayBuffer())).metadata()).toMatchObject({ format: 'webp', width: 400, height: 200 });
    expect(existsSync(file)).toBe(true);
    expect((await s.call('GET', `${s.base}/images/00000000-0000-0000-0000-000000000000?map=1`)).status).toBe(404);
    // Only images used as a Map get one; reading never makes 8192 px versions of other images.
    const portrait = await uploadImage(s, 30, 30);
    expect((await s.call('GET', `${s.base}/images/${portrait.id}?map=1`)).status).toBe(404);
    expect(existsSync(join(s.world.path, 'images', 'map', portrait.id))).toBe(false);
  });
});

describe('Maps travel with the World', () => {
  it('uploads Maps, Markers and hidden Link Suggestions with their Authors and downloads the Map Version in the ZIP', async () => {
    const remote = await startStandaloneServer({ host: '127.0.0.1', port: 0, dataDir: tempDir() });
    try {
      const { s, system, planet, pilot, image } = await kethra();
      await s.call('POST', `${s.base}/maps/${system.id}/markers`, { entryId: pilot.id, x: 0.25, y: 0.75 });
      await s.call('PUT', `${s.base}/entries/${pilot.id}/ignored-link-suggestions`, { names: ['Kethra'], ignored: true });
      // Copies made before M10, or without the Map Version, still move; the server makes it again.
      const planetImage = await uploadImage(s, 50, 50);
      await s.call('PUT', `${s.base}/entries/${planet.id}/map`, { imageId: planetImage.id });
      rmSync(join(s.world.path, 'images', 'map', planetImage.id));

      const password = 'correct horse';
      const { body: server } = await s.call('POST', '/api/servers', { address: remote.url, writerName: 'MaraVale', email: 'mara@world.example', password });
      const authors = (await s.call('POST', '/api/local-transfer/authors', { path: s.world.path })).body as { id: string }[];
      const upload = await s.app.request('/api/local-transfer/upload', {
        method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ path: s.world.path, serverId: server.id, assignments: authors.map(({ id }) => ({ authorId: id, accountId: server.account.id })) }),
      });
      const events = await upload.text();
      expect(events).toContain('event: finished');
      const base = `/api/worlds/${JSON.parse(events.split('event: finished\ndata: ')[1]!.split('\n')[0]!).id}`;
      const map = (await s.call('GET', `${base}/maps/${system.id}`)).body as MapDetail;
      expect(map).toMatchObject({ createdBy: 'MaraVale', updatedBy: 'MaraVale', image: { id: image.id } });
      expect(map.markers).toMatchObject([{ entryId: pilot.id, x: 0.25, y: 0.75, createdById: server.account.id }]);

      expect((await s.call('GET', `${base}/entries/${pilot.id}`)).body.ignoredLinkSuggestions).toEqual(['Kethra']);

      const rebuilt = await s.app.request(`${base}/images/${planetImage.id}?map=1`, { headers });
      expect(rebuilt.status).toBe(200);
      expect(await sharp(Buffer.from(await rebuilt.arrayBuffer())).metadata()).toMatchObject({ format: 'webp', width: 50 });

      const download = await s.app.request(`${base}/download`, { headers });
      const files = zipNames(Buffer.from(await download.arrayBuffer()));
      expect(files).toContain(`images/map/${image.id}`);
    } finally {
      await remote.stop();
    }
  });
});

/** File names in a stored ZIP, from its central directory. */
function zipNames(zip: Buffer): string[] {
  const end = zip.length - 22;
  let position = zip.readUInt32LE(end + 16);
  const names: string[] = [];
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const nameSize = zip.readUInt16LE(position + 28);
    names.push(zip.toString('utf8', position + 46, position + 46 + nameSize));
    position += 46 + nameSize + zip.readUInt16LE(position + 30) + zip.readUInt16LE(position + 32);
  }
  return names;
}
