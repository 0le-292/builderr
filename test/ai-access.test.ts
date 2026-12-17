import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect, it } from 'vitest';
import { seedKethraReach } from '../scripts/kethra-reach';
import { startServer } from '../src/server';
import { tempDir, TOKEN, worldServer } from './helpers';

async function freePort() {
  const probe = createServer();
  await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  return port;
}

it('serves only authenticated, read-only MCP queries for the World selected by the window', async () => {
  const appDataDir = tempDir();
  const defaultWorldsDir = tempDir();
  const options = {
    appDataDir, defaultWorldsDir, token: TOKEN,
    sessionProtection: {
      encrypt: (key: string) => Buffer.from(key).toString('base64'),
      decrypt: (value: string) => Buffer.from(value, 'base64').toString(),
    },
  };
  let server = await startServer(options);
  const call = async (method: string, path: string, body?: unknown) => {
    const response = await fetch(server.url + path, {
      method, headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${await response.text()}`);
    return response.status === 204 ? null : JSON.parse(await response.text());
  };
  const client = new Client({ name: 'test', version: '1' });
  try {
    const settings = '/api/app/ai-access';
    expect(await call('GET', settings)).toEqual({ enabled: false, otherDevices: false, port: 47821, key: null, listening: false });
    const port = await freePort();
    const config = { enabled: true, port, otherDevices: false };
    const { key } = await call('PUT', settings, config);
    expect(readFileSync(join(appDataDir, 'settings.json'), 'utf8')).not.toContain(key);
    await server.stop();
    server = await startServer(options);
    const url = new URL(`http://127.0.0.1:${port}/mcp`);
    const authorization = `Bearer ${key}`;
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: { authorization: 'Bearer wrong' } })).status).toBe(401);
    expect((await fetch(url, { headers: { authorization, origin: 'https://foreign.invalid' } })).status).toBe(403);
    const other = Object.values(networkInterfaces()).flat().find(a => a && !a.internal && a.family === 'IPv4');
    if (other) await expect(fetch(`http://${other.address}:${port}/mcp`)).rejects.toThrow();
    await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization } } }));
    const { tools } = await client.listTools();
    expect(tools.map(t => t.name).sort()).toEqual([
      'at_date', 'get_entry', 'list_entries', 'search_entries', 'timeline_between', 'world_overview',
    ]);
    expect(tools.every(t => t.annotations?.readOnlyHint)).toBe(true);
    const read = async (name: string, args = {}, error = false) => {
      const result = await client.callTool({ name, arguments: args });
      const [{ text }] = result.content as [{ text: string }];
      expect(!!result.isError, text).toBe(error);
      return error ? text : JSON.parse(text);
    };
    expect(await read('world_overview', {}, true)).toBe('No world is open in Builderr.');
    await call('PUT', '/api/app/author', { name: 'Mara' });
    const { world, ids } = await seedKethraReach(call, defaultWorldsDir);
    const base = `/api/worlds/${world.id}`;
    await call('PUT', '/api/app/open-world', { id: world.id });
    expect(await read('world_overview')).toMatchObject({ name: 'Kethra Reach', present: '50260 GZ' });
    const ilya = { name: 'Ilya Corrin', type: 'Character' };
    expect(await read('get_entry', { name: ilya.name })).toMatchObject({ ...ilya, timeSpan: { start: { date: '50161 GZ', precision: 'circa' } } });
    expect(await read('search_entries', { query: 'Ilya' })).toContainEqual(expect.objectContaining(ilya));
    expect(await read('list_entries', { type: 'Character' })).toContainEqual(expect.objectContaining(ilya));
    const at = await read('at_date', { date: '12.3.50214' });
    expect(at).toContainEqual(expect.objectContaining({ ...ilya, age: { years: 53, approximate: true, deceased: false } }));
    expect(at).not.toContainEqual(expect.objectContaining({ name: 'Aren Corrin' }));
    const range = await read('timeline_between', { from: '50178', to: '50180' });
    expect(range).toContainEqual(expect.objectContaining({ name: 'Aren Corrin' }));
    expect(range).not.toContainEqual(expect.objectContaining({ name: 'Joint Border Authority' }));
    await call('POST', `${base}/entries/${ids.get(ilya.name)}/trash`);
    expect(await read('get_entry', { id: ids.get(ilya.name) }, true)).toBe('Entry not found.');
    expect(JSON.stringify(await read('at_date', { date: '50214' }))).not.toContain(ilya.name);
    await call('PATCH', base, { allowAiAccess: false });
    expect(await read('world_overview', {}, true)).toBe('AI Access is turned off for this world by its owner.');
    await call('PUT', settings, { ...config, enabled: false });
    expect(await read('world_overview', {}, true)).toBe('AI Access is turned off in Builderr.');
    const rotated = await call('PUT', settings, { ...config, rotate: true });
    expect(rotated.key).not.toBe(key);
    expect((await fetch(url, { headers: { authorization } })).status).toBe(401);
    if (other) {
      await call('PUT', settings, { ...config, otherDevices: true });
      expect((await fetch(`http://${other.address}:${port}/mcp`)).status).toBe(401);
    }
  } finally {
    await client.close();
    await server.stop();
  }
});

