// Deleting Worlds on the server, getting them back within 30 days and handing them to another Owner (M13.2).
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { about, beginRequest, liveProgram, settle, standaloneServer } from './server-helpers';

const refused = (status: number, code: string) => ({ status, body: { error: { code } } });
const notFound = refused(404, 'world_not_found');
const forbidden = refused(403, 'forbidden');

/** Mara is the Server Admin, Tarin owns "Andara" with the Entry "Ilya", Sera may edit it, Oren may read it. */
async function serverWithWorld() {
  const s = standaloneServer();
  const mara = await s.register('Mara');
  const tarin = await s.register('Tarin');
  const sera = await s.register('Sera');
  const oren = await s.register('Oren');
  const world = (await tarin.call('POST', '/api/worlds', { name: 'Andara', eraSuffix: 'GZ', present: '50214' })).body;
  const base = `/api/worlds/${world.id}`;
  const entry = (await tarin.call('POST', `${base}/entries`, { typeId: 'character', name: 'Ilya' })).body;
  await tarin.call('PUT', `${base}/members/${sera.id}`, { access: 'write' });
  await tarin.call('PUT', `${base}/members/${oren.id}`, { access: 'read' });
  return { ...s, mara, tarin, sera, oren, world, base, entry, folder: join(s.dataDir, 'worlds', world.id) };
}

type Server = Awaited<ReturnType<typeof serverWithWorld>>;
const remove = (s: Server, who = s.tarin) => who.call('DELETE', s.base, { name: 'Andara' });
const restore = (s: Server, who = s.tarin) => who.call('POST', `/api/deleted-worlds/${s.world.id}/restore`);

afterEach(() => { vi.useRealTimers(); });

