// M12.1 Canon Status: storing it, its rules and where Discarded Entries are left out.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderWorld } from '../src/server/mirror-markdown';
import { parseWorldDate } from '../src/shared/calendar';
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

  it('rejects stale changes and Undo without overwriting the current Canon Status', async () => {
    const s = await worldServer();
    const ilya = await s.create('Ilya');
    const route = `${s.base}/entries/${ilya.id}/canon-status`;
    await setStatus(s, ilya.id, 'idea');
    const result = await s.call('PUT', route, { canonStatus: 'draft', expected: 'canon' });
    expect(result.status).toBe(409);
    expect(result.body.error.code).toBe('canon_status_changed');
    expect((await s.call('GET', `${s.base}/entries/${ilya.id}`)).body.canonStatus).toBe('idea');
    expect((await s.call('PUT', route, { canonStatus: 'canon', expected: 'idea' })).body.canonStatus).toBe('canon');
  });

  it('accepts only the four values, and only for Entries outside the Trash', async () => {
    const s = await worldServer();
    const ilya = await s.create('Ilya');
    expect((await setStatus(s, ilya.id, 'maybe')).body.error.code).toBe('invalid_input');
    expect((await s.call('PUT', `${s.base}/entries/${ilya.id}/canon-status`, {})).body.error.code).toBe('invalid_input');
    expect((await setStatus(s, 'nobody', 'canon')).status).toBe(404);
    await s.call('POST', `${s.base}/entries/${ilya.id}/trash`);
    expect((await setStatus(s, ilya.id, 'canon')).status).toBe(404);
    // The Trash list shows it too (badges in M12.2).
    expect((await s.call('GET', `${s.base}/trash`)).body).toEqual([expect.objectContaining({ id: ilya.id, canonStatus: 'draft' })]);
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

const year = (text: string) => {
  const parsed = parseWorldDate(text);
  if ('error' in parsed) throw new Error(text);
  return { kind: 'date', date: parsed.value, precision: 'exact' };
};

/**
 * Kethra System with Kethra IV and the Discarded Wreck in it, Ilya with a Discarded Parent "Ghost" and a canon wife,
 * a canon and a Discarded Event, an Empire with a canon and a Discarded Organization, and a Map with three Markers.
 */
async function discardedWorld() {
  const s = await worldServer();
  const catalog = (await s.call('GET', `${s.base}/relation-types`)).body as { types: Array<{ id: string; key: string }> };
  const connect = async (key: string, sourceId: string, targetId: string, timeSpan?: unknown) => {
    const typeId = catalog.types.find((t) => t.key === key)!.id;
    const result = await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, ...(timeSpan ? { timeSpan } : {}) });
    expect(result.status, key).toBe(201);
  };
  const entry = async (name: string, type: string, status: string, span?: unknown) => {
    const created = await s.create(name, type);
    if (span) expect((await s.call('PUT', `${s.base}/entries/${created.id}/time-span`, span)).status).toBe(200);
    expect((await setStatus(s, created.id, status)).status).toBe(200);
    return created as { id: string; name: string };
  };
  const system = await entry('Kethra System', 'place', 'canon');
  const planet = await entry('Kethra IV', 'place', 'idea');
  const wreck = await entry('Wreck', 'place', 'discarded');
  const ilya = await entry('Ilya', 'character', 'canon', { start: year('50150'), end: { kind: 'open' } });
  const orla = await entry('Orla', 'character', 'draft');
  const ghost = await entry('Ghost', 'character', 'discarded', { start: year('50100'), end: year('50190') });
  await entry('Battle of Vale', 'event', 'canon', { start: year('50180') });
  const lost = await entry('Lost Battle', 'event', 'discarded', { start: year('50181') });
  const undatedLost = await entry('Lost Undated', 'event', 'discarded');
  const empire = await entry('Empire', 'state', 'canon');
  const guild = await entry('Guild', 'organization', 'canon');
  const cult = await entry('Cult', 'organization', 'discarded');
  await connect('located-in', planet.id, system.id);
  await connect('located-in', wreck.id, system.id);
  await connect('parent-of', ghost.id, ilya.id);
  await connect('married-to', ilya.id, orla.id, { start: year('50170'), end: { kind: 'open' } });
  await connect('married-to', ilya.id, ghost.id, { start: year('50160'), end: year('50165') });
  await connect('took-part-in', ilya.id, lost.id);
  await connect('part-of', guild.id, empire.id);
  await connect('part-of', cult.id, empire.id);
  const mention = (target: { id: string; name: string }) => ({ type: 'doc', content: [{ type: 'paragraph', content: [
    { type: 'mention', attrs: { id: target.id, label: target.name } }] }] });
  await s.call('PUT', `${s.base}/entries/${ghost.id}/text`, { text: mention(ilya) });
  await s.call('PUT', `${s.base}/entries/${ilya.id}/text`, { text: mention(ghost) });
  return { s, system, planet, wreck, ilya, orla, ghost, lost, undatedLost, empire, guild, cult };
}

