import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Accounts } from '../src/server/standalone/accounts';
import { openServerDb } from '../src/server/standalone/db';
import { INTERFACE_VERSION } from '../src/shared/server-api';
import { standaloneServer } from './server-helpers';

describe('interface number', () => {
  it('is known without signing in', async () => {
    const s = standaloneServer();
    expect(await s.anonymous('GET', '/api/version')).toEqual({ status: 200, body: { interfaceVersion: INTERFACE_VERSION, testServer: false, registrationOpen: true } });
  });

  it('marks a Test Server', async () => {
    const s = standaloneServer({ testServer: true });
    expect((await s.anonymous('GET', '/api/version')).body.testServer).toBe(true);
  });
});

describe('registering', () => {
  it('makes the first Account the Server Admin and later ones not', async () => {
    const s = standaloneServer();
    const mara = await s.register('Mara', 'Mara@Kethra.example');
    const tarin = await s.register('Tarin');
    expect((await mara.call('GET', '/api/account')).body)
      .toEqual({ id: mara.id, writerName: 'Mara', email: 'mara@kethra.example', isServerAdmin: true, canCreateWorlds: true, mustChangePassword: false });
    expect((await tarin.call('GET', '/api/account')).body).toMatchObject({ writerName: 'Tarin', isServerAdmin: false });
  });

  it('explains what is wrong with the details', async () => {
    const s = standaloneServer();
    await s.register('Mara');
    const input = { writerName: 'Tarin', email: 'tarin@kethra.example', password: 'correct horse' };
    const cases = [
      [{ email: ' MARA@kethra.example ' }, 409, 'email_taken'],
      [{ email: 'no-at-sign' }, 400, 'email_invalid'],
      [{ password: '1234567' }, 400, 'password_too_short'],
      [{ password: 'x'.repeat(201) }, 400, 'password_too_long'],
      [{ writerName: '  ' }, 400, 'name_required'],
      [{ writerName: 'x'.repeat(61) }, 400, 'name_too_long'],
      [{ password: 12345678 }, 400, 'invalid_input'],
    ] as const;
    for (const [change, status, code] of cases) {
      expect(await s.anonymous('POST', '/api/accounts', { ...input, ...change })).toEqual({ status, body: { error: { code } } });
    }
  });

  it('refuses everything else without signing in', async () => {
    const s = standaloneServer();
    const unauthorized = { status: 401, body: { error: { code: 'unauthorized' } } };
    expect(await s.anonymous('GET', '/api/account')).toEqual(unauthorized);
    expect(await s.callAs('made-up')('GET', '/api/account')).toEqual(unauthorized);
    expect(await s.anonymous('GET', '/api/worlds')).toEqual(unauthorized);
    expect(await s.anonymous('GET', '/api/accounts?q=a')).toEqual(unauthorized);
  });
});

describe('signing in and out', () => {
  it('gives a key that works until signing out, also after a server restart', async () => {
    const first = standaloneServer();
    const mara = await first.register('Mara');
    first.close();

    const s = standaloneServer({ dataDir: first.dataDir });
    expect((await s.callAs(mara.token)('GET', '/api/account')).body.writerName).toBe('Mara');
    const signedIn = await s.anonymous('POST', '/api/sessions', { email: ' Mara@kethra.example', password: 'correct horse' });
    expect(signedIn).toMatchObject({ status: 201, body: { account: { id: mara.id, writerName: 'Mara' } } });
    const second = s.callAs(signedIn.body.token);

    expect((await second('DELETE', '/api/sessions/current')).status).toBe(204);
    expect((await second('GET', '/api/account')).status).toBe(401);
    // Only this sign-in ended.
    expect((await s.callAs(mara.token)('GET', '/api/account')).status).toBe(200);
  });

  it('does not tell whether the email exists', async () => {
    const s = standaloneServer();
    await s.register('Mara');
    const failed = { status: 401, body: { error: { code: 'login_failed' } } };
    expect(await s.anonymous('POST', '/api/sessions', { email: 'mara@kethra.example', password: 'wrong horse!' })).toEqual(failed);
    expect(await s.anonymous('POST', '/api/sessions', { email: 'nobody@kethra.example', password: 'correct horse' })).toEqual(failed);
    expect((await s.anonymous('POST', '/api/sessions', { email: 'mara@kethra.example' })).status).toBe(400);
  });
});

