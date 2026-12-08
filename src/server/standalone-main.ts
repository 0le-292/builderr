import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createApp } from './app';
import { parseBackupSchedule, scheduleBackups } from './backup-schedule';
import { WORLDS_DIR_NAME } from './server-backup';
import { prepareServerData } from './standalone-startup';

const API_VERSION = 1;

async function main(): Promise<void> {
  const backupOptions = {
    dataDir: process.env.BUILDERR_DATA_DIR ?? '/data',
    backupDir: process.env.BUILDERR_BACKUP_DIR ?? '/backups',
    keep: Number(process.env.BACKUP_KEEP ?? '14'),
  };
  if (!Number.isSafeInteger(backupOptions.keep) || backupOptions.keep < 1) {
    throw new Error('BACKUP_KEEP must be a positive integer');
  }
  const matches = parseBackupSchedule(process.env.BACKUP_SCHEDULE ?? '0 3 * * *');
  const version = process.env.BUILDERR_VERSION ?? 'dev';
  const testServer = process.env.BUILDERR_TEST_SERVER === 'true';
  await prepareServerData(backupOptions, version);

  const port = 8787;
  const { app: desktopApp, worlds } = createApp({
    appDataDir: backupOptions.dataDir,
    defaultWorldsDir: join(backupOptions.dataDir, WORLDS_DIR_NAME),
    token: randomUUID(),
  });
  const app = new Hono();
  app.get('/api/version', (c) => c.json({ apiVersion: API_VERSION, testServer }));
  // Until Accounts and permissions arrive, the existing desktop routes keep
  // their loopback and per-process token checks.
  app.route('/', desktopApp);

  const server = serve({ fetch: app.fetch, hostname: '0.0.0.0', port }, () => {
    console.info(`Builderr ${testServer ? 'Test Server' : 'Server'} ${version} listening on port ${port}`);
  });
  const stopBackups = scheduleBackups(backupOptions, matches);
  const stop = () => {
    void stopBackups();
    server.close(() => worlds.closeAll());
    if ('closeAllConnections' in server) server.closeAllConnections();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

main().catch((error: unknown) => {
  console.error('Builderr Server could not start', error);
  process.exitCode = 1;
});
