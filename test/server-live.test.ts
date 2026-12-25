// Working at the same time: two programs on one isolated server.
import { serve } from '@hono/node-server';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LiveHub } from '../src/server/standalone/live';
import { CLIENT_HEADER, LOCK_TIMEOUT_MS, type LiveEvent } from '../src/shared/server-api';
import { track } from './helpers';
import { standaloneServer } from './server-helpers';

const NEW_WORLD = { name: 'Andara', eraSuffix: 'GZ', present: '50214' };
const text = (words: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] });

/** Tarin owns "Andara", Mara is a Member. Each writes from a program of their own. The clock is ours. */
async function twoPrograms(overHttp = false) {
  let now = Date.parse('2026-12-12T10:00:00Z');
  const live = new LiveHub(() => now, null);
  const s = standaloneServer({ live, testServer: overHttp });
  const request = overHttp ? await serveTestApp(s.app) : (path: string, init: RequestInit) => s.app.request(path, init);
  const tarinAccount = await s.register('Tarin');
  const maraAccount = await s.register('Mara');
  const world = (await tarinAccount.call('POST', '/api/worlds', NEW_WORLD)).body;
  const base = `/api/worlds/${world.id}`;
  await tarinAccount.call('PUT', `${base}/members/${maraAccount.id}`);

  const program = (token: string) => {
    const clientId = randomUUID();
    const headers = { host: '100.64.0.1:4100', 'content-type': 'application/json', authorization: `Bearer ${token}`, [CLIENT_HEADER]: clientId };
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await request(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const raw = await res.text();
      return { status: res.status, body: raw ? JSON.parse(raw) : null };
    };
    const events: LiveEvent[] = [];
    let stop = () => {};
    const connect = async () => {
      const abort = new AbortController();
      const res = await request(`${base}/live`, { headers, signal: abort.signal });
      expect(res.headers.get('content-type')).toBe('text/event-stream');
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      stop = () => { abort.abort(); void reader.cancel().catch(() => undefined); };
      const ended = (async () => {
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }));
          if (done) return;
          buffer += value;
          const parts = buffer.split('\n\n');
          buffer = parts.pop()!;
          for (const part of parts) if (part.startsWith('data: ')) events.push(JSON.parse(part.slice(6)) as LiveEvent);
        }
      })();
      await settle();
      return { ended };
    };
    return { clientId, call, events, connect, disconnect: () => stop() };
  };

  const tarin = program(tarinAccount.token);
  const mara = program(maraAccount.token);
  await tarin.connect();
  await mara.connect();
  const entry = (await tarin.call('POST', '/entries', { typeId: 'place', name: 'Kethra IV' })).body;
  await settle();
  const catalog = (await tarin.call('GET', '/relation-types')).body as { types: Array<{ id: string; key: string }> };
  const locatedIn = catalog.types.find((t) => t.key === 'located-in')!.id;
  return { s, live, locatedIn, world, tarin, mara, entry, program, tarinAccount, maraAccount, advance: (ms: number) => { now += ms; } };
}

async function serveTestApp(app: ReturnType<typeof standaloneServer>['app']) {
  const url = await new Promise<string>((resolve, reject) => {
    const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 }, ({ port }) => resolve(`http://127.0.0.1:${port}`));
    track({ worlds: { closeAll: () => {
      server.close();
      if ('closeAllConnections' in server) server.closeAllConnections();
    } } });
    server.once('error', reject);
  });
  return (path: string, init: RequestInit) => fetch(url + path, init);
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const locksOf = (events: LiveEvent[]) => events.filter((e) => e.type === 'lock');

describe('live connection', () => {
  it('starts with the World\'s Edit Locks and reports what others change', async () => {
    const p = await twoPrograms();
    expect(p.mara.events[0]).toEqual({
      type: 'hello', clientId: p.mara.clientId, accountId: p.maraAccount.id, access: 'write', locks: {},
      whosHere: [{ id: p.tarinAccount.id, writerName: 'Tarin' }, { id: p.maraAccount.id, writerName: 'Mara' }],
    });
    // Mara hears about Tarin's new Entry, Tarin not about his own.
    expect(p.mara.events).toContainEqual({ type: 'changed', scopes: ['entry'], entryId: null });
    expect(p.tarin.events.filter((e) => e.type === 'changed')).toEqual([]);

    const other = (await p.tarin.call('POST', '/entries', { typeId: 'place', name: 'Port Vale' })).body;
    await p.tarin.call('POST', '/relations', { typeId: p.locatedIn, sourceId: other.id, targetId: p.entry.id });
    await settle();
    expect(p.mara.events.at(-1)).toEqual({ type: 'changed', scopes: ['relations'], entryId: null });

    const before = p.mara.events.length;
    await p.tarin.call('PATCH', '', { name: 'Andara Reach' });
    await settle();
    expect(p.mara.events.slice(before)).toEqual([{ type: 'changed', scopes: ['world'], entryId: null }]);

    // Own views and Favorites concern nobody else.
    const count = p.mara.events.length;
    await p.tarin.call('PUT', `/entries/${p.entry.id}/favorite`);
    await settle();
    expect(p.mara.events.length).toBe(count);

    // A new program of Mara gets the current Edit Locks right away.
    await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('A cold desert world.') });
    const late = await p.s.app.request(`/api/worlds/${p.world.id}/live`, {
      headers: { authorization: `Bearer ${p.maraAccount.token}`, [CLIENT_HEADER]: randomUUID() },
    });
    const first = (await late.body!.pipeThrough(new TextDecoderStream()).getReader().read()).value!;
    expect(JSON.parse(first.slice(6)).locks[p.entry.id]).toMatchObject({ clientId: p.tarin.clientId, writerName: 'Tarin' });
  });
});