describe('deleting a World', () => {
  it('hides it from everyone, and restoring brings it back with its Members', async () => {
    const s = await serverWithWorld();
    const members = (await s.tarin.call('GET', `${s.base}/members`)).body;
    expect(await remove(s)).toEqual({ status: 204, body: null });

    for (const who of [s.mara, s.tarin, s.sera, s.oren]) {
      expect((await who.call('GET', '/api/worlds')).body).toEqual([]);
      expect(await who.call('GET', `${s.base}/entries`)).toEqual(notFound);
      expect(await who.call('PUT', `${s.base}/members/${s.mara.id}`)).toEqual(notFound);
      expect(await remove(s, who)).toEqual(notFound);
    }
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toEqual([{
      id: s.world.id, name: 'Andara', owner: { id: s.tarin.id, writerName: 'Tarin' },
      size: expect.any(Number), deletedAt: expect.any(String), daysLeft: 30,
    }]);

    expect(await restore(s)).toEqual({ status: 200, body: {
      id: s.world.id, name: 'Andara', owner: { id: s.tarin.id, writerName: 'Tarin' }, canManageMembers: true, access: 'write',
    } });
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toEqual([]);
    expect((await s.tarin.call('GET', `${s.base}/members`)).body).toEqual(members);
    expect((await s.oren.call('GET', `${s.base}/entries`)).body).toMatchObject([{ name: 'Ilya' }]);
    expect(await restore(s)).toEqual(notFound);
  });

  it('is for the Owner and a Server Admin only, and so is restoring', async () => {
    const s = await serverWithWorld();
    const vela = await s.register('Vela');
    expect(await remove(s, s.sera)).toEqual(forbidden);
    expect(await remove(s, s.oren)).toEqual(forbidden);
    expect(await remove(s, vela)).toEqual(notFound);
    expect((await remove(s, s.mara)).status).toBe(204);
    for (const who of [s.sera, s.oren, vela]) {
      expect((await who.call('GET', '/api/deleted-worlds')).body).toEqual([]);
      expect(await restore(s, who)).toEqual(notFound);
    }
    // On the start screen a Server Admin only sees the own ones; all of them are in the Server Settings.
    expect((await s.mara.call('GET', '/api/deleted-worlds')).body).toEqual([]);
    expect((await restore(s, s.mara)).body.owner.writerName).toBe('Tarin');
  });

  it('needs the name of the World', async () => {
    const s = await serverWithWorld();
    for (const name of ['', 'andara', 'Andara Reach']) {
      expect(await s.tarin.call('DELETE', s.base, { name }), name).toEqual(refused(400, 'world_name_mismatch'));
    }
    for (const body of [undefined, {}, { name: 5 }]) expect(await s.tarin.call('DELETE', s.base, body)).toEqual(refused(400, 'invalid_input'));
    expect((await s.tarin.call('GET', s.base)).status).toBe(200);
    expect((await s.tarin.call('DELETE', s.base, { name: ' Andara ' })).status).toBe(204);
  });

  it('tells the programs that have it open, ends their Edit Locks and closes the World file', async () => {
    const s = await serverWithWorld();
    const sera = await liveProgram(s.app, s.base, s.sera.token, s.entry.id);
    const oren = await liveProgram(s.app, s.base, s.oren.token, s.entry.id);
    await sera.lock();
    let openWhenTold: boolean | undefined;
    const close = vi.spyOn(s.worlds, 'close').mockImplementationOnce((id) => {
      openWhenTold = s.live.holder(id, s.entry.id) === null && s.worlds.isOpen(id);
      close.mockRestore();
      s.worlds.close(id);
    });
    await remove(s);
    await settle();
    expect(openWhenTold).toBe(true);
    for (const program of [sera, oren]) {
      expect(about(program.events)).toEqual([{ type: 'ended', reason: 'world_deleted' }]);
      expect(program.ended()).toBe(true);
    }
    expect(s.worlds.isOpen(s.world.id)).toBe(false);
    // Neither lists nor a changed Writer Name open it again.
    await s.tarin.call('PATCH', '/api/account', { writerName: 'Tarin Sol' });
    await s.tarin.call('GET', '/api/deleted-worlds');
    expect(s.worlds.isOpen(s.world.id)).toBe(false);

    await restore(s);
    expect((await s.oren.call('GET', `${s.base}/entries/${s.entry.id}`)).body.createdBy).toBe('Tarin Sol');
    expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
  });

  it('refuses what was still on its way', async () => {
    const s = await serverWithWorld();
    const begin = (method: string, path: string, body: unknown) => beginRequest(s.app, s.tarin.token, method, path, body);
    const requests = [
      await begin('POST', `${s.base}/entries`, { typeId: 'character', name: 'Too late' }),
      await begin('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Too late' }),
      await begin('POST', `${s.base}/images?name=late.png`, 'not even an image'),
      await begin('PUT', `${s.base}/owner`, { accountId: s.sera.id }),
      await begin('DELETE', s.base, { name: 'Andara' }),
    ];
    await remove(s);
    for (const finish of requests) expect(await finish()).toEqual(notFound);
    expect((await restore(s)).body.owner.writerName).toBe('Tarin');
    expect((await s.tarin.call('GET', `${s.base}/entries`)).body).toMatchObject([{ name: 'Ilya' }]);
  });

  it('works for a damaged World file too, under the id it is listed with', async () => {
    const s = await serverWithWorld();
    s.worlds.close(s.world.id);
    writeFileSync(join(s.folder, 'world.sqlite'), 'not a database');
    const members = await s.tarin.call('GET', `${s.base}/members`);
    expect(members.body).toMatchObject({ owner: { id: s.tarin.id }, members: [{}, {}] });
    expect(await s.mara.call('GET', `${s.base}/members`)).toEqual(members);
    expect(await s.oren.call('GET', `${s.base}/members`)).toEqual(forbidden);
    expect(await remove(s)).toEqual(refused(400, 'world_name_mismatch'));
    expect((await s.tarin.call('DELETE', s.base, { name: s.world.id })).status).toBe(204);
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toMatchObject([{ name: s.world.id }]);
    // Nobody could use it, so it stays among the deleted ones.
    expect((await restore(s)).body.error.code).toBe('not_a_world');
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toHaveLength(1);
    expect(existsSync(s.folder)).toBe(true);
  });

  it('does not keep an Account from being deactivated; the World then goes to the Server Admin who restores it', async () => {
    const s = await serverWithWorld();
    const settings = `/api/server-settings/accounts/${s.tarin.id}`;
    expect((await s.mara.call('PATCH', settings, { deactivated: true })).body.error.code).toBe('account_owns_worlds');
    await s.tarin.call('PUT', `${s.base}/members/${s.mara.id}`, { access: 'read' });
    await remove(s);
    expect((await s.mara.call('PATCH', settings, { deactivated: true })).status).toBe(200);

    expect((await restore(s, s.mara)).body.owner).toEqual({ id: s.mara.id, writerName: 'Mara' });
    expect((await s.mara.call('GET', `${s.base}/members`)).body).toEqual({
      owner: { id: s.mara.id, writerName: 'Mara' },
      members: [
        { id: s.oren.id, writerName: 'Oren', access: 'read', deactivated: false },
        { id: s.sera.id, writerName: 'Sera', access: 'write', deactivated: false },
        { id: s.tarin.id, writerName: 'Tarin', access: 'write', deactivated: true },
      ],
    });
  });
});

