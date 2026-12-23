import { mkdirSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { MIGRATIONS } from '../src/server/db/migrations';
import { describe, expect, it } from 'vitest';
import { AppSettingsStore } from '../src/server/app-settings';
import { REVISION_SESSION_MS } from '../src/server/entry-store';
import { TOKEN, tempDir, testServer, worldServer, writeLegacyWorld } from './helpers';

const at = '2026-12-01T10:00:00.000Z';
const text = (words: string) => ({
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }],
});

function m5World(parent: string, id: string) {
  const path = join(parent, id);
  mkdirSync(path);
  writeLegacyWorld(join(path, 'world.sqlite'), 11, (db) => {
    db.prepare(`INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
      VALUES (1, ?, 'Kethra', 'GZ', 0, 'Mara', ?, ?)`).run(id, at, at);
    db.prepare(`INSERT INTO image_file VALUES ('portrait', 'portrait', 'portrait.png', 'image/png', 1, 1, 1, 'Jonas', ?)`).run(at);
    db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by, entry_image_id)
      VALUES ('ilya', 'character', 'Ilya', ?, 'Mara', ?, 'Jonas', 'portrait')`).run(at, at);
    db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by, trashed_at, trashed_by)
      VALUES ('aren', 'character', 'Aren', ?, 'Jonas', ?, 'Mara', ?, 'Jonas')`).run(at, at, at);
    db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
      VALUES ('kira', 'character', 'Kira', ?, 'Mara', ?, 'Mara')`).run(at, at);
    db.prepare(`INSERT INTO relation (id, type_id, source_id, target_id, parentage, created_at, created_by, updated_at, updated_by)
      VALUES ('family', 'parent-of', 'ilya', 'kira', 'biological', ?, 'Mara', ?, 'Jonas')`).run(at, at);
    const doc = JSON.stringify(text('A pilot'));
    db.prepare("INSERT INTO entry_text VALUES ('ilya', ?, 'A pilot')").run(doc);
    db.prepare("INSERT INTO entry_revision VALUES (8, 'ilya', ?, 'Jonas', ?, ?)").run(doc, at, at);
    db.prepare("INSERT INTO favorite VALUES ('Mara', 'ilya', ?), ('Jonas', 'kira', ?)").run(at, at);
  });
  return path;
}

describe('Author List', () => {
  it('migrates every M5 attribution, including relations and images, and keeps the original display', async () => {
    const s = testServer();
    const path = m5World(s.worldsDir, 'old');
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const mara = s.settings.author().id;
    const base = '/api/worlds/old';
    expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(200);
    const db = s.worlds.db('old');
    const authors = db.prepare('SELECT id, name FROM author_list ORDER BY name').all();
    expect(authors).toEqual([{ id: expect.any(String), name: 'Jonas' }, { id: mara, name: 'Mara' }]);
    const jonas = authors[0]!.id;
    expect(db.prepare('SELECT created_by FROM world').get()).toEqual({ created_by: mara });
    expect(db.prepare('SELECT id, author, started_at, saved_at FROM entry_revision').get())
      .toEqual({ id: 8, author: jonas, started_at: at, saved_at: at });
    expect(db.prepare('SELECT created_by FROM image_file').get()).toEqual({ created_by: jonas });
    const references = {
      world: ['created_by'],
      entry: ['created_by', 'trashed_by', 'updated_by'],
      favorite: ['author'],
      entry_revision: ['author'],
      relation: ['created_by', 'updated_by'],
      image_file: ['created_by'],
    };
    for (const [table, columns] of Object.entries(references)) {
      const keys = db.prepare(`PRAGMA foreign_key_list(${table})`).all().filter((key) => key.table === 'author_list');
      expect(keys.map((key) => key.from).sort()).toEqual(columns);
      expect(keys.every((key) => key.to === 'id' && key.on_update === 'CASCADE')).toBe(true);
    }
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(db.prepare('SELECT * FROM change_log').all()).toEqual([]);
    expect((await s.call('GET', `${base}/entries/ilya`)).body).toMatchObject({
      createdBy: 'Mara', updatedBy: 'Jonas', updatedAt: at, favorite: true, text: text('A pilot'), entryImageId: 'portrait',
    });
    expect((await s.call('GET', `${base}/entries/ilya/connections`)).body.updatedBy).toBe('Jonas');
    expect((await s.call('GET', `${base}/entries/ilya/relations`)).body)
      .toMatchObject([{ id: 'family', createdById: mara, createdBy: 'Mara', updatedBy: 'Jonas' }]);
    expect((await s.call('GET', `${base}/trash`)).body).toMatchObject([{ id: 'aren', trashedBy: 'Jonas', trashedAt: at }]);
    expect((await s.call('GET', `${base}/search?q=pilot`)).body.hits[0].entry).toMatchObject({ id: 'ilya', favorite: true });

    const other = testServer();
    await other.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect((await other.call('POST', '/api/worlds/open', { path })).status).toBe(200);
    expect((await other.call('GET', `${base}/entries/kira`)).body.favorite).toBe(true);
    expect((await other.call('GET', `${base}/entries/ilya`)).body.favorite).toBe(false);
    expect(db.prepare('SELECT author FROM entry_revision').get()).toEqual({ author: other.settings.author().id });
    expect(db.prepare('SELECT created_by FROM image_file').get()).toEqual({ created_by: other.settings.author().id });
  });

  it('keeps the installation ID across upgrades, renames and restarts, including Worlds opened later', async () => {
    const appDataDir = tempDir();
    const folder = tempDir();
    writeFileSync(join(appDataDir, 'settings.json'), JSON.stringify({ authorName: 'Mara' }));
    const first = new AppSettingsStore(appDataDir);
    const id = first.get().authorId;
    expect(id).toEqual(expect.any(String));

    const s = testServer(appDataDir);
    const opened = m5World(folder, 'open');
    const later = m5World(folder, 'later');
    expect((await s.call('POST', '/api/worlds/open', { path: opened })).status).toBe(200);
    const removed = await s.call('DELETE', '/api/worlds/open/relations/family');
    expect(removed.status).toBe(200);
    await s.call('PUT', '/api/app/author', { name: 'Avery' });
    const restored = await s.call('POST', '/api/worlds/open/relations/restore', { relation: removed.body });
    expect(restored).toMatchObject({ status: 201, body: { createdBy: 'Avery', createdById: id } });
    expect((await s.call('GET', '/api/worlds/open/entries/ilya')).body).toMatchObject({ createdBy: 'Avery', favorite: true });
    s.worlds.closeAll();

    const restarted = testServer(appDataDir);
    expect(restarted.settings.get()).toMatchObject({ authorId: id, authorName: 'Avery' });
    for (const [worldId, path] of [['open', opened], ['later', later]] as const) {
      expect((await restarted.call('POST', '/api/worlds/open', { path })).status).toBe(200);
      const db = restarted.worlds.db(worldId);
      expect(db.prepare('SELECT id, name FROM author_list WHERE id = ?').get(id!)).toEqual({ id, name: 'Avery' });
      expect((await restarted.call('GET', `/api/worlds/${worldId}/entries/ilya`)).body)
        .toMatchObject({ createdBy: 'Avery', favorite: true });
      expect(db.prepare("SELECT count(*) AS n FROM change_log WHERE kind = 'settings' AND author_id = ?").get(id!))
        .toEqual({ n: 0 });
    }
  });

  it('claims the current name when a migrated World also has an earlier name', async () => {
    const s = testServer();
    const path = m5World(s.worldsDir, 'old');
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const authorId = s.settings.author().id;

    expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(200);
    const db = s.worlds.db('old');
    expect(db.prepare('SELECT id, name FROM author_list WHERE id = ?').get(authorId)).toEqual({ id: authorId, name: 'Mara' });
    expect((await s.call('GET', '/api/worlds/old/entries/ilya')).body).toMatchObject({
      createdBy: 'Mara', updatedBy: 'Jonas', favorite: true,
    });
    expect((await s.call('GET', '/api/worlds/old/entries/kira')).body.favorite).toBe(false);
  });

  it('keeps distinct installations with the same name separate after M5', async () => {
    const s = await worldServer('Mara');
    const entry = await s.create('Ilya');
    await s.call('PUT', `${s.base}/entries/${entry.id}/favorite`);
    const other = testServer();
    await other.call('PUT', '/api/app/author', { name: 'Mara' });
    expect((await other.call('POST', '/api/worlds/open', { path: s.world.path })).status).toBe(200);
    expect((await other.call('GET', `${s.base}/entries/${entry.id}`)).body.favorite).toBe(false);
    await other.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect((await s.call('GET', `${s.base}/entries/${entry.id}`)).body.createdBy).toBe('Mara');
  });
});

describe('World migration backup', () => {
  it('keeps one SQLite snapshot with the last structure version and leaves new Worlds without a backup', async () => {
    const s = await worldServer();
    expect(readdirSync(s.world.path).filter((name) => name.startsWith('world.sqlite.before-v'))).toEqual([]);

    const path = m5World(s.worldsDir, 'old');
    writeFileSync(join(path, 'world.sqlite.before-v10'), '');
    writeFileSync(join(path, 'world.sqlite.before-v-notes'), '');
    expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(200);
    expect(readdirSync(path).sort()).toEqual(['world.sqlite', 'world.sqlite.before-v-notes', 'world.sqlite.before-v11']);
    const backup = new DatabaseSync(join(path, 'world.sqlite.before-v11'), { readOnly: true });
    try {
      expect(backup.prepare('PRAGMA user_version').get()).toEqual({ user_version: 11 });
      expect(backup.prepare("SELECT created_by, updated_by FROM entry WHERE id = 'ilya'").get())
        .toEqual({ created_by: 'Mara', updated_by: 'Jonas' });
      expect(backup.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
    } finally {
      backup.close();
    }
    expect(s.worlds.db('old').prepare('PRAGMA user_version').get()).toEqual({ user_version: MIGRATIONS.length });
    expect(s.worlds.info('old').allowAiAccess).toBe(true);
  });

  it('leaves the old World intact when the backup cannot be published, then allows a retry', async () => {
    const s = testServer();
    const path = m5World(s.worldsDir, 'old');
    const destination = join(path, 'world.sqlite.before-v11');
    mkdirSync(destination);
    expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(400);
    const original = new DatabaseSync(join(path, 'world.sqlite'), { readOnly: true });
    try {
      expect(original.prepare('PRAGMA user_version').get()).toEqual({ user_version: 11 });
    } finally {
      original.close();
    }
    rmdirSync(destination);
    expect((await s.call('POST', '/api/worlds/open', { path })).status).toBe(200);
  });
});

describe('Change Log', () => {
  it('records each change kind with its actor and Entry, and retains it after Delete Forever', async () => {
    const s = await worldServer();
    const actor = s.settings.author().id;
    const entry = await s.create('Ilya');
    const target = await s.create('Kira');
    const path = `${s.base}/entries/${entry.id}`;
    const write = async (method: string, route: string, body?: unknown) => {
      const result = await s.call(method, route, body);
      expect(result.status).toBeGreaterThanOrEqual(200);
      expect(result.status).toBeLessThan(300);
    };
    await write('PATCH', path, { name: 'Ilya Corrin', aliases: ['Pilot'] });
    await write('PUT', `${path}/fields/character.title`, { value: 'Captain' });
    await write('PUT', `${path}/text`, { text: text('One') });
    await write('PUT', `${path}/text`, { text: text('One two') });
    const bytes = await sharp({ create: { width: 1, height: 1, channels: 3, background: '#111111' } }).png().toBuffer();
    const upload = await s.app.request(`${s.base}/images?name=portrait.png`, {
      method: 'POST', headers: { host: 'localhost', authorization: `Bearer ${TOKEN}` }, body: new Uint8Array(bytes),
    });
    expect(upload.status).toBe(201);
    const image = await upload.json() as { id: string };
    const db = s.worlds.db(s.world.id);
    expect(db.prepare("SELECT entry_id FROM change_log WHERE kind = 'image'").all()).toEqual([]);
    const inline = { type: 'inlineImage', attrs: { imageId: image.id, size: 'small', caption: 'Portrait' } };
    for (const words of ['One two', 'One two three']) {
      const doc = text(words);
      await write('PUT', `${path}/text`, { text: { ...doc, content: [...doc.content, inline] } });
    }
    await write('PUT', `${path}/image`, { imageId: image.id });
    await write('POST', `${s.base}/relations`, { typeId: 'parent-of', sourceId: entry.id, targetId: target.id });
    await write('POST', `${path}/trash`);
    await write('POST', `${path}/restore`);
    await write('POST', `${s.base}/types`, { name: 'Pilot', baseType: 'character' });
    await write('PATCH', s.base, { eraSuffix: 'AR' });
    await write('POST', `${path}/trash`);
    await write('DELETE', `${s.base}/trash/${entry.id}`);

    const logs = db.prepare('SELECT entry_id, kind, author_id, changed_at FROM change_log ORDER BY id').all();
    expect(logs.map((row) => [row.entry_id, row.kind])).toEqual([
      [null, 'create'], [entry.id, 'create'], [target.id, 'create'], [entry.id, 'rename'], [entry.id, 'alias'],
      [entry.id, 'field'], [entry.id, 'text'], [entry.id, 'image'], [entry.id, 'image'], [entry.id, 'relation'],
      [target.id, 'relation'], [entry.id, 'trash'], [entry.id, 'restore'], [null, 'settings'], [null, 'settings'],
      // The Relation goes with the Entry: a row for the one that stays.
      [entry.id, 'trash'], [target.id, 'relation'], [entry.id, 'delete_forever'],
    ]);
    expect(logs.every((row) => row.author_id === actor && Number.isFinite(Date.parse(String(row.changed_at))))).toBe(true);
    expect(db.prepare('SELECT id FROM entry_revision WHERE entry_id = ?').all(entry.id)).toEqual([]);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('uses the same writing sessions as Revisions and skips failed or unchanged saves', async () => {
    const s = await worldServer();
    const entry = await s.create('Ilya');
    const path = `${s.base}/entries/${entry.id}`;
    const db = s.worlds.db(s.world.id);
    const save = async (words: string) =>
      expect((await s.call('PUT', `${path}/text`, { text: text(words) })).status).toBe(200);
    await save('One');
    await save('One two');
    await save('One two');
    await s.call('PATCH', path, { name: entry.name, aliases: [] });
    expect((await s.call('PATCH', path, { name: '' })).status).toBe(400);
    expect(db.prepare('SELECT kind FROM change_log WHERE entry_id = ? ORDER BY id').all(entry.id))
      .toEqual([{ kind: 'create' }, { kind: 'text' }]);

    db.prepare('UPDATE entry_revision SET saved_at = ?').run(new Date(Date.now() - REVISION_SESSION_MS - 1000).toISOString());
    await save('Another session');
    await s.switchAuthor('Jonas');
    await save('A second author');
    const sessions = db.prepare(`
      SELECT a.name, r.doc, r.saved_at = c.changed_at AS same_time
      FROM change_log c JOIN entry_revision r ON r.id = c.revision_id JOIN author_list a ON a.id = c.author_id
      WHERE c.entry_id = ? AND c.kind = 'text' ORDER BY c.id
    `).all(entry.id);
    expect(sessions).toEqual([
      { name: 'Mara', doc: JSON.stringify(text('One two')), same_time: 0 },
      { name: 'Mara', doc: JSON.stringify(text('Another session')), same_time: 1 },
      { name: 'Jonas', doc: JSON.stringify(text('A second author')), same_time: 1 },
    ]);
  });
});
