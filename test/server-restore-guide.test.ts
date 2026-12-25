// Runs the commands from "Sicherung zurückspielen" in deploy/README.md as they are written there (M13.2).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { Backups } from '../src/server/standalone/backup';
import { prepareServerData } from '../src/server/standalone/prepare-data';
import { tempDir } from './helpers';
import { standaloneServer } from './server-helpers';

/** The first shell block below the heading, for a server in `root` instead of /srv/builderr. */
function commands(heading: string, root: string, values: Record<string, string>): string {
  const section = readFileSync('deploy/README.md', 'utf8').split(`### ${heading}\n`)[1]!.split(/^##/m)[0]!;
  let script = /```sh\n([\s\S]*?)```/.exec(section)![1]!;
  const replace = (what: string | RegExp, by: string) => {
    expect(script).toMatch(what);
    script = script.replaceAll(what, () => by);
  };
  replace(/\/srv\/builderr/g, root);
  // The test may not give files away to the container's user.
  replace(/1000:1000/g, `${process.getuid!()}:${process.getgid!()}`);
  for (const [name, value] of Object.entries(values)) replace(new RegExp(`^${name}=".*"$`, 'gm'), `${name}="${value}"`);
  return `sudo() { "$@"; }\n${script}`;
}

const run = (script: string) => execFileSync('sh', ['-c', script], { stdio: 'pipe' });

/** Everything the guide promises to bring back. */
async function content({ app, callAs }: Pick<ReturnType<typeof standaloneServer>, 'app' | 'callAs'>, token: string, base: string, imageId: string) {
  const call = callAs(token);
  const image = async (query: string) => {
    const res = await app.request(`${base}/images/${imageId}${query}`, { headers: { authorization: `Bearer ${token}` } });
    return { status: res.status, bytes: Buffer.from(await res.arrayBuffer()).toString('base64') };
  };
  const entries = (await call('GET', `${base}/entries`)).body as Array<{ id: string }>;
  return {
    entries,
    details: await Promise.all(entries.map(async ({ id }) => (await call('GET', `${base}/entries/${id}`)).body)),
    original: await image(''),
    preview: await image('?preview=1'),
    members: (await call('GET', `${base}/members`)).body,
  };
}

/** Mara is the Server Admin, Tarin owns "Andara" with a portrait of "Ilya", Sera may read it. Backed up, then changed. */
async function backedUpServer() {
  const root = tempDir();
  const options = { dataDir: join(root, 'data'), backupDir: join(root, 'backups'), keep: 14 };
  await prepareServerData(options, 'test');
  const backups = new Backups(options);
  const s = standaloneServer({ dataDir: options.dataDir, backups });
  const mara = await s.register('Mara');
  const tarin = await s.register('Tarin');
  const sera = await s.register('Sera');
  const world = (await tarin.call('POST', '/api/worlds', { name: 'Andara', eraSuffix: 'GZ', present: '50214' })).body;
  const base = `/api/worlds/${world.id}`;
  const entry = (await tarin.call('POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
  const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: 'teal' } }).png().toBuffer();
  const upload = await s.app.request(`${base}/images?name=ilya.png`, {
    method: 'POST', headers: { authorization: `Bearer ${tarin.token}` }, body: new Uint8Array(png),
  });
  const { id: imageId } = await upload.json() as { id: string };
  await tarin.call('PUT', `${base}/entries/${entry.id}/image`, { imageId });
  await tarin.call('PUT', `${base}/members/${sera.id}`, { access: 'read' });
  const view = { unfolded: [entry.id], filter: { groupIds: null, hideUncertain: true, mentions: false }, positions: {} };
  await tarin.call('PUT', `${base}/entries/${entry.id}/network-view`, view);

  const before = await content(s, tarin.token, base, imageId);
  expect(before.original).toEqual({ status: 200, bytes: png.toString('base64') });
  const accounts = (await mara.call('GET', '/api/server-settings/accounts')).body;
  backups.start({ manual: true });
  await backups.idle();
  const [backup] = readdirSync(options.backupDir);

  await tarin.call('PATCH', `${base}/entries/${entry.id}`, { name: 'Overwritten' });
  await tarin.call('POST', `${base}/entries`, { typeId: 'note', name: 'Too much' });
  await tarin.call('DELETE', `${base}/members/${sera.id}`);
  const vela = await s.register('Vela');

  const restart = async () => {
    await prepareServerData(options, 'test');
    return standaloneServer({ dataDir: options.dataDir, backups: new Backups(options) });
  };
  const setAside = () => join(root, readdirSync(root).find((name) => name.startsWith('vorher-'))!);
  return { ...s, root, options, mara, tarin, sera, vela, world, base, entry, imageId, view, before, accounts, backup: backup!, restart, setAside };
}