const NEW_WORLD = { name: 'Andara', eraSuffix: 'GZ', present: '50214' };
const refused = (status: number, code: string) => ({ status, body: { error: { code } } });

/** Mara is the Server Admin, Tarin and Sera are not. */
async function serverWithAccounts() {
  const s = standaloneServer();
  const mara = await s.register('Mara');
  const tarin = await s.register('Tarin');
  const sera = await s.register('Sera');
  const signIn = (who: { email: string }, password = 'correct horse') => s.anonymous('POST', '/api/sessions', { email: who.email, password });
  const settings = (who: { id: string }) => `/api/server-settings/accounts/${who.id}`;
  return { ...s, mara, tarin, sera, signIn, settings };
}

describe('the own password', () => {
  it('needs the current one and signs out everywhere else', async () => {
    const s = await serverWithAccounts();
    const other = s.callAs((await s.signIn(s.sera)).body.token);
    const change = (currentPassword: string, newPassword: string) =>
      s.sera.call('POST', '/api/account/password', { currentPassword, newPassword });
    expect(await change('wrong horse!', 'battery staple')).toEqual(refused(400, 'password_wrong'));
    expect(await change('correct horse', 'short')).toEqual(refused(400, 'password_too_short'));
    expect(await change('correct horse', 'correct horse')).toEqual(refused(400, 'password_unchanged'));
    expect((await other('GET', '/api/account')).status).toBe(200);

    expect(await change('correct horse', 'battery staple')).toMatchObject({ status: 200, body: { id: s.sera.id, mustChangePassword: false } });
    expect((await s.sera.call('GET', '/api/account')).status).toBe(200);
    expect((await other('GET', '/api/account')).status).toBe(401);
    expect((await s.signIn(s.sera)).status).toBe(401);
    expect((await s.signIn(s.sera, 'battery staple')).status).toBe(201);
  });
});

describe('resetting a password', () => {
  it('shows a random one once, which only serves to set an own one', async () => {
    const s = await serverWithAccounts();
    const logged = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error')];
    const world = (await s.sera.call('POST', '/api/worlds', NEW_WORLD)).body;
    const { body: { password } } = await s.mara.call('POST', `${s.settings(s.sera)}/reset-password`);
    expect(password).toMatch(/^\S{16}$/);
    expect((await s.sera.call('GET', '/api/account')).status).toBe(401);
    expect((await s.signIn(s.sera)).status).toBe(401);

    const signedIn = await s.signIn(s.sera, password);
    expect(signedIn).toMatchObject({ status: 201, body: { account: { mustChangePassword: true } } });
    const sera = s.callAs(signedIn.body.token);
    expect((await sera('GET', '/api/account')).body.mustChangePassword).toBe(true);
    // Every other route of the server, whatever it is.
    const open = ['GET /api/version', 'POST /api/accounts', 'POST /api/sessions', 'GET /api/account', 'POST /api/account/password', 'DELETE /api/sessions/current'];
    const routes = s.app.routes.filter((r) => r.method !== 'ALL' && !open.includes(`${r.method} ${r.path}`));
    expect(routes.length).toBeGreaterThan(90);
    for (const { method, path } of routes) {
      const url = path.replace('/api/worlds/:id', `/api/worlds/${world.id}`).replace(/:\w+/g, 'x');
      expect(await sera(method, url, method === 'GET' ? undefined : {}), `${method} ${path}`).toEqual(refused(403, 'password_change_required'));
    }

    expect(await sera('POST', '/api/account/password', { currentPassword: password, newPassword: password })).toEqual(refused(400, 'password_unchanged'));
    expect((await sera('POST', '/api/account/password', { currentPassword: password, newPassword: 'battery staple' })).body.mustChangePassword).toBe(false);
    expect((await sera('GET', '/api/worlds')).body).toHaveLength(1);
    expect(JSON.stringify(logged.flatMap((log) => log.mock.calls))).not.toContain(password);
    for (const log of logged) log.mockRestore();
  });

  it('also allows signing out instead', async () => {
    const s = await serverWithAccounts();
    const { password } = (await s.mara.call('POST', `${s.settings(s.sera)}/reset-password`)).body;
    const sera = s.callAs((await s.signIn(s.sera, password)).body.token);
    expect((await sera('DELETE', '/api/sessions/current')).status).toBe(204);
    expect((await sera('GET', '/api/account')).status).toBe(401);
  });
});

