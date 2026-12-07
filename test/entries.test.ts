import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app';
import { BASE_TYPES } from '../src/shared/api';
import { checkAliases } from '../src/shared/validation';
import { TOKEN, tempDir, testServer, track, worldServer } from './helpers';

describe('entry types', () => {
  it('a new world has all Base Types, in sidebar order', async () => {
    const s = await worldServer();
    const res = await s.call('GET', `${s.base}/types`);
    expect(res.body.types.map((t: { id: string }) => t.id)).toEqual([...BASE_TYPES]);
    expect(res.body.types[0]).toEqual({ id: 'character', baseType: 'character', name: null });
  });
});

describe('creating entries', () => {
  it('creates an entry and remembers who made it', async () => {
    const s = await worldServer();
    const res = await s.call('POST', `${s.base}/entries`, { typeId: 'place', name: '  Kethra IV ' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ typeId: 'place', name: 'Kethra IV', aliases: [], createdBy: 'Mara', updatedBy: 'Mara', favorite: false, trashedAt: null });
    expect((await s.call('GET', `${s.base}/entries`)).body).toHaveLength(1);
  });

  it.each([
    [{ typeId: 'character', name: '  ' }, 'name_required'],
    [{ typeId: 'character', name: 'x'.repeat(121) }, 'name_too_long'],
    [{ typeId: 'dragon', name: 'Smaug' }, 'entry_type_unknown'],
    [{ typeId: 'character' }, 'invalid_input'],
  ])('rejects %o with %s', async (body, code) => {
    const s = await worldServer();
    const res = await s.call('POST', `${s.base}/entries`, body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe(code);
  });

  it('allows two entries with the same name (links go by id)', async () => {
    const s = await worldServer();
    await s.create('John');
    expect((await s.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'John' })).status).toBe(201);
  });
});

describe('changing entries', () => {
  it('renames and records the author who changed it last', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya');
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const res = await s.call('PATCH', `${s.base}/entries/${e.id}`, { name: 'Ilya Corrin' });
    expect(res.body).toMatchObject({ name: 'Ilya Corrin', createdBy: 'Mara', updatedBy: 'Jonas' });
    expect(res.body.updatedAt >= e.updatedAt).toBe(true);
  });

  it('saving without a real change does not claim the entry', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya');
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const res = await s.call('PATCH', `${s.base}/entries/${e.id}`, { name: ' Ilya ', aliases: [] });
    expect(res.body).toMatchObject({ updatedBy: 'Mara', updatedAt: e.updatedAt });
  });

  it('stores aliases in order, trimmed', async () => {
    const s = await worldServer();
    const e = await s.create('Ilya Corrin');
    const res = await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases: [' The Ashen Pilot', 'Corrin-7 '] });
    expect(res.body.aliases).toEqual(['The Ashen Pilot', 'Corrin-7']);
    const again = await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases: ['Corrin-7'] });
    expect(again.body.aliases).toEqual(['Corrin-7']);
  });

  it.each([
    [['Ash', ' ash '], 'alias_duplicate'],
    [['ILYA'], 'alias_same_as_name'],
    [[''], 'alias_required'],
    [['x'.repeat(121)], 'alias_too_long'],
  ])('rejects aliases %o with %s and changes nothing', async (aliases, code) => {
    const s = await worldServer();
    const e = await s.create('Ilya');
    const res = await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases });
    expect(res.body.error.code).toBe(code);
    expect((await s.call('GET', `${s.base}/entries/${e.id}`)).body.aliases).toEqual([]);
  });

  it('a rename that would equal an alias is refused', async () => {
    const s = await worldServer();
    const e = await s.create('Ilya');
    await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases: ['Ash'] });
    expect((await s.call('PATCH', `${s.base}/entries/${e.id}`, { name: 'ash' })).body.error.code).toBe('alias_same_as_name');
  });

  it('answers 404 for an unknown entry', async () => {
    const s = await worldServer();
    const res = await s.call('GET', `${s.base}/entries/nope`);
    expect(res).toEqual({ status: 404, body: { error: { code: 'entry_not_found' } } });
  });
});

