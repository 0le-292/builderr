import { describe, expect, it } from 'vitest';
import { LIMITS } from '../src/shared/api';
import { findEntries, matchRange, matchRanges } from '../src/shared/find-entries';
import { INLINE_IMAGE_NODE, checkTextDoc, mentionIds, plainText, type TextDoc, type TextNode } from '../src/shared/text';
import { REVISION_SESSION_MS } from '../src/shared/changes';
import { worldServer } from './helpers';

const p = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const txt = (text: string): TextNode => ({ type: 'text', text });
const at = (id: string): TextNode => ({ type: 'mention', attrs: { id, mentionSuggestionChar: '@' } });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

describe('text helpers', () => {
  it('accepts editor JSON and refuses anything else', () => {
    expect(checkTextDoc(doc(p(txt('Hi'))))).not.toBeNull();
    expect(checkTextDoc({ type: 'paragraph' })).toBeNull();
    expect(checkTextDoc('<p>Hi</p>')).toBeNull();
    expect(checkTextDoc({ type: 'doc', content: [{ type: 'text', text: 5 }] })).toBeNull();
    expect(checkTextDoc({ type: 'doc', content: 'x' })).toBeNull();
  });

  it('finds every mentioned entry once', () => {
    expect(mentionIds(doc(p(at('a'), txt(' and '), at('b')), p(at('a'))))).toEqual(['a', 'b']);
  });

  it('validates Inline Image attributes and includes the caption as its own search line', () => {
    const attrs = { imageId: 'image-id', size: 'medium', caption: 'Cargo quays' };
    const image = { type: INLINE_IMAGE_NODE, attrs };
    const text = doc(p(txt('Before')), image, p(txt('After')));
    expect(checkTextDoc(text)).toEqual(text);
    expect(plainText(text, () => null)).toBe('Before\nCargo quays\nAfter');
    expect(plainText(doc({ ...image, attrs: { ...attrs, caption: '' } }), () => null)).toBe('');
    for (const invalid of [{ imageId: '' }, { size: 'huge' }, { caption: 42 }]) {
      expect(checkTextDoc(doc({ ...image, attrs: { ...attrs, ...invalid } }))).toBeNull();
    }
  });

  it('builds the search text with the current names, one line per block', () => {
    const names: Record<string, string> = { a: 'Kethra IV' };
    const d = doc(
      { type: 'heading', attrs: { level: 2 }, content: [txt('Youth')] },
      p(txt('Grew up on '), at('a'), txt('.')),
      { type: 'bulletList', content: [{ type: 'listItem', content: [p(txt('one'))] }, { type: 'listItem', content: [p(txt('two'))] }] },
      p(txt('Lost: '), at('gone')),
      {
        type: 'table',
        content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [p(txt('Crew'))] }, { type: 'tableCell', content: [p(txt('12'))] }] }],
      },
    );
    expect(plainText(d, (id) => names[id] ?? null)).toBe('Youth\nGrew up on Kethra IV.\none\ntwo\nLost:\nCrew\n12');
  });
});

