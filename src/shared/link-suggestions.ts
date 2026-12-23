// Link Suggestions (M11, spec docs/specs/m11-2-linkvorschlaege-changes.md): words in a text that name
// another Entry without being a Mention. One function for both directions: the editor marks them in the
// open text, the server lists the texts that name an Entry ("Not linked"). Finding never changes a text.

import type { ConnectionEntry, EntryDetail, EntrySummary, EntryTypeInfo } from './api';
import { isMentionText, MENTION_DELETED_NAME, MENTION_NODE, MENTION_TEXT, mentionTextOf, type TextDoc, type TextNode } from './text';
import { joined, sliceBlock, textBlocks, withBlock } from './text-positions';

const NAME_MIN_LENGTH = 2;
const FIRST_NAME_MIN_LENGTH = 3;
/** "The Courier" is a Character too, but "The" is not a first name: every sentence would be marked. */
const ARTICLES = new Set(['The', 'Der', 'Die', 'Das']);

export interface LinkSuggestion {
  /** Position in the editor (ProseMirror), so the editor can mark it as it is. */
  from: number;
  to: number;
  /** The word as written, with a genitive ending. Becomes the Mention Text. */
  text: string;
  /** What "Don't suggest in this entry" ignores. Several only when the word reads as different names ("Varos": Varos, or of Varo). */
  names: string[];
  /** The Entries it can mean, in the order of the Suggestion List. */
  targetIds: string[];
}

/** A text that names an Entry without a Mention, with the first such place. One line of "Not linked". */
export interface NotLinkedText extends Pick<LinkSuggestion, 'text' | 'names'> {
  /** The Entry the text belongs to. */
  entry: ConnectionEntry;
  /** What stands around the word in its paragraph, cut at words with "…". */
  before: string;
  after: string;
}

/** Answer to linking a place in another text. Send `undo` back to take exactly that Mention out again. */
export interface LinkedText {
  entry: EntryDetail;
  undo: LinkUndo;
}

// --- Names --------------------------------------------------------------------------------------

/**
 * The form in which names are compared: accents, the kind of apostrophe and the width of spaces do not
 * matter, the case does. Also how the World file keeps an ignored name (ignored_link_suggestion).
 */
export function linkNameForm(name: string): string {
  return comparable(name.trim()).form;
}

/** What a name is to an Entry, best first. The same order as in the Suggestion List: name, Alias, start of the name. */
const RANK = { name: 0, alias: 1, firstName: 2 } as const;
type Rank = (typeof RANK)[keyof typeof RANK];

interface LinkName {
  form: string;
  /** Entry id → best rank. */
  ranks: Map<string, Rank>;
  /** By rank, set once all names are known. */
  targetIds: string[];
}

/** A name as looked up: from its first to its last word, and what stands around these ("(", "!"). */
interface Spelling {
  before: string;
  after: string;
  name: LinkName;
}

/** All names of a World, prepared once and used for many texts. */
export interface LinkNames {
  spellings: Map<string, Spelling[]>;
  /** First word → how many words the longest name starting with it has. */
  wordCounts: Map<string, number>;
  byEntry: Map<string, LinkName[]>;
}

