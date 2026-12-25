import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ServerBackups } from '../src/shared/server-api';
import { parseBackupSchedule, scheduleBackups } from '../src/server/standalone/backup-schedule';
import { schemaVersion, WORLD_FILE_NAME } from '../src/server/db/world-db';
import { Backups, backupServer } from '../src/server/standalone/backup';
import { runCli } from '../src/server/standalone/cli';
import { SERVER_DB_FILE_NAME } from '../src/server/standalone/db';
import { prepareServerData } from '../src/server/standalone/prepare-data';
import { WORLDS_DIR_NAME } from '../src/server/standalone/worlds';
import { tempDir, writeLegacyWorld } from './helpers';
import { standaloneServer } from './server-helpers';

function backupDirs(backupDir: string): string[] {
  return readdirSync(backupDir).filter((name) => /^\d{4}-/.test(name)).sort();
}

function fixture() {
  const dataDir = tempDir();
  const backupDir = tempDir();
  const world = join(dataDir, WORLDS_DIR_NAME, 'kethra');
  mkdirSync(world, { recursive: true });
  return { dataDir, backupDir, keep: 3, world };
}

describe('Server backups', () => {
  it('keeps a consistent SQLite copy while a write transaction is open and includes images and the server database', async () => {
    const options = fixture();
    const worldFile = new DatabaseSync(join(options.world, WORLD_FILE_NAME));
    const serverFile = new DatabaseSync(join(options.dataDir, SERVER_DB_FILE_NAME));
    try {
      worldFile.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE image_file (filename TEXT);
        INSERT INTO image_file VALUES ('portrait'), ('sector');
        CREATE TABLE changes (value INTEGER);
        INSERT INTO changes VALUES (1), (1);
      `);
      serverFile.exec('CREATE TABLE accounts (id INTEGER); INSERT INTO accounts VALUES (1)');
      const images = join(options.world, 'images');
      mkdirSync(join(images, 'preview'), { recursive: true });
      writeFileSync(join(images, 'portrait'), 'original');
      writeFileSync(join(images, 'preview', 'portrait'), 'preview');
      // A Map Version (M10) only exists for images used as a Map.
      mkdirSync(join(images, 'map'));
      writeFileSync(join(images, 'sector'), 'sector');
      writeFileSync(join(images, 'preview', 'sector'), 'sector preview');
      writeFileSync(join(images, 'map', 'sector'), 'sector map');

      worldFile.exec('BEGIN; UPDATE changes SET value = 2 WHERE rowid = 1');
      // Keep the write transaction open until the backup finishes. SQLite must
      // see the last committed version, even though half the change is staged.
      const snapshot = await backupServer(options);
      worldFile.exec('UPDATE changes SET value = 2 WHERE rowid = 2; COMMIT');

      const copiedWorld = join(snapshot, WORLDS_DIR_NAME, 'kethra');
      const restored = new DatabaseSync(join(copiedWorld, WORLD_FILE_NAME), { readOnly: true });
      const restoredServer = new DatabaseSync(join(snapshot, SERVER_DB_FILE_NAME), { readOnly: true });
      try {
        expect(restored.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
        expect(restored.prepare('SELECT value FROM changes').all()).toEqual([{ value: 1 }, { value: 1 }]);
        expect(worldFile.prepare('SELECT value FROM changes').all()).toEqual([{ value: 2 }, { value: 2 }]);
        expect(restoredServer.prepare('SELECT id FROM accounts').get()).toEqual({ id: 1 });
        expect(readFileSync(join(copiedWorld, 'images', 'portrait'), 'utf8')).toBe('original');
        expect(readFileSync(join(copiedWorld, 'images', 'preview', 'portrait'), 'utf8')).toBe('preview');
        expect(readFileSync(join(copiedWorld, 'images', 'map', 'sector'), 'utf8')).toBe('sector map');
        expect(readdirSync(join(copiedWorld, 'images', 'map'))).toEqual(['sector']);
      } finally {
        restored.close();
        restoredServer.close();
      }
    } finally {
      worldFile.close();
      serverFile.close();
    }
  });

  it('keeps the newest completed copies and leaves unrelated directories alone', async () => {
    const options = { ...fixture(), keep: 2 };
    mkdirSync(join(options.backupDir, 'manual'));
    for (const day of [1, 2, 3]) await backupServer(options, new Date(Date.UTC(2026, 11, day)));
    expect(backupDirs(options.backupDir).map((name) => name.slice(0, 10))).toEqual(['2026-12-02', '2026-12-03']);
    expect(readdirSync(options.backupDir)).toContain('manual');
  });

  it('backs up before the CLI starts a new version and keeps the backup at the same version', async () => {
    const { dataDir, backupDir } = fixture();
    const env = { BUILDERR_DATA_DIR: dataDir, BUILDERR_BACKUP_DIR: backupDir, BUILDERR_PORT: '0' };
    const first = await runCli([], { ...env, BUILDERR_VERSION: '0.5.0' }, () => {});
    await first.stop!();
    expect(backupDirs(backupDir)).toEqual([]);

    const seed = standaloneServer({ dataDir });
    const mara = await seed.register('Mara');
    const created = await mara.call('POST', '/api/worlds', { name: 'Kethra', eraSuffix: 'GZ', present: '50214' });
    expect(created.status).toBe(201);
    const id = created.body.id as string;
    seed.close();
    const file = join(dataDir, WORLDS_DIR_NAME, id, WORLD_FILE_NAME);
    rmSync(file);
    writeLegacyWorld(file, 11, (db) => {
      db.prepare(`INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
        VALUES (1, ?, 'Kethra', 'GZ', 0, 'Mara', 'now', 'now')`).run(id);
    });

    let url = '';
    const upgrade = { ...env, BUILDERR_VERSION: '0.6.0' };
    const server = await runCli([], upgrade, (line) => { url = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0] ?? ''; });
    const [snapshot] = backupDirs(backupDir);
    try {
      expect(snapshot).toBeDefined();
      const saved = new DatabaseSync(join(backupDir, snapshot!, WORLDS_DIR_NAME, id, WORLD_FILE_NAME), { readOnly: true });
      const savedServer = new DatabaseSync(join(backupDir, snapshot!, SERVER_DB_FILE_NAME), { readOnly: true });
      try {
        expect(schemaVersion(saved)).toBe(11);
        expect(savedServer.prepare('SELECT id FROM account').get()).toEqual({ id: mara.id });
      } finally {
        saved.close();
        savedServer.close();
      }
      const response = await fetch(`${url}/api/worlds`, { headers: { authorization: `Bearer ${mara.token}` } });
      expect(await response.json()).toMatchObject([{ id, name: 'Kethra' }]);
      const upgraded = new DatabaseSync(file, { readOnly: true });
      try {
        expect(schemaVersion(upgraded)).toBeGreaterThan(11);
      } finally {
        upgraded.close();
      }
    } finally {
      await server.stop!();
    }
    const restarted = await runCli([], upgrade, () => {});
    try {
      expect(backupDirs(backupDir)).toEqual([snapshot]);
    } finally {
      await restarted.stop!();
    }
  });

  it('blocks migration if a backup fails and retries on the next start', async () => {
    const options = fixture();
    await prepareServerData(options, 'old');
    const file = join(options.world, WORLD_FILE_NAME);
    writeLegacyWorld(file, 11, (db) => {
      db.exec("INSERT INTO image_file VALUES ('id', 'missing', 'image.png', 'image/png', 1, 1, 1, 'Mara', 'now')");
    });
    await expect(prepareServerData(options, 'new')).rejects.toThrow('missing');
    const original = new DatabaseSync(file, { readOnly: true });
    try {
      expect(schemaVersion(original)).toBe(11);
    } finally {
      original.close();
    }
    expect(readdirSync(options.backupDir)).toEqual([]);
    expect((await new Backups(options).state()).lastFailure).toEqual(expect.any(String));
    expect(readFileSync(join(options.dataDir, '.server-version'), 'utf8')).toBe('old');

    rmSync(options.world, { recursive: true });
    await prepareServerData(options, 'new');
    expect(backupDirs(options.backupDir)).toHaveLength(1);
  });
});

describe('Backups in the Server Settings', () => {
  const BACKUPS = '/api/server-settings/backups';

  /** A server with an Account "Mara", its Server Admin, and one World. */
  async function serverWithBackups(keep = 2) {
    const dataDir = tempDir();
    const options = { dataDir, backupDir: tempDir(), keep };
    const backups = new Backups(options);
    const s = standaloneServer({ dataDir, backups });
    const mara = await s.register('Mara');
    const world = (await mara.call('POST', '/api/worlds', { name: 'Kethra', eraSuffix: 'GZ', present: '50214' })).body;
    const state = async () => (await mara.call('GET', BACKUPS)).body as ServerBackups;
    const backUpNow = async () => {
      const answer = await mara.call('POST', BACKUPS);
      await backups.idle();
      return answer;
    };
    return { ...s, options, backups, mara, world, state, backUpNow };
  }

  afterEach(() => { vi.useRealTimers(); });

  it('"Back up now" pushes out no daily backup; the last three made by hand stay', async () => {
    const s = await serverWithBackups();
    for (const day of [1, 2, 3]) await backupServer(s.options, new Date(Date.UTC(2026, 11, day)));
    vi.useFakeTimers({ toFake: ['Date'] });
    for (const minute of [0, 1, 2, 3, 4]) {
      vi.setSystemTime(Date.UTC(2026, 11, 3, 12, minute));
      expect((await s.backUpNow()).status).toBe(202);
    }
    const listed = async () => (await s.state()).backups.map((b) => [b.createdAt.slice(0, 16), b.manual]);
    const byHand = [['2026-12-03T12:04', true], ['2026-12-03T12:03', true], ['2026-12-03T12:02', true]];
    expect(await listed()).toEqual([...byHand, ['2026-12-03T00:00', false], ['2026-12-02T00:00', false]]);

    // Nor the other way round.
    for (const day of [4, 5, 6]) await backupServer(s.options, new Date(Date.UTC(2026, 11, day)));
    expect(await listed()).toEqual([['2026-12-06T00:00', false], ['2026-12-05T00:00', false], ...byHand]);
    const { backups, lastSuccess } = await s.state();
    expect(lastSuccess).toBe('2026-12-06T00:00:00.000Z');
    // At least the World file and the server database.
    for (const { size } of backups) expect(size).toBeGreaterThan(100_000);
  });

  it('is for Server Admins only', async () => {
    const s = await serverWithBackups();
    const tarin = await s.register('Tarin');
    for (const method of ['GET', 'POST']) expect((await tarin.call(method, BACKUPS)).status).toBe(403);
    expect(backupDirs(s.options.backupDir)).toEqual([]);
  });

  it('never runs twice at the same time', async () => {
    const s = await serverWithBackups();
    expect(await s.state()).toEqual({ running: false, lastSuccess: null, lastFailure: null, backups: [] });
    const [first, second] = await Promise.all([s.mara.call('POST', BACKUPS), s.mara.call('POST', BACKUPS)]);
    expect(first).toMatchObject({ status: 202, body: { running: true } });
    expect(second).toEqual({ status: 409, body: { error: { code: 'backup_running' } } });
    await s.backups.idle();
    expect(await s.state()).toMatchObject({ running: false, lastSuccess: expect.any(String), backups: [{ manual: true }] });
  });

  it('a daily backup due during one made by hand follows right after it', async () => {
    const s = await serverWithBackups();
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 11, 6, 2, 59, 59));
    const stop = scheduleBackups(s.backups, parseBackupSchedule('0 3 * * *'));
    expect(s.backups.start({ manual: true })).toBe(true);
    vi.advanceTimersByTime(1000);
    await s.backups.idle();
    // The one made by hand took longer than the minute the daily one was due in.
    vi.setSystemTime(new Date(2026, 11, 6, 3, 5));
    vi.advanceTimersByTime(1000);
    await s.backups.idle();
    vi.advanceTimersByTime(5000);
    await stop();
    expect((await s.state()).backups.map((b) => b.manual)).toEqual([false, true]);
  });

  it('remembers a failure across a restart, until the next success is newer', async () => {
    const s = await serverWithBackups();
    await s.backUpNow();
    const image = new DatabaseSync(join(s.dataDir, WORLDS_DIR_NAME, s.world.id, WORLD_FILE_NAME));
    image.exec(`INSERT INTO image_file (id, filename, original_name, media_type, size, width, height, created_by, created_at)
      VALUES ('id', 'missing', 'image.png', 'image/png', 1, 1, 1, '${s.mara.id}', 'now')`);
    await s.backUpNow();
    const failed = await s.state();
    expect(failed.backups).toHaveLength(1);
    expect(failed.lastFailure! > failed.lastSuccess!).toBe(true);

    s.close();
    const restarted = standaloneServer({ dataDir: s.dataDir, backups: new Backups(s.options) });
    expect((await restarted.callAs(s.mara.token)('GET', BACKUPS)).body).toEqual(failed);

    image.exec("DELETE FROM image_file WHERE id = 'id'");
    image.close();
    const again = new Backups(s.options);
    again.start({ manual: true });
    await again.idle();
    const { lastSuccess, lastFailure } = await again.state();
    expect(lastFailure).toBe(failed.lastFailure);
    expect(lastSuccess! > lastFailure!).toBe(true);
  });

  it('a damaged Deleted World does not stop the backup of all the others', async () => {
    const s = await serverWithBackups();
    const damaged = (await s.mara.call('POST', '/api/worlds', { name: 'Vey', eraSuffix: 'GZ', present: '50214' })).body.id as string;
    s.worlds.close(damaged);
    writeFileSync(join(s.dataDir, WORLDS_DIR_NAME, damaged, WORLD_FILE_NAME), 'not a database');
    // As long as it is in use, nobody may miss that it is not safe.
    await s.backUpNow();
    expect(await s.state()).toMatchObject({ lastFailure: expect.any(String), backups: [] });

    expect((await s.mara.call('DELETE', `/api/worlds/${damaged}`, { name: damaged })).status).toBe(204);
    await s.backUpNow();
    const [name] = backupDirs(s.options.backupDir);
    const saved = (id: string) => join(s.options.backupDir, name!, WORLDS_DIR_NAME, id, WORLD_FILE_NAME);
    expect(readFileSync(saved(damaged), 'utf8')).toBe('not a database');
    const world = new DatabaseSync(saved(s.world.id), { readOnly: true });
    try {
      expect(world.prepare('SELECT name FROM world').get()).toEqual({ name: 'Kethra' });
    } finally {
      world.close();
    }
    // An update makes a backup first.
    await prepareServerData(s.options, 'next');
    expect(backupDirs(s.options.backupDir)).toHaveLength(2);
  });

  it('clears away what a killed backup left behind when the server starts', async () => {
    const s = await serverWithBackups();
    mkdirSync(join(s.options.backupDir, '.backup-killed', 'worlds'), { recursive: true });
    await prepareServerData(s.options, 'test');
    expect(readdirSync(s.options.backupDir).filter((name) => name.startsWith('.'))).toEqual([]);
  });

  it('keeps Deleted Worlds as long as their folder is there', async () => {
    const s = await serverWithBackups();
    await s.mara.call('DELETE', `/api/worlds/${s.world.id}`, { name: 'Kethra' });
    await s.backUpNow();
    const [name] = backupDirs(s.options.backupDir);
    expect(readdirSync(join(s.options.backupDir, name!, WORLDS_DIR_NAME))).toEqual([s.world.id]);
  });
});

describe('Backup schedule', () => {
  it('matches local time and cron lists, ranges, steps and Sunday aliases', () => {
    expect(parseBackupSchedule('0 3 * * *')(new Date(2026, 11, 6, 3))).toBe(true);
    expect(parseBackupSchedule('0 3 * * *')(new Date(2026, 11, 6, 4))).toBe(false);
    const matches = parseBackupSchedule('*/15 3-4 9 10,12 7');
    expect(matches(new Date(2026, 11, 6, 4, 15))).toBe(true);
    expect(matches(new Date(2026, 11, 9, 3, 45))).toBe(true);
    expect(matches(new Date(2026, 11, 6, 4, 16))).toBe(false);
    expect(() => parseBackupSchedule('61 3 * * *')).toThrow('schedule');
  });
});
