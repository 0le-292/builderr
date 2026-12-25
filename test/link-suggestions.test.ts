// M11.3 Link Suggestions: which words of a text name another Entry, checked against the real editor.
import { getSchema } from '@tiptap/core';
import { Node, type Schema } from '@tiptap/pm/model';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CanonStatus, EntryDetail, EntrySummary, EntryTypeInfo } from '../src/shared/api';
import { findLinkSuggestions, linkInText, linkNames, unlinkInText, type LinkSuggestion } from '../src/shared/link-suggestions';
import type { TextDoc, TextNode } from '../src/shared/text';
import { attachTextSave, detachTextSave, textSaveFor } from '../src/renderer/src/editor/text-saves';
import { worldServer } from './helpers';

const types = new Map<string, EntryTypeInfo>([
  ['character', { id: 'character', baseType: 'character', name: null }],
  ['pilot', { id: 'pilot', baseType: 'character', name: 'Pilot' }],
  ['place', { id: 'place', baseType: 'place', name: null }],
  ['item', { id: 'item', baseType: 'item', name: null }],
]);
const entry = (name: string, typeId = 'character', aliases: string[] = [], canonStatus: CanonStatus = 'draft'): EntrySummary =>
  ({ id: name, typeId, name, aliases, canonStatus, updatedAt: '', favorite: false });

const p = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const txt = (text: string, ...marks: string[]): TextNode => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
const link = (text: string): TextNode => ({ type: 'text', text, marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] });
const at = (id: string): TextNode => ({ type: 'mention', attrs: { id, label: null, mentionSuggestionChar: '@', deletedName: null } });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

interface Options { ignored?: string[]; entryId?: string; canonStatusEnabled?: boolean }
const find = (text: TextDoc | string, entries: EntrySummary[], { ignored = [], entryId = '', canonStatusEnabled = true }: Options = {}) =>
  findLinkSuggestions(typeof text === 'string' ? doc(p(txt(text))) : text, linkNames(entries, types, { canonStatusEnabled }), { entryId, ignored });
/** "word → Entry, Entry" for every suggestion. */
const found = (...args: Parameters<typeof find>) => find(...args).map((s) => `${s.text} → ${s.targetIds.join(', ')}`);

const varos = entry('Kael Varos', 'character', ['The Baron']);
const corrin = entry('Kael Corrin', 'pilot');

describe('names that count', () => {
  it('name, Alias and the first name of a Character, also of own types built on it', () => {
    expect(found('Kael Varos met the Baron.', [varos])).toEqual(['Kael Varos → Kael Varos', 'the Baron → Kael Varos']);
    expect(found('Kael was silent.', [varos, corrin])).toEqual(['Kael → Kael Corrin, Kael Varos']);
    expect(found('Kethra is far away.', [entry('Kethra System', 'place')])).toEqual([]);
    expect(found('Varos was silent.', [varos])).toEqual([]);
  });

  it('every place counts, also when the text already mentions the Entry', () => {
    expect(found(doc(p(at('Kael Varos'), txt(' and Kael')), p(txt('Kael again'))), [varos])).toEqual(['Kael → Kael Varos', 'Kael → Kael Varos']);
  });

  it('not the own Entry, and never a shorter name inside the own one', () => {
    expect(found('Kael Varos is a smuggler.', [varos, corrin], { entryId: 'Kael Varos' })).toEqual([]);
    expect(found('Kael is a smuggler.', [varos, corrin], { entryId: 'Kael Varos' })).toEqual(['Kael → Kael Corrin']);
  });

  it('not Discarded Entries while the World uses Canon Status', () => {
    const gone = { ...varos, canonStatus: 'discarded' as const };
    expect(found('Kael Varos', [gone])).toEqual([]);
    expect(found('Kael Varos', [gone], { canonStatusEnabled: false })).toEqual(['Kael Varos → Kael Varos']);
    expect(found('Kael Varos', [{ ...varos, canonStatus: 'idea' }])).toHaveLength(1);
  });

  it('from 2 characters on, first names from 3, and never an article as a first name', () => {
    expect(found('X met Bo and Al.', [entry('X'), entry('Bo'), entry('Al Varo')])).toEqual(['Bo → Bo']);
    expect(found('The ship left. The Courier stayed.', [entry('The Courier')])).toEqual(['The Courier → The Courier']);
  });
});

