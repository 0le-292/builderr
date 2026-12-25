// Rights on the server (M13.1): World Access per Member, what an Account may do, and that both take effect at once.
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { LiveHub } from '../src/server/standalone/live';
import { CLIENT_HEADER, type LiveEvent } from '../src/shared/server-api';
import { standaloneServer } from './server-helpers';

const NEW_WORLD = { name: 'Andara', eraSuffix: 'GZ', present: '50214' };
const refused = (status: number, code: string) => ({ status, body: { error: { code } } });
const forbidden = refused(403, 'forbidden');

/** Mara is the Server Admin, Tarin owns "Andara" with the Entry "Ilya", Sera has the given World Access. */
async function serverWithMember(access: 'write' | 'read' = 'read', live?: LiveHub) {
  const s = standaloneServer({ live });
  const mara = await s.register('Mara');
  const tarin = await s.register('Tarin');
  const sera = await s.register('Sera');
  const world = (await tarin.call('POST', '/api/worlds', NEW_WORLD)).body;
  const base = `/api/worlds/${world.id}`;
  const entry = (await tarin.call('POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
  await tarin.call('PUT', `${base}/members/${sera.id}`, { access });
  return { ...s, mara, tarin, sera, world, base, entry };
}

describe('a server database from before M13', () => {
  it('keeps its Accounts, sign-ins, Worlds and Members, who may still write', async () => {
    const s = await serverWithMember('write');
    s.close();
    const file = join(s.dataDir, 'server.sqlite');
    const now = new DatabaseSync(file);
    const rows = Object.fromEntries(['account', 'session', 'world', 'member'].map((table) => [table, now.prepare(`SELECT * FROM ${table}`).all()]));
    now.close();
    rmSync(file);
    // The database as M6 to M12 created it.
    const old = new DatabaseSync(file);
    old.exec(`
      CREATE TABLE account (id TEXT PRIMARY KEY, writer_name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
        is_server_admin INTEGER NOT NULL, created_at TEXT NOT NULL) STRICT;
      CREATE TABLE session (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account (id) ON DELETE CASCADE, created_at TEXT NOT NULL) STRICT;
      CREATE TABLE world (id TEXT PRIMARY KEY, folder TEXT NOT NULL UNIQUE, owner_id TEXT NOT NULL REFERENCES account (id), created_at TEXT NOT NULL) STRICT;
      CREATE TABLE member (world_id TEXT NOT NULL REFERENCES world (id) ON DELETE CASCADE, account_id TEXT NOT NULL REFERENCES account (id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('write', 'read')), PRIMARY KEY (world_id, account_id)) STRICT;
      PRAGMA user_version = 1;
    `);
    for (const [table, columns] of Object.entries({
      account: ['id', 'writer_name', 'email', 'password_hash', 'is_server_admin', 'created_at'],
      session: ['token_hash', 'account_id', 'created_at'],
      world: ['id', 'folder', 'owner_id', 'created_at'],
      member: ['world_id', 'account_id', 'role'],
    })) {
      const insert = old.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`);
      for (const row of rows[table]!) insert.run(...columns.map((column) => row[column]!));
    }
    old.close();

    const updated = standaloneServer({ dataDir: s.dataDir });
    const sera = updated.callAs(s.sera.token);
    expect((await sera('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
    expect((await sera('GET', '/api/account')).body)
      .toEqual({ id: s.sera.id, writerName: 'Sera', email: 'sera@kethra.example', isServerAdmin: false, canCreateWorlds: true, mustChangePassword: false });
    expect((await updated.callAs(s.tarin.token)('GET', `${s.base}/members`)).body).toEqual({
      owner: { id: s.tarin.id, writerName: 'Tarin' },
      members: [{ id: s.sera.id, writerName: 'Sera', access: 'write', deactivated: false }],
    });
    expect((await updated.callAs(s.mara.token)('GET', '/api/server-settings')).body).toEqual({ registrationOpen: true });
    expect((await updated.anonymous('POST', '/api/sessions', { email: 'mara@kethra.example', password: 'correct horse' })).status).toBe(201);
  });
});

describe('World Access "Can read"', () => {
  /** What the spec leaves open: own Favorites, own views, the sign of life. */
  const OPEN = [
    'PUT /api/worlds/:id/entries/:entryId/favorite', 'DELETE /api/worlds/:id/entries/:entryId/favorite',
    'PUT /api/worlds/:id/entries/:entryId/network-view', 'PUT /api/worlds/:id/entries/:entryId/family-tree',
    'PUT /api/worlds/:id/entries/:entryId/structure', 'POST /api/worlds/:id/entries/:entryId/structure-network',
    'POST /api/worlds/:id/live/ping',
  ];

  it('refuses every writing route the server has, also one added later', async () => {
    const s = standaloneServer();
    // Stands for a route nobody thought of when writing this test.
    s.app.post('/api/worlds/:id/added-later', (c) => c.json({ written: true }));
    await s.register('Mara');
    const tarin = await s.register('Tarin');
    const sera = await s.register('Sera');
    const base = `/api/worlds/${(await tarin.call('POST', '/api/worlds', NEW_WORLD)).body.id}`;
    const entry = (await tarin.call('POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
    await tarin.call('PUT', `${base}/members/${sera.id}`, { access: 'read' });

    const routes = [...new Set(s.app.routes
      .filter((r) => !['ALL', 'GET', 'HEAD'].includes(r.method) && r.path.startsWith('/api/worlds/:id'))
      .map((r) => `${r.method} ${r.path}`))];
    expect(routes.length).toBeGreaterThan(40);
    expect(routes).toEqual(expect.arrayContaining([...OPEN, 'POST /api/worlds/:id/added-later']));
    for (const route of routes) {
      const [method, path] = route.split(' ') as [string, string];
      const url = path.replace('/api/worlds/:id', base).replace(':entryId', entry.id).replace(/:\w+/g, 'x');
      const res = await sera.call(method, url, {});
      if (OPEN.includes(route)) expect(res.status, route).not.toBe(403);
      else expect(res, route).toEqual(forbidden);
    }
    expect((await tarin.call('GET', `${base}/entries/${entry.id}`)).body).toMatchObject({ name: 'Ilya', updatedBy: 'Tarin' });
  });

  it('sees everything and keeps own Favorites and views, but cannot download the World', async () => {
    const s = await serverWithMember();
    expect((await s.sera.call('GET', '/api/worlds')).body)
      .toEqual([{ id: s.world.id, name: 'Andara', owner: { id: s.tarin.id, writerName: 'Tarin' }, canManageMembers: false, access: 'read' }]);
    expect((await s.tarin.call('GET', '/api/worlds')).body[0].access).toBe('write');
    expect((await s.sera.call('GET', `${s.base}/entries`)).body).toMatchObject([{ name: 'Ilya' }]);
    expect((await s.sera.call('GET', `${s.base}/trash`)).status).toBe(200);
    expect((await s.sera.call('GET', `${s.base}/ai-access?tool=world_overview`)).body.text).toContain('Andara');

    expect((await s.sera.call('PUT', `${s.base}/entries/${s.entry.id}/favorite`)).status).toBe(200);
    expect((await s.sera.call('GET', `${s.base}/entries/${s.entry.id}`)).body.favorite).toBe(true);
    expect((await s.tarin.call('GET', `${s.base}/entries/${s.entry.id}`)).body.favorite).toBe(false);
    const view = { unfolded: [s.entry.id], filter: { groupIds: null, hideUncertain: true, mentions: false }, positions: {} };
    await s.sera.call('PUT', `${s.base}/entries/${s.entry.id}/network-view`, view);
    expect((await s.sera.call('GET', `${s.base}/entries/${s.entry.id}/network-view`)).body).toEqual(view);

    expect(await s.sera.call('GET', `${s.base}/download`)).toEqual(forbidden);
    expect((await s.sera.call('HEAD', `${s.base}/download`)).status).toBe(403);
    expect((await s.tarin.call('GET', `${s.base}/download`)).status).toBe(200);
  });

  it('leaves no Edit Lock and no trace in the World by looking', async () => {
    const s = await serverWithMember();
    for (const suffix of ['', '/image', '/map', '/text', '/lock']) {
      for (const method of ['HEAD', 'GET']) await s.sera.call(method, `${s.base}/entries/${s.entry.id}${suffix}`);
    }
    await s.sera.call('POST', `${s.base}/live/ping`);
    expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
    // The Author List would ask who she is when the World is uploaded elsewhere.
    expect(s.worlds.db(s.world.id).prepare('SELECT name FROM author_list').all()).toEqual([{ name: 'Tarin' }]);
  });

  it('is set where Members are managed; new ones start with "Can edit"', async () => {
    const s = await serverWithMember('write');
    const member = `${s.base}/members/${s.sera.id}`;
    const accessAfter = async (body?: unknown) => (await s.tarin.call('PUT', member, body)).body.members[0].access;
    expect(await accessAfter({ access: 'read' })).toBe('read');
    // Adding someone who is there already changes nothing.
    expect(await accessAfter()).toBe('read');
    expect(await s.tarin.call('PUT', member, { access: 'admin' })).toEqual(refused(400, 'invalid_input'));
    await s.tarin.call('DELETE', member);
    // Nothing that was not understood may end up as "Can edit".
    for (const body of [{ access: 'admin' }, 'read', ['read']]) {
      expect(await s.tarin.call('PUT', member, body), JSON.stringify(body)).toEqual(refused(400, 'invalid_input'));
    }
    expect((await s.tarin.call('GET', `${s.base}/members`)).body.members).toEqual([]);
    expect(await accessAfter()).toBe('write');
  });

  it('does not limit a Server Admin', async () => {
    const s = await serverWithMember();
    await s.tarin.call('PUT', `${s.base}/members/${s.mara.id}`, { access: 'read' });
    expect((await s.mara.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
    expect((await s.mara.call('GET', '/api/worlds')).body[0].access).toBe('write');
  });
});

describe('a request still on its way when rights change', () => {
  /** Starts the request; `finish` sends its body. */
  const begin = async (s: Awaited<ReturnType<typeof serverWithMember>>, token: string, method: string, path: string, body: unknown) => {
    let finish = () => {};
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        finish = () => {
          controller.enqueue(new TextEncoder().encode(JSON.stringify(body)));
          controller.close();
        };
      },
    });
    const response = s.app.request(path, {
      method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: stream, duplex: 'half',
    } as RequestInit);
    await new Promise((resolve) => setTimeout(resolve, 5));
    return async () => {
      finish();
      const res = await response;
      return { status: res.status, body: await res.json() };
    };
  };

  it.each([
    ['"Can read"', forbidden, (s) => s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`, { access: 'read' })],
    ['removed', refused(404, 'world_not_found'), (s) => s.tarin.call('DELETE', `${s.base}/members/${s.sera.id}`)],
    ['deactivated', refused(401, 'unauthorized'), (s) => s.mara.call('PATCH', `/api/server-settings/accounts/${s.sera.id}`, { deactivated: true })],
  ] as Array<[string, object, (s: Awaited<ReturnType<typeof serverWithMember>>) => Promise<unknown>]>)(
    'writes nothing once its Account is %s', async (_, refusal, revoke) => {
      const s = await serverWithMember('write');
      const place = (await s.tarin.call('POST', `${s.base}/entries`, { typeId: 'place', name: 'Kethra IV' })).body;
      const requests = [
        await begin(s, s.sera.token, 'PUT', `${s.base}/entries/${s.entry.id}/text`, {
          text: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Too late' }] }] },
        }),
        await begin(s, s.sera.token, 'PATCH', `${s.base}/entries/${place.id}`, { name: 'Too late' }),
        await begin(s, s.sera.token, 'POST', `${s.base}/entries`, { typeId: 'character', name: 'Too late' }),
        await begin(s, s.sera.token, 'POST', `${s.base}/types`, { name: 'Too late', baseType: 'note' }),
        await begin(s, s.sera.token, 'PATCH', s.base, { name: 'Too late' }),
        await begin(s, s.sera.token, 'POST', `${s.base}/images?name=late.png`, 'not even an image'),
      ];
      await revoke(s);
      for (const finish of requests) expect(await finish()).toEqual(refusal);
      expect((await s.tarin.call('GET', '/api/worlds')).body[0].name).toBe('Andara');
      expect((await s.tarin.call('GET', `${s.base}/entries`)).body).toHaveLength(2);
      // No Edit Lock came back either.
      expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
      expect((await s.tarin.call('PATCH', `${s.base}/entries/${place.id}`, { name: 'Kethra V' })).status).toBe(200);
    });

  it('does not give a former Server Admin the rights back', async () => {
    const s = await serverWithMember();
    const settings = `/api/server-settings/accounts/${s.sera.id}`;
    await s.mara.call('PATCH', settings, { isServerAdmin: true });
    const requests = [
      await begin(s, s.sera.token, 'PATCH', settings, { isServerAdmin: true, deactivated: false }),
      await begin(s, s.sera.token, 'PATCH', '/api/server-settings', { registrationOpen: false }),
      await begin(s, s.sera.token, 'PUT', `${s.base}/members/${s.sera.id}`, { access: 'write' }),
    ];
    await s.mara.call('PATCH', settings, { isServerAdmin: false });
    for (const finish of requests) expect(await finish()).toEqual(forbidden);
    expect((await s.sera.call('GET', '/api/account')).body.isServerAdmin).toBe(false);
    expect((await s.sera.call('GET', '/api/worlds')).body[0].access).toBe('read');

    await s.mara.call('PATCH', settings, { isServerAdmin: true });
    const late = await begin(s, s.sera.token, 'PATCH', settings, { deactivated: false });
    await s.mara.call('PATCH', settings, { deactivated: true });
    expect(await late()).toEqual(refused(401, 'unauthorized'));
    expect((await s.anonymous('POST', '/api/sessions', { email: 'sera@kethra.example', password: 'correct horse' })).body.error.code).toBe('account_deactivated');
  });
});

describe('"Can create worlds"', () => {
  it('covers creating and uploading, from the first chunk on', async () => {
    const s = await serverWithMember();
    const upload = `/api/uploads/${randomUUID()}`;
    const chunk = `${upload}/chunk?file=world.sqlite&offset=0`;
    expect((await s.sera.call('PUT', chunk, { any: 'bytes' })).status).toBe(204);

    const settings = `/api/server-settings/accounts/${s.sera.id}`;
    expect((await s.mara.call('PATCH', settings, { canCreateWorlds: false })).body).toMatchObject({ writerName: 'Sera', canCreateWorlds: false });
    expect(await s.sera.call('POST', '/api/worlds', NEW_WORLD)).toEqual(forbidden);
    expect(await s.sera.call('PUT', chunk, { any: 'bytes' })).toEqual(forbidden);
    expect(await s.sera.call('POST', `${upload}/finish`, { assignments: [] })).toEqual(forbidden);

    // A Server Admin may anyway; the Server Settings still show the setting itself.
    expect((await s.mara.call('PATCH', settings, { isServerAdmin: true })).body.canCreateWorlds).toBe(false);
    expect((await s.sera.call('GET', '/api/account')).body.canCreateWorlds).toBe(true);
    expect((await s.sera.call('POST', '/api/worlds', NEW_WORLD)).status).toBe(201);

    await s.mara.call('PATCH', settings, { isServerAdmin: false, canCreateWorlds: true });
    expect((await s.sera.call('POST', '/api/worlds', NEW_WORLD)).status).toBe(201);
  });
});

describe('changed rights while a World is open', () => {
  /** A running program of an Account, with its live connection. */
  const program = async (s: Awaited<ReturnType<typeof serverWithMember>>, token: string) => {
    const headers = { host: '100.64.0.1:4100', 'content-type': 'application/json', authorization: `Bearer ${token}`, [CLIENT_HEADER]: randomUUID() };
    const events: LiveEvent[] = [];
    let ended = false;
    const res = await s.app.request(`${s.base}/live`, { headers });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    void (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const part of value.split('\n\n')) if (part.startsWith('data: ')) events.push(JSON.parse(part.slice(6)) as LiveEvent);
      }
      ended = true;
    })();
    await settle();
    const lock = () => s.app.request(`${s.base}/entries/${s.entry.id}/lock`, { method: 'PUT', headers });
    return { events, lock, ended: () => ended };
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const about = (events: LiveEvent[]) => events.filter((e) => e.type === 'access' || e.type === 'ended');

  it('"Can edit" to "Can read" ends the Edit Lock and tells the program, which stays connected', async () => {
    const s = await serverWithMember('write');
    const sera = await program(s, s.sera.token);
    const tarin = await program(s, s.tarin.token);
    expect(sera.events[0]).toMatchObject({ type: 'hello', access: 'write' });
    expect((await sera.lock()).status).toBe(204);

    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`, { access: 'read' });
    await settle();
    expect(about(sera.events)).toEqual([{ type: 'access', access: 'read' }]);
    expect(sera.ended()).toBe(false);
    expect(about(tarin.events)).toEqual([]);
    expect(tarin.events.at(-1)).toMatchObject({ type: 'lock', entryId: s.entry.id, holder: null, reason: 'released' });
    expect((await sera.lock()).status).toBe(403);

    await s.tarin.call('PUT', `${s.base}/members/${s.sera.id}`, { access: 'write' });
    await settle();
    expect(about(sera.events).at(-1)).toEqual({ type: 'access', access: 'write' });
  });

  it('ends the Edit Lock also while the program is not connected', async () => {
    const s = await serverWithMember('write');
    expect((await s.sera.call('PUT', `${s.base}/entries/${s.entry.id}/lock`)).status).toBe(204);
    expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(409);
    await s.tarin.call('DELETE', `${s.base}/members/${s.sera.id}`);
    expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
  });

  it('a removed Member hears why and is gone from Who\'s Here', async () => {
    const s = await serverWithMember();
    const sera = await program(s, s.sera.token);
    const tarin = await program(s, s.tarin.token);
    await s.tarin.call('DELETE', `${s.base}/members/${s.sera.id}`);
    await settle();
    expect(about(sera.events)).toEqual([{ type: 'ended', reason: 'access_removed' }]);
    expect(sera.ended()).toBe(true);
    expect(tarin.events.at(-1)).toEqual({ type: 'whos_here', whosHere: [{ id: s.tarin.id, writerName: 'Tarin' }] });
  });

  it('losing "Server admin" takes away the Worlds that came with it', async () => {
    const s = await serverWithMember();
    await s.mara.call('PATCH', `/api/server-settings/accounts/${s.sera.id}`, { isServerAdmin: true });
    await s.tarin.call('PUT', `${s.base}/members/${s.mara.id}`, { access: 'read' });
    const mara = await program(s, s.mara.token);
    const sera = await program(s, s.sera.token);
    expect(mara.events[0]).toMatchObject({ access: 'write' });
    await s.tarin.call('DELETE', `${s.base}/members/${s.sera.id}`);
    // Mara falls back to what she is as a Member, Sera to nothing.
    await s.sera.call('PATCH', `/api/server-settings/accounts/${s.mara.id}`, { isServerAdmin: false });
    await settle();
    expect(about(mara.events)).toEqual([{ type: 'access', access: 'read' }]);
    expect(about(sera.events)).toEqual([]);
  });

  it('a deactivated Account hears why, a reset or changed password signs other programs out', async () => {
    const s = await serverWithMember();
    const signIn = async () => (await s.anonymous('POST', '/api/sessions', { email: 'sera@kethra.example', password: 'correct horse' })).body.token as string;
    const here = await program(s, s.sera.token);
    const elsewhere = await program(s, await signIn());
    await s.sera.call('POST', '/api/account/password', { currentPassword: 'correct horse', newPassword: 'battery staple' });
    await settle();
    expect(about(here.events)).toEqual([]);
    expect(about(elsewhere.events)).toEqual([{ type: 'ended', reason: 'signed_out' }]);

    await s.mara.call('PATCH', `/api/server-settings/accounts/${s.sera.id}`, { deactivated: true });
    await settle();
    expect(about(here.events)).toEqual([{ type: 'ended', reason: 'account_deactivated' }]);

    const tarin = await program(s, s.tarin.token);
    await s.mara.call('POST', `/api/server-settings/accounts/${s.tarin.id}/reset-password`);
    await settle();
    expect(about(tarin.events)).toEqual([{ type: 'ended', reason: 'signed_out' }]);
  });

  it('signing out ends the live connection', async () => {
    const s = await serverWithMember();
    const sera = await program(s, s.sera.token);
    await s.sera.call('DELETE', '/api/sessions/current');
    await settle();
    expect(about(sera.events)).toEqual([{ type: 'ended', reason: 'signed_out' }]);
  });

  it('a password reset from the console reaches the running server with the next sweep', async () => {
    const live = new LiveHub(Date.now, null);
    const s = await serverWithMember('write', live);
    const sera = await program(s, s.sera.token);
    await sera.lock();
    const { runCli } = await import('../src/server/standalone/cli');
    await runCli(['reset-password', 'sera@kethra.example'], { BUILDERR_DATA_DIR: s.dataDir }, () => {});
    live.sweep();
    await settle();
    expect(about(sera.events)).toEqual([{ type: 'ended', reason: 'signed_out' }]);
    expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
  });
});
