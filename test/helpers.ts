import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach } from 'vitest';
import { createApp } from '../src/server/app';
import { MIGRATIONS } from '../src/server/db/migrations';
import { transaction } from '../src/server/db/transaction';
import type { WorldDb } from '../src/server/db/world-db';

const dirs: string[] = [];
const servers: Array<{ worlds: { closeAll: () => void } }> = [];
afterEach(() => {
  // Windows cannot delete a folder while a world file in it is still open.
  for (const s of servers.splice(0)) s.worlds.closeAll();
  // Retries: a served image file closes shortly after its response was read.
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/** Closes the server's worlds after the test, before its folders are removed. */
export function track<T extends { worlds: { closeAll: () => void } }>(server: T): T {
  servers.push(server);
  return server;
}

export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'wb-test-'));
  dirs.push(d);
  return d;
}

/** Builds an old World fixture with a single disk commit, even on slow Windows runners. */
export function writeLegacyWorld(file: string, version: number, seed: (db: WorldDb) => void): void {
  // As in the app's migrations, some old steps rebuild tables and need foreign keys off.
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: false });
  try {
    transaction(db, () => {
      MIGRATIONS.slice(0, version).forEach((migrate) => migrate(db));
      db.exec(`PRAGMA user_version = ${version}`);
      seed(db);
      if (db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Legacy World fixture has broken references');
    });
  } finally {
    db.close();
  }
}

export const TOKEN = 'test-token';

/** A server with its own empty settings and worlds folder, called without network. */
export function testServer(appDataDir = tempDir()) {
  const worldsDir = tempDir();
  const server = track(createApp({ appDataDir, defaultWorldsDir: worldsDir, token: TOKEN }));
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await server.app.request(path, {
      method,
      headers: {
        host: '127.0.0.1:1234',
        authorization: `Bearer ${TOKEN}`,
        'content-type': 'application/json',
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  return { ...server, call, appDataDir, worldsDir };
}

/** A server with an author and one open world. */
export async function worldServer(author = 'Mara') {
  const s = testServer();
  await s.call('PUT', '/api/app/author', { name: author });
  const world = (await s.call('POST', '/api/worlds', { parentDir: s.worldsDir, name: 'Andara', eraSuffix: 'GZ', present: '50214' })).body;
  const base = `/api/worlds/${world.id}`;
  const authors = new Map([[author, s]]);
  let active = s;
  const switchAuthor = async (name: string) => {
    let installation = authors.get(name);
    if (!installation) {
      installation = testServer();
      await installation.call('PUT', '/api/app/author', { name });
      const opened = await installation.call('POST', '/api/worlds/open', { path: world.path });
      if (opened.status !== 200) throw new Error(`Could not open the test World as ${name}`);
      authors.set(name, installation);
    }
    active = installation;
  };
  const call: typeof s.call = (...args) => active.call(...args);
  const create = async (name: string, typeId = 'character') => (await call('POST', `${base}/entries`, { typeId, name })).body;
  return { ...s, call, world, base, create, switchAuthor };
}
