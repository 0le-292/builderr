import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { t } from '../../renderer/src/i18n/i18n';
import en from '../../renderer/src/i18n/en.json';
import type { WorldInfo } from '../../shared/api';
import { WORLD_FILE_NAME } from '../db/world-db';
import { renderWorld, type MirrorWorld } from '../mirror-markdown';
import { SERVER_DB_FILE_NAME } from './db';
import { MirrorError, publish } from './mirror-github';
import { WORLDS_DIR_NAME } from './worlds';

const log = en.serverCli;
const minute = 60_000;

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
    return startup || now >= this.retry || (this.first !== undefined &&
      (now - this.first >= 30 * minute || now - this.last >= 5 * minute));
  }

  finished(success: boolean, now: number) {
    this.first = undefined;
    this.retry = success ? Infinity : now + 30 * minute;
  }
}

export function scheduleMirror(dataDir: string, env: NodeJS.ProcessEnv, print: (line: string) => void, request = fetch) {
  const config = { repo: env.MIRROR_REPO?.trim() ?? '', token: env.MIRROR_TOKEN?.trim() ?? '', branch: env.MIRROR_BRANCH?.trim() };
  const ids = new Set(env.MIRROR_WORLDS?.split(',').map(id => id.trim()).filter(Boolean));
  const enabled = !!config.repo && !!config.token && ids.size > 0;
  const schedule = new MirrorSchedule();
  const report = (error: unknown) => print(error instanceof MirrorError ? error.message : log.mirrorFailed);
  function scan(startup: boolean, output?: MirrorWorld[]) {
    const rows = read(join(dataDir, SERVER_DB_FILE_NAME), db =>
      db.prepare('SELECT id, folder FROM world ORDER BY id').all() as { id: string; folder: string }[]);
    const versions: unknown[] = [];
    const stamp = output && timestamp();
    let failed = false;
    for (const { id, folder } of rows) {
      const listed = ids.has(id);
      if (!startup && !listed) continue;
      const path = join(dataDir, WORLDS_DIR_NAME, folder);
      try {
        read(join(path, WORLD_FILE_NAME), db => {
          const row = db.prepare('SELECT id, name, allow_ai_access, era_suffix, present_value, present_granularity FROM world WHERE singleton=1').get()!;
          if (row.id !== id || !/^[\w-]+$/.test(id)) throw new Error();
          const world: WorldInfo = {
            id, path, name: String(row.name), allowAiAccess: row.allow_ai_access === 1,
            present: { value: Number(row.present_value), granularity: row.present_granularity as WorldInfo['present']['granularity'] },
            eraSuffix: String(row.era_suffix),
          };
          if (startup) print([world.name, id, !listed || !enabled ? log.unlisted : world.allowAiAccess ? log.mirrored : log.aiOff].join(' · '));
          if (!listed) return;
          // Revision saves may update an existing row instead of appending one.
          versions.push([id, world.allowAiAccess, world.allowAiAccess && db.prepare(
            'SELECT max(id) AS id, max(changed_at) AS latest FROM change_log').get()]);
          if (output && world.allowAiAccess) output.push(renderWorld(db, world, stamp!));
        });
      } catch {
        if (startup) print(id + ' · ' + log.mirrorFailed);
        if (listed) failed = true;
      }
    }
    if (startup) for (const id of ids) {
      if (!rows.some(row => row.id === id)) print(t('serverCli.unknownWorld', { id }));
    }
    // Never interpret a read failure as a deletion.
    if (failed) throw new MirrorError(log.mirrorFailed);
    return JSON.stringify(versions);
  }

  async function check(startup: boolean) {
    try {
      const version = scan(startup);
      if (!enabled || !schedule.due(version, Date.now())) return;
      const render = () => {
        const worlds: MirrorWorld[] = [];
        scan(false, worlds);
        return worlds;
      };
      if (await publish(config, render, request) === 'initialized') await publish(config, render, request);
      schedule.finished(true, Date.now());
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
