// The standalone server's commands: `serve` (also without a command) and `reset-password <email>`.
// Settings come from the environment, as usual in a container.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import en from '../../renderer/src/i18n/en.json';
import { Accounts } from './accounts';
import { openServerDb, SERVER_DB_FILE_NAME } from './db';
import { startStandaloneServer } from './serve';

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
    const { url, stop } = await startStandaloneServer({
      dataDir,
      // Only this computer unless told otherwise; the container sets 0.0.0.0.
      host: env.BUILDERR_HOST || '127.0.0.1',
      port,
      testServer: env.BUILDERR_TEST_SERVER === 'true',
    });
    print(text('listening', { url, dataDir }));
    return { exitCode: 0, stop };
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
