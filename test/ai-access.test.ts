import { readFileSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect, it } from 'vitest';
import { seedKethraReach } from '../scripts/kethra-reach';
import { startServer } from '../src/server';
import { AiAccess, aiAccessAddressAllowed } from '../src/server/ai-access';
import { AppSettingsStore } from '../src/server/app-settings';
import { calendarStart } from '../src/shared/calendar';
import { tempDir, TOKEN, worldServer } from './helpers';

async function freePort() {
  const probe = createServer();
  await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  return port;
}

it('forwards stdio queries with the configured key and loses access on rotation', async () => {
  const { ai, world } = await worldServer();
  const client = new Client({ name: 'desktop-test', version: '1' });
  const config = { enabled: true, port: await freePort(), otherDevices: false };
  try {
    await ai.configure(config);
    ai.selectWorld(world.id);
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [join(process.cwd(), 'src/main/ai-bridge.cjs')],
      env: { BUILDERR_PORT: String(config.port), BUILDERR_KEY: ai.state().key! },
    }));
    const overview = () => client.callTool({ name: 'world_overview', arguments: {} });
    const result = await overview();
    const [{ text }] = result.content as [{ text: string }];
    expect(JSON.parse(text).name).toBe(world.name);
    await ai.configure(config, true);
    await expect(overview()).rejects.toThrow('Cannot reach Builderr');
  } finally {
    await client.close();
    await ai.stop();
  }
});

// Seeding Kethra Reach over HTTP and restarting twice can exceed five seconds on CI.
it('serves only authenticated, read-only MCP queries for the World selected by the window', { timeout: process.platform === 'win32' ? 60_000 : 15_000 }, async () => {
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
    const busy = createServer();
    await new Promise<void>(resolve => busy.listen(0, '127.0.0.1', resolve));
    try {
      const { port: occupiedPort } = busy.address() as AddressInfo;
      await expect(call('PUT', settings, { ...config, port: occupiedPort, rotate: true })).rejects.toThrow();
      expect(await call('GET', settings)).toEqual({ ...config, key, listening: true });
    } finally {
      await new Promise<void>(resolve => busy.close(() => resolve()));
    }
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
    server.reportOpenWorld(world.id);
    expect(await read('world_overview')).toMatchObject({ name: 'Kethra Reach', present: '50260 GZ' });
    const ilya = { name: 'Ilya Corrin', type: 'Character' };
    expect(await read('get_entry', { name: ilya.name })).toMatchObject({ ...ilya, timeSpan: { start: { date: '50161 GZ', precision: 'circa' } } });
    expect(await read('search_entries', { query: 'Ilya' })).toContainEqual(expect.objectContaining(ilya));
    expect(await read('list_entries', { type: 'Character' })).toContainEqual(expect.objectContaining(ilya));
    const family: { name: string }[] = await read('search_entries', { query: 'Varos' });
    expect(family.map(({ name }) => name).sort()).toEqual(['Elda Varos', 'Kael Varos', 'Nilo Varos', 'Rina Varos']);
    const at = await read('at_date', { date: '12.3.50214' });
    expect(at).toContainEqual(expect.objectContaining({ ...ilya, age: { years: 53, approximate: true, deceased: false } }));
    expect(at).not.toContainEqual(expect.objectContaining({ name: 'Aren Corrin' }));
    const range = await read('timeline_between', { from: '50178', to: '50180' });
    expect(range).toContainEqual(expect.objectContaining({ name: 'Aren Corrin' }));
    expect(range).not.toContainEqual(expect.objectContaining({ name: 'Joint Border Authority' }));
    server.reportOpenWorld(null);
    expect(await read('world_overview', {}, true)).toBe('No world is open in Builderr.');
    server.reportOpenWorld(world.id);
    await call('POST', `${base}/entries/${ids.get(ilya.name)}/trash`);
    expect(await read('get_entry', { id: ids.get(ilya.name) }, true)).toBe('Entry not found.');
    expect(JSON.stringify(await read('at_date', { date: '50214' }))).not.toContain(ilya.name);
    await call('PATCH', base, { allowAiAccess: false });
    expect(await read('world_overview', {}, true)).toBe('AI Access is turned off for this world by its owner.');
    await call('PUT', settings, { ...config, enabled: false });
    // Switched off closes the port: no answer at all, not even a status message.
    expect(await call('GET', settings)).toMatchObject({ enabled: false, listening: false });
    await expect(fetch(url, { method: 'POST', headers: { authorization } })).rejects.toThrow();
    await expect(client.callTool({ name: 'world_overview', arguments: {} })).rejects.toThrow();
    await server.stop();
    server = await startServer(options);
    await expect(fetch(url, { method: 'POST', headers: { authorization } })).rejects.toThrow();
    const rotated = await call('PUT', settings, { ...config, rotate: true });
    expect(rotated.key).not.toBe(key);
    expect((await fetch(url, { headers: { authorization } })).status).toBe(401);
    await call('PUT', settings, { ...config, otherDevices: true });
    expect((await fetch(url)).status).toBe(401);
    // Only Tailscale addresses count as other devices. A LAN or Wi-Fi address stays closed.
    if (other && !aiAccessAddressAllowed(other.address, true)) {
      await expect(fetch(`http://${other.address}:${port}/mcp`)).rejects.toThrow();
    }
  } finally {
    await client.close();
    await server.stop();
  }
});