describe('how a word must be written', () => {
  it('whole words, with the right case, whatever the accents', () => {
    const rose = [entry('Rose')];
    expect(found('A rose for Rose, not Rosewood, Primrose or ROSE.', rose)).toEqual(['Rose → Rose']);
    expect(found('Kéthra, Kethra', [entry('Kethra', 'place')])).toEqual(['Kéthra → Kethra', 'Kethra → Kethra']);
    expect(found('Kethra', [entry('Kéthra', 'place')])).toEqual(['Kethra → Kéthra']);
    // The accent as a character of its own, as macOS writes it.
    expect(found('Ke\u0301thra.', [entry('Kéthra', 'place')])).toEqual(['Ke\u0301thra → Kéthra']);
  });

  it('only names of several words may start with a small letter', () => {
    const courier = [entry('The Courier', 'item'), entry('Courier', 'item')];
    expect(found('the Courier', courier)).toEqual(['the Courier → The Courier']);
    expect(found('the courier', courier)).toEqual([]);
  });

  it('a genitive ending belongs to the word', () => {
    expect(found('Kaels ship, Kael\'s ship, Kael’s ship', [varos])).toEqual(['Kaels', 'Kael\'s', 'Kael’s'].map((word) => `${word} → Kael Varos`));
    expect(found('Kael Varos\' ship, Kael Varos’ ship', [varos])).toEqual(['Kael Varos\' → Kael Varos', 'Kael Varos’ → Kael Varos']);
    expect(found('Kaelst, Kael\'st', [varos])).toEqual([]);
    // A name that already ends like another one's genitive: both can be meant, the exact one first.
    expect(found('Varos', [entry('Varo'), entry('Varos')])).toEqual(['Varos → Varos, Varo']);
  });

  it('an apostrophe can join a longer word: only a genitive or a short verb may follow it', () => {
    expect(found('Don\'t, Don’t, O\'Don, Don\'Thal', [entry('Don Vale')])).toEqual([]);
    expect(found('Don\'ll come. Don’d know.', [entry('Don Vale')])).toEqual(['Don → Don Vale', 'Don → Don Vale']);
    // A closing quote is no genitive: the Mention would no longer be the plain name.
    expect(found('\'Kael Varos\' and ‘Kael Varos’', [varos])).toEqual(['Kael Varos → Kael Varos', 'Kael Varos → Kael Varos']);
  });

  it('the longest name wins', () => {
    const places = [entry('Kethra', 'place'), entry('Kethra System', 'place'), entry('System Core', 'item')];
    expect(found('Kethra System and Kethra', places)).toEqual(['Kethra System → Kethra System', 'Kethra → Kethra']);
    expect(found('Kethra System Core', places)).toEqual(['Kethra System → Kethra System']);
    // What the winner leaves over still counts.
    expect(found('Kethra System Core Station', [...places, entry('System Core Station', 'place')]))
      .toEqual(['Kethra → Kethra', 'System Core Station → System Core Station']);
  });

  it('names with punctuation, and spaces of any width', () => {
    expect(found('Tessaly’s Wake left Port-Vale (old).', [entry('Tessaly\'s Wake', 'item'), entry('Port-Vale (old)', 'place')]))
      .toEqual(['Tessaly’s Wake → Tessaly\'s Wake', 'Port-Vale (old) → Port-Vale (old)']);
    expect(found('Kael\u00a0Varos, Kael  Varos', [varos])).toEqual(['Kael\u00a0Varos → Kael Varos', 'Kael  Varos → Kael Varos']);
    // Only what can be a Mention Text: one line, not too long. Otherwise the linked text could not be saved anymore.
    for (const space of ['\n', '\u2028', ' '.repeat(210)]) expect(found(`Kael${space}Varos`, [varos])).toEqual(['Kael → Kael Varos']);
  });

  it('several Entries come in the order of the Suggestion List', () => {
    const entries = [entry('Kael Varos'), entry('Red One', 'character', ['Kael']), entry('Kael'), entry('Kael Corrin')];
    expect(found('Kael', entries)).toEqual(['Kael → Kael, Red One, Kael Corrin, Kael Varos']);
  });
});