const get = async (s: World, path: string) => {
  const result = await s.call('GET', `${s.base}${path}`);
  expect(result.status, path).toBe(200);
  return result.body;
};
const names = (list: Array<{ name: string }>) => list.map((e) => e.name).sort();

describe('Discarded Entries in the views', () => {
  it('are left out of Network, Timeline, Family Tree, Place Tree, Place Overview and Structure', async () => {
    const w = await discardedWorld();
    const { s } = w;
    const network = await get(s, `/entries/${w.ilya.id}/network?mentions=1`);
    expect(names(network.entries)).toEqual(['Ilya', 'Orla']);
    expect(network.lines.every((l: { sourceId: string; targetId: string }) => l.sourceId !== w.ghost.id && l.targetId !== w.ghost.id)).toBe(true);

    const timeline = await get(s, `/timeline?highlight=${w.ilya.id}`);
    const rows = timeline.groups.flatMap((g: { rows: Array<{ kind: string; entry?: { name: string }; relation?: { source: { name: string }; target: { name: string } } }> }) =>
      g.rows.map((r) => (r.entry ? r.entry.name : [r.relation!.source.name, r.relation!.target.name].sort().join(' & '))));
    expect(rows.sort()).toEqual(['Battle of Vale', 'Ilya', 'Ilya & Orla']);
    expect(names(timeline.undated)).toEqual(['Empire', 'Guild', 'Orla']);
    expect(timeline.highlight.eventIds).toEqual([]);

    expect(names((await get(s, `/entries/${w.ilya.id}/family-tree`)).entries)).toEqual(['Ilya', 'Orla']);
    expect(names(await get(s, '/place-tree'))).toEqual(['Kethra IV', 'Kethra System']);
    const sidebar = await get(s, '/place-tree?includeDiscarded=1');
    expect(sidebar).toContainEqual(expect.objectContaining({ id: w.wreck.id, parentId: w.system.id }));
    const overview = await get(s, `/entries/${w.system.id}/place-overview`);
    expect(overview.inside.flatMap((g: { places: Array<{ entry: { name: string } }> }) => g.places.map((p) => p.entry.name))).toEqual(['Kethra IV']);
    expect(names((await get(s, `/entries/${w.empire.id}/structure`)).entries)).toEqual(['Empire', 'Guild']);
  });

  it('can still be opened directly, with their own views, and show up grey in Connections and Mentioned in', async () => {
    const w = await discardedWorld();
    const { s } = w;
    expect((await get(s, `/entries/${w.ghost.id}`)).canonStatus).toBe('discarded');
    // The Discarded Entry itself stays at the center of its own views; other Discarded Entries stay out.
    expect(names((await get(s, `/entries/${w.ghost.id}/network`)).entries)).toEqual(['Ghost', 'Ilya']);
    expect(names((await get(s, `/entries/${w.ghost.id}/family-tree`)).entries)).toEqual(['Ghost', 'Ilya', 'Orla']);
    expect(names((await get(s, `/entries/${w.cult.id}/structure`)).entries)).toEqual(['Cult', 'Empire']);
    expect((await get(s, `/entries/${w.wreck.id}/place-overview`)).inside).toEqual([]);

    const connections = await get(s, `/entries/${w.ilya.id}/connections`);
    const others = connections.groups.flatMap((g: { sections: Array<{ connections: Array<{ entry: { name: string; canonStatus?: string } }> }> }) =>
      g.sections.flatMap((section) => section.connections.map((c) => c.entry)));
    expect(others).toContainEqual(expect.objectContaining({ name: 'Ghost', canonStatus: 'discarded' }));
    expect(others).toContainEqual(expect.objectContaining({ name: 'Orla', canonStatus: 'draft' }));
    expect(connections.mentionedIn).toEqual([{ id: w.ghost.id, name: 'Ghost', canonStatus: 'discarded' }]);
  });

  it('lose their Markers in the Atlas', async () => {
    const w = await discardedWorld();
    const { s } = w;
    const sharp = (await import('sharp')).default;
    const bytes = await sharp({ create: { width: 40, height: 20, channels: 3, background: '#279' } }).png().toBuffer();
    const upload = await s.app.request(`${s.base}/images?name=map.png`, {
      method: 'POST', headers: { host: '127.0.0.1:1234', authorization: 'Bearer test-token', 'content-type': 'image/png' }, body: bytes,
    });
    const image = await upload.json() as { id: string };
    await s.call('PUT', `${s.base}/entries/${w.system.id}/map`, { imageId: image.id, expected: null });
    await s.call('PUT', `${s.base}/entries/${w.wreck.id}/map`, { imageId: image.id, expected: null });
    for (const entry of [w.planet, w.wreck, w.ghost]) {
      expect((await s.call('POST', `${s.base}/maps/${w.system.id}/markers`, { entryId: entry.id, x: 0.5, y: 0.5 })).status).toBe(201);
    }
    expect(names((await get(s, `/maps/${w.system.id}`)).markers.map((m: { entryName: string }) => ({ name: m.entryName })))).toEqual(['Kethra IV']);
    expect(await get(s, '/maps')).toEqual([expect.objectContaining({ placeName: 'Kethra System', markerCount: 1 })]);
    expect((await get(s, `/entries/${w.ghost.id}/markers`))).toEqual([]);
    // The Map of a Discarded Place still opens from its page: the list the page asks for includes it.
    expect((await get(s, `/maps/${w.wreck.id}`)).placeName).toBe('Wreck');
    expect((await get(s, `/maps?keep=${w.wreck.id}`)).map((m: { placeName: string }) => m.placeName)).toEqual(['Kethra System', 'Wreck']);
  });

  it('are folded in a Network that had them unfolded before, but stay in their own', async () => {
    const w = await discardedWorld();
    const { s } = w;
    // Ilya's Network was left with Ghost unfolded; then Ghost became Discarded.
    const unfolded = await s.call('GET', `${s.base}/entries/${w.ghost.id}/network?root=${w.ilya.id}`);
    expect(unfolded.status).toBe(404);
    expect(unfolded.body.error.code).toBe('entry_not_found');
    // Ghost's own Network keeps Ghost, also around an unfolded neighbor.
    expect(names((await get(s, `/entries/${w.ilya.id}/network?root=${w.ghost.id}`)).entries)).toEqual(['Ghost', 'Ilya', 'Orla']);
    await settings(s, { canonStatusEnabled: false });
    expect(names((await get(s, `/entries/${w.ghost.id}/network?root=${w.ilya.id}`)).entries)).toEqual(['Ghost', 'Ilya']);
  });

  it('pass the Places inside them on to the next Place that is shown', async () => {
    const w = await discardedWorld();
    const { s } = w;
    const catalog = (await s.call('GET', `${s.base}/relation-types`)).body as { types: Array<{ id: string; key: string }> };
    const typeId = catalog.types.find((t) => t.key === 'located-in')!.id;
    const dock = await s.create('Dock', 'place');
    expect((await s.call('POST', `${s.base}/relations`, { typeId, sourceId: dock.id, targetId: w.wreck.id })).status).toBe(201);
    expect(await get(s, '/place-tree')).toContainEqual(expect.objectContaining({ id: dock.id, parentId: w.system.id }));
    const inside = async (id: string) => (await get(s, `/entries/${id}/place-overview`)).inside
      .flatMap((g: { places: Array<{ entry: { name: string }; parent: { name: string } }> }) => g.places.map((p) => [p.entry.name, p.parent.name]));
    expect((await inside(w.system.id)).sort()).toEqual([['Dock', 'Kethra System'], ['Kethra IV', 'Kethra System']]);
    expect(await inside(w.wreck.id)).toEqual([['Dock', 'Wreck']]);
  });

  it('are left out of Needs Work and the counts, and "Not canon yet" lists Ideas and Drafts', async () => {
    const w = await discardedWorld();
    const { s } = w;
    const needsWork = await get(s, '/dashboard/needs-work');
    expect(needsWork.rows.map((r: { entryName: string }) => r.entryName)).not.toContain('Wreck');
    expect(needsWork.rows.map((r: { entryName: string }) => r.entryName)).not.toContain('Cult');
    expect(await get(s, '/dashboard/counts')).toEqual({ entries: 7, relations: 3, events: 1 });

    const notCanon = await get(s, '/dashboard/not-canon-yet');
    expect(notCanon).toEqual({
      rows: [
        expect.objectContaining({ entryId: w.orla.id, entryName: 'Orla', typeId: 'character', canonStatus: 'draft' }),
        expect.objectContaining({ entryId: w.planet.id, entryName: 'Kethra IV', typeId: 'place', canonStatus: 'idea' }),
      ],
      nextCursor: null,
    });
    await s.call('POST', `${s.base}/entries/${w.orla.id}/trash`);
    expect((await get(s, '/dashboard/not-canon-yet')).rows.map((r: { entryName: string }) => r.entryName)).toEqual(['Kethra IV']);
  });

  it('show up everywhere again while the World does not use Canon Status', async () => {
    const w = await discardedWorld();
    const { s } = w;
    await settings(s, { canonStatusEnabled: false });
    // Status changes made while the system was on no longer show in "Recently edited".
    expect((await get(s, '/dashboard/recently-edited')).rows.every((r: { kinds: string[] }) => !r.kinds.includes('canon_status'))).toBe(true);
    expect((await get(s, '/dashboard/needs-work')).rows.map((r: { entryName: string }) => r.entryName)).toEqual(expect.arrayContaining(['Wreck', 'Cult']));
    const overview = await get(s, `/entries/${w.system.id}/place-overview`);
    expect(overview.inside.flatMap((g: { places: Array<{ entry: { name: string } }> }) => g.places.map((p) => p.entry.name)).sort())
      .toEqual(['Kethra IV', 'Wreck']);
    expect(names((await get(s, `/entries/${w.ilya.id}/network`)).entries)).toEqual(['Ghost', 'Ilya', 'Lost Battle', 'Orla']);
    expect(names((await get(s, `/entries/${w.ilya.id}/family-tree`)).entries)).toEqual(['Ghost', 'Ilya', 'Orla']);
    expect(names(await get(s, '/place-tree'))).toEqual(['Kethra IV', 'Kethra System', 'Wreck']);
    expect(names((await get(s, `/entries/${w.empire.id}/structure`)).entries)).toEqual(['Cult', 'Empire', 'Guild']);
    expect(names((await get(s, '/timeline')).undated)).toEqual(['Cult', 'Empire', 'Guild', 'Lost Undated', 'Orla']);
    expect(await get(s, '/dashboard/counts')).toEqual({ entries: 12, relations: 8, events: 3 });
    expect(await get(s, '/dashboard/not-canon-yet')).toEqual({ rows: [], nextCursor: null });
  });
});

