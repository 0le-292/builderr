import { cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { MIGRATIONS } from '../src/server/db/migrations';
import { describe, expect, it } from 'vitest';
import { IMAGE_MAX_BYTES, type ImageFile } from '../src/shared/api';
import { testServer, TOKEN, worldServer, writeLegacyWorld } from './helpers';

type TestWorld = Awaited<ReturnType<typeof worldServer>>;
const headers = { host: '127.0.0.1:1234', authorization: `Bearer ${TOKEN}` };
const upload = (world: TestWorld, bytes: Uint8Array<ArrayBuffer>, extra = {}) =>
  world.app.request(`${world.base}/images?name=map.png`, {
    method: 'POST', headers: { ...headers, 'content-type': 'image/png', ...extra }, body: bytes,
  });
const image = () => sharp({
  create: { width: 2000, height: 1000, channels: 3, background: '#279' },
}).png().toBuffer();

describe('Image Files and Entry Images', () => {
  it('stores the source and a smaller preview, and serves both by authenticated ID', async () => {
    const s = await worldServer();
    const bytes = await image();
    const response = await upload(s, bytes);
    expect(response.status).toBe(201);
    const file = await response.json() as ImageFile;
    expect(file).toMatchObject({
      originalName: 'map.png', mediaType: 'image/png', width: 2000, height: 1000, size: bytes.length, createdBy: 'Mara',
    });

    const folder = join(s.world.path, 'images');
    expect(readFileSync(join(folder, file.id))).toEqual(bytes);
    // From memory, not by path: sharp keeps opened files cached, and Windows cannot delete open files.
    expect(await sharp(readFileSync(join(folder, 'preview', file.id))).metadata()).toMatchObject({ width: 1600, height: 800, format: 'webp' });

    const url = `${s.base}/images/${file.id}`;
    const original = await s.app.request(url, { headers });
    expect(original.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await original.arrayBuffer())).toEqual(bytes);
    const preview = await s.app.request(`${url}?preview=1`, { headers });
    expect(preview.headers.get('content-type')).toBe('image/webp');
    expect(Buffer.from(await preview.arrayBuffer())).toEqual(readFileSync(join(folder, 'preview', file.id)));

    expect((await s.app.request(url, { headers: { host: headers.host } })).status).toBe(401);
    expect((await s.call('GET', `${s.base}/images/00000000-0000-0000-0000-000000000000`)).status).toBe(404);
    expect((await s.call('GET', `${s.base}/images/..%2Fworld.sqlite`)).status).toBe(404);
  });

  it.each(['jpeg', 'webp', 'gif'] as const)('accepts %s by its contents', async (format) => {
    const s = await worldServer();
    const bytes = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#279' } })
      .toFormat(format).toBuffer();
    const response = await upload(s, bytes);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ mediaType: `image/${format}`, width: 12, height: 8 });
  });

  it('rejects SVG disguised as PNG, broken images and oversized uploads', async () => {
    const s = await worldServer();
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
    const invalid = await upload(s, svg);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ error: { code: 'image_invalid' } });
    expect((await upload(s, (await image()).subarray(0, 40))).status).toBe(400);
    const oversized = await upload(s, new Uint8Array([0]), { 'content-length': String(IMAGE_MAX_BYTES + 1) });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toEqual({ error: { code: 'image_too_large' } });
    expect(existsSync(join(s.world.path, 'images'))).toBe(false);
  });

  it('can open a copy of the World folder and serve its referenced images', async () => {
    const s = await worldServer();
    const entry = await s.create('Mara');
    const bytes = await image();
    const file = await (await upload(s, bytes)).json() as ImageFile;
    await s.call('PUT', `${s.base}/entries/${entry.id}/image`, { imageId: file.id });
    s.worlds.closeAll();

    const copy = join(s.worldsDir, 'Handover');
    cpSync(s.world.path, copy, { recursive: true });
    expect((await s.call('POST', '/api/worlds/open', { path: copy })).body.path).toBe(copy);
    expect((await s.call('GET', `${s.base}/entries/${entry.id}`)).body.entryImageId).toBe(file.id);
    const response = await s.app.request(`${s.base}/images/${file.id}`, { headers });
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
  });

  it('copies an Inline Image between Local World folders with the same World ID', async () => {
    const source = await worldServer();
    const targetFolder = join(source.worldsDir, 'Copy');
    cpSync(source.world.path, targetFolder, { recursive: true });

    const original = await image();
    const file = await (await upload(source, original)).json() as ImageFile;
    await source.call('POST', `${source.base}/close`);
    await source.call('DELETE', '/api/app/recent', { path: source.world.path });
    const target = await source.call('POST', '/api/worlds/open', { path: targetFolder });
    expect(target.body.id).toBe(source.world.id);
    expect(target.body.clipboardSourceId).not.toBe(source.world.clipboardSourceId);
    expect((await source.call('GET', `${source.base}/images/${file.id}`)).status).toBe(404);

    const path = `/api/clipboard/worlds/${source.world.clipboardSourceId}/images/${file.id}`;
    expect((await source.app.request(path, { headers: { host: headers.host } })).status).toBe(401);
    const copied = await source.app.request(path, { headers });
    expect(copied.status).toBe(200);
    const bytes = new Uint8Array(await copied.arrayBuffer());
    expect(Buffer.from(bytes)).toEqual(original);

    const entry = await source.create('Copied map');
    const newFile = await (await upload(source, bytes)).json() as ImageFile;
    expect(newFile.id).not.toBe(file.id);
    const text = { type: 'doc', content: [
      { type: 'inlineImage', attrs: { imageId: newFile.id, size: 'small', caption: 'An old map' } },
    ] };
    const saved = await source.call('PUT', `${source.base}/entries/${entry.id}/text`, { text });
    expect(saved.status).toBe(200);
    expect(saved.body.text).toEqual(text);
    expect(readFileSync(join(targetFolder, 'images', newFile.id))).toEqual(original);
  });

  it('refuses to read a copied image after its source World was upgraded by a newer app', async () => {
    const source = await worldServer();
    const file = await (await upload(source, await image())).json() as ImageFile;
    await source.call('POST', `${source.base}/close`);
    const db = new DatabaseSync(join(source.world.path, 'world.sqlite'));
    db.exec('PRAGMA user_version = 9999');
    db.close();

    const path = `/api/clipboard/worlds/${source.world.clipboardSourceId}/images/${file.id}`;
    expect((await source.call('GET', path)).body).toEqual({ error: { code: 'world_newer_than_app' } });
  });

  it('sets, replaces, removes and restores the reference while retaining all Image Files', async () => {
    const s = await worldServer();
    const entry = await s.create('Mara');
    const entryPath = `${s.base}/entries/${entry.id}`;
    const set = (imageId: string | null, expected?: string | null) =>
      s.call('PUT', `${entryPath}/image`, { imageId, expected });
    const bytes = await image();
    const first = await (await upload(s, bytes)).json() as ImageFile;
    const second = await (await upload(s, bytes)).json() as ImageFile;
    expect(entry.entryImageId).toBeNull();
    expect((await set('missing')).status).toBe(404);
    expect((await set(first.id)).body.entryImageId).toBe(first.id);
    expect((await set(second.id, first.id)).body.entryImageId).toBe(second.id);
    expect((await set(null, second.id)).body.entryImageId).toBeNull();
    expect(existsSync(join(s.world.path, 'images', second.id))).toBe(true);
    expect((await set(second.id, null)).body.entryImageId).toBe(second.id);
    expect((await set(first.id, null)).status).toBe(409);

    await s.call('POST', `${entryPath}/trash`);
    expect((await set(null)).status).toBe(404);
    expect((await s.call('POST', `${entryPath}/restore`)).body.entryImageId).toBe(second.id);
    await s.call('POST', `${entryPath}/trash`);
    expect((await s.call('DELETE', `${s.base}/trash/${entry.id}`)).status).toBe(200);
    for (const id of [first.id, second.id]) {
      expect(existsSync(join(s.world.path, 'images', id))).toBe(true);
      expect(existsSync(join(s.world.path, 'images', 'preview', id))).toBe(true);
    }
  });

  it('opens a version 10 World and preserves its existing Entry', async () => {
    const s = testServer();
    const folder = join(s.worldsDir, 'Old');
    mkdirSync(folder);
    writeLegacyWorld(join(folder, 'world.sqlite'), 10, (db) => {
      db.exec(`
        INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
        VALUES (1, 'old', 'Old', 'GZ', 0, 'Mara', '', '');
        INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
        VALUES ('entry', 'character', 'Mara', '', 'Mara', '', 'Mara');
      `);
    });
    expect((await s.call('POST', '/api/worlds/open', { path: folder })).status).toBe(200);
    expect((await s.call('GET', '/api/worlds/old/entries/entry')).body).toMatchObject({ name: 'Mara', entryImageId: null });
    expect(s.worlds.db('old').prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
  });
});
