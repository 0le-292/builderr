// The standalone server's commands: `serve` (also without a command) and `reset-password <email>`.
// Settings come from the environment, as usual in a container.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import en from '../../renderer/src/i18n/en.json';
import { Accounts } from './accounts';
import { parseBackupSchedule, scheduleBackups } from './backup-schedule';
import { openServerDb, SERVER_DB_FILE_NAME } from './db';
import { prepareServerData } from './prepare-data';
import { startStandaloneServer } from './serve';
import { scheduleMirror } from './world-mirror';

export interface CliResult {
  exitCode: number;
  /** Set while a server is running. */
  stop?: () => Promise<void>;
}

type Print = (line: string) => void;

const text = (key: keyof typeof en.serverCli, values: Record<string, string> = {}) =>
  en.serverCli[key].replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? '');

export async function runCli(args: string[], env: Record<string, string | undefined>, print: Print): Promise<CliResult> {
  const dataDir = env.BUILDERR_DATA_DIR || '/data';
  const [command = 'serve', ...rest] = args;

  if (command === 'serve' && rest.length === 0) {
    const port = Number(env.BUILDERR_PORT || '4100');
    if (!Number.isInteger(port) || port < 0 || port > 65535) {
      print(text('badPort', { port: env.BUILDERR_PORT! }));
      return { exitCode: 1 };
    }
    const backups = {
      dataDir,
      backupDir: env.BUILDERR_BACKUP_DIR || join(dataDir, 'backups'),
      keep: Number(env.BACKUP_KEEP ?? '14'),
    };
    if (!Number.isSafeInteger(backups.keep) || backups.keep < 1) {
      throw new Error('BACKUP_KEEP must be a positive integer');
    }
    const matches = parseBackupSchedule(env.BACKUP_SCHEDULE ?? '0 3 * * *');
    await prepareServerData(backups, env.BUILDERR_VERSION || 'dev');

    const server = await startStandaloneServer({
      dataDir,
      // Only this computer unless told otherwise; the container sets 0.0.0.0.
      host: env.BUILDERR_HOST || '127.0.0.1',
      port,
      testServer: env.BUILDERR_TEST_SERVER === 'true',
    });
    const stopBackups = scheduleBackups(backups, matches);
    const stopMirror = scheduleMirror(dataDir, env, print);
    print(text('listening', { url: server.url, dataDir }));
    return {
      exitCode: 0,
      stop: async () => { await Promise.all([server.stop(), stopBackups(), stopMirror()]); },
    };
  }

  if (command === 'reset-password' && rest.length === 1) {
    return resetPassword(dataDir, rest[0]!, print);
  }

  print(text('usage'));
  return { exitCode: 1 };
}

async function resetPassword(dataDir: string, email: string, print: Print): Promise<CliResult> {
  const file = join(dataDir, SERVER_DB_FILE_NAME);
  if (!existsSync(file)) {
    print(text('noServer', { dataDir }));
    return { exitCode: 1 };
  }
  const db = openServerDb(file);
  try {
    const password = await new Accounts(db).resetPassword(email);
    print(password ? text('newPassword', { email, password }) : text('unknownEmail', { email }));
    return { exitCode: password ? 0 : 1 };
  } finally {
    db.close();
  }
}