describe('removing Deleted Worlds for good', () => {
  const DAY = 24 * 60 * 60 * 1000;
  /** Only the clock and the daily timer: requests still need real time. */
  const clock = () => vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  const inDays = (days: number) => vi.setSystemTime(Date.now() + days * DAY);
  /** The daily run waits for a backup first, so it takes a moment. */
  const nextDay = async () => {
    vi.advanceTimersByTime(DAY);
    await settle();
  };

  it('happens with the daily run after 30 days, not before, and leaves other Worlds alone', async () => {
    clock();
    const s = await serverWithWorld();
    const other = (await s.sera.call('POST', '/api/worlds', { name: 'Vey', eraSuffix: 'GZ', present: '50214' })).body;
    await remove(s);
    await nextDay();
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body[0].daysLeft).toBe(29);
    inDays(27.5);
    await nextDay();
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body[0].daysLeft).toBe(1);
    expect(existsSync(s.folder)).toBe(true);

    await nextDay();
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toEqual([]);
    expect(await restore(s)).toEqual(notFound);
    expect(readdirSync(join(s.dataDir, 'worlds'))).toEqual([other.id]);
    expect((await s.sera.call('GET', '/api/worlds')).body).toMatchObject([{ name: 'Vey' }]);
  });

  it('happens when the server starts', async () => {
    clock();
    const s = await serverWithWorld();
    await remove(s);
    s.close();
    inDays(29);
    const early = standaloneServer({ dataDir: s.dataDir });
    expect(existsSync(s.folder)).toBe(true);
    early.close();
    inDays(1);
    const late = standaloneServer({ dataDir: s.dataDir });
    expect(readdirSync(join(s.dataDir, 'worlds'))).toEqual([]);
    expect((await late.callAs(s.tarin.token)('GET', '/api/deleted-worlds')).body).toEqual([]);
  });

  it('goes on after a World that cannot be removed, and tries that one again', async () => {
    clock();
    const s = await serverWithWorld();
    const second = (await s.tarin.call('POST', '/api/worlds', { name: 'Vey', eraSuffix: 'GZ', present: '50214' })).body;
    await remove(s);
    await s.tarin.call('DELETE', `/api/worlds/${second.id}`, { name: 'Vey' });
    // Stands for whatever may go wrong with one of them.
    const db = new DatabaseSync(join(s.dataDir, 'server.sqlite'));
    db.exec(`CREATE TRIGGER stuck BEFORE DELETE ON world WHEN old.id = '${s.world.id}' BEGIN SELECT raise(ABORT, 'stuck'); END`);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    inDays(30);
    await nextDay();
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toMatchObject([{ id: s.world.id, daysLeft: 0 }]);
    expect(existsSync(join(s.dataDir, 'worlds', second.id))).toBe(false);
    expect(existsSync(s.folder)).toBe(true);
    expect(errors).toHaveBeenCalled();
    errors.mockRestore();
    db.exec('DROP TRIGGER stuck');
    db.close();
    await nextDay();
    expect((await s.tarin.call('GET', '/api/deleted-worlds')).body).toEqual([]);
    expect(readdirSync(join(s.dataDir, 'worlds'))).toEqual([]);
  });
});