describe('World Mirror', () => {
  it('writes the Canon Status after the Base Type, counts it in the README and keeps Discarded Entries', async () => {
    const w = await discardedWorld();
    const { s } = w;
    const db = s.worlds.db(s.world.id);
    const files = () => renderWorld(db, s.worlds.info(s.world.id), 'now').files;
    const page = (all: Map<string, string>, name: string) => [...all].find(([path]) => path.includes(`/${name.toLowerCase()}--`))![1];

    const on = files();
    expect(page(on, 'wreck')).toMatch(/\nbase_type: "Place"\ncanon_status: "discarded"\n/);
    expect(page(on, 'orla')).toContain('\ncanon_status: "draft"\n');
    expect(on.get('README.md')).toContain('- Canon Status: Idea 1 · Draft 1 · Canon 5 · Discarded 5\n');

    await settings(s, { canonStatusEnabled: false });
    const off = files();
    expect(off.size).toBe(on.size);
    expect([...off.values()].some((file) => file.includes('canon_status') || file.includes('Canon Status'))).toBe(false);
  });
});

describe('AI Access', () => {
  it('tells the Canon Status of every Entry and can search by it, only while the World uses it', async () => {
    const w = await discardedWorld();
    const { s } = w;
    const query = async (args: string) => JSON.parse((await s.call('GET', `${s.base}/ai-access?${args}`)).body.text);

    const ilya = await query(`tool=get_entry&id=${w.ilya.id}`);
    expect(ilya).toMatchObject({ name: 'Ilya', canonStatus: 'canon' });
    expect(ilya.mentionedIn).toEqual([expect.objectContaining({ name: 'Ghost', canonStatus: 'discarded' })]);
    expect(ilya.relations).toContainEqual(expect.objectContaining({
      source: expect.objectContaining({ name: 'Ghost', canonStatus: 'discarded' }),
    }));
    const found = await query('tool=search_entries&query=Kethra');
    expect(found).toHaveLength(2);
    expect(found).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'Kethra IV', canonStatus: 'idea' }),
      expect.objectContaining({ name: 'Kethra System', canonStatus: 'canon' }),
    ]));
    expect((await query('tool=search_entries&query=Kethra&canon_status=idea')).map((e: { name: string }) => e.name)).toEqual(['Kethra IV']);
    // The AI sees Discarded Entries on dates too, marked as such.
    expect(await query('tool=timeline_between&from=50180&to=50181')).toContainEqual(
      expect.objectContaining({ name: 'Lost Battle', canonStatus: 'discarded' }));
    expect((await query('tool=world_overview')).canonStatuses).toEqual({ idea: 1, draft: 1, canon: 5, discarded: 5 });
    const invalid = await s.call('GET', `${s.base}/ai-access?tool=search_entries&query=Kethra&canon_status=maybe`);
    expect(invalid.body.isError).toBe(true);

    await settings(s, { canonStatusEnabled: false });
    const all = JSON.stringify([
      await query(`tool=get_entry&id=${w.ilya.id}`), await query('tool=search_entries&query=Kethra'),
      await query('tool=timeline_between&from=50100&to=50200'), await query('tool=world_overview'),
      await query('tool=list_entries&type=character'),
    ]);
    expect(all).not.toMatch(/canonStatus/);
    expect((await s.call('GET', `${s.base}/ai-access?tool=search_entries&query=Kethra&canon_status=idea`)).body.isError).toBe(true);
  });

  it('filters the search by Canon Status before it cuts the list', async () => {
    const s = await worldServer();
    const db = s.worlds.db(s.world.id);
    const author = db.prepare('SELECT id FROM author_list LIMIT 1').get()!.id as string;
    const insert = db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by, canon_status)
      VALUES (?, 'character', ?, ?, ?, ?, ?, ?)`);
    // More hits than the search keeps (SEARCH_LIMIT), the only Idea among the last of them.
    for (let i = 0; i < 230; i++) insert.run(`e${i}`, `Kethra Pilot ${String(i).padStart(3, '0')}`, at, author, at, author, i === 229 ? 'idea' : 'canon');
    const found = JSON.parse((await s.call('GET', `${s.base}/ai-access?tool=search_entries&query=Kethra&canon_status=idea`)).body.text);
    expect(found.map((e: { name: string }) => e.name)).toEqual(['Kethra Pilot 229']);
  });
});