describe("Who's Here", () => {
  it('announces arrivals and departures, counts an Account once, and pairs it with its Edit Lock', async () => {
    const p = await twoPrograms(true);
    const tarin = { id: p.tarinAccount.id, writerName: 'Tarin' };
    const mara = { id: p.maraAccount.id, writerName: 'Mara' };
    expect(p.tarin.events).toContainEqual({ type: 'whos_here', whosHere: [tarin, mara] });

    await p.mara.call('PUT', `/entries/${p.entry.id}/lock`);
    const secondMara = p.program(p.maraAccount.token);
    const before = p.tarin.events.filter((event) => event.type === 'whos_here');
    await secondMara.connect();
    expect(secondMara.events[0]).toMatchObject({
      type: 'hello',
      accountId: mara.id,
      whosHere: [tarin, mara],
      locks: { [p.entry.id]: { accountId: mara.id, clientId: p.mara.clientId, writerName: 'Mara' } },
    });

    secondMara.disconnect();
    await p.maraAccount.call('PATCH', '/api/account', { writerName: 'Mara Vale' });
    const renamed = { ...mara, writerName: 'Mara Vale' };
    await expect.poll(() => p.tarin.events.filter((event) => event.type === 'whos_here')).toEqual([
      ...before, { type: 'whos_here', whosHere: [tarin, renamed] },
    ]);
    await p.mara.call('DELETE', `/entries/${p.entry.id}/lock`);
    p.mara.disconnect();
    await expect.poll(() => p.tarin.events.at(-1)).toEqual({ type: 'whos_here', whosHere: [tarin] });

    await p.mara.connect();
    await p.mara.call('PUT', `/entries/${p.entry.id}/lock`);
    p.advance(LOCK_TIMEOUT_MS - 1);
    await p.tarin.call('POST', '/live/ping');
    p.live.sweep();
    await settle();
    expect(p.tarin.events.at(-1)).toMatchObject({ type: 'lock', holder: { accountId: mara.id } });

    p.advance(1);
    p.live.sweep(); // Mara's stream is still open, but she missed two minutes of pings.
    await expect.poll(() => p.tarin.events.at(-1)).toEqual({ type: 'whos_here', whosHere: [tarin] });
    expect(locksOf(p.tarin.events).at(-1)).toMatchObject({ holder: null, reason: 'expired', entryId: p.entry.id });

    await p.mara.connect();
    expect(p.mara.events.filter((event) => event.type === 'hello').at(-1)).toMatchObject({
      whosHere: [tarin, renamed], locks: {},
    });
  });

  it('replaces an old stream when the same program reconnects, and announces its later departure', async () => {
    const p = await twoPrograms();
    const { ended } = await p.mara.connect();
    await p.mara.connect();
    await ended;
    p.mara.disconnect();
    await expect.poll(() => p.tarin.events.at(-1)).toEqual({
      type: 'whos_here', whosHere: [{ id: p.tarinAccount.id, writerName: 'Tarin' }],
    });
  });
});