describe('Server Settings', () => {
  it('are for Server Admins only', async () => {
    const s = await serverWithAccounts();
    const routes = s.app.routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/server-settings'));
    expect(routes.length).toBeGreaterThan(4);
    for (const { method, path } of routes) {
      const url = path.replace(':accountId', s.sera.id);
      expect(await s.sera.call(method, url, method === 'GET' ? undefined : { isServerAdmin: true }), `${method} ${path}`).toEqual(refused(403, 'forbidden'));
    }
    expect((await s.mara.call('GET', '/api/server-settings/accounts')).body).toEqual([
      { id: s.mara.id, writerName: 'Mara', email: 'mara@kethra.example', isServerAdmin: true, canCreateWorlds: true, mustChangePassword: false, deactivatedAt: null },
      { id: s.sera.id, writerName: 'Sera', email: 'sera@kethra.example', isServerAdmin: false, canCreateWorlds: true, mustChangePassword: false, deactivatedAt: null },
      { id: s.tarin.id, writerName: 'Tarin', email: 'tarin@kethra.example', isServerAdmin: false, canCreateWorlds: true, mustChangePassword: false, deactivatedAt: null },
    ]);
  });

  it('refuse unknown Accounts and changes that make no sense', async () => {
    const s = await serverWithAccounts();
    expect(await s.mara.call('PATCH', s.settings({ id: 'nobody' }), { deactivated: true })).toEqual(refused(404, 'account_not_found'));
    expect(await s.mara.call('POST', `${s.settings({ id: 'nobody' })}/reset-password`)).toEqual(refused(404, 'account_not_found'));
    for (const patch of [{}, { isServerAdmin: 'yes' }, { email: 'new@kethra.example' }]) {
      expect(await s.mara.call('PATCH', s.settings(s.sera), patch)).toEqual(refused(400, 'invalid_input'));
    }
    expect(await s.mara.call('PATCH', '/api/server-settings', { registrationOpen: 0 })).toEqual(refused(400, 'invalid_input'));
  });

  it('always leave one active Server Admin', async () => {
    const s = await serverWithAccounts();
    const last = refused(409, 'last_server_admin');
    expect(await s.mara.call('PATCH', s.settings(s.mara), { isServerAdmin: false })).toEqual(last);
    expect(await s.mara.call('PATCH', s.settings(s.mara), { deactivated: true })).toEqual(last);
    // Nothing of it was kept, not even the ended sign-ins.
    expect((await s.mara.call('GET', '/api/account')).body.isServerAdmin).toBe(true);

    await s.mara.call('PATCH', s.settings(s.sera), { isServerAdmin: true });
    await s.mara.call('PATCH', s.settings(s.sera), { deactivated: true });
    // Sera has the right but is deactivated, so she does not count.
    expect(await s.mara.call('PATCH', s.settings(s.mara), { isServerAdmin: false })).toEqual(last);
    await s.mara.call('PATCH', s.settings(s.sera), { deactivated: false });
    expect((await s.mara.call('PATCH', s.settings(s.mara), { isServerAdmin: false })).body.isServerAdmin).toBe(false);
    expect((await s.mara.call('GET', '/api/server-settings')).status).toBe(403);
  });
});