describe('trash', () => {
  it('hides trashed entries, keeps their data and can restore them', async () => {
    const s = await worldServer();
    const e = await s.create('Ilya');
    await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases: ['Ash'] });
    const trashed = await s.call('POST', `${s.base}/entries/${e.id}/trash`);
    expect(trashed.body.trashedAt).not.toBeNull();
    expect((await s.call('GET', `${s.base}/entries`)).body).toEqual([]);
    expect((await s.call('PATCH', `${s.base}/entries/${e.id}`, { name: 'X' })).status).toBe(404);

    const restored = await s.call('POST', `${s.base}/entries/${e.id}/restore`);
    expect(restored.body).toMatchObject({ name: 'Ilya', aliases: ['Ash'], trashedAt: null });
    expect((await s.call('GET', `${s.base}/entries`)).body).toHaveLength(1);
  });
});

describe('favorites', () => {
  it('belong to the author, not to the world, and do not count as an edit', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya');
    const fav = await s.call('PUT', `${s.base}/entries/${e.id}/favorite`);
    expect(fav.body).toMatchObject({ favorite: true, updatedAt: e.updatedAt });
    expect((await s.call('GET', `${s.base}/entries`)).body[0].favorite).toBe(true);

    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect((await s.call('GET', `${s.base}/entries`)).body[0].favorite).toBe(false);

    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    await s.call('DELETE', `${s.base}/entries/${e.id}/favorite`);
    expect((await s.call('GET', `${s.base}/entries`)).body[0].favorite).toBe(false);
  });
});

describe('persistence', () => {
  it('entries, aliases and favorites survive closing and reopening the app', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya');
    await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases: ['Ash'] });
    await s.call('PUT', `${s.base}/entries/${e.id}/favorite`);
    s.worlds.closeAll();

    // A second start of the app with the same settings folder.
    const s2 = track(createApp({ appDataDir: s.appDataDir, defaultWorldsDir: tempDir(), token: TOKEN }));
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await s2.app.request(path, {
        method,
        headers: { host: '127.0.0.1:1', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return res.json();
    };
    await call('POST', '/api/worlds/open', { path: s.world.path });
    const again = await call('GET', `${s.base}/entries/${e.id}`);
    expect(again).toMatchObject({ name: 'Ilya', aliases: ['Ash'], favorite: true, createdBy: 'Mara' });
  });
});

describe('layout', () => {
  it('remembers open panels and Place Tree branches across restarts', async () => {
    const s = testServer();
    expect((await s.call('GET', '/api/app')).body.layout).toEqual({ sidebarOpen: true, panelOpen: true, expandedPlaceTree: [] });
    const layout = { sidebarOpen: false, panelOpen: true, expandedPlaceTree: ['place', 'parent-id'] };
    expect((await s.call('PUT', '/api/app/layout', layout)).body.layout).toEqual(layout);
    // Older clients sending panel preferences keep the tree state.
    const panelChange = { sidebarOpen: false, panelOpen: false };
    const expected = { ...layout, ...panelChange };
    expect((await s.call('PUT', '/api/app/layout', panelChange)).body.layout).toEqual(expected);
    expect((await s.call('PUT', '/api/app/layout', { sidebarOpen: 'no' })).status).toBe(400);
    expect((await s.call('PUT', '/api/app/layout', { ...layout, expandedPlaceTree: [42] })).status).toBe(400);
    const restarted = track(createApp({ appDataDir: s.appDataDir, defaultWorldsDir: s.worldsDir, token: TOKEN }));
    const response = await restarted.app.request('/api/app', { headers: { authorization: `Bearer ${TOKEN}`, host: '127.0.0.1:1234' } });
    expect(await response.json()).toMatchObject({ layout: expected });
  });
});

describe('checkAliases', () => {
  it('compares names like an author reads them', () => {
    expect(checkAliases('Ilya', ['Ash', 'Corrin'])).toBeNull();
    expect(checkAliases('Ilya', ['Äsh', 'äsh'])).toBe('alias_duplicate');
  });
});