describe('Edit Lock', () => {
  it('begins with the first change, not with reading, and ends when the page is left', async () => {
    const p = await twoPrograms();
    await p.mara.call('GET', `/entries/${p.entry.id}`);
    expect(p.live.holder(p.world.id, p.entry.id)).toBeNull();

    expect((await p.tarin.call('PATCH', `/entries/${p.entry.id}`, { aliases: ['Kethra Prime'] })).status).toBe(200);
    await settle();
    expect(locksOf(p.mara.events)).toEqual([
      { type: 'lock', entryId: p.entry.id, holder: expect.objectContaining({ clientId: p.tarin.clientId }), previous: null, reason: 'claimed' },
    ]);

    // Text, Fields, Aliases and the Entry Image are refused to the other program while it is locked.
    const refused = { status: 409, body: { error: { code: 'entry_locked', writerName: 'Tarin' } } };
    expect(await p.mara.call('PATCH', `/entries/${p.entry.id}`, { aliases: [] })).toEqual(refused);
    expect(await p.mara.call('PUT', `/entries/${p.entry.id}/image`, { imageId: null })).toEqual(refused);
    expect(await p.mara.call('PUT', `/entries/${p.entry.id}/lock`)).toEqual(refused);
    // Reading is fine, and so are Relations.
    expect((await p.mara.call('GET', `/entries/${p.entry.id}`)).status).toBe(200);
    const other = (await p.mara.call('POST', '/entries', { typeId: 'place', name: 'Port Vale' })).body;
    expect((await p.mara.call('POST', '/relations', { typeId: p.locatedIn, sourceId: other.id, targetId: p.entry.id })).status).toBe(201);

    // Releasing someone else's lock does nothing; the holder leaving the page does.
    await p.mara.call('DELETE', `/entries/${p.entry.id}/lock`);
    expect(p.live.holder(p.world.id, p.entry.id)?.clientId).toBe(p.tarin.clientId);
    await p.tarin.call('DELETE', `/entries/${p.entry.id}/lock`);
    expect(p.live.holder(p.world.id, p.entry.id)).toBeNull();
    expect((await p.mara.call('PATCH', `/entries/${p.entry.id}`, { aliases: [] })).status).toBe(200);
  });

  it('ends after 2 minutes without a sign of life, but not while pings arrive', async () => {
    const p = await twoPrograms();
    await p.tarin.call('PUT', `/entries/${p.entry.id}/lock`);
    p.advance(LOCK_TIMEOUT_MS - 1000);
    await p.tarin.call('POST', '/live/ping');
    await p.mara.call('POST', '/live/ping');
    p.advance(LOCK_TIMEOUT_MS - 1000);
    p.live.sweep();
    expect(p.live.holder(p.world.id, p.entry.id)).not.toBeNull();

    // Tarin's WLAN goes away.
    p.tarin.disconnect();
    p.advance(LOCK_TIMEOUT_MS);
    await p.mara.call('POST', '/live/ping');
    p.live.sweep();
    await settle();
    expect(p.live.holder(p.world.id, p.entry.id)).toBeNull();
    expect(locksOf(p.mara.events).at(-1)).toMatchObject({ entryId: p.entry.id, holder: null, reason: 'expired' });
  });

  it('can be taken over without losing a sentence', async () => {
    const p = await twoPrograms();
    await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Saved before.') });

    const taken = await p.mara.call('POST', `/entries/${p.entry.id}/take-over`);
    expect(taken.status).toBe(200);
    expect(taken.body.text).toEqual(text('Saved before.'));
    await settle();
    expect(locksOf(p.tarin.events).at(-1)).toMatchObject({
      holder: { clientId: p.mara.clientId, writerName: 'Mara' }, previous: { clientId: p.tarin.clientId }, reason: 'taken_over',
    });

    // Tarin's program sends what was still on its way: it becomes a Revision, the text stays Mara's.
    const late = await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Saved before. And one more sentence.') });
    expect(late).toEqual({ status: 409, body: { error: { code: 'entry_locked', writerName: 'Mara', savedAsRevision: true, revisionId: expect.any(Number) } } });
    expect((await p.mara.call('GET', `/entries/${p.entry.id}`)).body.text).toEqual(text('Saved before.'));
    const db = p.s.worlds.db(p.world.id);
    const revisions = db.prepare('SELECT doc, author FROM entry_revision ORDER BY id').all() as Array<{ doc: string; author: string }>;
    expect(revisions.map((r) => [JSON.parse(r.doc), r.author])).toEqual([
      [text('Saved before.'), p.tarinAccount.id],
      [text('Saved before. And one more sentence.'), p.tarinAccount.id],
    ]);
    // Mara writes on.
    expect((await p.mara.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Mara\'s text.') })).status).toBe(200);
  });

  it('ends with a notice when the Entry is moved to the Trash', async () => {
    const p = await twoPrograms();
    await p.tarin.call('PUT', `/entries/${p.entry.id}/lock`);
    expect((await p.mara.call('POST', `/entries/${p.entry.id}/trash`)).status).toBe(200);
    await settle();
    expect(locksOf(p.tarin.events).at(-1)).toMatchObject({ entryId: p.entry.id, holder: null, reason: 'trashed', by: 'Mara' });
    expect(p.tarin.events.at(-1)).toEqual({ type: 'changed', scopes: ['trash', 'entry', 'relations', 'maps'], entryId: p.entry.id });
    // Text still on its way is kept as a Revision; restoring the Entry keeps it.
    const late = await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Last words.') });
    expect(late).toEqual({ status: 409, body: { error: { code: 'entry_trashed', savedAsRevision: true, revisionId: expect.any(Number) } } });
    const db = p.s.worlds.db(p.world.id);
    expect(db.prepare('SELECT count(*) AS n FROM entry_revision').get()).toEqual({ n: 1 });
  });
});