/** `entries`: all that are not in the Trash. */
export function linkNames(
  entries: readonly EntrySummary[], types: ReadonlyMap<string, EntryTypeInfo>, { canonStatusEnabled }: { canonStatusEnabled: boolean },
): LinkNames {
  const result: LinkNames = { spellings: new Map(), wordCounts: new Map(), byEntry: new Map() };
  const names = new Map<string, LinkName>();
  const entryNames = new Map<string, string>();

  const addSpelling = (form: string, name: LinkName) => {
    const words = wordsOf(form);
    const [first, last] = [words[0], words.at(-1)];
    if (!first || !last) return;
    const spelling: Spelling = { before: form.slice(0, first.start), after: form.slice(last.end), name };
    const key = form.slice(first.start, last.end);
    const known = result.spellings.get(key);
    if (known) known.push(spelling);
    else result.spellings.set(key, [spelling]);
    result.wordCounts.set(first.word, Math.max(result.wordCounts.get(first.word) ?? 0, words.length));
  };
  const add = (form: string, minLength: number, entryId: string, rank: Rank) => {
    if ([...form].length < minLength) return;
    let name = names.get(form);
    if (!name) {
      name = { form, ranks: new Map(), targetIds: [] };
      names.set(form, name);
      addSpelling(form, name);
      // "the Courier" in the middle of a sentence. Only for several words: "Rose" is not "rose".
      const small = form.charAt(0).toLowerCase() + form.slice(1);
      if (small !== form && form.includes(' ')) addSpelling(small, name);
    }
    const known = name.ranks.get(entryId);
    if (known === undefined) result.byEntry.set(entryId, [...(result.byEntry.get(entryId) ?? []), name]);
    if (known === undefined || rank < known) name.ranks.set(entryId, rank);
  };

  for (const entry of entries) {
    if (canonStatusEnabled && entry.canonStatus === 'discarded') continue;
    entryNames.set(entry.id, entry.name);
    const form = linkNameForm(entry.name);
    add(form, NAME_MIN_LENGTH, entry.id, RANK.name);
    for (const alias of entry.aliases) add(linkNameForm(alias), NAME_MIN_LENGTH, entry.id, RANK.alias);
    if (types.get(entry.typeId)?.baseType !== 'character' || !form.includes(' ')) continue;
    const firstName = form.slice(0, form.indexOf(' ')).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!ARTICLES.has(firstName)) add(firstName, FIRST_NAME_MIN_LENGTH, entry.id, RANK.firstName);
  }
  for (const name of names.values()) {
    name.targetIds = [...name.ranks]
      .sort(([a, rankA], [b, rankB]) => rankA - rankB || entryNames.get(a)!.localeCompare(entryNames.get(b)!))
      .map(([id]) => id);
  }
  return result;
}

/**
 * The longest word of every name an Entry can be found by. A text without any of them cannot name it.
 * Empty for Discarded Entries.
 */
export function linkWordsOf(names: LinkNames, entryId: string): string[] {
  return (names.byEntry.get(entryId) ?? [])
    .map(({ form }) => wordsOf(form).reduce((longest, { word }) => (word.length > longest.length ? word : longest), ''));
}

// --- Finding ------------------------------------------------------------------------------------

/**
 * Every Link Suggestion in a text, from top to bottom. `entryId` is the Entry the text belongs to:
 * its own names are never suggested. `ignored`: its ignoredLinkSuggestions.
 */
export function findLinkSuggestions(
  doc: TextDoc, names: LinkNames, { entryId, ignored }: { entryId: string; ignored: readonly string[] },
): LinkSuggestion[] {
  const ignoredNames = new Set(ignored);
  return textBlocks(doc).flatMap(({ from, nodes }) => {
    const { text, webLinks } = blockText(nodes);
    const result: LinkSuggestion[] = [];
    for (const match of longest(matches(text, webLinks, names))) {
      // Only now: an ignored name or the own one still covers the shorter names inside it.
      const shown = match.names.filter((name) => !ignoredNames.has(name.form));
      const targetIds = [...new Set(shown.flatMap((name) => name.targetIds))].filter((id) => id !== entryId);
      if (targetIds.length === 0) continue;
      result.push({
        from: from + match.start, to: from + match.end, text: text.slice(match.start, match.end), names: shown.map((name) => name.form), targetIds,
      });
    }
    return result;
  });
}

interface Range {
  start: number;
  end: number;
}

interface Match extends Range {
  names: LinkName[];
}

const overlap = (a: Range, b: Range) => a.start < b.end && b.start < a.end;