describe('where it looks', () => {
  it('across formatting, but not across paragraphs, line breaks, Mentions, Web Links and captions', () => {
    expect(found(doc(p(txt('Ka'), txt('el', 'bold'), txt(' Varos', 'italic'))), [varos])).toEqual(['Kael Varos → Kael Varos']);
    expect(found(doc(p(txt('The')), p(txt('Baron'))), [entry('The Baron', 'item')])).toEqual([]);
    expect(found(doc(p(txt('The'), { type: 'hardBreak' }, txt('Baron'))), [entry('The Baron', 'item')])).toEqual([]);
    expect(found(doc(p(link('Kael Varos'))), [varos])).toEqual([]);
    expect(found(doc(p(txt('Kael'), link('in the archive'))), [varos])).toEqual([]);
    expect(found(doc(p(txt('Kael '), link('Varos'))), [varos])).toEqual(['Kael → Kael Varos']);
    expect(found(doc({ type: 'inlineImage', attrs: { imageId: 'i', size: 'small', caption: 'Kael Varos' } }), [varos])).toEqual([]);
  });

  it('leaves out ignored names, but not longer names that contain them', () => {
    const entries = [varos, corrin];
    const [kael] = find('Kael', entries);
    expect(found('Kael, Kaels, Kael Varos', entries, { ignored: kael!.names })).toEqual(['Kael Varos → Kael Varos']);
    // An ignored long name must not bring up a shorter one inside it.
    const places = [entry('Kethra', 'place'), entry('Kethra System', 'place')];
    expect(found('Kethra System', places, { ignored: find('Kethra System', places)[0]!.names })).toEqual([]);
    // Spelled differently, it is still the same name.
    const [small] = find('the Báron', [varos]);
    expect(found('The Baron, the Baron’s', [varos], { ignored: small!.names })).toEqual([]);
  });
});

/** Every kind of block and formatting, with a name in most of them. */
const rich = doc(
  { type: 'heading', attrs: { level: 2 }, content: [txt('Kael Varos')] },
  p(),
  p(txt('Grew up on '), at('Kethra'), txt(' with '), txt('Kael', 'bold'), txt('’s', 'bold'), txt(' family.'), { type: 'hardBreak' }, txt('Kael left.')),
  { type: 'horizontalRule' },
  { type: 'inlineImage', attrs: { imageId: 'i', size: 'medium', caption: 'Kael' } },
  { type: 'bulletList', content: [{ type: 'listItem', content: [p(txt('😀 Kael '), txt('Varos', 'italic'))] }] },
  { type: 'blockquote', content: [p(txt('The Baron'))] },
  { type: 'table', content: [{ type: 'tableRow', content: [
    { type: 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [p()] },
    { type: 'tableCell', attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [p(txt('of Kael'))] },
  ] }] },
);