describe('text written without a connection', () => {
  it('is saved normally and takes the Edit Lock back if nobody changed the Entry meanwhile', async () => {
    const p = await twoPrograms();
    const saved = (await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Online.') })).body;
    p.tarin.disconnect();
    p.advance(LOCK_TIMEOUT_MS + 1000);
    p.live.sweep();
    // Mara only adds a Relation and her Favorite: that is no change of the text.
    const other = (await p.mara.call('POST', '/entries', { typeId: 'place', name: 'Port Vale' })).body;
    await p.mara.call('POST', '/relations', { typeId: p.locatedIn, sourceId: other.id, targetId: p.entry.id });

    const back = await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Online. Offline.'), base: saved.updatedAt });
    expect(back.status).toBe(200);
    expect(back.body.text).toEqual(text('Online. Offline.'));
    expect(p.live.holder(p.world.id, p.entry.id)?.clientId).toBe(p.tarin.clientId);
  });

  it('becomes a Revision with a notice if someone else changed the Entry meanwhile', async () => {
    const p = await twoPrograms();
    const saved = (await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Online.') })).body;
    p.tarin.disconnect();
    p.advance(LOCK_TIMEOUT_MS + 1000);
    p.live.sweep();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await p.mara.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Mara rewrote it.') })).status).toBe(200);
    await p.mara.call('DELETE', `/entries/${p.entry.id}/lock`);

    const back = await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('Online. Offline.'), base: saved.updatedAt });
    expect(back).toEqual({ status: 409, body: { error: { code: 'entry_changed_offline', writerName: 'Mara', savedAsRevision: true, revisionId: expect.any(Number) } } });
    // The notice leads right to the kept text (M11).
    expect((await p.tarin.call('GET', `/entries/${p.entry.id}/revisions/${back.body.error.revisionId}`)).body)
      .toMatchObject({ applied: false, current: false, authorName: 'Tarin', text: text('Online. Offline.') });
    expect((await p.tarin.call('GET', `/entries/${p.entry.id}`)).body.text).toEqual(text('Mara rewrote it.'));
    const db = p.s.worlds.db(p.world.id);
    const last = db.prepare('SELECT doc, author FROM entry_revision ORDER BY id DESC LIMIT 1').get() as { doc: string; author: string };
    expect([JSON.parse(last.doc), last.author]).toEqual([text('Online. Offline.'), p.tarinAccount.id]);
    expect(p.live.holder(p.world.id, p.entry.id)).toBeNull();

    // Tarin writes on right away: the kept text stays a Revision of its own, further saves share a new one.
    for (const words of ['Mara rewrote it. Tarin', 'Mara rewrote it. Tarin writes on.']) {
      expect((await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text(words) })).status).toBe(200);
    }
    const all = db.prepare('SELECT doc FROM entry_revision ORDER BY id').all() as Array<{ doc: string }>;
    expect(all.map((r) => JSON.parse(r.doc))).toEqual(
      ['Online.', 'Mara rewrote it.', 'Online. Offline.', 'Mara rewrote it. Tarin writes on.'].map(text),
    );
  });
});

describe('the app between window and server', () => {
  it('relays the live connection and names its program in every request', async () => {
    const { startStandaloneServer } = await import('../src/server/standalone/serve');
    const { worldServer, tempDir } = await import('./helpers');
    const remote = await startStandaloneServer({ host: '127.0.0.1', port: 0, dataDir: tempDir() });
    try {
      const local = await worldServer('Mara');
      const { body: server } = await local.call('POST', '/api/servers', {
        address: remote.url, writerName: 'Mara', email: 'mara@world.example', password: 'correct horse',
      });
      const created = (await local.call('POST', `/api/servers/${server.id}/worlds`, NEW_WORLD)).body;
      const abort = new AbortController();
      const stream = await local.app.request(`/api/worlds/${created.id}/live`, {
        headers: { host: '127.0.0.1', authorization: 'Bearer test-token' }, signal: abort.signal,
      });
      expect(stream.headers.get('content-type')).toBe('text/event-stream');
      const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
      const hello = JSON.parse((await reader.read()).value!.slice(6)) as LiveEvent;
      expect(hello).toMatchObject({ type: 'hello', locks: {} });

      // The lock taken through the app belongs to the program the live connection announced.
      const entry = (await local.call('POST', `/api/worlds/${created.id}/entries`, { typeId: 'place', name: 'Kethra IV' })).body;
      const dashboard = `/api/worlds/${created.id}/dashboard`;
      expect(await local.call('GET', `${dashboard}/counts`)).toEqual({
        status: 200, body: { entries: 1, events: 0, relations: 0 },
      });
      expect((await local.call('GET', `${dashboard}/recently-edited`)).body.rows).toMatchObject([
        { entryId: entry.id, authorName: 'Mara', kinds: ['create'] },
      ]);
      expect((await local.call('GET', `${dashboard}/needs-work`)).body.rows).toMatchObject([
        { entryId: entry.id, reasons: ['no_text', 'not_connected'] },
      ]);
      expect((await local.call('GET', `${dashboard}/activity-calendar?months=3&timeZone=Pacific%2FAuckland`)).body.days)
        .toMatchObject([{ entryCount: 1, authors: [{ authorName: 'Mara', entryCount: 1 }] }]);

      expect((await local.call('PUT', `/api/worlds/${created.id}/entries/${entry.id}/lock`)).status).toBe(204);
      const lock = JSON.parse((await reader.read()).value!.slice(6)) as LiveEvent;
      expect(lock).toMatchObject({ type: 'lock', reason: 'claimed', holder: { clientId: hello.type === 'hello' && hello.clientId } });
      abort.abort();
      await reader.cancel().catch(() => undefined);
    } finally {
      await remote.stop();
    }
  });
});

