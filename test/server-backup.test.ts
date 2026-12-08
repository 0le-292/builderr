import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { parseBackupSchedule } from '../src/server/backup-schedule';
import { schemaVersion, WORLD_FILE_NAME } from '../src/server/db/world-db';
import { backupServer, SERVER_DB_NAME, WORLDS_DIR_NAME } from '../src/server/server-backup';
import { prepareServerData } from '../src/server/standalone-startup';
import { tempDir, writeLegacyWorld } from './helpers';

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
    const serverFile = new DatabaseSync(join(options.dataDir, SERVER_DB_NAME));
    try {
      worldFile.exec(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE image_file (filename TEXT);
        INSERT INTO image_file VALUES ('portrait');
        CREATE TABLE changes (value INTEGER);
        INSERT INTO changes VALUES (1), (1);
      `);
      serverFile.exec('CREATE TABLE accounts (id INTEGER); INSERT INTO accounts VALUES (1)');
      const images = join(options.world, 'images');
      mkdirSync(join(images, 'preview'), { recursive: true });
      writeFileSync(join(images, 'portrait'), 'original');
      writeFileSync(join(images, 'preview', 'portrait'), 'preview');

      worldFile.exec('BEGIN; UPDATE changes SET value = 2 WHERE rowid = 1');
      // Keep the write transaction open until the backup finishes. SQLite must
      // see the last committed version, even though half the change is staged.
      const snapshot = await backupServer(options);
      worldFile.exec('UPDATE changes SET value = 2 WHERE rowid = 2; COMMIT');

      const copiedWorld = join(snapshot, WORLDS_DIR_NAME, 'kethra');
      const restored = new DatabaseSync(join(copiedWorld, WORLD_FILE_NAME), { readOnly: true });
      const restoredServer = new DatabaseSync(join(snapshot, SERVER_DB_NAME), { readOnly: true });
      try {
        expect(restored.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
        expect(restored.prepare('SELECT value FROM changes').all()).toEqual([{ value: 1 }, { value: 1 }]);
        expect(worldFile.prepare('SELECT value FROM changes').all()).toEqual([{ value: 2 }, { value: 2 }]);
        expect(restoredServer.prepare('SELECT id FROM accounts').get()).toEqual({ id: 1 });
        expect(readFileSync(join(copiedWorld, 'images', 'portrait'), 'utf8')).toBe('original');
        expect(readFileSync(join(copiedWorld, 'images', 'preview', 'portrait'), 'utf8')).toBe('preview');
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

  it('backs up the original schema before a version change and skips a backup at the same version', async () => {
    const options = fixture();
    await prepareServerData(options, '0.5.0');
    expect(backupDirs(options.backupDir)).toEqual([]);
    const file = join(options.world, WORLD_FILE_NAME);
    writeLegacyWorld(file, 11, () => undefined);

    await prepareServerData(options, '0.6.0');
    const [snapshot] = backupDirs(options.backupDir);
    expect(snapshot).toBeDefined();
    const old = new DatabaseSync(join(options.backupDir, snapshot!, WORLDS_DIR_NAME, 'kethra', WORLD_FILE_NAME), { readOnly: true });
    const upgraded = new DatabaseSync(file, { readOnly: true });
    try {
      expect(schemaVersion(old)).toBe(11);
      expect(schemaVersion(upgraded)).toBeGreaterThan(11);
    } finally {
      old.close();
      upgraded.close();
    }
    await prepareServerData(options, '0.6.0');
    expect(backupDirs(options.backupDir)).toEqual([snapshot]);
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