/** Every name at every word of the text, outside its Web Links. They can overlap. */
function matches(text: string, webLinks: readonly Range[], names: LinkNames): Match[] {
  const { form, origin } = comparable(text);
  const words = wordsOf(form);
  const result: Match[] = [];
  for (const [i, { word, start }] of words.entries()) {
    const genitive = word.endsWith('s') && names.wordCounts.has(word.slice(0, -1)) ? 1 : 0;
    const wordCount = Math.max(names.wordCounts.get(word) ?? 0, genitive);
    if (wordCount === 0) continue;
    const found: Match[] = [];
    const add = (formStart: number, formEnd: number, name: LinkName) => {
      const range: Range = { start: origin?.[formStart] ?? formStart, end: origin?.[formEnd] ?? formEnd };
      const same = found.find((match) => match.start === range.start && match.end === range.end);
      if (same) {
        if (!same.names.includes(name)) same.names.push(name);
        return;
      }
      // Only what can be a Mention Text, or the linked text could not be saved anymore.
      if (webLinks.some((webLink) => overlap(webLink, range)) || !isMentionText(text.slice(range.start, range.end))) return;
      found.push({ ...range, names: [name] });
    };
    for (let count = 1; count <= wordCount && i + count <= words.length; count++) {
      const { end } = words[i + count - 1]!;
      const key = form.slice(start, end);
      for (const { before, after, name } of names.spellings.get(key) ?? []) {
        const from = start - before.length;
        if (from < 0 || !form.startsWith(before, from) || !form.startsWith(after, end)) continue;
        const wordEnd = endOfWord(form, from, end + after.length);
        if (wordEnd !== null) add(from, wordEnd, name);
      }
      // "Kaels": the ending is part of the last word.
      if (!key.endsWith('s')) continue;
      for (const { before, after, name } of names.spellings.get(key.slice(0, -1)) ?? []) {
        const from = start - before.length;
        if (after === '' && from >= 0 && form.startsWith(before, from) && endOfWord(form, from, end) !== null) add(from, end, name);
      }
    }
    result.push(...found);
  }
  return result;
}

/** A short verb after a name: "Kael'll come." */
const SHORT_VERB = /^'(?:d|ll|re|ve)(?![\p{L}\p{N}])/u;

/**
 * Where a name that stands at `start` ends with its genitive ("'s", or an apostrophe after an "s").
 * Null when an apostrophe joins it to a longer word: "Don't" is not Don, "O'Neil" not Neil.
 */
function endOfWord(form: string, start: number, end: number): number | null {
  if (form[start - 1] === "'" && isWordAt(form, start - 2)) return null;
  if (form[end] !== "'") return end;
  if (form[end + 1] === 's' && !isWordAt(form, end + 2)) return end + 2;
  if (isWordAt(form, end + 1)) return SHORT_VERB.test(form.slice(end, end + 4)) ? end : null;
  // After "'Kael Varos" it is the closing quote.
  return /s/i.test(form.charAt(end - 1)) && form[start - 1] !== "'" ? end + 1 : end;
}

/** Of overlapping matches only the longest, the first one if they are equally long. */
function longest(all: Match[]): Match[] {
  const sorted = [...all].sort((a, b) => a.start - b.start);
  const result: Match[] = [];
  for (let i = 0; i < sorted.length;) {
    // A run of matches that hang together.
    const group: Match[] = [];
    let { end } = sorted[i]!;
    for (; i < sorted.length && (group.length === 0 || sorted[i]!.start < end); i++) {
      group.push(sorted[i]!);
      end = Math.max(end, sorted[i]!.end);
    }
    const kept: Match[] = [];
    for (const m of group.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)) {
      if (!kept.some((k) => overlap(k, m))) kept.push(m);
    }
    result.push(...kept.sort((a, b) => a.start - b.start));
  }
  return result;
}

const WORD = /[\p{L}\p{N}]+/gu;
const isWordAt = (text: string, index: number) => index >= 0 && index < text.length && /^[\p{L}\p{N}]/u.test(text.slice(index, index + 2));

function wordsOf(form: string): Array<Range & { word: string }> {
  const words: Array<Range & { word: string }> = [];
  for (const { 0: word, index } of form.matchAll(WORD)) words.push({ word, start: index, end: index + word.length });
  return words;
}

const APOSTROPHES = new Set(['’', '‘', 'ʼ', '´', '`']);