// The guide is for the Linux server.
describe.skipIf(process.platform === 'win32')('the guide for restoring a backup', () => {
  it('brings back a single World and leaves Accounts and Members as they are today', async () => {
    const s = await backedUpServer();
    const members = (await s.tarin.call('GET', `${s.base}/members`)).body;
    s.close();
    const values = { BACKUP: s.backup, WORLD: s.world.id };
    run(commands('Eine einzelne Welt zurückspielen', s.root, values));

    const restarted = await s.restart();
    const after = await content(restarted, s.tarin.token, s.base, s.imageId);
    expect(after).toEqual({ ...s.before, members });
    expect((await restarted.callAs(s.mara.token)('GET', '/api/server-settings/accounts')).body).toHaveLength(4);
    // Nothing that a backup or the server could take for a second World.
    expect(readdirSync(join(s.options.dataDir, 'worlds'))).toEqual([s.world.id]);
    expect(existsSync(join(s.setAside(), s.world.id, 'world.sqlite'))).toBe(true);
  });

  it('brings back the whole server with Accounts and Members, and keeps own views', async () => {
    const s = await backedUpServer();
    s.close();
    run(commands('Den ganzen Server zurückspielen', s.root, { BACKUP: s.backup }));

    const restarted = await s.restart();
    const tarin = restarted.callAs(s.tarin.token);
    expect(await content(restarted, s.tarin.token, s.base, s.imageId)).toEqual(s.before);
    expect((await restarted.callAs(s.mara.token)('GET', '/api/server-settings/accounts')).body).toEqual(s.accounts);
    expect((await restarted.callAs(s.sera.token)('GET', '/api/worlds')).body).toMatchObject([{ name: 'Andara', access: 'read' }]);
    expect((await tarin('GET', `${s.base}/entries/${s.entry.id}/network-view`)).body).toEqual(s.view);
    expect((await restarted.callAs(s.vela.token)('GET', '/api/account')).status).toBe(401);
    expect(existsSync(join(s.setAside(), 'server.sqlite'))).toBe(true);
  });

  it('leaves the data as it is when copying fails halfway, as on a full disk', async () => {
    const s = await backedUpServer();
    s.close();
    const failing = 'cp() { command cp "$@"; return 1; }\n';
    expect(() => run(failing + commands('Eine einzelne Welt zurückspielen', s.root, { BACKUP: s.backup, WORLD: s.world.id }))).toThrow();
    expect(() => run(failing + commands('Den ganzen Server zurückspielen', s.root, { BACKUP: s.backup }))).toThrow();
    const restarted = await s.restart();
    expect((await restarted.callAs(s.tarin.token)('GET', `${s.base}/entries`)).body).toMatchObject([{ name: 'Overwritten' }, { name: 'Too much' }]);
  });

  it('changes nothing when a value is missing or wrong', async () => {
    const s = await backedUpServer();
    s.close();
    const world = 'Eine einzelne Welt zurückspielen';
    for (const script of [
      commands(world, s.root, { BACKUP: s.backup, WORLD: '' }),
      commands(world, s.root, { BACKUP: '', WORLD: s.world.id }),
      commands('Den ganzen Server zurückspielen', s.root, { BACKUP: 'wrong' }),
      commands('Den ganzen Server zurückspielen', s.root, { BACKUP: '' }),
    ]) expect(() => run(script)).toThrow();
    // In the backup, but not on the server any more.
    const folder = join(s.options.dataDir, 'worlds', s.world.id);
    renameSync(folder, `${folder}-gone`);
    expect(() => run(commands(world, s.root, { BACKUP: s.backup, WORLD: s.world.id }))).toThrow();
    renameSync(`${folder}-gone`, folder);
    expect(readdirSync(s.root).sort()).toEqual(['backups', 'data']);
    const restarted = await s.restart();
    expect((await restarted.callAs(s.tarin.token)('GET', `${s.base}/entries`)).body).toHaveLength(2);
  });
});