describe('Family Name on a Server World', () => {
  async function family() {
    const { live, world, tarin, mara } = await twoPrograms();
    const create = async (name: string) => {
      const { id } = (await tarin.call('POST', '/entries', { typeId: 'character', name })).body;
      return { id, name };
    };
    const root = await create('Kael Varos');
    const child = await create('Lio Varos');
    const connect = async (targetId: string) => {
      const result = await tarin.call('POST', '/relations', { typeId: 'parent-of', sourceId: root.id, targetId });
      expect(result.status).toBe(201);
    };
    await connect(child.id);
    const path = `/entries/${root.id}/family-name`;
    const lock = (id: string) => live.holder(world.id, id)?.clientId;
    return { tarin, mara, root, child, path, lock, create, connect };
  }

  it('skips a locked relative whose first name changed after the preview', async () => {
    const { tarin, mara, root, child, path } = await family();
    const input = { from: root.name, to: 'Kael Varosh', relatives: [child] };
    await mara.call('PATCH', `/entries/${child.id}`, { name: 'Leo Varos' });
    const result = await tarin.call('POST', path, input);
    expect(result.body.skipped).toEqual([{ name: 'Leo Varos', writerName: 'Mara' }]);
    expect(result.body.changed).toMatchObject([{ name: input.to }]);
  });

  it('releases only newly claimed locks when a family rename fails', async () => {
    const { tarin, root, child, path, lock } = await family();
    const stale = { from: root.name, to: 'Kael Varosh', relatives: [{ ...child, name: 'Leo Varos' }] };
    expect((await tarin.call('POST', path, stale)).status).toBe(409);
    expect(lock(root.id)).toBeUndefined();
    expect(lock(child.id)).toBeUndefined();
    await tarin.call('PUT', `/entries/${root.id}/lock`);
    expect((await tarin.call('POST', path, stale)).status).toBe(409);
    expect(lock(root.id)).toBe(tarin.clientId);
  });

  it('skips foreign Edit Locks, keeps existing locks and announces only actual changes', async () => {
    const { tarin, mara, root, child, path, lock, create, connect } = await family();
    const mine = await create('Ilya Varos');
    const busy = await create('Mira Varos');
    const relatives = [child, mine, busy];
    await connect(mine.id);
    await connect(busy.id);
    const input = { from: root.name, to: 'Kael Varosh', relatives };
    await mara.call('PUT', `/entries/${root.id}/lock`);
    expect((await tarin.call('POST', path, input)).body.error).toEqual({ code: 'entry_locked', writerName: 'Mara' });
    await mara.call('DELETE', `/entries/${root.id}/lock`);
    await mara.call('PUT', `/entries/${busy.id}/lock`);
    await tarin.call('PUT', `/entries/${mine.id}/lock`);
    const result = await tarin.call('POST', path, input);
    expect(result.status).toBe(200);
    expect(result.body.skipped).toEqual([{ name: 'Mira Varos', writerName: 'Mara' }]);
    expect(result.body.changed).toMatchObject([{ name: input.to }, { name: 'Lio Varosh' }, { name: 'Ilya Varosh' }]);
    expect(lock(root.id)).toBe(tarin.clientId);
    expect(lock(mine.id)).toBe(tarin.clientId);
    expect(lock(busy.id)).toBe(mara.clientId);
    expect(lock(child.id)).toBeUndefined();
    await settle();
    expect(locksOf(mara.events).filter((e) => e.entryId === child.id).map((e) => e.reason)).toEqual(['claimed', 'released']);
    const changes = mara.events.filter((e) => e.type === 'changed' && e.scopes.includes('entry') && e.entryId);
    expect(changes).toHaveLength(3);
    for (const { id } of [root, child, mine]) expect(changes).toContainEqual({ type: 'changed', scopes: ['entry'], entryId: id });

    // A conflicting Undo must restore none of the names and release its temporary locks.
    await tarin.call('DELETE', `/entries/${root.id}/lock`);
    await mara.call('POST', `/entries/${mine.id}/take-over`);
    const undo = { ...input, relatives: [child, mine], undo: true };
    expect((await tarin.call('POST', path, undo)).status).toBe(409);
    expect(lock(child.id)).toBeUndefined();
    expect(lock(root.id)).toBeUndefined();
    expect((await mara.call('GET', `/entries/${child.id}`)).body.name).toBe('Lio Varosh');
    await mara.call('DELETE', `/entries/${mine.id}/lock`);
    expect((await tarin.call('POST', path, undo)).status).toBe(200);
    expect(lock(root.id)).toBeUndefined();
    expect(lock(busy.id)).toBe(mara.clientId);
    for (const { id, name } of [root, ...relatives]) expect((await mara.call('GET', `/entries/${id}`)).body.name).toBe(name);
  });
});