describe('positions and linking, against the real editor', () => {
  let schema: Schema;
  const editorText = (json: TextDoc) => Node.fromJSON(schema, json);
  /** As the editor would save it. */
  const saved = (json: TextDoc) => editorText(json).toJSON() as TextDoc;
  beforeAll(async () => {
    vi.stubGlobal('window', {});
    // Typed for the browser, which this side's types do not know: loaded without them.
    const extensions: string = '../src/renderer/src/editor/extensions';
    const { editorExtensions } = await import(extensions);
    schema = getSchema(editorExtensions({ world: { current: null as never }, entryName: () => '', worldId: '', clipboardSourceId: '' }));
  });

  it('every suggestion covers exactly its word', () => {
    const suggestions = find(rich, [varos]);
    expect(suggestions.map((s) => s.text)).toEqual(['Kael Varos', 'Kael’s', 'Kael', 'Kael Varos', 'The Baron', 'Kael']);
    const inEditor = editorText(rich);
    for (const s of suggestions) expect(inEditor.textBetween(s.from, s.to)).toBe(s.text);
  });

  it('linking puts a Mention with the written word there, unlinking brings the very same text back', () => {
    const before = saved(rich);
    for (const suggestion of find(before, [varos])) {
      const { doc: linked, undo } = linkInText(before, suggestion, 'Kael Varos');
      const inEditor = editorText(linked);
      inEditor.check();
      // Saved again by the editor, the text is the same one.
      expect(inEditor.toJSON()).toEqual(linked);
      const mention = inEditor.nodeAt(suggestion.from)!;
      expect([mention.type.name, mention.attrs.id, mention.attrs.label]).toEqual(['mention', 'Kael Varos', suggestion.text]);
      expect(inEditor.content.size).toBe(editorText(before).content.size - suggestion.text.length + 1);
      expect(unlinkInText(linked, undo)).toEqual(before);
    }
  });

  it('a Mention keeps the formatting its whole word had', () => {
    const [bold, mixed] = find(doc(p(txt('Kael', 'bold'), txt(' and '), txt('Ka', 'bold'), txt('el'))), [varos]) as [LinkSuggestion, LinkSuggestion];
    const text = doc(p(txt('Kael', 'bold'), txt(' and '), txt('Ka', 'bold'), txt('el')));
    expect(linkInText(text, bold, 'Kael Varos').doc.content![0]!.content![0]!.marks).toEqual([{ type: 'bold' }]);
    expect(linkInText(text, mixed, 'Kael Varos').doc.content![0]!.content![2]).not.toHaveProperty('marks');
  });

  it('unlinking refuses when that Mention is not there anymore', () => {
    const text = doc(p(txt('Then Kael left.')));
    const { doc: linked, undo } = linkInText(text, find(text, [varos])[0]!, 'Kael Varos');
    expect(unlinkInText(text, undo)).toBeNull();
    expect(unlinkInText(doc(p(txt('Later. ')), ...linked.content!), undo)).toBeNull();
    expect(unlinkInText(linked, { ...undo, targetId: 'Kael Corrin' })).toBeNull();
    expect(unlinkInText(linked, { ...undo, from: 999 })).toBeNull();
    // Someone gave the Mention another text meanwhile.
    expect(unlinkInText(linked, { ...undo, replaced: [txt('Someone else')] })).toBeNull();
  });
});

describe('speed', () => {
  it('stays below 20 ms per pass with 5,000 Entries and a long text', () => {
    const syllables = ['Ka', 'Ve', 'Thra', 'Mor', 'Li', 'Sen', 'Dar', 'Quo', 'Zy', 'Ruk'];
    const name = (i: number) => syllables[i % 10]! + syllables[Math.floor(i / 10) % 10]!.toLowerCase() + syllables[Math.floor(i / 100) % 10]!.toLowerCase();
    const entries = Array.from({ length: 5000 }, (_, i) => entry(
      i % 5 === 0 ? `The ${name(i)} ${name(i * 7)}` : `${name(i)} ${name(i * 3 + 1)} ${i}`, i % 2 ? 'character' : 'place', [`${name(i * 13)} of ${name(i)}`]));
    const names = linkNames(entries, types, { canonStatusEnabled: true });
    // About 20,000 words (some 50 pages) in 200 paragraphs, umlauts and names included.
    const words = 'the cargo of The Königin was lost before anyone in the harbour could für years explain what had happened to'.split(' ');
    const paragraph = (n: number) => p(txt(Array.from({ length: 100 }, (_, i) => (i % 9 === 0 ? name(n * 31 + i) : words[(n + i) % words.length]!)).join(' ')));
    const text = doc(...Array.from({ length: 200 }, (_, n) => paragraph(n)));
    let best = Infinity;
    let count = 0;
    // The best of several passes: other work on the machine must not fail the test.
    for (let i = 0; i < 15; i++) {
      const start = performance.now();
      count = findLinkSuggestions(text, names, { entryId: '', ignored: [] }).length;
      best = Math.min(best, performance.now() - start);
    }
    expect(count).toBeGreaterThan(500);
    expect(best).toBeLessThan(20);
  });
});

