import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach } from 'vitest';
import { createApp } from '../src/server/app';

const dirs: string[] = [];
const servers: Array<{ worlds: { closeAll: () => void } }> = [];
afterEach(() => {
  // Windows cannot delete a folder while a world file in it is still open.
  for (const s of servers.splice(0)) s.worlds.closeAll();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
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

export const TOKEN = 'test-token';

/** A server with its own empty settings and worlds folder, called without network. */
export function testServer() {
  const appDataDir = tempDir();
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
  const world = (await s.call('POST', '/api/worlds', { parentDir: s.worldsDir, name: 'Andara', eraSuffix: 'GZ', presentYear: 50214 })).body;
  const base = `/api/worlds/${world.id}`;
  const create = async (name: string, typeId = 'character') => (await s.call('POST', `${base}/entries`, { typeId, name })).body;
  return { ...s, world, base, create };
}
