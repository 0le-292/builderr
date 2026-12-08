import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openWorldDb, WORLD_FILE_NAME } from './db/world-db';
import { backupServer, isRegularFile, SERVER_DB_NAME, serverWorldFolders, WORLDS_DIR_NAME, type BackupOptions } from './server-backup';

export async function prepareServerData(options: BackupOptions, version: string): Promise<void> {
  const { dataDir, backupDir } = options;
  await mkdir(join(dataDir, WORLDS_DIR_NAME), { recursive: true });
  await mkdir(backupDir, { recursive: true });
  const marker = join(dataDir, '.server-version');
  const previous = await readFile(marker, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  const worlds = await serverWorldFolders(dataDir);
  if (previous !== version) {
    if (previous !== undefined || worlds.length > 0
      || await isRegularFile(join(dataDir, SERVER_DB_NAME))) {
      await backupServer(options);
    }
    // Record the protected version before opening any World. A retry of the
    // same version must preserve the backup even after a partial migration.
    const pending = `${marker}.tmp`;
    await writeFile(pending, version);
    await rename(pending, marker);
  }

  for (const world of worlds) openWorldDb(join(world, WORLD_FILE_NAME), { create: false }).close();
}
