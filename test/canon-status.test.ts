// M12.1 Canon Status: storing it, its rules and where Discarded Entries are left out.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeLegacyWorld, testServer, worldServer } from './helpers';

const at = '2026-12-20T10:00:00.000Z';
const M11_KINDS = ['text', 'field', 'alias', 'image', 'relation', 'trash', 'restore', 'delete_forever', 'settings', 'create', 'rename', 'map'];

/** A World file as M11 left it (version 14): two Entries and one Change Log row of every kind. */
function m11World(dir: string, id: string): string {
  const path = join(dir, id);
  mkdirSync(path);
  writeLegacyWorld(join(path, 'world.sqlite'), 14, (db) => {
    db.prepare("INSERT INTO author_list (id, name) VALUES ('mara-id', 'Mara')").run();
    db.prepare(`INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
      VALUES (1, ?, 'Kethra', 'GZ', 0, 'mara-id', ?, ?)`).run(id, at, at);
    const entry = db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
      VALUES (?, ?, ?, ?, 'mara-id', ?, 'mara-id')`);
    entry.run('kethra-iv', 'place', 'Kethra IV', at, at);
    entry.run('ilya', 'character', 'Ilya', at, at);
    db.prepare("INSERT INTO entry_revision VALUES (3, 'kethra-iv', '{}', 'mara-id', ?, ?)").run(at, at);
    const insert = db.prepare(`INSERT INTO change_log (id, changed_at, author_id, entry_id, kind, revision_id)
      VALUES (?, ?, 'mara-id', ?, ?, ?)`);
    M11_KINDS.forEach((kind, i) => insert.run(i + 1, at, kind === 'settings' ? null : 'kethra-iv', kind, kind === 'text' ? 3 : null));
  });
  return path;
}

describe('World file (migration 15)', () => {
  it('makes every existing Entry Canon, turns the system on and keeps the whole Change Log', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const opened = await s.call('POST', '/api/worlds/open', { path: m11World(s.worldsDir, 'old') });
    expect(opened.status).toBe(200);
    expect(opened.body).toMatchObject({ canonStatusEnabled: true, newEntryCanonStatus: 'draft' });

    const entries = (await s.call('GET', '/api/worlds/old/entries')).body as Array<{ name: string; canonStatus: string }>;
    expect(entries.map((e) => [e.name, e.canonStatus]).sort()).toEqual([['Ilya', 'canon'], ['Kethra IV', 'canon']]);

    const db = s.worlds.db('old');
    expect(db.prepare('SELECT id, kind, entry_id, revision_id FROM change_log ORDER BY id').all()).toEqual(M11_KINDS.map((kind, i) => ({
      id: i + 1, kind, entry_id: kind === 'settings' ? null : 'kethra-iv', revision_id: kind === 'text' ? 3 : null,
    })));
    const mara = db.prepare("SELECT id FROM author_list WHERE name = 'Mara'").get()!.id as string;
    db.prepare("INSERT INTO change_log (changed_at, author_id, entry_id, kind) VALUES (?, ?, 'kethra-iv', 'canon_status')").run(at, mara);
    expect(() => db.prepare("INSERT INTO change_log (changed_at, author_id, kind) VALUES (?, ?, 'unknown')").run(at, mara)).toThrow(/CHECK/);
    expect(() => db.prepare("UPDATE entry SET canon_status = 'maybe'").run()).toThrow(/CHECK/);
    expect(() => db.prepare("UPDATE world SET new_entry_canon_status = 'discarded'").run()).toThrow(/CHECK/);
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });
});

type World = Awaited<ReturnType<typeof worldServer>>;
const setStatus = (s: World, id: string, canonStatus: string) => s.call('PUT', `${s.base}/entries/${id}/canon-status`, { canonStatus });
const settings = (s: World, patch: Record<string, unknown>) => s.call('PATCH', s.base, patch);

describe('New Entries', () => {
  it('start as the World says while the system is on, and as Canon while it is off', async () => {
    const s = await worldServer();
    expect(s.world).toMatchObject({ canonStatusEnabled: true, newEntryCanonStatus: 'draft' });
    expect((await s.create('Ilya')).canonStatus).toBe('draft');

    expect((await settings(s, { newEntryCanonStatus: 'idea' })).body).toMatchObject({ newEntryCanonStatus: 'idea' });
    expect((await s.create('Orrin')).canonStatus).toBe('idea');

    expect((await settings(s, { canonStatusEnabled: false })).body).toMatchObject({ canonStatusEnabled: false, newEntryCanonStatus: 'idea' });
    expect((await s.create('Kethra')).canonStatus).toBe('canon');
  });

  it('cannot start as Discarded, and the settings are logged as settings', async () => {
    const s = await worldServer();
    for (const patch of [{ newEntryCanonStatus: 'discarded' }, { newEntryCanonStatus: 'Canon' }, { canonStatusEnabled: 1 }]) {
      expect((await settings(s, patch)).body.error.code).toBe('invalid_input');
    }
    const db = s.worlds.db(s.world.id);
    const before = db.prepare("SELECT count(*) AS n FROM change_log WHERE kind = 'settings'").get()!.n as number;
    await settings(s, { canonStatusEnabled: false });
    await settings(s, { canonStatusEnabled: false });
    expect(db.prepare("SELECT count(*) AS n FROM change_log WHERE kind = 'settings'").get()!.n).toBe(before + 1);
  });
});

describe('Changing the Canon Status', () => {
  it('counts as an edit, logs the old and new value and can be undone', async () => {
    const s = await worldServer('Mara');
    const ilya = await s.create('Ilya');
    await s.switchAuthor('Tarin');
    const changed = await setStatus(s, ilya.id, 'canon');
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ id: ilya.id, canonStatus: 'canon', updatedBy: 'Tarin' });

    // Undo sends the old value back.
    expect((await setStatus(s, ilya.id, 'draft')).body.canonStatus).toBe('draft');
    // The same value again is no change.
    await setStatus(s, ilya.id, 'draft');

    const db = s.worlds.db(s.world.id);
    expect(db.prepare(`SELECT a.name AS author, c.old_value, c.new_value FROM change_log c JOIN author_list a ON a.id = c.author_id
      WHERE c.kind = 'canon_status' AND c.entry_id = ? ORDER BY c.id`).all(ilya.id)).toEqual([
      { author: 'Tarin', old_value: 'draft', new_value: 'canon' },
      { author: 'Tarin', old_value: 'canon', new_value: 'draft' },
    ]);
    expect((await s.call('GET', `${s.base}/dashboard/recently-edited`)).body.rows[0])
      .toMatchObject({ entryId: ilya.id, authorName: 'Tarin', kinds: ['canon_status'] });
  });

  it('accepts only the four values, and only for Entries outside the Trash', async () => {
    const s = await worldServer();
    const ilya = await s.create('Ilya');
    expect((await setStatus(s, ilya.id, 'maybe')).body.error.code).toBe('invalid_input');
    expect((await s.call('PUT', `${s.base}/entries/${ilya.id}/canon-status`, {})).body.error.code).toBe('invalid_input');
    expect((await setStatus(s, 'nobody', 'canon')).status).toBe(404);
    await s.call('POST', `${s.base}/entries/${ilya.id}/trash`);
    expect((await setStatus(s, ilya.id, 'canon')).status).toBe(404);
  });

  it('is refused while the system is off, and every value survives turning it off and on', async () => {
    const s = await worldServer();
    const ids = [];
    for (const [name, status] of [['Ilya', 'idea'], ['Orrin', 'draft'], ['Kethra', 'canon'], ['Wreck', 'discarded']] as const) {
      const entry = await s.create(name);
      await setStatus(s, entry.id, status);
      ids.push([entry.id, status]);
    }
    await settings(s, { canonStatusEnabled: false });
    const refused = await setStatus(s, ids[0]![0], 'canon');
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('canon_status_disabled');

    await settings(s, { canonStatusEnabled: true });
    const entries = (await s.call('GET', `${s.base}/entries`)).body as Array<{ id: string; canonStatus: string }>;
    expect(ids.map(([id]) => [id, entries.find((e) => e.id === id)!.canonStatus])).toEqual(ids);
  });
});
