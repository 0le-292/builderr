import { describe, expect, it } from 'vitest';
import { saveAllEditors, Saver } from '../src/renderer/src/editor/saver';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A saver whose server takes `ms` to answer, and fails while `failing` is set. */
function saverWith(ms: number) {
  const sent: string[] = [];
  const state = { failing: false, failed: false };
  const saver = new Saver<string, string>(
    async (doc) => {
      await wait(ms);
      if (state.failing) throw new Error('world_not_open');
      sent.push(doc);
      return doc;
    },
    () => undefined,
    (failed) => (state.failed = failed),
    () => undefined,
  );
  return { saver, sent, state };
}

describe('saving all open editors (before switching worlds)', () => {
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

  it('forgets an editor once it is closed', async () => {
    const editor = saverWith(10);
    editor.saver.open();
    editor.state.failing = true;
    editor.saver.changed('gone');
    await editor.saver.close();
    expect(await saveAllEditors()).toBe(true);
  });
});