it('projects mentions and captions without exposing Trash, images, authors or writing changes', async () => {
  const s = await worldServer('Private Author');
  const logSize = () => s.worlds.db(s.world.id).prepare('SELECT count(*) AS n FROM change_log').get();
  const pilot = await s.create('Pilot');
  const port = await s.create('Harbour');
  const lost = await s.create('Lost ship');
  const file = 'private-image-id';
  const text = { type: 'doc', content: [
    { type: 'paragraph', content: [port, lost].map(e => ({ type: 'mention', attrs: { id: e.id } })) },
    { type: 'inlineImage', attrs: { imageId: file, size: 'small', caption: 'An old map' } },
  ] };
  expect((await s.call('PUT', `${s.base}/entries/${pilot.id}/text`, { text })).status).toBe(200);
  await s.call('POST', `${s.base}/entries/${lost.id}/trash`);
  const before = logSize();
  const query = async (args: string) => {
    const { body } = await s.call('GET', `${s.base}/ai-access?${args}`);
    for (const hidden of [file, 'Private Author', lost.name, lost.id]) expect(body.text).not.toContain(hidden);
    return JSON.parse(body.text);
  };
  expect(await query(`tool=get_entry&id=${pilot.id}`)).toMatchObject({ text: 'Harbour\n[image: An old map]' });
  expect(await query(`tool=get_entry&id=${port.id}`)).toMatchObject({ mentionedIn: [{ name: 'Pilot' }] });
  expect(await query('tool=search_entries&query=Lost')).toEqual([]);
  expect(await query('tool=search_entries&query=Harbour')).toContainEqual(expect.objectContaining({ name: 'Pilot' }));
  expect(logSize()).toEqual(before);
});

it('pages by type, caps search hits and treats a single-date Event as a point', async () => {
  const s = await worldServer();
  const query = async (args: string) => JSON.parse((await s.call('GET', `${s.base}/ai-access?${args}`)).body.text);
  for (let i = 0; i < 51; i++) await s.create(`Pilot ${String(i).padStart(2, '0')}`);
  expect(await query('tool=list_entries&type=Characters')).toHaveLength(50);
  expect(await query('tool=list_entries&type=character&offset=50')).toMatchObject([{ name: 'Pilot 50' }]);
  expect(await query('tool=search_entries&query=Pilot')).toHaveLength(50);

  const event = await s.create('Departure', 'event');
  const start = { kind: 'date', precision: 'exact', date: s.world.present };
  expect((await s.call('PUT', `${s.base}/entries/${event.id}/time-span`, { start })).status).toBe(200);
  expect(await query('tool=at_date&date=3.50214')).toMatchObject([{ name: 'Departure' }]);
  expect(await query('tool=at_date&date=50215')).toEqual([]);
  expect(await query('tool=timeline_between&from=50215&to=50216')).toEqual([]);
});
