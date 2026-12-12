import { describe, expect, it } from 'vitest';
import { INTERFACE_VERSION } from '../src/shared/server-api';
import { standaloneServer } from './server-helpers';

describe('interface number', () => {
  it('is known without signing in', async () => {
    const s = standaloneServer();
    expect(await s.anonymous('GET', '/api/version')).toEqual({ status: 200, body: { interfaceVersion: INTERFACE_VERSION, testServer: false } });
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
      .toEqual({ id: mara.id, writerName: 'Mara', email: 'mara@kethra.example', isServerAdmin: true });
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
