import { randomUUID } from 'node:crypto';
import { copyFile, lstat, mkdir, mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { backup, DatabaseSync } from 'node:sqlite';
import { WORLD_FILE_NAME } from '../db/world-db';

import { SERVER_DB_FILE_NAME } from './db';
import { WORLDS_DIR_NAME } from './worlds';
const snapshotName = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z-[\da-f-]{36}$/;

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

export async function backupServer(options: BackupOptions, at = new Date()): Promise<string> {
  const { dataDir, backupDir, keep } = options;
  const name = `${at.toISOString().replaceAll(':', '-')}-${randomUUID()}`;
  const snapshot = join(backupDir, name);
  try {
    if (!Number.isSafeInteger(keep) || keep < 1) throw new Error('Backup retention must be a positive integer');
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

    const entries = await readdir(backupDir, { withFileTypes: true });
    const previous = entries
      .filter((entry) => entry.isDirectory() && entry.name !== name && snapshotName.test(entry.name))
      .map((entry) => entry.name).sort().reverse();
    for (const old of previous.slice(keep - 1)) await rm(join(backupDir, old), { recursive: true });
    console.info(`Backup completed: ${name}`);
    return snapshot;
  } catch (error) {
    console.error(`Backup failed: ${name}`, error);
    throw error;
  }
}
