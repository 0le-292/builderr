import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { now } from '../change-log';
import { backupServer, isRegularFile, rememberFailure, removeUnfinishedBackups, serverWorldFolders, type BackupOptions } from './backup';
import { SERVER_DB_FILE_NAME } from './db';
import { WORLDS_DIR_NAME } from './worlds';

export async function prepareServerData(options: BackupOptions, version: string): Promise<void> {
  const { dataDir, backupDir } = options;
  await mkdir(join(dataDir, WORLDS_DIR_NAME), { recursive: true });
  await mkdir(backupDir, { recursive: true });
  await removeUnfinishedBackups(backupDir);
  const marker = join(dataDir, '.server-version');
  const previous = await readFile(marker, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (previous === version) return;
  if (previous !== undefined || await isRegularFile(join(dataDir, SERVER_DB_FILE_NAME))
    || (await serverWorldFolders(dataDir)).length > 0) {
    try {
      await backupServer(options);
    } catch (error) {
      await rememberFailure(dataDir, now());
      throw error;
    }
  }
  // Record the protected version before opening any database. The same
  // version can retry without replacing the backup of the old data.
  const pending = `${marker}.tmp`;
  await writeFile(pending, version);
  await rename(pending, marker);
}