describe('a Deactivated Account', () => {
  it('cannot get in, keeps its name and Worlds, and comes back unchanged', async () => {
    const s = await serverWithAccounts();
    const world = (await s.tarin.call('POST', '/api/worlds', NEW_WORLD)).body;
    const base = `/api/worlds/${world.id}`;
    await s.tarin.call('PUT', `${base}/members/${s.sera.id}`);
    const entry = (await s.sera.call('POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' })).body;

    const { deactivatedAt } = (await s.mara.call('PATCH', s.settings(s.sera), { deactivated: true })).body;
    expect(deactivatedAt).toEqual(expect.any(String));
    expect((await s.sera.call('GET', `${base}/entries`)).status).toBe(401);
    // The reason only with the right password.
    expect(await s.signIn(s.sera)).toEqual(refused(403, 'account_deactivated'));
    expect(await s.signIn(s.sera, 'wrong horse!')).toEqual(refused(401, 'login_failed'));

    expect((await s.tarin.call('GET', `${base}/entries/${entry.id}`)).body.createdBy).toBe('Sera');
    expect((await s.tarin.call('GET', `${base}/members`)).body.members).toEqual([{ id: s.sera.id, writerName: 'Sera', access: 'write', deactivated: true }]);
    expect((await s.tarin.call('GET', '/api/accounts?q=sera')).body).toEqual([]);
    expect((await s.tarin.call('GET', '/api/accounts?q=sera@kethra.example')).body).toEqual([]);
    const other = (await s.tarin.call('POST', '/api/worlds', NEW_WORLD)).body;
    expect(await s.tarin.call('PUT', `/api/worlds/${other.id}/members/${s.sera.id}`)).toEqual(refused(404, 'account_not_found'));
    // Assigning the authors of an uploaded World still knows the name.
    expect((await s.tarin.call('GET', '/api/accounts?for=upload')).body).toContainEqual({ id: s.sera.id, writerName: 'Sera' });

    await s.mara.call('PATCH', s.settings(s.sera), { deactivated: false });
    const sera = s.callAs((await s.signIn(s.sera)).body.token);
    expect((await sera('PATCH', `${base}/entries/${entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
  });

  it('gets its name written into Worlds opened later', async () => {
    const s = await serverWithAccounts();
    const world = (await s.tarin.call('POST', '/api/worlds', NEW_WORLD)).body;
    const base = `/api/worlds/${world.id}`;
    await s.tarin.call('PUT', `${base}/members/${s.sera.id}`);
    await s.sera.call('POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' });
    await s.mara.call('PATCH', s.settings(s.sera), { deactivated: true });
    // As in a World restored from a backup made before Sera was renamed.
    s.worlds.db(world.id).prepare("UPDATE author_list SET name = 'Old name' WHERE id = ?").run(s.sera.id);
    s.close();
    const restarted = standaloneServer({ dataDir: s.dataDir });
    expect((await restarted.callAs(s.tarin.token)('GET', `${base}/entries`)).status).toBe(200);
    expect(restarted.worlds.db(world.id).prepare('SELECT name FROM author_list WHERE id = ?').get(s.sera.id)).toEqual({ name: 'Sera' });
  });

  it('is refused while it owns Worlds, naming them', async () => {
    const s = await serverWithAccounts();
    const andara = (await s.tarin.call('POST', '/api/worlds', NEW_WORLD)).body;
    const boreal = (await s.tarin.call('POST', '/api/worlds', { ...NEW_WORLD, name: 'Boreal' })).body;
    expect(await s.mara.call('PATCH', s.settings(s.tarin), { deactivated: true })).toEqual({
      status: 409,
      body: { error: { code: 'account_owns_worlds', worlds: [{ id: andara.id, name: 'Andara' }, { id: boreal.id, name: 'Boreal' }] } },
    });
    expect((await s.tarin.call('GET', '/api/worlds')).body).toHaveLength(2);
  });
});

describe('closed registration', () => {
  it('refuses new Accounts without telling which emails exist, and can be opened again', async () => {
    const s = await serverWithAccounts();
    expect((await s.mara.call('PATCH', '/api/server-settings', { registrationOpen: false })).body).toEqual({ registrationOpen: false });
    expect((await s.anonymous('GET', '/api/version')).body.registrationOpen).toBe(false);
    const input = { writerName: 'Ilya', password: 'correct horse' };
    for (const email of ['ilya@kethra.example', 'mara@kethra.example']) {
      expect(await s.anonymous('POST', '/api/accounts', { ...input, email })).toEqual(refused(403, 'registration_closed'));
    }
    expect((await s.signIn(s.sera)).status).toBe(201);
    await s.mara.call('PATCH', '/api/server-settings', { registrationOpen: true });
    expect((await s.anonymous('POST', '/api/accounts', { ...input, email: 'ilya@kethra.example' })).status).toBe(201);
  });

  it('still takes the first Account of a fresh server', async () => {
    const s = standaloneServer();
    const db = openServerDb(join(s.dataDir, 'server.sqlite'));
    new Accounts(db).setRegistrationOpen(false);
    db.close();
    expect((await s.anonymous('GET', '/api/version')).body.registrationOpen).toBe(true);
    expect((await s.register('Mara')).isServerAdmin).toBe(true);
    await expect(s.register('Tarin')).rejects.toThrow('registration_closed');
  });
});
