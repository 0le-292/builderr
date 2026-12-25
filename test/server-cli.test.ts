import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { INTERFACE_VERSION } from '../src/shared/server-api';
import { Accounts } from '../src/server/standalone/accounts';
import { runCli } from '../src/server/standalone/cli';
import { openServerDb } from '../src/server/standalone/db';
import { hashPassword } from '../src/server/standalone/password';
import { tempDir } from './helpers';
import { standaloneServer } from './server-helpers';

async function cli(args: string[], env: Record<string, string>) {
  const lines: string[] = [];
  const result = await runCli(args, env, (line) => lines.push(line));
  return { ...result, output: lines.join('\n') };
}

describe('reset-password', () => {
  it('prints a new password while the server runs and ends all sign-ins', async () => {
    const s = standaloneServer();
    const mara = await s.register('Mara');
    const tarin = await s.register('Tarin');

    const result = await cli(['reset-password', 'Mara@kethra.example'], { BUILDERR_DATA_DIR: s.dataDir });
    expect(result.exitCode).toBe(0);
    const password = /: (\S{16})$/m.exec(result.output)![1]!;

    expect((await mara.call('GET', '/api/account')).status).toBe(401);
    expect((await tarin.call('GET', '/api/account')).status).toBe(200);
    const signIn = (pw: string) => s.anonymous('POST', '/api/sessions', { email: 'mara@kethra.example', password: pw });
    expect((await signIn('correct horse')).status).toBe(401);
    expect(await signIn(password)).toMatchObject({ status: 201, body: { account: { mustChangePassword: true } } });
  });

  it('says so when nobody has that email', async () => {
    const s = standaloneServer();
    await s.register('Mara');
    const result = await cli(['reset-password', 'nobody@kethra.example'], { BUILDERR_DATA_DIR: s.dataDir });
    expect(result).toMatchObject({ exitCode: 1, output: 'No account uses the email nobody@kethra.example' });
  });

  it('does not create an empty server in a wrong data folder', async () => {
    const dataDir = tempDir();
    const result = await cli(['reset-password', 'mara@kethra.example'], { BUILDERR_DATA_DIR: dataDir });
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain(dataDir);
    expect(existsSync(join(dataDir, 'server.sqlite'))).toBe(false);
  });

  it.each([[['reset-password']], [['unknown']], [['serve', 'extra']]])('explains the usage for %j', async (args) => {
    const result = await cli(args, { BUILDERR_DATA_DIR: tempDir() });
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('reset-password <email>');
  });
});

describe('serve', () => {
  it('answers over the network until stopped, keeping everything in the data folder', async () => {
    const dataDir = tempDir();
    const result = await cli([], { BUILDERR_DATA_DIR: dataDir, BUILDERR_PORT: '0', BUILDERR_TEST_SERVER: 'true' });
    try {
      expect(result.exitCode).toBe(0);
      const url = /http:\/\/127\.0\.0\.1:\d+/.exec(result.output)![0];
      const res = await fetch(`${url}/api/version`);
      expect(await res.json()).toEqual({ interfaceVersion: INTERFACE_VERSION, testServer: true, registrationOpen: true });
      expect(existsSync(join(dataDir, 'server.sqlite'))).toBe(true);
    } finally {
      await result.stop?.();
    }
  });

  it.each(['http', '70000', '-1'])('refuses the port %s', async (port) => {
    const result = await cli(['serve'], { BUILDERR_DATA_DIR: tempDir(), BUILDERR_PORT: port });
    expect(result.exitCode).toBe(1);
    expect(result.output).toContain('BUILDERR_PORT');
  });
});

describe('a sign-in that overlaps a password reset', () => {
  it('does not survive it', async () => {
    const s = standaloneServer();
    await s.register('Mara');
    const db = openServerDb(join(s.dataDir, 'server.sqlite'));
    try {
      const accounts = new Accounts(db);
      const newHash = await hashPassword('a new password');
      // The old password is still being checked when the reset replaces it.
      const signIn = accounts.signIn({ email: 'mara@kethra.example', password: 'correct horse' });
      db.prepare('UPDATE account SET password_hash = ?').run(newHash);
      await expect(signIn).rejects.toMatchObject({ code: 'login_failed' });
    } finally {
      db.close();
    }
  });

  it('wins against a password being changed at the same time', async () => {
    const s = standaloneServer();
    const mara = await s.register('Mara');
    const change = mara.call('POST', '/api/account/password', { currentPassword: 'correct horse', newPassword: 'battery staple' });
    const db = openServerDb(join(s.dataDir, 'server.sqlite'));
    try {
      // The current password is still being checked when the reset arrives.
      db.prepare('DELETE FROM session').run();
      db.prepare("UPDATE account SET password_hash = 'reset', must_change_password = 1").run();
      expect(await change).toEqual({ status: 401, body: { error: { code: 'unauthorized' } } });
      expect(db.prepare('SELECT password_hash FROM account').get()).toEqual({ password_hash: 'reset' });
    } finally {
      db.close();
    }
  });
});
