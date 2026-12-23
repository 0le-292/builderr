import { MENTION_NODE, mentionTextOf, type TextDoc, type TextNode } from '../../../shared/text';

type Word = { key: string; text: string; mention?: TextNode };
type Difference = 'same' | 'added' | 'removed';
type Run = Pick<Word, 'text' | 'mention'> & { difference: Difference };

// Marks may split a single word into multiple text nodes. Keep paragraph boundaries
// and hard breaks, but ignore formatting, image nodes and container structure.
function words(doc: TextDoc): Word[] {
  const result: Word[] = [];
  let buffer = '';
  let paragraph = false;
  function flush() {
    for (const text of buffer.match(/\s+|\S+/gu) ?? []) result.push({ text, key: text });
    buffer = '';
  }
  function visit(node: TextNode) {
    if (node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock') {
      flush();
      if (paragraph) result.push({ key: '\n', text: '' });
      paragraph = true;
    }
    if (node.type === MENTION_NODE) {
      flush();
      result.push({ key: '\0' + JSON.stringify([node.attrs?.id, mentionTextOf(node)]), text: '', mention: node });
    } else if (node.type === 'hardBreak') {
      flush();
      result.push({ key: 'hardBreak\n', text: '\n' });
    } else if (node.text) buffer += node.text;
    node.content?.forEach(visit);
  }
  visit(doc);
  flush();
  return result;
}

interface Match {
  x: number;
  y: number;
  length: number;
  previous?: Match;
}

// Myers' shortest edit path. Keep only the matching stretches, so unchanged text
// costs one record. Bound work for a wholesale rewrite of a long Entry.
function matches(a: Word[], b: Word[]): Match[] {
  let endA = a.length, endB = b.length;
  while (endA && endB && a[endA - 1]!.key === b[endB - 1]!.key) {
    endA--;
    endB--;
  }
  const tail = { x: endA, y: endB, length: a.length - endA };
  const paths = new Map<number, { x: number; last?: Match }>([[1, { x: 0 }]]);
  for (let distance = 0; distance <= Math.min(endA + endB, 800); distance++) {
    for (let k = -distance; k <= distance; k += 2) {
      const left = paths.get(k - 1);
      const down = paths.get(k + 1);
      const insert = !left || (down && left.x < down.x);
      const path = insert ? down! : left;
      const x = path.x + (insert ? 0 : 1);
      const y = x - k;
      let length = 0;
      while (x + length < endA && y + length < endB && a[x + length]!.key === b[y + length]!.key) length++;
      const last = length ? { x, y, length, previous: path.last } : path.last;
      if (x + length >= endA && y + length >= endB) {
        const result: Match[] = [tail];
        for (let match = last; match; match = match.previous) result.push(match);
        return result.reverse();
      }
      paths.set(k, { x: x + length, last });
    }
  }
  let prefix = 0;
  while (prefix < endA && prefix < endB && a[prefix]!.key === b[prefix]!.key) prefix++;
  return [{ x: 0, y: 0, length: prefix }, tail];
}

/** Compare baseline → selected, coalescing adjacent words for the prose view. */
export function wordDiff(before: TextDoc, after: TextDoc) {
  const a = words(before), b = words(after);
  const paragraphs: Run[][] = [[]];
  let changed = false;
  function append(source: Word[], start: number, end: number, difference: Difference) {
    for (let i = start; i < end; i++) {
      const word = source[i]!;
      if (difference !== 'same') changed = true;
      if (word.key === '\n') {
        paragraphs.push([]);
        continue;
      }
      const line = paragraphs.at(-1)!;
      const last = line.at(-1);
      if (last && last.difference === difference && !last.mention && !word.mention) last.text += word.text;
      else line.push({ text: word.text, mention: word.mention, difference });
    }
  }
  let x = 0, y = 0;
  for (const match of matches(a, b)) {
    // A space alone between two replacements should not split the old and new phrases.
    if (match.length === 1 && match.x > x && match.y > y && match.x + 1 < a.length
        && match.y + 1 < b.length && /^[ \t]+$/.test(a[match.x]!.key)) continue;
    append(a, x, match.x, 'removed');
    append(b, y, match.y, 'added');
    append(b, match.y, match.y + match.length, 'same');
    x = match.x + match.length;
    y = match.y + match.length;
  }
  return { paragraphs, changed };
}
