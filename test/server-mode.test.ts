import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app';
import { checkServer, serverAddress } from '../src/server/connected-servers';
import { startStandaloneServer } from '../src/server/standalone/serve';
import type { EntryDetail, ImageFile, WorldInfo } from '../src/shared/api';
import { INTERFACE_VERSION, type ConnectedServer } from '../src/shared/server-api';
import { TOKEN, tempDir, track, worldServer } from './helpers';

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
      const view = { unfolded: [entry.id], positions: {}, filter: { groupId: null, hideUncertain: true, mentions: false } };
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
      expect((await other.call('PATCH', `${local.base.replace(local.world.id, restoredWorld.body.id)}/entries/${entry.id}`,
        { name: 'Editable copy' })).status).toBe(200);
    } finally {
      await remote.stop();
    }
  });
});
