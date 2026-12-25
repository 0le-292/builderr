import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { markMoved } from '../src/server/world-move';
import { createApp } from '../src/server/app';
import { MIGRATIONS } from '../src/server/db/migrations';
import { calendarStart, formatWorldDate, SECONDS_PER_DAY } from '../src/shared/calendar';
import { TOKEN, tempDir, testServer, track, writeLegacyWorld } from './helpers';
import { localWritingAuthor } from '../src/server/author-list';

const FIXTURE_YEAR = 50214;

const newWorld = (parentDir: string, extra: Record<string, unknown> = {}) => ({
  parentDir,
  name: 'Andara Reach',
  eraSuffix: 'GZ',
  present: String(FIXTURE_YEAR),
  ...extra,
});

describe('creating a world', () => {
  it('creates a folder with a world file and returns the world', async () => {
    const s = testServer();
    const present = { value: calendarStart(50214, 3), granularity: 'month' };
    const res = await s.call('POST', '/api/worlds', newWorld(s.worldsDir, { present: '3.50214 GZ' }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: 'Andara Reach', eraSuffix: 'GZ', present });
    expect(res.body.path).toBe(join(s.worldsDir, 'Andara Reach'));
    expect(existsSync(join(s.worldsDir, 'Andara Reach', 'world.sqlite'))).toBe(true);
  });

  it('remembers the author who created it', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const res = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    s.worlds.closeAll();
    const db = new DatabaseSync(join(res.body.path, 'world.sqlite'));
    expect(db.prepare('SELECT a.id, a.name FROM world w JOIN author_list a ON a.id = w.created_by').get())
      .toEqual({ id: s.settings.get().authorId, name: 'Mara' });
    db.close();
  });

  it('refuses a folder that already exists, without touching it', async () => {
    const s = testServer();
    mkdirSync(join(s.worldsDir, 'Andara Reach'));
    writeFileSync(join(s.worldsDir, 'Andara Reach', 'keep.txt'), 'x');
    const res = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    expect(res).toEqual({ status: 409, body: { error: { code: 'world_folder_exists' } } });
    expect(existsSync(join(s.worldsDir, 'Andara Reach', 'keep.txt'))).toBe(true);
  });

  it.each([
    [{ name: '   ' }, 'name_required'],
    [{ name: '???' }, 'name_required'],
    [{ name: 'x'.repeat(121) }, 'name_too_long'],
    [{ eraSuffix: 'x'.repeat(13) }, 'era_suffix_too_long'],
    [{ eraSuffix: '14:30' }, 'era_suffix_looks_like_time'],
    [{ eraSuffix: ' 9:05 ' }, 'era_suffix_looks_like_time'],
    [{ present: '' }, 'present_date_invalid'],
    [{ present: '250000001' }, 'date_out_of_range'],
    [{ present: '12.3.50214 00:00' }, 'present_date_invalid'],
    [{ present: '50.214' }, 'present_date_invalid'],
    [{ parentDir: '/does/not/exist' }, 'parent_dir_missing'],
    [{ present: 50214 }, 'invalid_input'],
    [{ present: undefined }, 'invalid_input'],
  ])('rejects %o with %s', async (extra, code) => {
    const s = testServer();
    const res = await s.call('POST', '/api/worlds', newWorld(s.worldsDir, extra));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
  });

  it('rejects an invalid Present in the WorldStore before creating a folder', () => {
    const s = testServer();
    const input = { ...newWorld(s.worldsDir), present: '31.2.50214 GZ' };
    expect(() => s.worlds.create(input, localWritingAuthor(s.settings.author()))).toThrow(expect.objectContaining({ code: 'present_date_invalid' }));
    expect(existsSync(join(s.worldsDir, input.name))).toBe(false);
  });

  it.each(['GZ', 'n. Chr.', 'AD 2', '14'])('accepts the era suffix %s', async (eraSuffix) => {
    const s = testServer();
    const res = await s.call('POST', '/api/worlds', newWorld(s.worldsDir, { eraSuffix }));
    expect(res.status).toBe(201);
  });

  it('allows deep past and an empty era suffix', async () => {
    const s = testServer();
    const present = { value: calendarStart(-4_000_000), granularity: 'year' };
    const res = await s.call('POST', '/api/worlds', newWorld(s.worldsDir, { present: '-4000000', eraSuffix: '' }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ present, eraSuffix: '' });
  });
});

it.each([-401, -400, -1, 0, 1, 4, 100, 400, 50214])('migration 9 stores the Calendar start of year %d', (year) => {
  const db = new DatabaseSync(':memory:');
  try {
    MIGRATIONS[0]!(db);
    db.prepare(`INSERT INTO world VALUES (1, 'old', 'Old', 'GZ', ?, 'Mara', '', '')`).run(year);
    MIGRATIONS[8]!(db);
    expect(db.prepare('SELECT present_value, present_granularity FROM world').get()).toEqual({
      present_value: calendarStart(year), present_granularity: 'year',
    });
  } finally {
    db.close();
  }
});

