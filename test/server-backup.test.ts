import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { parseBackupSchedule } from '../src/server/standalone/backup-schedule';
import { schemaVersion, WORLD_FILE_NAME } from '../src/server/db/world-db';
import { backupServer } from '../src/server/standalone/backup';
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
    expect(readFileSync(join(options.dataDir, '.server-version'), 'utf8')).toBe('old');

    rmSync(options.world, { recursive: true });
    await prepareServerData(options, 'new');
    expect(backupDirs(options.backupDir)).toHaveLength(1);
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