/** One character in the form names are compared in. Empty for an accent of its own. */
function comparableChar(char: string): string {
  if (/\s/.test(char)) return ' ';
  if (APOSTROPHES.has(char)) return "'";
  return char < '\x80' ? char : char.normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * The text in the form names are compared in. `origin` leads from an index there back into the text
 * (null: the same index), up to and including the end.
 */
function comparable(text: string): { form: string; origin: number[] | null } {
  let sameLength = true;
  const replaced = text.replace(/[^\x20-\x5f\x61-\x7e]/gu, (char) => {
    const plain = comparableChar(char);
    if (plain.length !== char.length) sameLength = false;
    return plain;
  });
  if (sameLength && !replaced.includes('  ')) return { form: replaced, origin: null };

  let form = '';
  const origin: number[] = [];
  let index = 0;
  let last = '';
  for (const char of text) {
    const plain = comparableChar(char);
    // Several spaces count as one.
    if (plain !== ' ' || last !== ' ') {
      form += plain;
      for (let k = 0; k < plain.length; k++) origin.push(index);
    }
    last = plain || last;
    index += char.length;
  }
  origin.push(text.length);
  return { form, origin };
}

/** Stands for a Mention or line break: belongs to no word and to no name. */
const BARRIER = '\ufffc';

/** The written text of a block, one character per position. `webLinks`: the parts that are Web Links. */
function blockText(nodes: readonly TextNode[]): { text: string; webLinks: Range[] } {
  let text = '';
  const webLinks: Range[] = [];
  for (const node of nodes) {
    const start = text.length;
    text += node.type === 'text' ? node.text ?? '' : BARRIER;
    if (node.marks?.some((mark) => mark.type === 'link')) webLinks.push({ start, end: text.length });
  }
  return { text, webLinks };
}

// --- Linking ------------------------------------------------------------------------------------

/** What it takes to turn exactly one Mention back into the word it replaced. */
export interface LinkUndo {
  targetId: string;
  /** Position of the Mention. */
  from: number;
  /** The replaced word with its formatting. */
  replaced: TextNode[];
}

const wordOf = (nodes: readonly TextNode[]) => nodes.map((node) => node.text ?? '').join('');

/** Turns a Link Suggestion of this very text into a Mention that shows the written word. */
export function linkInText(doc: TextDoc, { from, to, text }: LinkSuggestion, targetId: string): { doc: TextDoc; undo: LinkUndo } {
  let replaced: TextNode[] = [];
  const linked = withBlock(doc, from, (nodes, offset) => {
    const end = offset + to - from;
    replaced = sliceBlock(nodes, offset, end);
    // Formatting stays where the whole word had it.
    const marks = (replaced[0]?.marks ?? []).filter((mark) =>
      replaced.every((node) => node.marks?.some((other) => JSON.stringify(other) === JSON.stringify(mark))));
    const mention: TextNode = {
      type: MENTION_NODE,
      attrs: { id: targetId, [MENTION_TEXT]: text, mentionSuggestionChar: '@', [MENTION_DELETED_NAME]: null },
      ...(marks.length > 0 ? { marks } : {}),
    };
    return [...sliceBlock(nodes, 0, offset), mention, ...sliceBlock(nodes, end, Infinity)];
  });
  if (!linked) throw new Error('The Link Suggestion belongs to another text');
  return { doc: linked, undo: { targetId, from, replaced } };
}

/** Undo of linkInText. Null when that Mention is not in its place anymore, or shows another text now. */
export function unlinkInText(doc: TextDoc, { targetId, from, replaced }: LinkUndo): TextDoc | null {
  return withBlock(doc, from, (nodes, offset) => {
    const [mention] = sliceBlock(nodes, offset, offset + 1);
    if (mention?.type !== MENTION_NODE || mention.attrs?.id !== targetId) return null;
    // Without a Mention Text the word was the Entry's name.
    const shown = mentionTextOf(mention);
    if (shown !== null && shown !== wordOf(replaced)) return null;
    return joined([...sliceBlock(nodes, 0, offset), ...replaced, ...sliceBlock(nodes, offset + 1, Infinity)]);
  });
}