describe('Maps and Markers on a Server World (M10.1)', () => {
  async function withMap() {
    const p = await twoPrograms();
    const bytes = await sharp({ create: { width: 64, height: 32, channels: 3, background: '#279' } }).png().toBuffer();
    const uploaded = await p.s.app.request(`/api/worlds/${p.world.id}/images?name=sector.png`, {
      method: 'POST', body: bytes,
      headers: { host: '100.64.0.1:4100', authorization: `Bearer ${p.tarinAccount.token}`, 'content-type': 'image/png' },
    });
    const image = await uploaded.json() as { id: string };
    const pilot = (await p.tarin.call('POST', '/entries', { typeId: 'character', name: 'Ilya Voss' })).body;
    return { ...p, image, pilot };
  }

  it('locks the Place for Add map, Replace image and Remove map, but not for Markers', async () => {
    const p = await withMap();
    expect((await p.tarin.call('PUT', `/entries/${p.entry.id}/map`, { imageId: p.image.id })).status).toBe(200);
    // Like the Entry Image, changing the Map takes the Edit Lock.
    expect(p.live.holder(p.world.id, p.entry.id)).toMatchObject({ clientId: p.tarin.clientId });
    expect((await p.mara.call('PUT', `/entries/${p.entry.id}/map`, { imageId: p.image.id })).body.error)
      .toEqual({ code: 'entry_locked', writerName: 'Tarin' });
    const removed = await p.mara.call('DELETE', `/entries/${p.entry.id}/map`);
    expect(removed).toMatchObject({ status: 409, body: { error: { code: 'entry_locked' } } });

    // Tarin's program last saw the Place before Mara's Markers.
    const seen = (await p.tarin.call('GET', `/entries/${p.entry.id}`)).body.updatedAt;
    // Markers never wait for the Edit Lock and never take it.
    const marker = await p.mara.call('POST', `/maps/${p.entry.id}/markers`, { entryId: p.pilot.id, x: 0.5, y: 0.5 });
    expect(marker.status).toBe(201);
    expect((await p.mara.call('PATCH', `/maps/${p.entry.id}/markers/${marker.body.id}`, { x: 0.6, y: 0.4 })).status).toBe(200);
    expect(p.live.holder(p.world.id, p.entry.id)).toMatchObject({ clientId: p.tarin.clientId });

    // Tarin writes on: Mara's Markers did not edit the text, so it is no conflict.
    expect((await p.tarin.call('GET', `/entries/${p.entry.id}`)).body.updatedAt).not.toBe(seen);
    const saved = await p.tarin.call('PUT', `/entries/${p.entry.id}/text`, { text: text('A cold desert world.'), base: seen });
    expect(saved.status).toBe(200);
    expect((await p.tarin.call('DELETE', `/maps/${p.entry.id}/markers/${marker.body.id}`)).status).toBe(200);
  });

  it('tells the other program about every change to Maps and Markers', async () => {
    const p = await withMap();
    const heard = async (change: () => Promise<unknown>) => {
      const before = p.mara.events.length;
      await change();
      await settle();
      return p.mara.events.slice(before).filter((e) => e.type === 'changed');
    };
    expect(await heard(() => p.tarin.call('PUT', `/entries/${p.entry.id}/map`, { imageId: p.image.id })))
      .toEqual([{ type: 'changed', scopes: ['maps', 'entry'], entryId: p.entry.id }]);
    let markerId = '';
    expect(await heard(async () => {
      markerId = (await p.tarin.call('POST', `/maps/${p.entry.id}/markers`, { entryId: p.pilot.id, x: 0.1, y: 0.1 })).body.id;
    })).toEqual([{ type: 'changed', scopes: ['maps'], entryId: p.entry.id }]);
    expect(await heard(() => p.tarin.call('PATCH', `/maps/${p.entry.id}/markers/${markerId}`, { x: 0.2, y: 0.2 })))
      .toEqual([{ type: 'changed', scopes: ['maps'], entryId: p.entry.id }]);
    expect(await heard(() => p.tarin.call('POST', `/entries/${p.pilot.id}/trash`)))
      .toEqual([{ type: 'changed', scopes: ['trash', 'entry', 'relations', 'maps'], entryId: p.pilot.id }]);
    expect(await heard(() => p.tarin.call('DELETE', `/entries/${p.entry.id}/map`)))
      .toEqual([{ type: 'changed', scopes: ['maps', 'entry'], entryId: p.entry.id }]);
    // Reading the Maps or the Map Version tells nobody anything.
    expect(await heard(() => p.tarin.call('GET', '/maps'))).toEqual([]);
  });
});