/** Kael Varos, Kael Corrin and two notes: one says "Kael", one "the Baron" next to a Mention. */
async function world() {
  const s = await worldServer('Mara');
  const path = (id: string) => `${s.base}/entries/${id}`;
  const write = async (id: string, ...blocks: TextNode[]) => expect((await s.call('PUT', `${path(id)}/text`, { text: doc(...blocks) })).status).toBe(200);
  const kael = await s.create('Kael Varos');
  await s.call('PATCH', path(kael.id), { aliases: ['The Baron', 'Io'] });
  const other = await s.create('Kael Corrin');
  const chapter = await s.create('Chapter 1', 'note');
  const letter = await s.create('Letter', 'note');
  await write(chapter.id, p(txt('Snow. Then Kaels ship landed, and Kael left it.')));
  await write(letter.id, p(at(kael.id), txt(' was called the '), txt('Baron', 'bold'), txt(' by all.')));
  const notLinked = async (id: string) => (await s.call('GET', `${path(id)}/not-linked`)).body;
  const get = async (id: string) => (await s.call('GET', path(id))).body as EntryDetail;
  const linkIn = (id: string, targetId: string, text: string) => s.call('POST', `${path(id)}/link`, { targetId, text });
  const ignore = (id: string, names: unknown, ignored: unknown = true) => s.call('PUT', `${path(id)}/ignored-link-suggestions`, { names, ignored });
  /** Everything the World file keeps about texts and changes. */
  const stored = () => ['SELECT * FROM entry_text', 'SELECT * FROM entry_revision', 'SELECT * FROM change_log', 'SELECT id, updated_at, updated_by FROM entry']
    .map((sql) => s.worlds.db(s.world.id).prepare(sql).all());
  return { ...s, path, write, kael, other, chapter, letter, notLinked, get, linkIn, ignore, stored };
}

describe('"Not linked": texts that name an Entry', () => {
  it('lists each text once, with the piece around the first place', async () => {
    const s = await world();
    expect(await s.notLinked(s.kael.id)).toEqual([
      { entry: { id: s.chapter.id, name: 'Chapter 1', canonStatus: 'draft' }, text: 'Kaels', names: ['Kael'], before: 'Snow. Then ', after: ' ship landed, and Kael left it.' },
      { entry: { id: s.letter.id, name: 'Letter', canonStatus: 'draft' }, text: 'the Baron', names: ['The Baron'], before: 'Kael Varos was called ', after: ' by all.' },
    ]);
    expect((await s.notLinked(s.other.id)).map((row: { entry: { name: string } }) => row.entry.name)).toEqual(['Chapter 1']);
    expect(await s.notLinked(s.chapter.id)).toEqual([]);
    expect((await s.call('GET', `${s.path('nobody')}/not-linked`)).status).toBe(404);
  });

  it('checks longer competing names after preselection and skips a trashed target', async () => {
    const s = await world();
    const port = await s.create('Port', 'place');
    const harbor = await s.create('Port Vale', 'place');
    await s.write(s.letter.id, p(txt('From Port Vale.')));
    expect(await s.notLinked(port.id)).toEqual([]);
    expect(await s.notLinked(harbor.id)).toMatchObject([{ text: 'Port Vale' }]);
    await s.call('POST', s.path(harbor.id) + '/trash');
    expect(await s.notLinked(harbor.id)).toEqual([]);
    expect(await s.notLinked(port.id)).toMatchObject([{ text: 'Port' }]);
  });

  it('cuts long paragraphs at words', async () => {
    const s = await world();
    await s.write(s.letter.id, p(txt(`${'before '.repeat(60)}Kael Varos ${'after '.repeat(60)}`)));
    const row = (await s.notLinked(s.kael.id)).find((r: { entry: { id: string } }) => r.entry.id === s.letter.id);
    expect(row.before).toMatch(/^…(before )+$/);
    expect(row.after).toMatch(/^( after)+…$/);
    expect(row.before.length + row.after.length).toBeLessThan(200);
  });

  it('also finds names too short for the search index', async () => {
    const s = await world();
    await s.write(s.letter.id, p(txt('Io was silent.')));
    expect(await s.notLinked(s.kael.id)).toMatchObject([{ text: 'Kaels' }, { text: 'Io', before: '', after: ' was silent.' }]);
  });

  it('finds names in every script, as the editor does', async () => {
    const s = await world();
    for (const name of ['Андрей', '카엘라', 'Αθήνα', 'Nguyễn', 'Łódź', 'Zoë', 'Ǿrsted', 'Ǽgir', 'Ærø', 'Ǯon']) {
      const target = await s.create(name, 'place');
      await s.write(s.letter.id, p(txt(`Back to ${name}.`)));
      expect(await s.notLinked(target.id), name).toMatchObject([{ text: name }]);
    }
  });

  it('leaves out texts in the Trash and of Discarded Entries, and has nothing for a Discarded Entry itself', async () => {
    const s = await world();
    const discard = (id: string) => s.call('PUT', `${s.path(id)}/canon-status`, { canonStatus: 'discarded' });
    await s.call('POST', `${s.path(s.letter.id)}/trash`);
    await discard(s.chapter.id);
    expect(await s.notLinked(s.kael.id)).toEqual([]);
    await s.call('PATCH', s.base, { canonStatusEnabled: false });
    expect(await s.notLinked(s.kael.id)).toHaveLength(1);
    await s.call('PATCH', s.base, { canonStatusEnabled: true });
    await s.call('PUT', `${s.path(s.chapter.id)}/canon-status`, { canonStatus: 'draft' });
    await discard(s.kael.id);
    expect(await s.notLinked(s.kael.id)).toEqual([]);
  });
});