describe('handing a World to another Owner', () => {
  const makeOwner = (s: Server, who: Server['tarin'], accountId: string) => who.call('PUT', `${s.base}/owner`, { accountId });

  it('leaves the former Owner with "Can edit" and takes the new one out of the Members', async () => {
    const s = await serverWithWorld();
    const oren = await liveProgram(s.app, s.base, s.oren.token, s.entry.id);
    expect(await makeOwner(s, s.tarin, s.oren.id)).toEqual({ status: 200, body: {
      id: s.world.id, name: 'Andara', owner: { id: s.oren.id, writerName: 'Oren' }, canManageMembers: false, access: 'write',
    } });
    await settle();
    // Oren could only read; his program hears both, and asks again who manages the World.
    expect(about(oren.events)).toEqual([{ type: 'access', access: 'write' }]);
    expect(oren.events.at(-1)).toEqual({ type: 'changed', scopes: ['world'], entryId: null });
    expect((await s.oren.call('GET', `${s.base}/members`)).body).toEqual({
      owner: { id: s.oren.id, writerName: 'Oren' },
      members: [
        { id: s.sera.id, writerName: 'Sera', access: 'write', deactivated: false },
        { id: s.tarin.id, writerName: 'Tarin', access: 'write', deactivated: false },
      ],
    });
    expect((await s.tarin.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' })).status).toBe(200);
    expect(await remove(s)).toEqual(forbidden);
    expect(await makeOwner(s, s.tarin, s.tarin.id)).toEqual(forbidden);
  });

  it('is up to the Owner and a Server Admin, also to someone who was no Member', async () => {
    const s = await serverWithWorld();
    const vela = await s.register('Vela');
    expect(await makeOwner(s, s.sera, s.sera.id)).toEqual(forbidden);
    expect(await makeOwner(s, s.oren, s.oren.id)).toEqual(forbidden);
    expect(await makeOwner(s, vela, vela.id)).toEqual(notFound);
    expect((await makeOwner(s, s.mara, vela.id)).body).toMatchObject({ owner: { writerName: 'Vela' }, canManageMembers: true });
    expect((await vela.call('GET', `${s.base}/members`)).body.members).toHaveLength(3);
  });

  it('only goes to an active Account', async () => {
    const s = await serverWithWorld();
    await s.mara.call('PATCH', `/api/server-settings/accounts/${s.sera.id}`, { deactivated: true });
    for (const id of [s.sera.id, 'nobody']) expect(await makeOwner(s, s.tarin, id)).toEqual(refused(404, 'account_not_found'));
    expect(await s.tarin.call('PUT', `${s.base}/owner`, {})).toEqual(refused(400, 'invalid_input'));
    // To the present Owner: nothing changes, and he does not become his own Member.
    expect((await makeOwner(s, s.tarin, s.tarin.id)).status).toBe(200);
    expect((await s.tarin.call('GET', `${s.base}/members`)).body).toMatchObject({ owner: { writerName: 'Tarin' }, members: [{}, {}] });
  });

  it('clears the way to deactivate the former Owner', async () => {
    const s = await serverWithWorld();
    await makeOwner(s, s.mara, s.mara.id);
    expect((await s.mara.call('PATCH', `/api/server-settings/accounts/${s.tarin.id}`, { deactivated: true })).status).toBe(200);
  });
});

describe('Worlds in the Server Settings', () => {
  it('are all Worlds with Owner, size and last change, the deleted ones apart', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-12-25T10:00:00.000Z');
    const s = await serverWithWorld();
    const second = (await s.sera.call('POST', '/api/worlds', { name: 'Vey', eraSuffix: 'GZ', present: '50214' })).body;
    vi.setSystemTime('2026-12-25T12:00:00.000Z');
    await s.sera.call('PATCH', `${s.base}/entries/${s.entry.id}`, { name: 'Ilya Venn' });
    // Looking at it is no change.
    vi.setSystemTime('2026-12-25T13:00:00.000Z');
    await s.oren.call('PUT', `${s.base}/entries/${s.entry.id}/favorite`);
    const settings = async () => (await s.mara.call('GET', '/api/server-settings/worlds')).body;
    const andara = {
      id: s.world.id, name: 'Andara', owner: { id: s.tarin.id, writerName: 'Tarin' },
      size: statSync(join(s.folder, 'world.sqlite')).size, lastEditedAt: '2026-12-25T12:00:00.000Z',
    };
    const vey = {
      id: second.id, name: 'Vey', owner: { id: s.sera.id, writerName: 'Sera' },
      size: expect.any(Number), lastEditedAt: '2026-12-25T10:00:00.000Z',
    };
    expect(await settings()).toEqual({ worlds: [andara, vey], deleted: [] });

    // Images count too.
    mkdirSync(join(s.folder, 'images', 'preview'), { recursive: true });
    writeFileSync(join(s.folder, 'images', 'preview', 'x'), Buffer.alloc(5000));
    expect((await settings()).worlds[0].size).toBe(andara.size + 5000);

    await remove(s);
    const { lastEditedAt: _, ...rest } = andara;
    expect(await settings()).toEqual({
      worlds: [vey], deleted: [{ ...rest, size: andara.size + 5000, deletedAt: '2026-12-25T13:00:00.000Z', daysLeft: 30 }],
    });
    expect((await s.tarin.call('GET', '/api/server-settings/worlds')).status).toBe(403);
  });

  it('list a damaged World too, so it can be deleted', async () => {
    const s = await serverWithWorld();
    s.worlds.close(s.world.id);
    writeFileSync(join(s.folder, 'world.sqlite'), 'not a database');
    expect((await s.mara.call('GET', '/api/server-settings/worlds')).body.worlds)
      .toMatchObject([{ id: s.world.id, name: s.world.id, owner: { writerName: 'Tarin' }, size: 14, lastEditedAt: null }]);
  });
});