describe('Canon Status on a Server World (M12.1)', () => {
  it('takes the Edit Lock and tells the other program', async () => {
    const p = await twoPrograms();
    const path = `/entries/${p.entry.id}/canon-status`;
    let before = p.tarin.events.length;
    expect((await p.mara.call('PUT', path, { canonStatus: 'canon' })).body).toMatchObject({ canonStatus: 'canon', updatedBy: 'Mara' });
    await settle();
    expect(p.tarin.events.slice(before)).toContainEqual({ type: 'changed', scopes: ['entry'], entryId: p.entry.id });

    // Mara holds the Edit Lock now; Tarin cannot change the Canon Status meanwhile.
    const refused = await p.tarin.call('PUT', path, { canonStatus: 'discarded' });
    expect(refused.status).toBe(409);
    expect(refused.body.error).toEqual({ code: 'entry_locked', writerName: 'Mara' });

    before = p.mara.events.length;
    await p.tarin.call('PATCH', '', { canonStatusEnabled: false, newEntryCanonStatus: 'idea' });
    await settle();
    expect(p.mara.events.slice(before)).toEqual([{ type: 'changed', scopes: ['world'], entryId: null }]);
    expect((await p.mara.call('GET', '')).body).toMatchObject({ canonStatusEnabled: false, newEntryCanonStatus: 'idea' });
  });
});

describe('Mention Text in a rescued text (M11.3)', () => {
  it('that equals the name is none there either, so a Restore after a rename shows the new name', async () => {
    const p = await twoPrograms();
    const chapter = (await p.tarin.call('POST', '/entries', { typeId: 'note', name: 'Chapter 1' })).body;
    await p.tarin.call('PUT', `/entries/${chapter.id}/lock`);
    const mention = { type: 'mention', attrs: { id: p.entry.id, label: 'Kethra IV', mentionSuggestionChar: '@' } };
    const late = await p.mara.call('PUT', `/entries/${chapter.id}/text`, { text: { type: 'doc', content: [{ type: 'paragraph', content: [mention] }] } });
    await p.tarin.call('PATCH', `/entries/${p.entry.id}`, { name: 'Kethra Prime' });
    const restored = await p.tarin.call('POST', `/entries/${chapter.id}/revisions/${late.body.error.revisionId}/restore`);
    expect(restored.body.entry.text.content[0].content[0].attrs.label).toBeNull();
  });
});

