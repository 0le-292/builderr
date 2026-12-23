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

/** Words that stand in both texts, one after the other. */
interface Match {
  x: number;
  y: number;
  length: number;
}

/** Part of both texts: words x to endX of the first, y to endY of the second. */
interface Section {
  x: number;
  y: number;
  endX: number;
  endY: number;
}

/** More added and removed words and spaces than this take too long one by one, in a whole text and in a part of a split one. */
const MAX_STEPS = 800;
const MAX_STEPS_IN_PART = 200;

// Myers' shortest edit path. Keep only the matching stretches, so unchanged text
// costs one record. Null if the section differs in too many places.
function shortestPath(a: Word[], b: Word[], { x: fromX, y: fromY, endX, endY }: Section, maxSteps: number): Match[] | null {
  if (fromX === endX || fromY === endY) return [];
  type Step = Match & { previous?: Step };
  const paths = new Map<number, { x: number; last?: Step }>([[1, { x: fromX }]]);
  for (let distance = 0; distance <= Math.min(endX - fromX + endY - fromY, maxSteps); distance++) {
    for (let k = -distance; k <= distance; k += 2) {
      const left = paths.get(k - 1);
      const down = paths.get(k + 1);
      const insert = !left || (down && left.x < down.x);
      const path = insert ? down! : left;
      const x = path.x + (insert ? 0 : 1);
      const y = x - fromX - k + fromY;
      let length = 0;
      while (x + length < endX && y + length < endY && a[x + length]!.key === b[y + length]!.key) length++;
      const last = length ? { x, y, length, previous: path.last } : path.last;
      if (x + length >= endX && y + length >= endY) {
        const result: Match[] = [];
        for (let match = last; match; match = match.previous) result.push(match);
        return result.reverse();
      }
      paths.set(k, { x: x + length, last });
    }
  }
  return null;
}

/** Three words with the spaces between them: nearly always unique, even in a long text. */
const PHRASE = 5;

/** Phrase → where it starts, or null if the section has it more than once. */
function phrases(words: Word[], from: number, to: number): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (let i = from; i + PHRASE <= to; i++) {
    const phrase = JSON.stringify(words.slice(i, i + PHRASE).map((word) => word.key));
    result.set(phrase, result.has(phrase) ? null : i);
  }
  return result;
}

/** Phrases that both sections have exactly once, as many as possible in the same order (patience diff). */
function anchors(a: Word[], b: Word[], { x, y, endX, endY }: Section): Match[] {
  type Pair = { x: number; y: number; previous?: Pair };
  const inB = phrases(b, y, endY);
  // piles[n]: the pair with the smallest y that ends a sequence of n + 1 pairs.
  const piles: Pair[] = [];
  for (const [phrase, atX] of phrases(a, x, endX)) {
    const atY = inB.get(phrase);
    if (atX === null || atY === null || atY === undefined) continue;
    let low = 0, high = piles.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (piles[middle]!.y < atY) low = middle + 1;
      else high = middle;
    }
    piles[low] = { x: atX, y: atY, previous: piles[low - 1] };
  }
  const pairs: Pair[] = [];
  for (let pair = piles.at(-1); pair; pair = pair.previous) pairs.push(pair);

  const result: Match[] = [];
  for (const pair of pairs.reverse()) {
    const last = result.at(-1);
    if (!last || (pair.x >= last.x + last.length && pair.y >= last.y + last.length)) result.push({ x: pair.x, y: pair.y, length: PHRASE });
    // Phrases overlap. One that continues the stretch makes it longer, any other would use words twice.
    else if (pair.x - last.x === pair.y - last.y) last.length = pair.x + PHRASE - last.x;
  }
  return result;
}

/**
 * The matching stretches of a section, from top to bottom. A long text with many changes is first
 * split at phrases that stayed the same. Only what has none in common counts as replaced entirely.
 */
function matches(a: Word[], b: Word[], { x, y, endX, endY }: Section, maxSteps = MAX_STEPS): Match[] {
  let start = 0, end = 0;
  while (x + start < endX && y + start < endY && a[x + start]!.key === b[y + start]!.key) start++;
  while (endX - end > x + start && endY - end > y + start && a[endX - end - 1]!.key === b[endY - end - 1]!.key) end++;
  const inner: Section = { x: x + start, y: y + start, endX: endX - end, endY: endY - end };
  let middle = shortestPath(a, b, inner, maxSteps);
  if (!middle) {
    middle = [];
    let { x: gapX, y: gapY } = inner;
    for (const anchor of anchors(a, b, inner)) {
      middle.push(...matches(a, b, { x: gapX, y: gapY, endX: anchor.x, endY: anchor.y }, MAX_STEPS_IN_PART), anchor);
      gapX = anchor.x + anchor.length;
      gapY = anchor.y + anchor.length;
    }
    if (middle.length) middle.push(...matches(a, b, { x: gapX, y: gapY, endX: inner.endX, endY: inner.endY }, MAX_STEPS_IN_PART));
  }
  const result: Match[] = [];
  for (const match of [{ x, y, length: start }, ...middle, { x: inner.endX, y: inner.endY, length: end }]) {
    const last = result.at(-1);
    if (last && last.x + last.length === match.x && last.y + last.length === match.y) last.length += match.length;
    else if (match.length) result.push({ ...match });
  }
  return result;
}

/** Compare baseline → selected, coalescing adjacent words for the prose view. `changed`: words or Mentions differ. */
export function wordDiff(before: TextDoc, after: TextDoc) {
  const a = words(before), b = words(after);
  const paragraphs: Run[][] = [[]];
  let changed = false;
  function append(source: Word[], start: number, end: number, difference: Difference) {
    // A removed break without removed words: the paragraphs were joined, so they are shown as one.
    const joined = difference === 'removed' && source.slice(start, end).every((word) => word.key === '\n');
    for (let i = start; i < end; i++) {
      const word = source[i]!;
      if (word.key === '\n') {
        if (!joined) paragraphs.push([]);
        continue;
      }
      // Spaces and paragraph breaks alone are hard to see as a mark: the page says so instead.
      if (difference !== 'same' && (word.mention || word.text.trim())) changed = true;
      const line = paragraphs.at(-1)!;
      const last = line.at(-1);
      if (last && last.difference === difference && !last.mention && !word.mention) last.text += word.text;
      else line.push({ text: word.text, mention: word.mention, difference });
    }
  }
  let x = 0, y = 0;
  const whole: Section = { x: 0, y: 0, endX: a.length, endY: b.length };
  // The empty match at the very end brings what comes after the last common word.
  for (const match of [...matches(a, b, whole), { x: a.length, y: b.length, length: 0 }]) {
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
