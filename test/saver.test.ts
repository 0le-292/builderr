import { describe, expect, it } from 'vitest';
import { hasClosedSaveFailure, saveAllEditors, Saver } from '../src/renderer/src/editor/saver';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A saver whose server takes `ms` to answer, and fails while `failing` is set. */
function saverWith(ms: number) {
  const sent: string[] = [];
  const state = { failing: false, failed: false };
  const saver: Saver<string, string> = new Saver(
    async (doc) => {
      await wait(ms);
      if (state.failing) throw new Error('world_not_open');
      sent.push(doc);
      return doc;
    },
    () => undefined,
    (failed) => (state.failed = failed),
  );
  return { saver, sent, state };
}

describe('saving all editors before closing or switching worlds', () => {
  it('waits for text that is still waiting to be sent and for saves still running', async () => {
    const typed = saverWith(30);
    const running = saverWith(60);
    typed.saver.open();
    running.saver.open();
    running.saver.changed('older');
    void running.saver.flush();
    running.saver.changed('newest');
    typed.saver.changed('last words');

    expect(await saveAllEditors()).toBe(true);
    expect(typed.sent).toEqual(['last words']);
    expect(running.sent).toEqual(['older', 'newest']);
    typed.saver.close();
    running.saver.close();
  });

  it('reports a failed save and keeps the text for trying again', async () => {
    const editor = saverWith(10);
    editor.saver.open();
    editor.state.failing = true;
    editor.saver.changed('last words');

    expect(await saveAllEditors()).toBe(false);
    expect(editor.state.failed).toBe(true);

    editor.state.failing = false;
    expect(await saveAllEditors()).toBe(true);
    expect(editor.sent).toEqual(['last words']);
    editor.saver.close();
  });

  it('also waits for text typed while waiting, instead of reporting a failure', async () => {
    const editor = saverWith(20);
    editor.saver.open();
    editor.saver.changed('first');
    const all = saveAllEditors();
    await wait(5);
    editor.saver.changed('typed meanwhile');
    expect(await all).toBe(true);
    expect(editor.sent).toEqual(['first', 'typed meanwhile']);
    editor.saver.close();
  });

  it('waits for a closed editor whose final save is still running', async () => {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    const sent: string[] = [];
    const saver = new Saver<string, string>(
      async (doc) => { await promise; sent.push(doc); return doc; },
      () => undefined,
      () => undefined,
    );
    saver.open();
    saver.changed('last words');
    const closing = saver.close();
    const saving = saveAllEditors();

    const pending = Symbol('pending');
    expect(await Promise.race([saving, wait(0).then(() => pending)])).toBe(pending);
    expect(sent).toEqual([]);

    resolve();
    expect(await saving).toBe(true);
    await closing;
    expect(sent).toEqual(['last words']);
    expect(saver.unsaved).toBe(false);
  });

  it('keeps a failed save after close and retries it on the next save-all', async () => {
    const editor = saverWith(10);
    editor.saver.open();
    editor.state.failing = true;
    editor.saver.changed('last words');
    const closing = editor.saver.close();

    expect(await saveAllEditors()).toBe(false);
    await closing;
    expect(hasClosedSaveFailure()).toBe(true);
    expect(editor.sent).toEqual([]);
    expect(editor.saver.draft).toBe('last words');

    editor.state.failing = false;
    expect(await saveAllEditors()).toBe(true);
    expect(editor.sent).toEqual(['last words']);
    expect(hasClosedSaveFailure()).toBe(false);
    expect(await saveAllEditors()).toBe(true);
    expect(editor.sent).toEqual(['last words']);
  });
});

it('ignores a late failure after handing the draft to the access notice', async () => {
  const { saver, state } = saverWith(1);
  state.failing = true;
  saver.open();
  saver.changed('last words');
  const closing = saver.close();
  expect(saver.takeDraft()).toBe('last words');
  await closing;
  expect(saver.failed).toBe(false);
  expect(await saveAllEditors()).toBe(true);
});

it('hands the newest text to the access notice without sending it on close or retry', async () => {
  const { saver, sent } = saverWith(1);
  saver.open();
  saver.changed('already sent');
  const running = saver.flush();
  saver.changed('still typing');
  expect(saver.takeDraft()).toBe('still typing');
  await running;
  await saver.close();
  expect(await saveAllEditors()).toBe(true);
  expect(sent).toEqual(['already sent']);
});