describe('finding entries by name and alias', () => {
  const list = [
    { id: '1', name: 'Tesh Varo', aliases: [] },
    { id: '2', name: 'Treaty of Varn', aliases: ['Tessaly Accord'] },
    { id: '3', name: "Tessaly's Wake", aliases: [] },
    { id: '4', name: 'Kéthra IV', aliases: ['The Red World'] },
  ];
  const names = (q: string) => findEntries(list, q).map((m) => m.entry.name + (m.alias ? ` (${m.alias})` : ''));

  it('ranks names that start with the query first, then aliases, then words, then anything containing it', () => {
    expect(names('tes')).toEqual(['Tesh Varo', "Tessaly's Wake", 'Treaty of Varn (Tessaly Accord)']);
    expect(names('varn')).toEqual(['Treaty of Varn']);
    expect(names('red')).toEqual(['Kéthra IV (The Red World)']);
  });

  it('ignores case and accents', () => {
    expect(names('KETHRA')).toEqual(['Kéthra IV']);
    expect(matchRange('Kéthra IV', 'keth')).toEqual([0, 4]);
    expect(matchRange('Treaty of Varn', 'varn')).toEqual([10, 14]);
  });

  it('keeps highlight offsets in the original text for accents, combining marks and emoji', () => {
    const text = 'Kéthra • 🚀 Ke\u0301thra, KETHRA';
    const ranges = matchRanges(text, ['kethra', 'eth']);
    expect(ranges.map(([from, to]) => text.slice(from, to))).toEqual(['Kéthra', 'Ke\u0301thra', 'KETHRA']);
    expect(matchRanges('Öl, öl!', ['ol'])).toEqual([[0, 2], [4, 6]]);
    expect(matchRange('Häfen', 'hafenstadt')).toBeNull();
  });

  it('lists everything for an empty query', () => {
    expect(names('')).toHaveLength(4);
  });
});

describe('saving the text of an entry', () => {
  it('stores the text, counts as an edit and shows mentioned entries with their names', async () => {
    const s = await worldServer('Mara');
    const ilya = await s.create('Ilya Corrin');
    const kethra = await s.create('Kethra IV', 'place');
    await s.switchAuthor('Jonas');
    const text = doc(p(txt('Grew up on '), at(kethra.id), txt('.')));
    const res = await s.call('PUT', `${s.base}/entries/${ilya.id}/text`, { text });
    expect(res.status).toBe(200);
    expect(res.body.text).toEqual(text);
    expect(res.body.updatedBy).toBe('Jonas');
    expect(res.body.mentioned).toEqual([{ id: kethra.id, typeId: 'place', name: 'Kethra IV', trashed: false }]);
    expect((await s.call('GET', `${s.base}/entries/${ilya.id}`)).body.text).toEqual(text);
  });

  it('a renamed entry shows its new name in every mention and in the search text', async () => {
    const s = await worldServer();
    const ilya = await s.create('Ilya Corrin');
    const kethra = await s.create('Kethra IV', 'place');
    await s.call('PUT', `${s.base}/entries/${ilya.id}/text`, { text: doc(p(txt('Born on '), at(kethra.id))) });
    await s.call('PATCH', `${s.base}/entries/${kethra.id}`, { name: 'Kethra Prime' });
    const res = await s.call('GET', `${s.base}/entries/${ilya.id}`);
    expect(res.body.mentioned[0].name).toBe('Kethra Prime');
    expect(res.body.text.content[0].content[1].attrs.id).toBe(kethra.id);
    const plain = s.worlds.db(s.world.id).prepare('SELECT plain FROM entry_text WHERE entry_id = ?').get(ilya.id) as { plain: string };
    expect(plain.plain).toBe('Born on Kethra Prime');
  });

  it('a mentioned entry in the trash keeps its name, so the mention still reads', async () => {
    const s = await worldServer();
    const ilya = await s.create('Ilya Corrin');
    const aren = await s.create('Aren Corrin');
    await s.call('PUT', `${s.base}/entries/${ilya.id}/text`, { text: doc(p(at(aren.id))) });
    await s.call('POST', `${s.base}/entries/${aren.id}/trash`);
    const res = await s.call('GET', `${s.base}/entries/${ilya.id}`);
    expect(res.body.mentioned).toEqual([{ id: aren.id, typeId: 'character', name: 'Aren Corrin', trashed: true }]);
  });

  it('saving the same text again does not claim the entry as edited', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya Corrin');
    const text = doc(p(txt('Same')));
    await s.call('PUT', `${s.base}/entries/${e.id}/text`, { text });
    await s.switchAuthor('Jonas');
    const res = await s.call('PUT', `${s.base}/entries/${e.id}/text`, { text });
    expect(res.body.updatedBy).toBe('Mara');
  });

  it('refuses broken JSON, too long texts and entries in the trash', async () => {
    const s = await worldServer();
    const e = await s.create('Ilya Corrin');
    expect((await s.call('PUT', `${s.base}/entries/${e.id}/text`, { text: '<p>hi</p>' })).body.error.code).toBe('invalid_input');
    const huge = doc(p(txt('x'.repeat(LIMITS.textMaxChars))));
    expect((await s.call('PUT', `${s.base}/entries/${e.id}/text`, { text: huge })).body.error.code).toBe('entry_text_too_long');
    await s.call('POST', `${s.base}/entries/${e.id}/trash`);
    expect((await s.call('PUT', `${s.base}/entries/${e.id}/text`, { text: doc(p(txt('x'))) })).status).toBe(404);
  });

  it('the sidebar list carries the aliases, for the suggestion list', async () => {
    const s = await worldServer();
    const e = await s.create('Ilya Corrin');
    await s.call('PATCH', `${s.base}/entries/${e.id}`, { aliases: ['The Ashen Pilot'] });
    const list = (await s.call('GET', `${s.base}/entries`)).body;
    expect(list[0].aliases).toEqual(['The Ashen Pilot']);
  });
});

