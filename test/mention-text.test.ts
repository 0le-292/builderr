// M11.3 Mention Text: a Mention may show a word of its own instead of the Entry's name.
import { describe, expect, it } from 'vitest';
import { renderWorld } from '../src/server/mirror-markdown';
import { checkTextDoc, ownMentionText, type TextDoc, type TextNode } from '../src/shared/text';
import { worldServer } from './helpers';

const p = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const txt = (text: string): TextNode => ({ type: 'text', text });
const at = (id: string, label: unknown = null): TextNode => ({ type: 'mention', attrs: { id, label, mentionSuggestionChar: '@' } });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

/** "The Baron was silent. Kael Varos left." in the Entry "Chapter 1": one Mention with its own text, one without. */
async function chapter() {
  const s = await worldServer('Mara');
  const kael = await s.create('Kael Varos');
  const note = await s.create('Chapter 1', 'note');
  const path = (id: string) => `${s.base}/entries/${id}`;
  const text = doc(p(txt('The '), at(kael.id, 'Baron'), txt(' was silent. '), at(kael.id), txt(' left.')));
  expect((await s.call('PUT', `${path(note.id)}/text`, { text })).status).toBe(200);
  const plain = () => (s.worlds.db(s.world.id).prepare('SELECT plain FROM entry_text WHERE entry_id = ?').get(note.id) as { plain: string }).plain;
  const mirrored = () => {
    const { files } = renderWorld(s.worlds.db(s.world.id), s.worlds.info(s.world.id), 'now');
    return [...files].find(([file]) => file.includes('chapter-1--'))![1];
  };
  const askAi = async () => JSON.parse((await s.call('GET', `${s.base}/ai-access?tool=get_entry&id=${note.id}`)).body.text).text as string;
  const labels = async () => ((await s.call('GET', path(note.id))).body.text as TextDoc).content![0]!.content!
    .filter((n) => n.type === 'mention').map((n) => n.attrs!.label);
  return { ...s, kael, note, path, text, plain, mirrored, askAi, labels };
}

describe('Mention Text', () => {
  it('is one line of 1 to 200 characters, or nothing', () => {
    const check = (label: unknown) => checkTextDoc(doc(p(at('kael', label)))) !== null;
    expect([null, undefined, 'B', 'Baron', 'x'.repeat(200)].map(check)).toEqual([true, true, true, true, true]);
    expect(['', '  ', 'x'.repeat(201), 'Two\nlines', 'Two\u2028lines', 5, ['Baron']].map(check)).toEqual(Array(7).fill(false));
  });

  it('has no spaces around it, and is none when it equals the name', () => {
    const own = (text: string | null) => ownMentionText(text, 'Kael Varos');
    expect([' Baron ', 'Baron', 'Kael Varos', 'Kael Varos ', ' ', null].map(own)).toEqual(['Baron', 'Baron', null, null, null, null]);
    expect(ownMentionText('Baron', null)).toBe('Baron');
  });

  it('is refused by the server without changing the stored text', async () => {
    const s = await chapter();
    const res = await s.call('PUT', `${s.path(s.note.id)}/text`, { text: doc(p(at(s.kael.id, 'Two\nlines'))) });
    expect(res).toMatchObject({ status: 400, body: { error: { code: 'invalid_input' } } });
    expect((await s.call('GET', s.path(s.note.id))).body.text).toEqual(s.text);
  });

  it('counts wherever the text is read: search, World Mirror and AI Access', async () => {
    const s = await chapter();
    expect(s.plain()).toBe('The Baron was silent. Kael Varos left.');
    const hits = (await s.call('GET', `${s.base}/search?q=Baron`)).body.hits;
    expect(hits).toMatchObject([{ entry: { name: 'Chapter 1' }, excerpt: 'The Baron was silent. Kael Varos left.' }]);
    expect(s.mirrored()).toMatch(/The \[Baron\]\(\.\.\/characters\/kael-varos--\w+\.md\) was silent\. \[Kael Varos\]\(\.\.\/characters\/kael-varos--\w+\.md\) left\./);
    expect(await s.askAi()).toBe('The Baron was silent. Kael Varos left.');
    // "Mentioned in" hangs on the id, not on the shown word.
    expect((await s.call('GET', `${s.path(s.kael.id)}/connections`)).body.mentionedIn).toMatchObject([{ id: s.note.id }]);
  });

  it('stays when the Entry is renamed; a Mention without one follows', async () => {
    const s = await chapter();
    await s.call('PATCH', s.path(s.kael.id), { name: 'Kael Corrin' });
    expect(s.plain()).toBe('The Baron was silent. Kael Corrin left.');
  });

  it('that equals the current name is stored as none, so later renames still reach it', async () => {
    const s = await chapter();
    const text = doc(p(at(s.kael.id, 'Kael Varos')));
    const saved = await s.call('PUT', `${s.path(s.note.id)}/text`, { text });
    expect(await s.labels()).toEqual([null]);
    // The editor still has the word and sends it again: nothing changed.
    expect((await s.call('PUT', `${s.path(s.note.id)}/text`, { text })).body.updatedAt).toBe(saved.body.updatedAt);
    await s.call('PATCH', s.path(s.kael.id), { name: 'Kael Corrin' });
    expect(s.plain()).toBe('Kael Corrin');
  });

  it('stays while the Entry is in the Trash and after Delete Forever; without one the last name shows', async () => {
    const s = await chapter();
    await s.call('POST', `${s.path(s.kael.id)}/trash`);
    expect(s.mirrored()).toContain('The Baron was silent. Kael Varos left.');
    // AI Access never names an Entry in the Trash, but the written word is part of the text.
    expect(await s.askAi()).toBe('The Baron was silent. left.');
    await s.call('DELETE', `${s.base}/trash/${s.kael.id}`);
    expect(s.plain()).toBe('The Baron was silent. Kael Varos left.');
    expect(s.mirrored()).toContain('The Baron was silent. Kael Varos left.');
    expect(await s.askAi()).toBe('The Baron was silent. Kael Varos left.');
  });
});
