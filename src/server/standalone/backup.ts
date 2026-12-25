import { randomUUID } from 'node:crypto';
import { copyFile, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import type { ServerBackups } from '../../shared/server-api';
import { now } from '../change-log';
import { WORLD_FILE_NAME } from '../db/world-db';

import { SERVER_DB_FILE_NAME } from './db';
import { folderSize } from './folder-size';
import { WORLDS_DIR_NAME } from './worlds';
const snapshotName = /^(\d{4}-\d{2}-\d{2}T\d{2})-(\d{2})-(\d{2}\.\d{3}Z)-[\da-f-]{36}(-manual)?$/;

/** Backups made with "Back up now" the server keeps, apart from BACKUP_KEEP. */
const KEEP_MANUAL = 3;

/** In the data folder: when a backup last failed. Successes are the backups themselves. */
const FAILURE_FILE_NAME = '.backup-failed';

export interface BackupOptions {
  dataDir: string;
  backupDir: string;
  keep: number;
}

export async function isRegularFile(path: string): Promise<boolean> {
  try {
    return (await lstat(path)).isFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

export async function serverWorldFolders(dataDir: string): Promise<string[]> {
  const worldsDir = join(dataDir, WORLDS_DIR_NAME);
  const folders = await readdir(worldsDir, { withFileTypes: true });
  const worlds: string[] = [];
  for (const folder of folders) {
    // Ignore non-World folders, including hidden staging folders used for imports.
    if (!folder.isDirectory() || folder.name.startsWith('.')) continue;
    const path = join(worldsDir, folder.name);
    if (await isRegularFile(join(path, WORLD_FILE_NAME))) worlds.push(path);
  }
  return worlds;
}

async function backupSqlite(source: string, destination: string): Promise<void> {
  const db = new DatabaseSync(source, { readOnly: true, timeout: 5000 });
  try {
    await backup(db, destination);
  } finally {
    db.close();
  }
}

async function backupWorld(source: string, destination: string): Promise<void> {
  await mkdir(destination, { recursive: true });
  const snapshot = join(destination, WORLD_FILE_NAME);
  await backupSqlite(join(source, WORLD_FILE_NAME), snapshot);

  const db = new DatabaseSync(snapshot, { readOnly: true });
  let images: { filename: string }[];
  try {
    // The catalog comes from the snapshot. Uploads publish their immutable files
    // before inserting the row, so a concurrent upload can't add a partial file.
    images = db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'image_file'").get()
      ? db.prepare('SELECT filename FROM image_file').all() as { filename: string }[] : [];
  } finally {
    db.close();
  }
  if (images.length === 0) return;

  const sourceImages = join(source, 'images');
  const targetImages = join(destination, 'images');
  await mkdir(join(targetImages, 'preview'), { recursive: true });
  for (const { filename } of images) {
    if (!filename || basename(filename) !== filename || filename === '.' || filename === '..') {
      throw new Error('Invalid image filename in World backup');
    }
    await copyFile(join(sourceImages, filename), join(targetImages, filename));
    await copyFile(join(sourceImages, 'preview', filename), join(targetImages, 'preview', filename));
    // Map Versions (M10) are optional: the server makes a missing one again on first use.
    const mapVersion = join(sourceImages, 'map', filename);
    if (await isRegularFile(mapVersion)) {
      await mkdir(join(targetImages, 'map'), { recursive: true });
      await copyFile(mapVersion, join(targetImages, 'map', filename));
    }
  }
}

/** The finished backups in the folder, newest first. */
async function finishedBackups(backupDir: string): Promise<Array<{ id: string; createdAt: string; manual: boolean }>> {
  const entries = await readdir(backupDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return entries.flatMap((entry) => {
    const match = entry.isDirectory() && snapshotName.exec(entry.name);
    return match ? [{ id: entry.name, createdAt: `${match[1]}:${match[2]}:${match[3]}`, manual: match[4] !== undefined }] : [];
  }).sort((a, b) => b.id.localeCompare(a.id));
}

export async function rememberFailure(dataDir: string, at: string): Promise<void> {
  const file = join(dataDir, FAILURE_FILE_NAME);
  try {
    // Renamed into place: on a full disk, the time before stays.
    await writeFile(`${file}.tmp`, at);
    await rename(`${file}.tmp`, file);
  } catch (error) {
    console.error('Could not write down that the backup failed', error);
  }
}

/** Use `Backups` while the server runs, so there is only one at a time. */
export async function backupServer(options: BackupOptions, at = new Date(), manual = false): Promise<string> {
  const { dataDir, backupDir, keep } = options;
  const name = `${at.toISOString().replaceAll(':', '-')}-${randomUUID()}${manual ? '-manual' : ''}`;
  const snapshot = join(backupDir, name);
  try {
    if (!Number.isSafeInteger(keep) || keep < 1) throw new Error('Backup retention must be a positive integer');
    await mkdir(backupDir, { recursive: true });
    const staging = await mkdtemp(join(backupDir, '.backup-'));
    try {
      const serverDb = join(dataDir, SERVER_DB_FILE_NAME);
      // An existing data folder may predate the introduction of Accounts.
      if (await isRegularFile(serverDb)) {
        await backupSqlite(serverDb, join(staging, SERVER_DB_FILE_NAME));
      }
      for (const world of await serverWorldFolders(dataDir)) {
        await backupWorld(world, join(staging, WORLDS_DIR_NAME, basename(world)));
      }
      await rename(staging, snapshot);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }

    // Each kind only pushes out its own: clicking "Back up now" never costs a daily backup.
    const previous = (await finishedBackups(backupDir)).filter((backup) => backup.manual === manual && backup.id !== name);
    for (const old of previous.slice((manual ? KEEP_MANUAL : keep) - 1)) await rm(join(backupDir, old.id), { recursive: true });
    console.info(`Backup completed: ${name}`);
    return snapshot;
  } catch (error) {
    console.error(`Backup failed: ${name}`, error);
    throw error;
  }
}

/** The backups of the running server: one at a time, whoever asks for it. */
export class Backups {
  private active: Promise<void> | undefined;
  /** Also kept here, in case the data folder took no file (disk full). */
  private failedAt: string | null = null;

  constructor(private readonly options: BackupOptions) {}

  /** Starts a backup. False if one is running already. */
  start(manual: boolean): boolean {
    if (this.active) return false;
    this.active = backupServer(this.options, new Date(), manual)
      .then(() => undefined, () => {
        this.failedAt = now();
        return rememberFailure(this.options.dataDir, this.failedAt);
      })
      .finally(() => { this.active = undefined; });
    return true;
  }

  /** Waits until no backup is running. */
  async idle(): Promise<void> {
    while (this.active) await this.active;
  }

  async state(): Promise<ServerBackups> {
    const { dataDir, backupDir } = this.options;
    // Asked first: once this says no, the list below has the new backup.
    const running = this.active !== undefined;
    const finished = await finishedBackups(backupDir);
    const written = await readFile(join(dataDir, FAILURE_FILE_NAME), 'utf8').catch(() => '');
    const backups = await Promise.all(finished.map(async (backup) => ({ ...backup, size: await folderSize(join(backupDir, backup.id)) })));
    return {
      running,
      lastSuccess: finished[0]?.createdAt ?? null,
      lastFailure: this.failedAt ?? (written || null),
      backups,
    };
  }
}