describe('revisions', () => {
  type S = Awaited<ReturnType<typeof worldServer>>;
  const revisions = (s: S, id: string) =>
    s.worlds
      .db(s.world.id)
      .prepare('SELECT a.name AS author, r.doc FROM entry_revision r JOIN author_list a ON a.id = r.author WHERE r.entry_id = ? ORDER BY r.id')
      .all(id) as unknown as Array<{ author: string; doc: string }>;
  const save = (s: S, id: string, words: string) => s.call('PUT', `${s.base}/entries/${id}/text`, { text: doc(p(txt(words))) });

  it('saves in one writing session update one revision', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya Corrin');
    await save(s, e.id, 'One');
    await save(s, e.id, 'One two');
    await save(s, e.id, 'One two three');
    const revs = revisions(s, e.id);
    expect(revs).toHaveLength(1);
    expect(JSON.parse(revs[0]!.doc).content[0].content[0].text).toBe('One two three');
  });

  it('a new session or another author starts a new revision', async () => {
    const s = await worldServer('Mara');
    const e = await s.create('Ilya Corrin');
    await save(s, e.id, 'Draft');
    // Pretend the last save was longer ago than one session.
    const old = new Date(Date.now() - REVISION_SESSION_MS - 1000).toISOString();
    s.worlds.db(s.world.id).prepare('UPDATE entry_revision SET saved_at = ?').run(old);
    await save(s, e.id, 'Second draft');
    await s.switchAuthor('Jonas');
    await save(s, e.id, 'Jonas was here');
    expect(revisions(s, e.id).map((r) => r.author)).toEqual(['Mara', 'Mara', 'Jonas']);
  });
});

describe('web addresses for links in the text', () => {
  it('reads addresses as people type them', async () => {
    const { normalizeWebAddress } = await import('../src/shared/web-address');
    expect(normalizeWebAddress('https://example.com/a?b=1')).toBe('https://example.com/a?b=1');
    expect(normalizeWebAddress(' example.com/wiki ')).toBe('https://example.com/wiki');
    expect(normalizeWebAddress('mara@example.com')).toBe('mailto:mara@example.com');
    expect(normalizeWebAddress('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('refuses anything that could start a program instead of a web page', async () => {
    const { isWebAddress, normalizeWebAddress } = await import('../src/shared/web-address');
    for (const bad of ['javascript:alert(1)', 'file:///C:/Windows/system32/calc.exe', 'ms-settings:', 'not a url', 'hello', ''])
      expect(normalizeWebAddress(bad)).toBeNull();
    expect(isWebAddress('file:///etc/passwd')).toBe(false);
    expect(isWebAddress('https://example.com')).toBe(true);
  });
});