it('accepts other devices only over Tailscale and this PC always', () => {
  for (const local of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
    expect(aiAccessAddressAllowed(local, false)).toBe(true);
    expect(aiAccessAddressAllowed(local, true)).toBe(true);
  }
  for (const tailnet of ['100.64.0.1', '100.101.102.103', '100.127.255.254', '::ffff:100.88.1.2', 'fd7a:115c:a1e0::1a2b']) {
    expect(aiAccessAddressAllowed(tailnet, false)).toBe(false);
    expect(aiAccessAddressAllowed(tailnet, true)).toBe(true);
  }
  for (const other of ['192.168.0.10', '10.0.0.5', '172.16.1.1', '100.63.255.255', '100.128.0.1', '8.8.8.8',
    '::ffff:192.168.1.2', 'fe80::1', 'fd00::1', '2001:db8::1', undefined, 'nonsense']) {
    expect(aiAccessAddressAllowed(other, true)).toBe(false);
  }
});

it('keeps the port closed while AI Access is off, also after a restart', async () => {
  const appDataDir = tempDir();
  const settings = new AppSettingsStore(appDataDir);
  const protection = {
    encrypt: (key: string) => Buffer.from(key).toString('base64'),
    decrypt: (value: string) => Buffer.from(value, 'base64').toString(),
  };
  const port = await freePort();
  settings.setAiAccess({ enabled: false, port, otherDevices: false }, protection.encrypt('saved-test-key'));
  const ai = new AiAccess(settings, async () => ({ text: '{}' }), protection);
  try {
    await ai.start();
    expect(ai.state()).toMatchObject({ enabled: false, listening: false, key: 'saved-test-key' });
    await expect(fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST' })).rejects.toThrow();
    await ai.configure({ enabled: true, port, otherDevices: false });
    expect(ai.state()).toMatchObject({ listening: true, key: 'saved-test-key' });
    expect((await fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST' })).status).toBe(401);
  } finally {
    await ai.stop();
  }
});

it('can switch off AI Access after a restart with its port occupied', async () => {
  const occupied = createServer();
  await new Promise<void>(resolve => occupied.listen(0, '127.0.0.1', resolve));
  const { port } = occupied.address() as AddressInfo;
  const config = { enabled: true, port, otherDevices: false };
  const appDataDir = tempDir();
  const settings = new AppSettingsStore(appDataDir);
  const protection = {
    encrypt: (key: string) => Buffer.from(key).toString('base64'),
    decrypt: (value: string) => Buffer.from(value, 'base64').toString(),
  };
  const key = 'saved-test-key';
  settings.setAiAccess(config, protection.encrypt(key));
  const ai = new AiAccess(settings, async () => { throw new Error('No world is open'); }, protection);
  try {
    await expect(ai.start()).rejects.toMatchObject({ code: 'EADDRINUSE' });
    const disabled = { ...config, enabled: false };
    await ai.configure(disabled);
    expect(ai.state()).toEqual({ ...disabled, key, listening: false });
    expect(new AppSettingsStore(appDataDir).get().aiAccess).toEqual(disabled);
  } finally {
    await ai.stop();
    await new Promise<void>(resolve => occupied.close(() => resolve()));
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
  expect(await query('tool=search_entries&query=Harbour%20Lost')).toEqual([]);
  expect(await query('tool=search_entries&query=Harbour')).toContainEqual(expect.objectContaining({ name: 'Pilot' }));
  expect(logSize()).toEqual(before);

  expect((await s.call('DELETE', `${s.base}/trash/${lost.id}`)).status).toBe(200);
  const { body: detail } = await s.call('GET', `${s.base}/ai-access?tool=get_entry&id=${pilot.id}`);
  expect(JSON.parse(detail.text).text).toContain(lost.name);
  expect(detail.text).not.toContain(lost.id);
  const { body: search } = await s.call('GET', `${s.base}/ai-access?tool=search_entries&query=Lost`);
  expect(JSON.parse(search.text)).toMatchObject([{ id: pilot.id, excerpt: expect.stringContaining(lost.name) }]);
});

it('restarts enabled access with a fresh key when protected storage is unavailable', async () => {
  const appDataDir = tempDir();
  const options = { appDataDir, defaultWorldsDir: tempDir(), token: TOKEN };
  const settings = '/api/app/ai-access';
  const authorization = `Bearer ${TOKEN}`;
  const port = await freePort();
  let server = await startServer(options);
  try {
    const enabled = await fetch(server.url + settings, {
      method: 'PUT',
      headers: { authorization, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true, port, otherDevices: false }),
    });
    expect(enabled.ok).toBe(true);
    const { key } = await enabled.json() as { key: string };
    expect(typeof key).toBe('string');
    expect(readFileSync(join(appDataDir, 'settings.json'), 'utf8')).not.toContain(key);

    await server.stop();
    server = await startServer(options);
    const restarted = await fetch(server.url + settings, { headers: { authorization } });
    expect(await restarted.json()).toMatchObject({
      enabled: true, listening: true, port, key: expect.any(String),
    });
    expect((await fetch(`http://127.0.0.1:${port}/mcp`, { headers: { authorization: `Bearer ${key}` } })).status).toBe(401);
  } finally {
    await server.stop();
  }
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

it('matches uncertain Timeline dates and uses the Present and death dates consistently', async () => {
  const s = await worldServer();
  const query = async (args: string) => JSON.parse((await s.call('GET', `${s.base}/ai-access?${args}`)).body.text);
  const year = (year: number) => ({ value: calendarStart(year), granularity: 'year' });
  const exact = (value: number) => ({ kind: 'date', precision: 'exact', date: year(value) });
  const setTime = async (id: string, span: unknown) =>
    expect((await s.call('PUT', `${s.base}/entries/${id}/time-span`, span)).status).toBe(200);
  const event = await s.create('Lost expedition', 'event');
  await setTime(event.id, {
    start: { kind: 'date', precision: 'between', date: year(50190), date2: year(50200) },
  });
  const pilot = await s.create('Retired pilot');
  await setTime(pilot.id, { start: exact(50170), end: exact(50207) });
  const organization = await s.create('Trade league', 'organization');
  await setTime(organization.id, { start: exact(50200), end: { kind: 'open' } });

  expect(await query('tool=timeline_between&from=50199&to=50199')).toContainEqual(
    expect.objectContaining({ name: event.name, timeSpan: { start: { precision: 'between', date: '50190 GZ', date2: '50200 GZ' } } }),
  );
  expect(await query('tool=timeline_between&from=50215&to=50216')).toEqual([]);
  expect(await query('tool=at_date&date=50206')).toContainEqual(expect.objectContaining({ name: pilot.name }));
  expect(await query('tool=at_date&date=50207')).not.toContainEqual(expect.objectContaining({ name: pilot.name }));
});
