import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { t } from '../../renderer/src/i18n/i18n';
import en from '../../renderer/src/i18n/en.json';
import { readWorldInfo } from '../world-store';
import { MIGRATIONS } from '../db/migrations';
import { openWorldDb, schemaVersion, supportedSchemaVersion, WORLD_FILE_NAME } from '../db/world-db';
import { renderWorld } from '../mirror-markdown';
import { SERVER_DB_FILE_NAME } from './db';
import { MirrorError, publish, type MirrorSource } from './mirror-github';
import { WORLDS_DIR_NAME } from './worlds';

const log = en.serverCli;
const minute = 60_000;

/**
 * A World nobody opened since a server update still has the old structure (e.g. no Canon Status, M12).
 * Bring it up to date as opening it would. The server backed everything up before (prepare-data).
 */
function upgrade(path: string) {
  if (read(path, schemaVersion) < MIGRATIONS.length) openWorldDb(path, { create: false }).close();
}

function read<T>(path: string, fn: (db: DatabaseSync) => T) {
  const db = new DatabaseSync(path, { readOnly: true, timeout: 1000 });
  try {
    db.exec('BEGIN');
    return fn(db);
  } finally {
    db.close();
  }
}

function timestamp() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * minute);
  return local.toISOString().slice(0, 16).replace('T', ' ') + ' (' + Intl.DateTimeFormat().resolvedOptions().timeZone + ')';
}

export class MirrorSchedule {
  private previous?: string;
  private first?: number;
  private last = 0;
  private retry = Infinity;

  due(version: string, now: number) {
    const startup = this.previous === undefined;
    if (version !== this.previous) {
      this.previous = version;
      this.first ??= now;
      this.last = now;
    }
    // After a failure, new changes still wait for the quiet period (no commit per minute while typing).
    return startup || now >= this.retry || (this.first !== undefined &&
      (now - this.first >= 30 * minute || now - this.last >= 5 * minute));
  }

  finished(success: boolean, now: number) {
    this.first = undefined;
    this.retry = success ? Infinity : now + 30 * minute;
  }
}

export function scheduleMirror(dataDir: string, env: NodeJS.ProcessEnv, write: (line: string) => void, request = fetch) {
  const config = { repo: env.MIRROR_REPO?.trim() ?? '', token: env.MIRROR_TOKEN?.trim() ?? '', branch: env.MIRROR_BRANCH?.trim() };
  const ids = new Set(env.MIRROR_WORLDS?.split(',').map(id => id.trim()).filter(Boolean));
  const enabled = !!config.repo && !!config.token && ids.size > 0;
  const schedule = new MirrorSchedule();
  const print = (line: string) => write(config.token ? line.replaceAll(config.token, '[redacted]') : line);
  const report = (error: unknown) => print(error instanceof MirrorError ? error.message : log.mirrorFailed);
  function scan(startup: boolean, output?: MirrorSource[]) {
    const rows = read(join(dataDir, SERVER_DB_FILE_NAME), db =>
      db.prepare('SELECT id, folder, deleted_at FROM world ORDER BY id').all() as { id: string; folder: string; deleted_at: string | null }[]);
    const versions: unknown[] = [];
    const stamp = output && timestamp();
    for (const { id, folder, deleted_at } of rows) {
      // A Deleted World (M13) leaves the mirror. The log still names it, for whoever looks for its id.
      if (deleted_at && !startup) continue;
      const listed = !deleted_at && ids.has(id);
      if (!startup && !listed) continue;
      const path = join(dataDir, WORLDS_DIR_NAME, folder);
      try {
        // Only Worlds it mirrors are brought up to date; every other World file stays as it is until opened.
        if (enabled && listed) upgrade(join(path, WORLD_FILE_NAME));
        read(join(path, WORLD_FILE_NAME), db => {
          supportedSchemaVersion(db);
          // Columns every World file since migration 13 has, so the status line works on older files too.
          const head = db.prepare('SELECT id, name, allow_ai_access FROM world WHERE singleton = 1')
            .get() as { id: string; name: string; allow_ai_access: number } | undefined;
          if (!head || head.id !== id || !/^[\w-]+$/.test(id)) throw new Error();
          if (startup) {
            const status = deleted_at ? log.deleted : !listed || !enabled ? log.unlisted : head.allow_ai_access === 1 ? log.mirrored : log.aiOff;
            print([head.name, id, status].join(' · '));
          }
          if (!enabled || !listed) return;
          const world = readWorldInfo(db, path);
          if (!world.allowAiAccess) {
            versions.push([id, false]);
          } else if (output) {
            output.push(renderWorld(db, world, stamp!));
          } else {
            // Text edits can update a log row in place. Writer renames bypass the log.
            versions.push([id, db.prepare('SELECT max(id), max(changed_at) FROM change_log').get(),
              db.prepare('SELECT id, name FROM author_list ORDER BY id').all()]);
          }
        });
      } catch {
        if (startup || output) print(id + ' · ' + log.mirrorFailed);
        if (listed) {
          versions.push([id, 'unavailable']);
          output?.push({ unavailable: id });
        }
      }
    }
    if (startup) for (const id of ids) {
      if (!rows.some(row => row.id === id)) print(t('serverCli.unknownWorld', { id }));
    }
    return JSON.stringify(versions);
  }

  async function check(startup: boolean) {
    try {
      const version = scan(startup);
      if (!enabled || !schedule.due(version, Date.now())) return;
    } catch (error) {
      // A failed poll must not discard a pending update.
      report(error);
      return;
    }
    try {
      let complete = true;
      const render = () => {
        const worlds: MirrorSource[] = [];
        scan(false, worlds);
        complete = worlds.every(w => !('unavailable' in w));
        return worlds;
      };
      if (await publish(config, render, request) === 'initialized') await publish(config, render, request);
      schedule.finished(complete, Date.now());
    } catch (error) {
      report(error);
      schedule.finished(false, Date.now());
    }
  }

  print(log.worlds);
  let running: Promise<void> | undefined;
  function tick(startup: boolean) {
    running ??= check(startup).finally(() => { running = undefined; });
  }
  tick(true);
  if (!enabled) print(log.mirrorOff);
  const timer = enabled ? setInterval(() => tick(false), minute) : undefined;
  return async () => {
    clearInterval(timer);
    await running;
  };
}
