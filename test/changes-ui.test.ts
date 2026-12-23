import { describe, expect, it } from 'vitest';
import type { EntryChange } from '../src/shared/changes';
import type { TextDoc, TextNode } from '../src/shared/text';
import { wordDiff } from '../src/renderer/src/changes/word-diff';
import { writingSessions } from '../src/renderer/src/changes/sessions';

const text = (text: string): TextNode => ({ type: 'text', text });
const mention = (id: string, label?: string): TextNode => ({ type: 'mention', attrs: { id, label } });
const paragraph = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

describe('Changes word comparison', () => {
  it('marks a whole Mention when its target or its own text changes', () => {
    const sentence = (who: TextNode) => doc(paragraph(text('At dawn '), who, text(' left.')));
    const original = mention('kael', 'The Courier');
    for (const next of [mention('ilya', 'The Courier'), mention('kael', 'The Pilot')]) {
      const result = wordDiff(sentence(original), sentence(next));
      expect(result.paragraphs[0]).toMatchObject([
        { text: 'At dawn ', difference: 'same' },
        { mention: original, difference: 'removed' },
        { mention: next, difference: 'added' },
        { text: ' left.', difference: 'same' },
      ]);
    }
    expect(wordDiff(sentence(original), sentence(original)).changed).toBe(false);
  });

  it('keeps paragraphs and compares the selected words against the baseline', () => {
    const before = doc(paragraph(text('First flight.')), paragraph(text('No passengers.')));
    const after = doc(paragraph(text('Last flight.')), paragraph(text('No passengers.')), paragraph(text('At dawn.')));
    expect(wordDiff(before, after).paragraphs).toMatchObject([
      [{ text: 'First', difference: 'removed' }, { text: 'Last', difference: 'added' }, { text: ' flight.', difference: 'same' }],
      [{ text: 'No passengers.', difference: 'same' }],
      [{ text: 'At dawn.', difference: 'added' }],
    ]);
  });

  it('recognises formatting in the middle of a word and image-only changes', () => {
    const before = doc(paragraph(text('Port Vale')));
    const marked = doc(paragraph(text('Po'), { ...text('rt'), marks: [{ type: 'bold' }] }, text(' Vale')));
    const image = doc(...before.content!, { type: 'inlineImage', attrs: { imageId: 'port' } });
    expect(wordDiff(before, marked).changed).toBe(false);
    expect(wordDiff(before, image).changed).toBe(false);
  });

  it('keeps replaced phrases together and distinguishes a hard break from a paragraph', () => {
    const before = doc(paragraph(text('One old boat'), { type: 'hardBreak' }, text('arrived.')));
    const after = doc(paragraph(text('Two new ships'), { type: 'hardBreak' }, text('arrived.')));
    expect(wordDiff(before, after).paragraphs).toMatchObject([[
      { text: 'One old boat', difference: 'removed' },
      { text: 'Two new ships', difference: 'added' },
      { text: '\narrived.', difference: 'same' },
    ]]);
  });

  it('leaves unchanged text unmarked after a long Writing Session', () => {
    const written = (count: number, word: string) => Array.from({ length: count }, (_, i) => word + i).join(' ');
    const old = written(2000, 'old');
    const { paragraphs } = wordDiff(doc(paragraph(text('Tpyo ' + old + ' end.'))),
      doc(paragraph(text('Typo ' + old + ' end.')), paragraph(text(written(3000, 'new')))));
    expect(paragraphs).toMatchObject([
      [{ text: 'Tpyo', difference: 'removed' }, { text: 'Typo', difference: 'added' }, { text: ` ${old} end.`, difference: 'same' }],
      [{ text: written(3000, 'new'), difference: 'added' }],
    ]);
  });

  it('reports spacing and paragraph breaks like formatting, and shows joined paragraphs as one', () => {
    const words = (...lines: string[]) => doc(...lines.map((line) => paragraph(...(line ? [text(line)] : []))));
    const result = (before: TextDoc, after: TextDoc) => {
      const { paragraphs, changed } = wordDiff(before, after);
      return { changed, lines: paragraphs.map((line) => line.map((run) => run.text).join('')) };
    };
    expect(result(words('At dawn.', 'She left.'), words('At dawn.', '', 'She left.'))).toEqual({ changed: false, lines: ['At dawn.', '', 'She left.'] });
    expect(result(words('At dawn.', 'She left.'), words('At dawn. She left.'))).toEqual({ changed: false, lines: ['At dawn. She left.'] });
    // A removed paragraph keeps its place.
    expect(result(words('One.', 'Two.', 'Three.'), words('One.', 'Three.'))).toEqual({ changed: true, lines: ['One.', 'Two.', 'Three.'] });
  });

  it('retains the words on both sides of a long rewrite', () => {
    const page = (word: string) => doc(paragraph(text('Start ' + word.repeat(2000) + 'end')));
    const { paragraphs } = wordDiff(page('old '), page('new '));
    expect(paragraphs[0]!.map(run => run.difference)).toEqual(['same', 'removed', 'added', 'same']);
  });
});

it('groups only consecutive changes by the same author within a Writing Session', () => {
  const change = (authorId: string, minute: number): EntryChange => ({
    authorId, authorName: 'Mara', changedAt: new Date(minute * 60000).toISOString(),
    id: String(minute), revision: null, details: null, kind: 'field',
  });
  const rows = [change('a', 31), change('a', 22), change('a', 13), change('a', 3), change('b', 2), change('a', 1)];
  expect(writingSessions(rows).map(group => group.length)).toEqual([3, 1, 1, 1]);
});