describe('Changes and Link Suggestions on a Server World (M11.3)', () => {
  /** "Chapter 1" names Kethra IV without a Mention. Tarin wrote it and left the page. */
  async function withChapter() {
    const p = await twoPrograms();
    const chapter = (await p.tarin.call('POST', '/entries', { typeId: 'note', name: 'Chapter 1' })).body;
    const path = `/entries/${chapter.id}`;
    expect((await p.tarin.call('PUT', `${path}/text`, { text: text('Back to Kethra IV.') })).status).toBe(200);
    await p.tarin.call('DELETE', `${path}/lock`);
    const heardByTarin = async (change: () => Promise<unknown>) => {
      const before = p.tarin.events.length;
      await change();
      await settle();
      return p.tarin.events.slice(before).filter((e) => e.type === 'changed');
    };
    const changed = [{ type: 'changed', scopes: ['entry'], entryId: chapter.id }];
    const link = { targetId: p.entry.id, text: 'Kethra IV' };
    const locked = { status: 409, body: { error: { code: 'entry_locked', writerName: 'Tarin' } } };
    const holder = () => p.live.holder(p.world.id, chapter.id)?.clientId ?? null;
    const revisions = () => p.s.worlds.db(p.world.id).prepare('SELECT * FROM entry_revision').all();
    return { ...p, path, heardByTarin, changed, link, locked, holder, revisions };
  }

  it('Restore takes the Edit Lock, waits for a foreign one and tells the other program', async () => {
    const p = await withChapter();
    const { rows } = (await p.tarin.call('GET', `${p.path}/changes`)).body;
    const restore = `${p.path}/revisions/${rows[0].revision.id}/restore`;
    await p.tarin.call('PUT', `${p.path}/text`, { text: text('Rewritten.') });
    // One Writing Session is one Revision: give the first text one of its own.
    const db = p.s.worlds.db(p.world.id);
    db.prepare('UPDATE entry_revision SET doc = ? WHERE id = ?').run(JSON.stringify(text('Back to Kethra IV.')), rows[0].revision.id);

    const before = p.revisions();
    expect(await p.mara.call('POST', restore)).toEqual(p.locked);
    expect(p.revisions()).toEqual(before);
    await p.tarin.call('DELETE', `${p.path}/lock`);
    expect(await p.heardByTarin(async () => {
      expect((await p.mara.call('POST', restore)).body.entry).toMatchObject({ text: text('Back to Kethra IV.'), updatedBy: 'Mara' });
    })).toEqual(p.changed);
    expect(p.holder()).toBe(p.mara.clientId);
    expect(await p.heardByTarin(() => p.mara.call('GET', `${p.path}/changes`))).toEqual([]);
  });

  it('linking in another text waits for a foreign Edit Lock, tells the other program and keeps no lock', async () => {
    const p = await withChapter();
    await p.tarin.call('PUT', `${p.path}/lock`);
    const before = p.revisions();
    expect(await p.mara.call('POST', `${p.path}/link`, p.link)).toEqual(p.locked);
    // Nothing was written, so nothing had to be rescued either.
    expect(p.revisions()).toEqual(before);
    await p.tarin.call('DELETE', `${p.path}/lock`);

    let undo: unknown;
    expect(await p.heardByTarin(async () => { undo = (await p.mara.call('POST', `${p.path}/link`, p.link)).body.undo; })).toEqual(p.changed);
    expect(p.holder()).toBeNull();
    expect((await p.tarin.call('GET', `/entries/${p.entry.id}/connections`)).body.mentionedIn).toMatchObject([{ name: 'Chapter 1' }]);
    await p.tarin.call('PUT', `${p.path}/lock`);
    expect(await p.mara.call('POST', `${p.path}/unlink`, undo)).toEqual(p.locked);
    await p.tarin.call('DELETE', `${p.path}/lock`);
    expect(await p.heardByTarin(() => p.mara.call('POST', `${p.path}/unlink`, undo))).toEqual(p.changed);
    expect((await p.tarin.call('GET', p.path)).body.text).toEqual(text('Back to Kethra IV.'));
    expect(p.holder()).toBeNull();

    // A refused link lets go as well, and an Edit Lock Mara had before stays hers.
    expect((await p.mara.call('POST', `${p.path}/link`, { ...p.link, text: 'Kethra V' })).status).toBe(409);
    expect(p.holder()).toBeNull();
    await p.mara.call('PUT', `${p.path}/lock`);
    await p.mara.call('POST', `${p.path}/link`, p.link);
    expect(p.holder()).toBe(p.mara.clientId);
  });

  it('deleting an option in the settings never stands against a text someone is writing', async () => {
    const p = await twoPrograms();
    const path = `/entries/${p.entry.id}`;
    await p.mara.call('PUT', `${path}/fields/place.place-kind`, { value: ['place-kind.planet'] });
    await p.mara.call('DELETE', `${path}/lock`);
    const base = (await p.tarin.call('PUT', `${path}/text`, { text: text('Tarin writes.') })).body.updatedAt;
    const before = p.tarin.events.length;
    expect((await p.mara.call('DELETE', '/lists/place-kind/options/place-kind.planet')).status).toBe(200);
    await settle();
    expect(p.tarin.events.slice(before)).toContainEqual({ type: 'changed', scopes: ['types', 'entry'], entryId: null });
    expect((await p.tarin.call('GET', path)).body).toMatchObject({ values: {}, updatedBy: 'Mara' });
    expect(await p.tarin.call('PUT', `${path}/text`, { text: text('Tarin writes on.'), base })).toMatchObject({ status: 200, body: { text: text('Tarin writes on.') } });
  });

  it('ignoring a name needs no Edit Lock and reaches the other program', async () => {
    const p = await withChapter();
    await p.tarin.call('PUT', `${p.path}/lock`);
    expect(await p.heardByTarin(async () => {
      expect((await p.mara.call('PUT', `${p.path}/ignored-link-suggestions`, { names: ['Kethra IV'], ignored: true })).status).toBe(200);
    })).toEqual(p.changed);
    expect((await p.tarin.call('GET', p.path)).body).toMatchObject({ ignoredLinkSuggestions: ['Kethra IV'], updatedBy: 'Tarin' });
    expect(await p.heardByTarin(() => p.mara.call('DELETE', `${p.path}/ignored-link-suggestions`))).toEqual(p.changed);
    expect(p.holder()).toBe(p.tarin.clientId);
    expect(await p.heardByTarin(() => p.mara.call('GET', `/entries/${p.entry.id}/not-linked`))).toEqual([]);
    // Tarin writes on: hiding was no change of the Entry, so there is no conflict.
    const seen = (await p.tarin.call('GET', p.path)).body.updatedAt;
    expect((await p.tarin.call('PUT', `${p.path}/text`, { text: text('Back to Kethra IV again.'), base: seen })).status).toBe(200);
  });
});
