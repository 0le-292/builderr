import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { standaloneServer } from './server-helpers';

const NEW_WORLD = { name: 'Andara', eraSuffix: 'GZ', present: '50214' };
const text = (words: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] });

/** Mara is the Server Admin, Tarin owns "Andara", Sera has nothing to do with it. */
async function serverWithWorld() {
  const s = standaloneServer();
  const mara = await s.register('Mara');
  const tarin = await s.register('Tarin');
  const sera = await s.register('Sera');
  const world = (await tarin.call('POST', '/api/worlds', NEW_WORLD)).body;
  const base = `/api/worlds/${world.id}`;
  return { ...s, mara, tarin, sera, world, base };
}

describe('Server Worlds', () => {
  it('can be created by any Account, which becomes the Owner', async () => {
    const s = await serverWithWorld();
    expect(s.world).toEqual({ id: expect.any(String), name: 'Andara', eraSuffix: 'GZ', present: expect.any(Object), allowAiAccess: true,
      canonStatusEnabled: true, newEntryCanonStatus: 'draft', path: '' });
    expect(existsSync(join(s.dataDir, 'worlds', s.world.id, 'world.sqlite'))).toBe(true);
    // The same name twice is fine: folders are named after the id.
    expect((await s.sera.call('POST', '/api/worlds', NEW_WORLD)).status).toBe(201);
    expect((await s.tarin.call('POST', '/api/worlds', { ...NEW_WORLD, name: ' ' })).body.error.code).toBe('name_required');
    expect((await s.tarin.call('GET', '/api/worlds')).body)
      .toEqual([{ id: s.world.id, name: 'Andara', owner: { id: s.tarin.id, writerName: 'Tarin' }, canManageMembers: true, access: 'write' }]);
  });

  it('reserve AI Access changes for the Owner and Server Admin', async () => {
    const s = await serverWithWorld();
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    expect((await s.tarin.call('PATCH', s.base, { allowAiAccess: false })).body.allowAiAccess).toBe(false);
    expect((await s.sera.call('PATCH', s.base, { allowAiAccess: true })).status).toBe(403);
    const query = `${s.base}/ai-access?tool=world_overview`;
    expect((await s.sera.call('GET', query)).body.isError).toBe(true);
    expect((await s.mara.call('PATCH', s.base, { allowAiAccess: true })).body.allowAiAccess).toBe(true);
    expect((await s.sera.call('GET', query)).body.text).toContain('Andara');
  });

  it('are listed for their Owner, their Members and the Server Admin only', async () => {
    const s = await serverWithWorld();
    const names = async (who: typeof s.mara) => (await who.call('GET', '/api/worlds')).body.map((w: { name: string }) => w.name);
    expect(await names(s.mara)).toEqual(['Andara']);
    expect(await names(s.sera)).toEqual([]);
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    expect((await s.sera.call('GET', '/api/worlds')).body[0]).toMatchObject({ name: 'Andara', canManageMembers: false });
  });

  it('answer no request at all from a foreign Account', async () => {
    const s = await serverWithWorld();
    const entry = (await s.tarin.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
    const routes = s.app.routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/worlds/:id'));
    // Guards against this test passing because it found no routes.
    expect(routes.length).toBeGreaterThan(50);
    for (const { method, path } of routes) {
      const url = path.replace(':id', s.world.id).replace(':entryId', entry.id).replace(/:\w+/g, 'x');
      const res = await s.sera.call(method, url, method === 'GET' ? undefined : {});
      expect(res, `${method} ${path}`).toEqual({ status: 404, body: { error: { code: 'world_not_found' } } });
    }
    expect(await s.sera.call('GET', '/api/worlds/no-such-world')).toMatchObject({ status: 404, body: { error: { code: 'world_not_found' } } });
    expect((await s.tarin.call('GET', `${s.base}/entries`)).body).toHaveLength(1);
  });

  it('let Members read and write, until they are removed', async () => {
    const s = await serverWithWorld();
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    const entry = await s.sera.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' });
    expect(entry.status).toBe(201);
    expect((await s.sera.call('PUT', `${s.base}/entries/${entry.body.id}/text`, { text: text('A pilot') })).status).toBe(200);
    expect((await s.sera.call('PATCH', s.base, { name: 'Andara Reach' })).body).toMatchObject({ name: 'Andara Reach', path: '' });
    expect((await s.sera.call('GET', s.base)).body).toMatchObject({ name: 'Andara Reach', path: '' });

    await s.tarin.call('DELETE', `${s.base}/members/${s.sera.id}`);
    expect((await s.sera.call('GET', `${s.base}/entries`)).status).toBe(404);
  });

  it('stay available after a server restart', async () => {
    const s = await serverWithWorld();
    await s.tarin.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' });
    s.close();
    const restarted = standaloneServer({ dataDir: s.dataDir });
    const tarin = restarted.callAs(s.tarin.token);
    expect((await tarin('GET', `${s.base}/entries`)).body).toMatchObject([{ name: 'Ilya' }]);
  });
});

describe('Members', () => {
  it('are managed by the Owner and the Server Admin only', async () => {
    const s = await serverWithWorld();
    const owner = { id: s.tarin.id, writerName: 'Tarin' };
    const sera = { id: s.sera.id, writerName: 'Sera', access: 'write', deactivated: false };
    expect((await s.tarin.call('GET', `${s.base}/members`)).body).toEqual({ owner, members: [] });
    expect((await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`)).body).toEqual({ owner, members: [sera] });
    // Twice is harmless, and the Owner is not also a Member.
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    expect((await s.tarin.call('PUT', `${s.base}/members/${s.tarin.id}`)).body).toEqual({ owner, members: [sera] });
    expect((await s.tarin.call('PUT', `${s.base}/members/nobody`)).body.error.code).toBe('account_not_found');

    const forbidden = { status: 403, body: { error: { code: 'forbidden' } } };
    expect(await s.sera.call('GET', `${s.base}/members`)).toEqual(forbidden);
    expect(await s.sera.call('PUT', `${s.base}/members/${s.mara.id}`)).toEqual(forbidden);
    expect(await s.sera.call('DELETE', `${s.base}/members/${s.sera.id}`)).toEqual(forbidden);

    expect((await s.mara.call('DELETE', `${s.base}/members/${s.sera.id}`)).body).toEqual({ owner, members: [] });
  });

  it('are found by Writer Name or the whole email, without showing emails', async () => {
    const s = await serverWithWorld();
    const find = async (q: string) => (await s.tarin.call('GET', `/api/accounts?q=${encodeURIComponent(q)}`)).body;
    expect(await find('ser')).toEqual([{ id: s.sera.id, writerName: 'Sera' }]);
    expect(await find(' SERA@kethra.example ')).toEqual([{ id: s.sera.id, writerName: 'Sera' }]);
    expect(await find('kethra.example')).toEqual([]);
    expect(await find('')).toEqual([]);
  });
});

describe('authors in Server Worlds', () => {
  it('are the Accounts, also for Favorites and images', async () => {
    const s = await serverWithWorld();
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    const entry = (await s.tarin.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
    await s.sera.call('PUT', `${s.base}/entries/${entry.id}/favorite`);
    await s.sera.call('PUT', `${s.base}/entries/${entry.id}/text`, { text: text('A pilot') });

    const seen = (await s.tarin.call('GET', `${s.base}/entries/${entry.id}`)).body;
    expect(seen).toMatchObject({ createdBy: 'Tarin', updatedBy: 'Sera', favorite: false });
    expect((await s.sera.call('GET', `${s.base}/entries/${entry.id}`)).body.favorite).toBe(true);
    const db = s.worlds.db(s.world.id);
    expect(db.prepare('SELECT updated_by FROM entry').get()).toEqual({ updated_by: s.sera.id });

    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'black' } }).png().toBuffer();
    const upload = await s.app.request(`${s.base}/images?name=a.png`, {
      method: 'POST', headers: { authorization: `Bearer ${s.sera.token}` }, body: new Uint8Array(png),
    });
    expect(await upload.json()).toMatchObject({ createdBy: 'Sera' });
  });

  it('show a changed Writer Name in every World, also ones the Account has left', async () => {
    const s = await serverWithWorld();
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    const entry = (await s.sera.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
    await s.tarin.call('DELETE', `${s.base}/members/${s.sera.id}`);
    const own = (await s.sera.call('POST', '/api/worlds', NEW_WORLD)).body;
    // The server restarted in between: no World is open.
    s.close();
    const restarted = standaloneServer({ dataDir: s.dataDir });
    const sera = restarted.callAs(s.sera.token);

    expect((await sera('PATCH', '/api/account', { writerName: ' Sera Dain ' })).body).toMatchObject({ writerName: 'Sera Dain' });
    expect((await restarted.callAs(s.tarin.token)('GET', `${s.base}/entries/${entry.id}`)).body.createdBy).toBe('Sera Dain');
    const names = restarted.worlds.db(own.id).prepare('SELECT name FROM author_list WHERE id = ?').all(s.sera.id);
    expect(names).toEqual([{ name: 'Sera Dain' }]);
    expect((await sera('PATCH', '/api/account', { writerName: '' })).body.error.code).toBe('name_required');
  });

  it('keep an Account away from the names a World brought along', async () => {
    const s = await serverWithWorld();
    const db = s.worlds.db(s.world.id);
    // As after an upload (M6.4): a name from before Accounts, waiting to be assigned.
    db.prepare("INSERT INTO author_list (id, name) VALUES ('legacy:1', 'Tarin')").run();
    await s.tarin.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' });
    expect(db.prepare("SELECT name FROM author_list WHERE id = 'legacy:1'").get()).toEqual({ name: 'Tarin' });
  });
});

describe('remembered views', () => {
  it('belong to each Account', async () => {
    const s = await serverWithWorld();
    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`);
    const entry = (await s.tarin.call('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
    const view = { unfolded: [entry.id], filter: { groupIds: null, hideUncertain: true, mentions: false }, positions: {} };
    expect((await s.tarin.call('PUT', `${s.base}/entries/${entry.id}/network-view`, view)).status).toBe(204);
    expect((await s.tarin.call('GET', `${s.base}/entries/${entry.id}/network-view`)).body).toEqual(view);
    expect((await s.sera.call('GET', `${s.base}/entries/${entry.id}/network-view`)).body).toBeNull();
  });
});

describe('a World file that cannot be written', () => {
  it('does not stop a Writer Name change from reaching the other Worlds', async () => {
    const s = await serverWithWorld();
    const other = (await s.tarin.call('POST', '/api/worlds', { ...NEW_WORLD, name: 'Boreal' })).body;
    s.worlds.db(s.world.id).exec("CREATE TRIGGER broken BEFORE UPDATE ON author_list BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect((await s.tarin.call('PATCH', '/api/account', { writerName: 'Tarin Sol' })).status).toBe(200);
      expect(errors).toHaveBeenCalledOnce();
    } finally {
      errors.mockRestore();
    }
    expect(s.worlds.db(other.id).prepare('SELECT name FROM author_list').all()).toEqual([{ name: 'Tarin Sol' }]);
  });
});

describe('a World file in the wrong folder', () => {
  it('is not opened, so it cannot take the place of the World it was copied from', async () => {
    const s = await serverWithWorld();
    const other = (await s.sera.call('POST', '/api/worlds', { ...NEW_WORLD, name: 'Boreal' })).body;
    s.close();
    const file = (id: string) => join(s.dataDir, 'worlds', id, 'world.sqlite');
    copyFileSync(file(s.world.id), file(other.id));

    const restarted = standaloneServer({ dataDir: s.dataDir });
    const tarin = restarted.callAs(s.tarin.token);
    const sera = restarted.callAs(s.sera.token);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await tarin('POST', `${s.base}/entries`, { typeId: 'character', name: 'Ilya' });
      expect((await sera('GET', '/api/worlds')).body).toEqual([]);
      expect((await sera('GET', `/api/worlds/${other.id}/entries`)).status).toBe(400);
    } finally {
      errors.mockRestore();
    }
    await tarin('POST', `${s.base}/entries`, { typeId: 'character', name: 'Aren' });
    restarted.close();
    const again = standaloneServer({ dataDir: s.dataDir });
    expect((await again.callAs(s.tarin.token)('GET', `${s.base}/entries`)).body).toHaveLength(2);
  });
});
