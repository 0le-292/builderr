import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/server/app';
import { ConnectedServers, checkServer, serverAddress } from '../src/server/connected-servers';
import { MIGRATIONS } from '../src/server/db/migrations';
import { schemaVersion } from '../src/server/db/world-db';
import { markMoved } from '../src/server/world-move';
import { Accounts } from '../src/server/standalone/accounts';
import { createServerApp } from '../src/server/standalone/app';
import { openServerDb, SERVER_DB_FILE_NAME } from '../src/server/standalone/db';
import { startStandaloneServer } from '../src/server/standalone/serve';
import type { EntryDetail, ImageFile, WorldInfo } from '../src/shared/api';
import { INTERFACE_VERSION, type ConnectedServer } from '../src/shared/server-api';
import { TOKEN, tempDir, testServer, track, worldServer, writeLegacyWorld } from './helpers';

const password = 'correct horse';
const register = (writerName: string) => ({ writerName, email: `${writerName.toLowerCase()}@world.example`, password });

async function request(app: ReturnType<typeof createApp>['app'], method: string, url: string, body?: unknown) {
  return app.request(url, {
    method,
    headers: { host: '127.0.0.1:1234', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function unzipStored(zip: Buffer): Map<string, Buffer> {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  let position = zip.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    expect(zip.readUInt32LE(position)).toBe(0x02014b50);
    const size = zip.readUInt32LE(position + 24);
    const nameSize = zip.readUInt16LE(position + 28);
    const name = zip.toString('utf8', position + 46, position + 46 + nameSize);
    const record = zip.readUInt32LE(position + 42);
    const data = record + 30 + zip.readUInt16LE(record + 26) + zip.readUInt16LE(record + 28);
    files.set(name, zip.subarray(data, data + size));
    position += 46 + nameSize;
  }
  return files;
}

describe('desktop Server Mode', () => {
  it('distinguishes old and new interfaces and prevents crossing Test Builds and Servers', () => {
    const normal = { interfaceVersion: INTERFACE_VERSION, testServer: false };
    const test = { ...normal, testServer: true };
    expect(() => checkServer(normal, false)).not.toThrow();
    expect(() => checkServer(test, true)).not.toThrow();
    expect(() => checkServer(test, false)).toThrow('test_server_mismatch');
    expect(() => checkServer(normal, true)).toThrow('test_server_mismatch');
    expect(() => checkServer({ ...normal, interfaceVersion: INTERFACE_VERSION - 1 }, false)).toThrow('server_needs_update');
    expect(() => checkServer({ ...normal, interfaceVersion: INTERFACE_VERSION + 1 }, false)).toThrow('app_needs_update');
    expect(serverAddress(' http://127.0.0.1:4100/ ')).toBe('http://127.0.0.1:4100');
    expect(() => serverAddress('http://user:password@world.example')).toThrow('server_address_invalid');
  });

  it('restarts with its protected session, scopes views by installation, and signs out', async () => {
    const remote = await startStandaloneServer({ host: '127.0.0.1', port: 0, dataDir: tempDir() });
    try {
      const key = randomBytes(32);
      const protection = {
        encrypt: (token: string) => {
          const iv = randomBytes(12);
          const cipher = createCipheriv('aes-256-gcm', key, iv);
          return Buffer.concat([iv, cipher.update(token), cipher.final(), cipher.getAuthTag()]).toString('base64');
        },
        decrypt: (stored: string) => {
          const bytes = Buffer.from(stored, 'base64');
          const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
          cipher.setAuthTag(bytes.subarray(-16));
          return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString();
        },
      };
      const options = { appDataDir: tempDir(), defaultWorldsDir: tempDir(), token: TOKEN, sessionProtection: protection };
      const first = track(createApp(options));
      const connected = await request(first.app, 'POST', '/api/servers', { address: remote.url, ...register('Mara') });
      expect(connected.status).toBe(201);
      const server = await connected.json() as ConnectedServer;
      expect(server).not.toHaveProperty('token');
      const stored = JSON.parse(readFileSync(join(options.appDataDir, 'settings.json'), 'utf8'));
      expect(stored.servers[0].protectedToken).toBeTruthy();
      expect(JSON.stringify(stored)).not.toContain(password);
      const reopened = track(createApp(options));
      const creation = await request(reopened.app, 'POST', `/api/servers/${server.id}/worlds`,
        { name: 'Cloud world', eraSuffix: '', present: '100' });
      expect(creation.status).toBe(201);
      const world = await creation.json() as WorldInfo;
      const base = `/api/worlds/${world.id}`;
      const entry = await (await request(reopened.app, 'POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' })).json() as EntryDetail;
      const network = `${base}/entries/${entry.id}/network-view`;
      const view = { unfolded: [entry.id], positions: {}, filter: { groupIds: null, hideUncertain: true, mentions: false } };
      expect((await request(reopened.app, 'PUT', network, view)).status).toBe(204);

      const other = track(createApp({ ...options, appDataDir: tempDir() }));
      const second = await (await request(other.app, 'POST', '/api/servers', {
        address: remote.url, email: server.account.email, password,
      })).json() as ConnectedServer;
      const otherBase = base.replace(server.id, second.id);
      expect(await (await request(other.app, 'GET', network.replace(base, otherBase))).json()).toBeNull();
      expect(await (await request(reopened.app, 'GET', network)).json()).toEqual(view);

      expect((await request(reopened.app, 'DELETE', `/api/servers/${server.id}`)).status).toBe(204);
      expect(await (await request(reopened.app, 'GET', '/api/servers')).json()).toEqual([]);
      expect((await request(other.app, 'GET', `${otherBase}/entries`)).status).toBe(200);
    } finally {
      await remote.stop();
    }
  });

  it('uploads authors and images, freezes copied folders, and downloads a normal world with current names', async () => {
    const remote = await startStandaloneServer({ host: '127.0.0.1', port: 0, dataDir: tempDir() });
    try {
      const local = await worldServer('Mara');
      const entry = await local.create('Ilya');
      await local.call('PATCH', local.base, { allowAiAccess: false });
      await local.call('PUT', `${local.base}/entries/${entry.id}/favorite`);
      await local.call('PUT', `${local.base}/entries/${entry.id}/text`, {
        text: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Pilot' }] }] },
      });
      const db = local.worlds.db(local.world.id);
      db.prepare('INSERT INTO author_list VALUES (?, ?)').run('legacy:second', 'Tarin');
      db.prepare('INSERT INTO favorite VALUES (?, ?, ?)').run('legacy:second', entry.id, '2026-12-01T10:00:00Z');

      const pixels = randomBytes(900 * 900 * 3);
      const image = await sharp(pixels, { raw: { width: 900, height: 900, channels: 3 } }).png().toBuffer();
      const uploadedImage = await local.app.request(`${local.base}/images?name=pilot.png`, {
        method: 'POST', headers: { host: '127.0.0.1', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/octet-stream' },
        body: new Uint8Array(image),
      });
      expect(uploadedImage.status).toBe(201);
      const { id: imageId } = await uploadedImage.json() as ImageFile;
      await local.call('PUT', `${local.base}/entries/${entry.id}/image`, { imageId });

      const { body: server } = await local.call('POST', '/api/servers', { address: remote.url, ...register('MaraVale') });
      const authors = (await local.call('POST', '/api/local-transfer/authors', { path: local.world.path })).body;
      const response = await request(local.app, 'POST', '/api/local-transfer/upload', {
        path: local.world.path, serverId: server.id,
        assignments: authors.map(({ id }: { id: string }) => ({ authorId: id, accountId: server.account.id })),
      });
      const events = await response.text();
      expect(events.match(/event: progress/g)?.length).toBeGreaterThan(3);
      expect(events).toContain('event: finished');
      const moved = JSON.parse(events.split('event: finished\ndata: ')[1]!.split('\n')[0]!);
      const base = `/api/worlds/${moved.id}`;
      const original = `/api/local-transfer/moved/${moved.id}`;
      expect((await local.call('GET', original)).body).toBe(true);
      await local.call('DELETE', '/api/app/recent', { path: local.world.path });
      expect((await local.call('GET', original)).body).toBe(true);
      expect((await local.call('GET', `${base}/ai-access?tool=world_overview`)).body.isError).toBe(true);
      const remoteEntry = (await local.call('GET', `${base}/entries/${entry.id}`)).body;
      expect(remoteEntry).toMatchObject({ favorite: true, updatedBy: 'MaraVale', entryImageId: imageId });
      expect((await local.call('PATCH', `${local.base}/entries/${entry.id}`, { name: 'Changed' })).body.error.code).toBe('world_moved');
      const copy = join(tempDir(), 'copied-world');
      cpSync(local.world.path, copy, { recursive: true });
      const other = await worldServer('Sera');
      const opened = await other.call('POST', '/api/worlds/open', { path: copy });
      expect(opened.body.moved).toMatchObject({ address: remote.url });
      expect((await other.call('POST', `${local.base}/entries`, { name: 'No', typeId: 'note' })).body.error.code).toBe('world_moved');
      expect((await other.call('GET', `${local.base}/entries`)).body[0].name).toBe('Ilya');

      expect((await local.call('PATCH', `/api/servers/${server.id}`, { writerName: 'Mara Renamed' })).status).toBe(200);
      const download = await request(local.app, 'GET', `${base}/download`);
      expect(download.headers.get('content-type')).toBe('application/zip');
      const archive = unzipStored(Buffer.from(await download.arrayBuffer()));
      expect(archive.get(`images/${imageId}`)).toEqual(image);
      expect(archive.get(`images/preview/${imageId}`)).toBeTruthy();
      const restored = tempDir();
      writeFileSync(join(restored, 'world.sqlite'), archive.get('world.sqlite')!);
      const snapshot = new DatabaseSync(join(restored, 'world.sqlite'), { readOnly: true });
      try {
        expect(snapshot.prepare('SELECT author FROM favorite').all()).toEqual([{ author: server.account.id }]);
        expect(snapshot.prepare('SELECT author FROM entry_revision').get()).toEqual({ author: server.account.id });
        expect(snapshot.prepare('SELECT name FROM author_list WHERE id = ?').get(server.account.id)).toEqual({ name: 'Mara Renamed' });
      } finally {
        snapshot.close();
      }
      const restoredWorld = await other.call('POST', '/api/worlds/open', { path: restored });
      expect(restoredWorld.body.moved).toBeUndefined();
      expect(restoredWorld.body.allowAiAccess).toBe(false);
      expect((await other.call('PATCH', `${local.base.replace(local.world.id, restoredWorld.body.id)}/entries/${entry.id}`,
        { name: 'Editable copy' })).status).toBe(200);
    } finally {
      await remote.stop();
    }
  });
});

/** A local World next to a running server with a signed-in Account. */
async function connectedWorld() {
  const dataDir = tempDir();
  const remote = await startStandaloneServer({ host: '127.0.0.1', port: 0, dataDir });
  const local = await worldServer('Mara');
  const { body: server } = await local.call('POST', '/api/servers', { address: remote.url, ...register('Mara') });
  const upload = async (path: string = local.world.path) => {
    const authors = (await local.call('POST', '/api/local-transfer/authors', { path })).body as { id: string }[];
    const response = await request(local.app, 'POST', '/api/local-transfer/upload', {
      path, serverId: server.id,
      assignments: authors.map(({ id }) => ({ authorId: id, accountId: server.account.id })),
    });
    return response.text();
  };
  return { remote, dataDir, local, server: server as ConnectedServer, upload };
}

const remoteIdIn = (events: string): string =>
  JSON.parse(events.split('event: finished\ndata: ')[1]!.split('\n')[0]!).id;

/** Replaces the network for requests whose address matches; everything else goes through. */
function interceptFetch(match: RegExp, answer: (real: () => Promise<Response>) => Promise<Response>) {
  const real = globalThis.fetch;
  vi.stubGlobal('fetch', (url: string | URL, init?: RequestInit) =>
    match.test(String(url)) ? answer(() => real(url, init)) : real(url, init));
}

describe('Server Mode when something goes wrong', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('replaces a revoked sign-in, keeping cached Worlds only for the same Account', async () => {
    const { remote, dataDir, local, server } = await connectedWorld();
    const db = openServerDb(join(dataDir, SERVER_DB_FILE_NAME));
    try {
      const accounts = new Accounts(db);
      const credentials = { address: remote.url, email: server.account.email, password };
      const path = `/api/servers/${server.id}`;
      const { body: world } = await local.call('POST', path + '/worlds', { name: 'Cached', eraSuffix: '', present: '100' });
      await local.call('GET', path);
      expect((await local.call('POST', '/api/servers', credentials)).body.error.code).toBe('server_already_connected');

      const newPassword = await accounts.resetPassword(server.account.id);
      expect((await local.call('GET', path)).body).toMatchObject({ problem: 'unauthorized' });
      const restored = await local.call('POST', '/api/servers', { ...credentials, password: newPassword });
      expect(restored).toMatchObject({ status: 201, body: { id: server.id, account: { id: server.account.id } } });
      expect((await local.call('GET', '/api/servers')).body).toMatchObject([
        { id: server.id, worlds: [{ id: world.id.split('~')[1], name: 'Cached' }] },
      ]);

      const other = await accounts.register(register('Tarin'));
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      let received!: () => void;
      const responseReady = new Promise<void>((resolve) => { received = resolve; });
      interceptFetch(/\/api\/worlds$/, async (real) => {
        const response = await real();
        received();
        await held;
        return response;
      });
      const staleRefresh = local.call('GET', path);
      try {
        await responseReady;
        db.prepare('DELETE FROM session WHERE account_id = ?').run(server.account.id);
        const switched = await local.call('POST', '/api/servers', { ...credentials, email: other.account.email });
        expect(switched).toMatchObject({ status: 201, body: { id: server.id, account: { id: other.account.id } } });
      } finally {
        release();
      }
      expect((await staleRefresh).body).toMatchObject({ account: { id: other.account.id }, worlds: [] });
      expect((await local.call('GET', '/api/servers')).body).toMatchObject([{ id: server.id, worlds: [] }]);
      expect((await local.call('GET', path)).body).toMatchObject({ worlds: [] });
    } finally {
      db.close();
      await remote.stop();
    }
  }, 15_000);

  it('lists cached Worlds immediately and refreshes each server independently', async () => {
    const { remote, local, server } = await connectedWorld();
    const fast = await startStandaloneServer({ host: '127.0.0.1', port: 0, dataDir: tempDir() });
    let releaseSlow!: () => void;
    const slowReply = new Promise<void>((resolve) => { releaseSlow = resolve; });
    let pending: ReturnType<typeof local.call> | undefined;
    try {
      const { body: other } = await local.call('POST', '/api/servers', { address: fast.url, ...register('Tarin') });
      const slowPath = `/api/servers/${server.id}`;
      const fastPath = `/api/servers/${other.id}`;
      await local.call('POST', slowPath + '/worlds', { name: 'Cached', eraSuffix: '', present: '100' });
      await local.call('GET', slowPath);
      await local.call('POST', fastPath + '/worlds', { name: 'Ready', eraSuffix: '', present: '100' });
      let slowRequested = false;
      const real = globalThis.fetch;
      vi.stubGlobal('fetch', async (url: string | URL, init?: RequestInit) => {
        if (String(url) === remote.url + '/api/version') {
          slowRequested = true;
          await slowReply;
        }
        return real(url, init);
      });
      expect((await local.call('GET', '/api/servers')).body).toMatchObject([
        { id: server.id, checking: true, worlds: [{ name: 'Cached' }] },
        { id: other.id, checking: true, worlds: [] },
      ]);
      expect(slowRequested).toBe(false);

      pending = local.call('GET', slowPath);
      const ready = (await local.call('GET', fastPath)).body;
      expect(ready).toMatchObject({ id: other.id, worlds: [{ name: 'Ready' }] });
      expect(ready).not.toHaveProperty('checking');
      expect(slowRequested).toBe(true);
      releaseSlow();
      expect((await pending).body).toMatchObject({ id: server.id, worlds: [{ name: 'Cached' }] });
    } finally {
      releaseSlow();
      await pending;
      await remote.stop();
      await fast.stop();
    }
  });

  it('cleans abandoned transfers on startup and daily based on the newest file', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    const day = 24 * 60 * 60 * 1000;
    const dataDir = tempDir();
    const staging = join(dataDir, 'transfers');
    const account = join(staging, randomUUID());
    const expired = join(account, randomUUID());
    const fresh = join(account, randomUUID());
    const published = join(dataDir, 'worlds', randomUUID());
    const setup = (folder: string, age: number) => {
      mkdirSync(folder, { recursive: true });
      const file = join(folder, 'world.sqlite');
      const modified = (Date.now() - age * day) / 1000;
      writeFileSync(file, 'fixture');
      utimesSync(file, modified, modified);
    };
    setup(expired, 7);
    setup(fresh, 8);
    setup(published, 10);
    setup(join(staging, '.import-interrupted'), 0);
    setup(join(staging, '.download-interrupted'), 0);
    const images = join(fresh, 'images');
    setup(images, 6);
    utimesSync(fresh, 1, 1);

    const server = createServerApp({ dataDir });
    try {
      expect(readdirSync(staging)).toEqual([basename(account)]);
      expect(existsSync(expired)).toBe(false);
      expect(existsSync(fresh)).toBe(true);
      expect(existsSync(join(published, 'world.sqlite'))).toBe(true);
      setup(join(staging, '.download-running'), 0);

      vi.advanceTimersByTime(day - 1);
      expect(existsSync(fresh)).toBe(true);
      vi.advanceTimersByTime(1);
      expect(existsSync(fresh)).toBe(false);
      expect(existsSync(join(staging, '.download-running'))).toBe(true);
      expect(existsSync(join(published, 'world.sqlite'))).toBe(true);
    } finally {
      server.close();
      vi.useRealTimers();
    }
  });

  it('uploads a second copy of a World as a World of its own', async () => {
    const { remote, local, upload } = await connectedWorld();
    try {
      await local.create('Old entry');
      const copy = join(tempDir(), 'older-copy');
      cpSync(local.world.path, copy, { recursive: true });
      const first = remoteIdIn(await upload(copy));
      await local.call('POST', '/api/worlds/open', { path: local.world.path });
      await local.create('Written after the copy');
      const second = remoteIdIn(await upload());
      expect(second).not.toBe(first);
      const names = (await local.call('GET', `/api/worlds/${second}/entries`)).body.map((e: EntryDetail) => e.name);
      expect(names).toContain('Written after the copy');
    } finally {
      await remote.stop();
    }
  });

  it('continues the same upload on a retry, so the server keeps no half copy', async () => {
    const { remote, dataDir, server, upload } = await connectedWorld();
    try {
      let lost = false;
      interceptFetch(/\/chunk\?/, async (real) => {
        const response = await real();
        if (lost) return response;
        lost = true;
        throw new Error('connection lost');
      });
      expect(await upload()).toContain('event: failed');
      expect(await upload()).toContain('event: finished');
      expect(readdirSync(join(dataDir, 'transfers', server.account.id))).toEqual([]);
    } finally {
      await remote.stop();
    }
  });

  it('forgets the upload after a resumed move, even for a folder restored to the same place', async () => {
    const { remote, local, upload } = await connectedWorld();
    try {
      const backup = join(tempDir(), 'backup');
      cpSync(local.world.path, backup, { recursive: true });
      let lost = false;
      interceptFetch(/\/finish$/, async (real) => {
        const response = await real();
        if (lost) return response;
        lost = true;
        throw new Error('reply lost');
      });
      expect(await upload()).toContain('event: failed');
      const first = remoteIdIn(await upload());
      await local.call('POST', `${local.base}/close`);
      local.worlds.closeAll();
      rmSync(local.world.path, { recursive: true });
      cpSync(backup, local.world.path, { recursive: true });
      expect(remoteIdIn(await upload())).not.toBe(first);
    } finally {
      await remote.stop();
    }
  });

  it('gives images, downloads and the last upload step far longer than other requests', async () => {
    const slow = createServer((_request, reply) => setTimeout(() => reply.end('{}'), 150));
    await new Promise<void>((resolve) => slow.listen(0, '127.0.0.1', resolve));
    const address = `http://127.0.0.1:${(slow.address() as { port: number }).port}`;
    const original = AbortSignal.timeout.bind(AbortSignal);
    // Shrinks time: limits under ten minutes run out before the slow server answers.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => original(ms < 10 * 60_000 ? 20 : 5_000));
    const servers = new ConnectedServers({} as never, false);
    const outcome = (path: string) => servers.request(address, path, { method: 'GET' })
      .then(() => 'answered', () => 'cut off');
    try {
      expect(await outcome('/api/worlds/w/images')).toBe('answered');
      expect(await outcome('/api/worlds/w/images/i')).toBe('answered');
      expect(await outcome('/api/worlds/w/download')).toBe('answered');
      expect(await outcome('/api/uploads/u/finish')).toBe('answered');
      expect(await outcome('/api/worlds/w/entries')).toBe('cut off');
    } finally {
      slow.closeAllConnections();
      slow.close();
    }
  });

  it('lets the Author cancel a move the server never confirmed', async () => {
    const { remote, local, server, upload } = await connectedWorld();
    interceptFetch(/\/finish$/, () => Promise.reject(new Error('connection lost')));
    expect(await upload()).toContain('event: failed');
    await remote.stop();
    expect((await local.call('DELETE', `/api/servers/${server.id}`)).status).toBe(204);
    const cancelled = await local.call('POST', '/api/local-transfer/cancel', { path: local.world.path });
    expect(cancelled.body).toEqual({ published: false });
    const opened = await local.call('POST', '/api/worlds/open', { path: local.world.path });
    expect(opened.body.moved).toBeUndefined();
    expect((await local.call('POST', `${local.base}/entries`, { typeId: 'note', name: 'Back' })).status).toBe(201);
  });

  it('completes the move instead of cancelling it when the server already has the World', async () => {
    const { remote, local, upload } = await connectedWorld();
    try {
      interceptFetch(/\/finish$/, async (real) => {
        await real();
        throw new Error('reply lost');
      });
      expect(await upload()).toContain('event: failed');
      const cancelled = await local.call('POST', '/api/local-transfer/cancel', { path: local.world.path });
      expect(cancelled.body).toEqual({ published: true });
      const opened = await local.call('POST', '/api/worlds/open', { path: local.world.path });
      expect(opened.body.moved).toBeDefined();
      expect(opened.body.moved.pending).toBeUndefined();
      const again = await local.call('POST', '/api/local-transfer/cancel', { path: local.world.path });
      expect(again.body.error.code).toBe('world_moved');
    } finally {
      await remote.stop();
    }
  });

  it('refuses a Moved World written by a newer Builderr', async () => {
    const { remote, local, upload } = await connectedWorld();
    try {
      await upload();
      await local.call('POST', `${local.base}/close`);
      const db = new DatabaseSync(join(local.world.path, 'world.sqlite'));
      db.exec(`PRAGMA user_version = ${MIGRATIONS.length + 1}`);
      db.close();
      const opened = await local.call('POST', '/api/worlds/open', { path: local.world.path });
      expect(opened.body.error?.code).toBe('world_newer_than_app');
    } finally {
      await remote.stop();
    }
  });

  it('brings a Moved World with an older structure up to date and keeps it read-only', async () => {
    const s = testServer();
    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    const path = join(s.worldsDir, 'old');
    mkdirSync(path);
    writeLegacyWorld(join(path, 'world.sqlite'), 11, (db) => {
      db.exec(`INSERT INTO world (singleton, id, name, era_suffix, present_value, created_by, created_at, updated_at)
        VALUES (1, 'old', 'Kethra', 'GZ', 0, 'Mara', 'now', 'now')`);
      markMoved(db, { address: 'http://100.64.0.1:4100', worldId: 'remote' });
    });
    const opened = await s.call('POST', '/api/worlds/open', { path });
    expect(opened.body.moved).toMatchObject({ address: 'http://100.64.0.1:4100' });
    expect(schemaVersion(s.worlds.db('old'))).toBe(MIGRATIONS.length);
    const write = await s.call('POST', '/api/worlds/old/entries', { typeId: 'note', name: 'No' });
    expect(write.body.error.code).toBe('world_moved');
  });

  it('signs out of a server whose version no longer matches', async () => {
    const { remote, local, server } = await connectedWorld();
    try {
      interceptFetch(/\/api\/sessions\/current$/, async () => new Response(
        JSON.stringify({ error: { code: 'app_needs_update' } }),
        { status: 409, headers: { 'content-type': 'application/json' } },
      ));
      expect((await local.call('DELETE', `/api/servers/${server.id}`)).status).toBe(204);
      expect((await local.call('GET', '/api/servers')).body).toEqual([]);
    } finally {
      await remote.stop();
    }
  });

  it('leaves the local World editable when the right to upload is missing or taken away', async () => {
    const { remote, dataDir, local, server, upload } = await connectedWorld();
    const db = openServerDb(join(dataDir, SERVER_DB_FILE_NAME));
    try {
      const accounts = new Accounts(db);
      const admin = await accounts.register(register('Ilya'));
      accounts.update(admin.account.id, { isServerAdmin: true });
      const allow = (canCreateWorlds: boolean) => accounts.update(server.account.id, { isServerAdmin: false, canCreateWorlds });
      allow(false);
      expect(await upload()).toContain('event: failed\ndata: forbidden');

      // Taken away between the last chunk and the last step.
      allow(true);
      interceptFetch(/\/finish$/, (real) => {
        allow(false);
        return real();
      });
      expect(await upload()).toContain('event: failed\ndata: forbidden');
      expect((await local.call('POST', `${local.base}/entries`, { typeId: 'note', name: 'Still mine' })).status).toBe(201);

      // An earlier try never got an answer, so the World waits as moved. Now the server says no.
      allow(true);
      vi.unstubAllGlobals();
      interceptFetch(/\/finish$/, () => Promise.reject(new Error('connection lost')));
      expect(await upload()).toContain('event: failed\ndata: server_unreachable');
      vi.unstubAllGlobals();
      expect((await local.call('POST', `${local.base}/entries`, { typeId: 'note', name: 'Waiting' })).status).toBe(403);
      allow(false);
      expect(await upload()).toContain('event: failed\ndata: forbidden');
      expect((await local.call('POST', `${local.base}/entries`, { typeId: 'note', name: 'Mine again' })).status).toBe(201);

      // Signed out at the same moment.
      allow(true);
      vi.unstubAllGlobals();
      interceptFetch(/\/finish$/, async (real) => {
        await accounts.resetPassword(server.account.id);
        return real();
      });
      expect(await upload()).toContain('event: failed\ndata: unauthorized');
      expect((await local.call('POST', `${local.base}/entries`, { typeId: 'note', name: 'Still mine' })).status).toBe(201);
    } finally {
      db.close();
      await remote.stop();
    }
  });
});

describe('Server Settings through the app', () => {
  it('reach the server with the sign-in of this installation', async () => {
    const { remote, local, server } = await connectedWorld();
    try {
      const path = `/api/servers/${server.id}`;
      expect((await local.call('POST', '/api/servers/probe', { address: remote.url })).body).toEqual({ address: remote.url, registrationOpen: true });
      expect((await local.call('GET', `${path}/settings`)).body).toEqual({ registrationOpen: true });
      expect((await local.call('PATCH', `${path}/settings`, { registrationOpen: false })).body).toEqual({ registrationOpen: false });
      expect((await local.call('POST', '/api/servers/probe', { address: remote.url })).body.registrationOpen).toBe(false);
      expect((await local.call('GET', `${path}/settings/accounts`)).body).toMatchObject([{ id: server.account.id, isServerAdmin: true }]);

      const world = (await local.call('POST', `${path}/worlds`, { name: 'Andara', eraSuffix: '', present: '100' })).body;
      expect(world.remote).toMatchObject({ canManageMembers: true, access: 'write' });
      // Details of a refusal arrive too.
      expect(await local.call('PATCH', `${path}/settings/accounts/${server.account.id}`, { deactivated: true })).toMatchObject({
        status: 409, body: { error: { code: 'account_owns_worlds', worlds: [{ name: 'Andara' }] } },
      });
    } finally {
      await remote.stop();
    }
  });

  it('lead to Worlds and backups, and let a World be deleted, restored and handed over', async () => {
    const { remote, local, server } = await connectedWorld();
    const other = await worldServer('Tarin');
    try {
      const path = `/api/servers/${server.id}`;
      const { body: tarin } = await other.call('POST', '/api/servers', { address: remote.url, ...register('Tarin') });
      const world = (await local.call('POST', `${path}/worlds`, { name: 'Andara', eraSuffix: '', present: '100' })).body;
      const id = world.id.split('~')[1];
      const base = `/api/worlds/${world.id}`;
      expect((await local.call('GET', `${path}/settings/worlds`)).body).toMatchObject({ worlds: [{ id, name: 'Andara' }], deleted: [] });

      expect((await local.call('DELETE', base, { name: 'Wrong' })).body.error.code).toBe('world_name_mismatch');
      expect((await local.call('DELETE', base, { name: 'Andara' })).status).toBe(204);
      expect((await local.call('GET', base)).body.error.code).toBe('world_not_found');
      expect((await local.call('GET', path)).body.worlds).toEqual([]);
      expect((await local.call('GET', `${path}/deleted-worlds`)).body).toMatchObject([{ id, name: 'Andara', daysLeft: 30 }]);
      expect((await local.call('POST', `${path}/deleted-worlds/${id}/restore`)).body).toMatchObject({ id, name: 'Andara', canManageMembers: true });

      expect((await local.call('PUT', `${base}/owner`, { accountId: tarin.account.id })).body.owner.writerName).toBe('Tarin');
      expect((await other.call('GET', `/api/worlds/${tarin.id}~${id}`)).body.remote.canManageMembers).toBe(true);

      expect((await local.call('POST', `${path}/settings/backups`)).body).toMatchObject({ running: true });
      await vi.waitFor(async () => {
        expect((await local.call('GET', `${path}/settings/backups`)).body).toMatchObject({ running: false, backups: [{ manual: true }] });
      }, { timeout: 30_000 });
    } finally {
      await remote.stop();
    }
  });

  it('ask for an own password after a reset and go on once it is set', async () => {
    const { remote, dataDir, local, server } = await connectedWorld();
    const db = openServerDb(join(dataDir, SERVER_DB_FILE_NAME));
    try {
      const path = `/api/servers/${server.id}`;
      const temporary = await new Accounts(db).resetPassword(server.account.id);
      const again = await local.call('POST', '/api/servers', { address: remote.url, email: server.account.email, password: temporary });
      expect(again.body.account.mustChangePassword).toBe(true);
      expect((await local.call('GET', path)).body.problem).toBe('password_change_required');

      expect((await local.call('POST', `${path}/password`, { currentPassword: 'wrong horse!', newPassword: 'battery staple' })).body.error.code).toBe('password_wrong');
      expect((await local.call('POST', `${path}/password`, { currentPassword: temporary, newPassword: 'battery staple' })).body.mustChangePassword).toBe(false);
      expect((await local.call('GET', '/api/servers')).body[0].account.mustChangePassword).toBe(false);
      expect((await local.call('GET', path)).body.problem).toBeUndefined();
    } finally {
      db.close();
      await remote.stop();
    }
  });
});
