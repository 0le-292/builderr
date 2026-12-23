// The text of an Entry in a Server World after "changed while offline" (#65): the program does
// not keep sending its outdated state, and saves normally again once it has the new one.
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { EntryDetail } from '../src/shared/api';
import { CLIENT_HEADER, LOCK_TIMEOUT_MS } from '../src/shared/server-api';
import { LiveHub } from '../src/server/standalone/live';
import { hasUnsavedEntryText, onTextConflict, seenWithSameText, textSaveFor, attachTextSave, detachTextSave, type TextConflict, type TextSaveDeps } from '../src/renderer/src/editor/text-saves';
import type { TextDoc } from '../src/shared/text';
import { standaloneServer } from './server-helpers';

const text = (words: string): TextDoc => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: words }] }] });

class Refused extends Error {
  constructor(readonly body: { code: string; writerName?: string; savedAsRevision?: boolean }) {
    super(body.code);
  }
}

async function setup() {
  let now = Date.parse('2026-12-12T10:00:00Z');
  const live = new LiveHub(() => now, null);
  const s = standaloneServer({ live });
  const tarin = await s.register('Tarin');
  const mara = await s.register('Mara');
  const world = (await tarin.call('POST', '/api/worlds', { name: 'Andara', eraSuffix: 'GZ', present: '50214' })).body;
  const base = `/api/worlds/${world.id}`;
  await tarin.call('PUT', `${base}/members/${mara.id}`);

  const program = (token: string) => {
    const headers = { host: '100.64.0.1:4100', 'content-type': 'application/json', authorization: `Bearer ${token}`, [CLIENT_HEADER]: randomUUID() };
    return async (method: string, path: string, body?: unknown) => {
      const res = await s.app.request(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const raw = await res.text();
      return { status: res.status, body: raw ? JSON.parse(raw) : null };
    };
  };
  const asTarin = program(tarin.token);
  const asMara = program(mara.token);
  const entry = (await asTarin('POST', '/entries', { typeId: 'place', name: 'Kethra IV' })).body as EntryDetail;

  /** Tarin's app: sends the text like the real client and reads a refusal like it. */
  const deps: TextSaveDeps = {
    send: async (doc, sentBase) => {
      const res = await asTarin('PUT', `/entries/${entry.id}/text`, { text: doc, ...(sentBase === undefined ? {} : { base: sentBase }) });
      if (res.status !== 200) throw new Refused(res.body.error);
      return res.body as EntryDetail;
    },
    remote: () => true,
    revisionOf: (error) => error instanceof Refused && error.body.savedAsRevision
      ? { code: error.body.code as TextConflict['code'], writerName: error.body.writerName ?? '' } : null,
    onEntryChanged: () => undefined,
  };
  const revisionsBy = (accountId: string) => (s.worlds.db(world.id)
    .prepare('SELECT count(*) AS n FROM entry_revision WHERE author = ? AND doc NOT LIKE ?').get(accountId, '%"Online."%') as { n: number }).n;
  return { s, live, world, entry, deps, asTarin, asMara, tarin, revisionsBy, advance: (ms: number) => { now += ms; } };
}

describe('text after "changed while offline" (#65)', () => {
  it('stops using the outdated state and saves normally after the page loaded the Entry anew', async () => {
    const p = await setup();
    const conflicts: TextConflict[] = [];
    const stopListening = onTextConflict((c) => conflicts.push(c));
    const first = textSaveFor(p.world.id, p.entry, p.deps);
    let staleCalls = 0;
    first.onStale = () => { staleCalls++; };
    attachTextSave(p.world.id, p.entry.id, first);
    first.saver.open();
    first.saver.changed(text('Online.'));
    await first.saver.flush();

    // Tarin is offline for more than 2 minutes; Mara rewrites the text meanwhile.
    p.advance(LOCK_TIMEOUT_MS + 1000);
    p.live.sweep();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await p.asMara('PUT', `/entries/${p.entry.id}/text`, { text: text('Mara rewrote it.') })).status).toBe(200);
    await p.asMara('DELETE', `/entries/${p.entry.id}/lock`);

    // Back online: the offline text becomes a Revision, the session is outdated for good.
    first.saver.changed(text('Offline.'));
    await first.saver.flush();
    expect(conflicts.map((c) => [c.code, c.writerName])).toEqual([['entry_changed_offline', 'Mara']]);
    expect(first.stale).toBe(true);
    expect(staleCalls).toBe(1);
    // Tarin kept typing and took the Edit Lock with the next key press.
    expect((await p.asTarin('PUT', `/entries/${p.entry.id}/lock`)).status).toBe(204);
    first.saver.changed(text('Offline. Kept typing.'));
    expect(hasUnsavedEntryText(p.world.id, p.entry.id)).toBe(false);
    // The old editor closes: what it still had becomes a Revision too, nothing is lost.
    await first.saver.close();
    detachTextSave(p.world.id, p.entry.id, first);
    expect(p.revisionsBy(p.tarin.id)).toBe(2);
    expect(staleCalls).toBe(1);

    // The page loaded the Entry anew: a fresh session saves into the Entry again.
    const fresh = (await p.asTarin('GET', `/entries/${p.entry.id}`)).body as EntryDetail;
    const second = textSaveFor(p.world.id, fresh, p.deps);
    expect(second).not.toBe(first);
    attachTextSave(p.world.id, p.entry.id, second);
    second.saver.open();
    second.saver.changed(text('Mara rewrote it. Tarin adds a line.'));
    await second.saver.flush();
    expect((await p.asTarin('GET', `/entries/${p.entry.id}`)).body.text).toEqual(text('Mara rewrote it. Tarin adds a line.'));
    expect(conflicts).toHaveLength(2);
    await second.saver.close();
    detachTextSave(p.world.id, p.entry.id, second);
    stopListening();
  });

  it('keeps the session after a refusal for a foreign Edit Lock', async () => {
    const p = await setup();
    const save = textSaveFor(p.world.id, p.entry, p.deps);
    attachTextSave(p.world.id, p.entry.id, save);
    save.saver.open();
    expect((await p.asMara('PUT', `/entries/${p.entry.id}/lock`)).status).toBe(204);
    save.saver.changed(text('While Mara writes.'));
    await save.saver.flush();
    expect(save.stale).toBe(false);
    expect(textSaveFor(p.world.id, p.entry, p.deps)).toBe(save);
    await save.saver.close();
    detachTextSave(p.world.id, p.entry.id, save);
  });

  /** Tarin has the Entry open without typing, loses the connection, and Mara changes it meanwhile. */
  async function changedWhileAway(change: (p: Awaited<ReturnType<typeof setup>>) => Promise<{ status: number }>) {
    const p = await setup();
    const conflicts: TextConflict[] = [];
    const stopListening = onTextConflict((c) => conflicts.push(c));
    const open = textSaveFor(p.world.id, p.entry, p.deps);
    attachTextSave(p.world.id, p.entry.id, open);
    open.saver.open();
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect((await change(p)).status).toBe(200);
    await p.asMara('DELETE', `/entries/${p.entry.id}/lock`);
    const shown = (await p.asTarin('GET', `/entries/${p.entry.id}`)).body as EntryDetail;
    const storedText = async () => (await p.asTarin('GET', `/entries/${p.entry.id}`)).body.text;
    return { p, open, shown, conflicts, storedText, done: stopListening };
  }

  it('writes on after a reconnect that brought another text', async () => {
    const { p, open, shown, conflicts, storedText, done } = await changedWhileAway(
      ({ asMara, entry }) => asMara('PUT', `/entries/${entry.id}/text`, { text: text('Mara was here.') }));
    // React renders the new editor before the old one goes away.
    const next = textSaveFor(p.world.id, shown, p.deps);
    expect(next).not.toBe(open);
    await open.saver.close();
    detachTextSave(p.world.id, p.entry.id, open);
    attachTextSave(p.world.id, p.entry.id, next);
    next.saver.open();
    next.saver.changed(text('Mara was here. Tarin too.'));
    await next.saver.flush();
    expect(conflicts).toEqual([]);
    expect(await storedText()).toEqual(text('Mara was here. Tarin too.'));
    await next.saver.close();
    detachTextSave(p.world.id, p.entry.id, next);
    done();
  });

  it('writes on in the same editor after a reconnect that only brought another name', async () => {
    const { p, open, shown, conflicts, storedText, done } = await changedWhileAway(
      ({ asMara, entry }) => asMara('PATCH', `/entries/${entry.id}`, { name: 'Kethra V' }));
    seenWithSameText(p.world.id, shown);
    open.saver.changed(text('Tarin writes on.'));
    await open.saver.flush();
    expect(conflicts).toEqual([]);
    expect(await storedText()).toEqual(text('Tarin writes on.'));
    await open.saver.close();
    detachTextSave(p.world.id, p.entry.id, open);
    done();
  });

  it('still rescues what was typed before the other text was shown', async () => {
    const { p, open, shown, conflicts, storedText, done } = await changedWhileAway(
      ({ asMara, entry }) => asMara('PUT', `/entries/${entry.id}/text`, { text: text('Mara was here.') }));
    open.saver.changed(text('Typed without knowing.'));
    expect(textSaveFor(p.world.id, shown, p.deps)).toBe(open);
    await open.saver.close();
    detachTextSave(p.world.id, p.entry.id, open);
    expect(conflicts.map((c) => c.code)).toEqual(['entry_changed_offline']);
    expect(await storedText()).toEqual(text('Mara was here.'));
    done();
  });
});