describe('without a click', () => {
  it('opening, marking and closing an Entry changes neither its text nor its Revisions nor the Change Log', async () => {
    const s = await world();
    const before = s.stored();
    const opened = await s.get(s.chapter.id);
    const text = JSON.stringify(opened.text);
    let sent = 0;
    const save = textSaveFor(s.world.id, opened, {
      send: async (words) => { sent++; return (await s.call('PUT', `${s.path(opened.id)}/text`, { text: words })).body as EntryDetail; },
      remote: () => false, revisionOf: () => null, onEntryChanged: () => undefined,
    });
    attachTextSave(s.world.id, opened.id, save);
    save.saver.open();
    const entries = (await s.call('GET', `${s.base}/entries`)).body as EntrySummary[];
    const marked = findLinkSuggestions(opened.text!, linkNames(entries, types, { canonStatusEnabled: true }), { entryId: opened.id, ignored: [] });
    expect(marked.map((m) => m.text)).toEqual(['Kaels', 'Kael']);
    await s.notLinked(s.kael.id);
    await s.call('GET', `${s.path(opened.id)}/changes`);
    await save.saver.close();
    detachTextSave(s.world.id, opened.id, save);
    expect(sent).toBe(0);
    expect(JSON.stringify(opened.text)).toBe(text);
    expect(s.stored()).toEqual(before);
  });
});