describe('opening a world', () => {
  it.each([-250_000_000, 0, 250_000_000])('keeps the Present of a version 8 world at year %d', async (year) => {
    const s = testServer();
    const path = join(s.worldsDir, 'Old');
    mkdirSync(path);
    writeLegacyWorld(join(path, 'world.sqlite'), 8, (db) => {
      db.prepare(`INSERT INTO world VALUES (1, 'old', 'Old', 'GZ', ?, 'Mara', '', '')`).run(year);
    });

    const opened = await s.call('POST', '/api/worlds/open', { path });
    expect(opened.status).toBe(200);
    expect(opened.body.present.granularity).toBe('year');
    expect(formatWorldDate(opened.body.present)).toBe(String(year));
    s.worlds.closeAll();
    expect(await s.call('POST', '/api/worlds/open', { path })).toEqual(opened);
  });

  it('opens a world again after the app was closed, with everything still there', async () => {
    const first = testServer();
    const created = await first.call('POST', '/api/worlds', newWorld(first.worldsDir));
    first.worlds.closeAll();

    // A fresh server on the same settings folder = the app started again.
    const second = track(createApp({ appDataDir: first.appDataDir, defaultWorldsDir: first.worldsDir, token: TOKEN }));
    const call = (m: string, p: string, b?: unknown) =>
      second.app.request(p, {
        method: m,
        headers: { host: '127.0.0.1', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
        body: b === undefined ? undefined : JSON.stringify(b),
      });
    const state = (await (await call('GET', '/api/app')).json()) as { lastWorldPath: string; recentWorlds: unknown[] };
    expect(state.lastWorldPath).toBe(created.body.path);
    expect(state.recentWorlds).toEqual([{ path: created.body.path, name: 'Andara Reach', available: true }]);

    const opened = await (await call('POST', '/api/worlds/open', { path: created.body.path })).json();
    expect(opened).toEqual({ ...created.body, clipboardSourceId: expect.any(String) });
  });

  it('says so when a folder is not a world', async () => {
    const s = testServer();
    const res = await s.call('POST', '/api/worlds/open', { path: s.worldsDir });
    expect(res.body.error.code).toBe('not_a_world');
  });

  it('says so when the world file is damaged', async () => {
    const s = testServer();
    const dir = join(s.worldsDir, 'Broken');
    mkdirSync(dir);
    writeFileSync(join(dir, 'world.sqlite'), 'this is not a database');
    const res = await s.call('POST', '/api/worlds/open', { path: dir });
    expect(res.body.error.code).toBe('not_a_world');
  });

  it('refuses a world saved by a newer version of the app instead of damaging it', async () => {
    const s = testServer();
    const created = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    s.worlds.closeAll();
    const db = new DatabaseSync(join(created.body.path, 'world.sqlite'));
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
    db.close();
    const res = await s.call('POST', '/api/worlds/open', { path: created.body.path });
    expect(res.body.error.code).toBe('world_newer_than_app');
  });

  function oldWorld(path: string, version: number) {
    mkdirSync(path);
    writeLegacyWorld(join(path, 'world.sqlite'), version, (db) => {
      db.prepare(`INSERT INTO world VALUES (1, 'old', 'Andara Reach', 'GZ', ?, 'Mara', '', '')`).run(FIXTURE_YEAR);
      db.exec(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
               VALUES ('planet', 'place', 'Kethra IV', '', 'Mara', '', 'Mara')`);
    });
  }

  it('brings a world from M1.2 up to date and keeps its entries', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const path = join(s.worldsDir, 'Old');
    oldWorld(path, 2);
    const opened = await s.call('POST', '/api/worlds/open', { path });
    const base = `/api/worlds/${opened.body.id}`;
    const [entry] = (await s.call('GET', `${base}/entries`)).body;
    expect(entry.name).toBe('Kethra IV');
    const res = await s.call('PUT', `${base}/entries/${entry.id}/fields/place.climate`, { value: 'cold' });
    expect(res.body.values['place.climate']).toBe('cold');
  });

  it('brings a world from M1.3 up to date, so its entries can get a text', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const path = join(s.worldsDir, 'Old');
    oldWorld(path, 3);
    const opened = await s.call('POST', '/api/worlds/open', { path });
    const base = `/api/worlds/${opened.body.id}`;
    const [entry] = (await s.call('GET', `${base}/entries`)).body;
    expect(entry.aliases).toEqual([]);
    const text = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cold.' }] }] };
    const res = await s.call('PUT', `${base}/entries/${entry.id}/text`, { text });
    expect(res.body.text).toEqual(text);
  });

  it('marks recent worlds whose folder is gone', async () => {
    const s = testServer();
    const created = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    s.worlds.closeAll();
    const { rmSync } = await import('node:fs');
    rmSync(created.body.path, { recursive: true });
    const state = await s.call('GET', '/api/app');
    expect(state.body.recentWorlds[0]).toMatchObject({ available: false });
    const after = await s.call('DELETE', '/api/app/recent', { path: created.body.path });
    expect(after.body.recentWorlds).toEqual([]);
    expect(after.body.lastWorldPath).toBeNull();
  });

  it('checks a moved original after it ages out of My worlds and the app restarts', async () => {
    const s = testServer();
    const { body } = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    const address = 'https://server.example.test';
    const db = s.worlds.db(body.id);
    markMoved(db, { address, worldId: 'target', pending: true });
    expect(s.settings.hasMovedWorld(address, 'target')).toBe(false);
    markMoved(db, { address, worldId: 'target' });
    s.worlds.closeAll();
    for (let i = 0; i < 10; i++) s.settings.rememberOpened(join(s.worldsDir, String(i)), String(i));
    const restarted = testServer(s.appDataDir);
    expect(restarted.settings.get().recentWorlds.some(w => w.path === body.path)).toBe(false);
    expect(restarted.settings.hasMovedWorld(address, 'target')).toBe(true);
    expect(restarted.settings.hasMovedWorld('https://other.example.test', 'target')).toBe(false);
    expect(restarted.settings.hasMovedWorld(address, 'other')).toBe(false);
    const { renameSync } = await import('node:fs');
    renameSync(body.path, join(s.worldsDir, 'elsewhere'));
    expect(restarted.settings.hasMovedWorld(address, 'target')).toBe(false);
  });

  it('puts the latest world first and keeps at most 10', async () => {
    const s = testServer();
    for (let i = 1; i <= 12; i++) await s.call('POST', '/api/worlds', newWorld(s.worldsDir, { name: `World ${i}` }));
    const state = await s.call('GET', '/api/app');
    expect(state.body.recentWorlds).toHaveLength(10);
    expect(state.body.recentWorlds[0].name).toBe('World 12');
    // 12 world files: the Windows runner on GitHub needs more than the default 5 s (#64).
  }, 30_000);
});

describe('world settings', () => {
  it('changes name, era suffix and present, and keeps the folder', async () => {
    const s = testServer();
    const created = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    const present = { value: calendarStart(50300, 3) + 11 * SECONDS_PER_DAY, granularity: 'day' };
    const res = await s.call('PATCH', `/api/worlds/${created.body.id}`, {
      name: 'Andara',
      eraSuffix: 'AR',
      present: '12.3.50300 AR',
    });
    expect(res.body).toMatchObject({ name: 'Andara', eraSuffix: 'AR', present, path: created.body.path });
    const state = await s.call('GET', '/api/app');
    expect(state.body.recentWorlds[0].name).toBe('Andara');
  });

  it('uses the saved era suffix if the update supplies only the Present', () => {
    const s = testServer();
    const created = s.worlds.create(newWorld(s.worldsDir), localWritingAuthor(s.settings.author()));
    const updated = s.worlds.update(created.id, { present: '3.50214 GZ' }, s.settings.author().id);
    expect(updated.present).toEqual({ value: calendarStart(50214, 3), granularity: 'month' });
  });

  it('rejects a Present with a time in the WorldStore and leaves the settings intact', async () => {
    const s = testServer();
    const created = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    const url = `/api/worlds/${created.body.id}`;
    const patch = { name: 'Andara', present: '12.3.50214 00:00 GZ' };
    expect(() => s.worlds.update(created.body.id, patch, s.settings.author().id)).toThrow(expect.objectContaining({ code: 'present_date_invalid' }));
    const res = await s.call('PATCH', url, patch);
    expect(res).toEqual({ status: 400, body: { error: { code: 'present_date_invalid' } } });
    expect((await s.call('GET', url)).body).toEqual(created.body);
    const malformed = await s.call('PATCH', url, { present: 50214 });
    expect(malformed).toEqual({ status: 400, body: { error: { code: 'invalid_input' } } });
  });

  it('closing a world means the next start shows the start screen', async () => {
    const s = testServer();
    const created = await s.call('POST', '/api/worlds', newWorld(s.worldsDir));
    expect((await s.call('POST', `/api/worlds/${created.body.id}/close`)).status).toBe(204);
    expect((await s.call('GET', '/api/app')).body.lastWorldPath).toBeNull();
    expect((await s.call('GET', `/api/worlds/${created.body.id}`)).body.error.code).toBe('world_not_open');
  });
});

describe('author', () => {
  it('starts without a name and stores the one entered', async () => {
    const s = testServer();
    expect((await s.call('GET', '/api/app')).body.authorName).toBeNull();
    expect((await s.call('PUT', '/api/app/author', { name: '  Mara  ' })).body.authorName).toBe('Mara');
    expect((await s.call('PUT', '/api/app/author', { name: '' })).body.error.code).toBe('name_required');
  });

  it('survives a damaged settings file', () => {
    const appDataDir = tempDir();
    writeFileSync(join(appDataDir, 'settings.json'), '{ not json');
    const s = track(createApp({ appDataDir, defaultWorldsDir: appDataDir, token: TOKEN }));
    expect(s.settings.get().authorName).toBeNull();
  });
});

describe('access', () => {
  it('rejects requests without the secret', async () => {
    const s = testServer();
    expect((await s.call('GET', '/api/app', undefined, { authorization: 'Bearer wrong' })).status).toBe(401);
  });

  it('rejects requests from a website pretending to be this computer', async () => {
    const s = testServer();
    expect((await s.call('GET', '/api/app', undefined, { host: 'evil.example:1234' })).status).toBe(401);
  });
});