describe('linking a place in another text', () => {
  it('links the first place, counts as saving that text, and Undo takes exactly that Mention out again', async () => {
    const s = await world();
    const before = await s.get(s.chapter.id);
    await s.switchAuthor('Jonas');
    const linked = await s.linkIn(s.chapter.id, s.kael.id, 'Kaels');
    expect(linked.status).toBe(200);
    expect(linked.body.entry).toMatchObject({ id: s.chapter.id, updatedBy: 'Jonas', mentioned: [{ id: s.kael.id }] });
    expect(linked.body.entry.text.content[0].content).toMatchObject([
      { type: 'text', text: 'Snow. Then ' }, { type: 'mention', attrs: { id: s.kael.id, label: 'Kaels' } }, { type: 'text', text: ' ship landed, and Kael left it.' },
    ]);
    const changes = (await s.call('GET', `${s.path(s.chapter.id)}/changes`)).body.rows;
    expect(changes[0]).toMatchObject({ kind: 'text', authorName: 'Jonas', revision: { applied: true, current: true } });
    expect((await s.call('GET', `${s.path(s.kael.id)}/connections`)).body.mentionedIn.map((e: { name: string }) => e.name)).toEqual(['Chapter 1', 'Letter']);

    const undone = await s.call('POST', `${s.path(s.chapter.id)}/unlink`, linked.body.undo);
    expect(undone.status).toBe(200);
    expect(undone.body.text).toEqual(before.text);
  });

  it('refuses a place that is gone, a wrong target and an Undo whose Mention moved', async () => {
    const s = await world();
    const gone = { status: 409, body: { error: { code: 'link_suggestion_gone' } } };
    expect(await s.linkIn(s.chapter.id, s.kael.id, 'Kael Varos')).toMatchObject(gone);
    expect(await s.linkIn(s.letter.id, s.other.id, 'the Baron')).toMatchObject(gone);
    expect((await s.linkIn(s.chapter.id, s.kael.id, '')).status).toBe(400);
    expect((await s.linkIn('nobody', s.kael.id, 'Kael')).status).toBe(404);
    const { undo } = (await s.linkIn(s.chapter.id, s.kael.id, 'Kaels')).body;
    await s.write(s.chapter.id, p(txt('Rewritten.')));
    const before = s.stored();
    expect(await s.call('POST', `${s.path(s.chapter.id)}/unlink`, undo)).toMatchObject(gone);
    for (const broken of [{}, { ...undo, from: -1 }, { ...undo, replaced: [] }, { ...undo, replaced: [at(s.kael.id)] }, { ...undo, replaced: 'Kaels' }]) {
      expect((await s.call('POST', `${s.path(s.chapter.id)}/unlink`, broken)).status).toBe(400);
    }
    expect(s.stored()).toEqual(before);
  });
});

describe('"Don\'t suggest in this entry"', () => {
  it('ignores the name in both directions for every Author, is no change of the Entry, and can be undone and reset', async () => {
    const s = await world();
    const before = s.stored();
    expect((await s.ignore(s.chapter.id, ['Kael'])).body.ignoredLinkSuggestions).toEqual(['Kael']);
    await s.switchAuthor('Jonas');
    expect((await s.get(s.chapter.id)).ignoredLinkSuggestions).toEqual(['Kael']);
    expect((await s.notLinked(s.kael.id)).map((row: { entry: { name: string } }) => row.entry.name)).toEqual(['Letter']);
    expect(await s.linkIn(s.chapter.id, s.kael.id, 'Kael')).toMatchObject({ status: 409 });
    // Undo.
    expect((await s.ignore(s.chapter.id, ['Kael'], false)).body.ignoredLinkSuggestions).toEqual([]);
    expect(await s.notLinked(s.kael.id)).toHaveLength(2);
    // Again and again is no problem, and the spelling does not matter.
    await s.ignore(s.chapter.id, ['Kaël', ' The  Baron ']);
    expect((await s.ignore(s.chapter.id, ['Kael'])).body.ignoredLinkSuggestions).toEqual(['Kael', 'The Baron']);
    expect((await s.call('DELETE', `${s.path(s.chapter.id)}/ignored-link-suggestions`)).body.ignoredLinkSuggestions).toEqual([]);
    expect(s.stored()).toEqual(before);
    for (const names of [[], [''], 'Kael', [5], ['x'.repeat(500)]]) expect((await s.ignore(s.chapter.id, names)).status).toBe(400);
    expect((await s.ignore(s.chapter.id, ['Kael'], 'yes')).status).toBe(400);
    expect((await s.ignore('nobody', ['Kael'])).status).toBe(404);
  });

  it('goes with the Entry', async () => {
    const s = await world();
    await s.ignore(s.chapter.id, ['Kael']);
    await s.call('POST', `${s.path(s.chapter.id)}/trash`);
    await s.call('DELETE', `${s.base}/trash/${s.chapter.id}`);
    expect(s.worlds.db(s.world.id).prepare('SELECT * FROM ignored_link_suggestion').all()).toEqual([]);
  });
});
