// Link Suggestions from the other side (M11): which texts name an Entry without a Mention ("Not linked"),
// and linking such a place without opening its text. What counts as a name is decided in
// shared/link-suggestions.ts, the same way as for the marks in the editor.

import { SEARCH_MIN_TEXT_CHARS, type CanonStatus, type EntryDetail, type EntrySummary } from '../shared/api';
import {
  findLinkSuggestions, linkInText, linkNames, linkWordsOf, unlinkInText,
  type LinkedText, type LinkNames, type LinkSuggestion, type LinkUndo, type NotLinkedText,
} from '../shared/link-suggestions';
import { MENTION_NODE, shownMention, type TextDoc, type TextNode } from '../shared/text';
import { sliceBlock, textBlocks } from '../shared/text-positions';
import { canonStatusEnabled, notDiscarded } from './canon-status';
import type { WorldDb } from './db/world-db';
import { EntryStore } from './entry-store';
import { TemplateStore } from './template-store';
import { WorldError } from './world-store';

/** Characters shown before and after the word. */
const BEFORE_CHARS = 50;
const AFTER_CHARS = 110;

/** Every text outside the Trash that names the Entry, by name of its Entry. Discarded Entries do not take part. */
export function notLinked(db: WorldDb, authorId: string, entryId: string): NotLinkedText[] {
  const store = new EntryStore(db, authorId);
  const target = store.get(entryId);
  if (target.trashedAt !== null) return [];
  // Only the target's names are needed for the index query.
  const prepareNames = worldLinkNames(db);
  const words = linkWordsOf(prepareNames([target]), entryId);
  if (words.length === 0) return [];

  const query = searchQuery(words);
  const rows = db.prepare(`
    SELECT e.id, e.name, e.canon_status AS canonStatus, t.doc,
           (SELECT json_group_array(name) FROM ignored_link_suggestion WHERE entry_id = e.id) AS ignored
    FROM entry_text t JOIN entry e ON e.id = t.entry_id
    WHERE e.id <> ? AND e.trashed_at IS NULL AND ${notDiscarded('e')}
      ${query === null ? '' : `AND e.id IN (SELECT k.entry_id FROM entry_search s JOIN search_key k ON k.doc = s.rowid WHERE entry_search MATCH ?)`}
  `).all(entryId, ...(query === null ? [] : [query])) as unknown as Array<{ id: string; name: string; canonStatus: CanonStatus; doc: string; ignored: string }>;

  if (!rows.length) return [];
  // Other names can overlap or outrank the target when checking the actual texts.
  const names = prepareNames(store.list());
  return rows.flatMap(({ id, name, canonStatus, doc, ignored }) => {
    const text = JSON.parse(doc) as TextDoc;
    const first = findLinkSuggestions(text, names, { entryId: id, ignored: JSON.parse(ignored) as string[] })
      .find((suggestion) => suggestion.targetIds.includes(entryId));
    return first ? [{ entry: { id, name, canonStatus }, text: first.text, names: first.names, ...around(text, first, (target) => store.nameOf(target)) }] : [];
  }).sort((a, b) => a.entry.name.localeCompare(b.entry.name) || a.entry.id.localeCompare(b.entry.id));
}

/** Links the first place in the text of `entryId` where `word` can mean the target. Counts as saving that text. */
export function linkWord(db: WorldDb, authorId: string, entryId: string, targetId: string, word: string): LinkedText {
  const store = new EntryStore(db, authorId);
  const { text, ignoredLinkSuggestions: ignored } = store.get(entryId);
  const suggestion = text && findLinkSuggestions(text, worldLinkNames(db)(store.list()), { entryId, ignored })
    .find((candidate) => candidate.text === word && candidate.targetIds.includes(targetId));
  if (!suggestion) throw new WorldError('link_suggestion_gone');
  const { doc, undo } = linkInText(text, suggestion, targetId);
  return { entry: store.setText(entryId, doc), undo };
}

/** Undo of linkWord: only that Mention becomes text again, whatever else changed after it. */
export function unlinkWord(db: WorldDb, authorId: string, entryId: string, undo: LinkUndo): EntryDetail {
  const store = new EntryStore(db, authorId);
  const { text } = store.get(entryId);
  const doc = text && unlinkInText(text, undo);
  if (!doc) throw new WorldError('link_suggestion_gone');
  return store.setText(entryId, doc);
}

function worldLinkNames(db: WorldDb) {
  const types = new Map(new TemplateStore(db).types().map((type) => [type.id, type]));
  const options = { canonStatusEnabled: canonStatusEnabled(db) };
  return (entries: readonly EntrySummary[]): LinkNames => linkNames(entries, types, options);
}

/**
 * Texts that can hold one of these words, for the search index; the exact check comes after. Null when the index
 * cannot tell: it needs some length, and folds accents of other scripts and on Æ, Ø and Ʒ (as in Ǿ) differently.
 * Then every text is checked.
 */
function searchQuery(words: readonly string[]): string | null {
  if (words.some((word) => [...word].length < SEARCH_MIN_TEXT_CHARS || !/^[\p{Script=Latin}\p{N}]+$/u.test(word) || /[ÆØƷ]/iu.test(word))) return null;
  return `plain : (${words.map((word) => `"${word}"`).join(' OR ')})`;
}

/** What stands around a word in its paragraph, as an author reads it. */
function around(doc: TextDoc, { from, to }: LinkSuggestion, nameOf: (id: string) => string | null): Pick<NotLinkedText, 'before' | 'after'> {
  const block = textBlocks(doc).findLast((candidate) => candidate.from <= from)!;
  const read = (nodes: readonly TextNode[]) => nodes
    .map((node) => (node.type === 'text' ? node.text! : node.type === MENTION_NODE ? shownMention(node, nameOf) ?? '' : ' ')).join('');
  const before = read(sliceBlock(block.nodes, 0, from - block.from));
  const after = read(sliceBlock(block.nodes, to - block.from, Infinity));
  const [start, end] = [before.slice(-BEFORE_CHARS), after.slice(0, AFTER_CHARS)];
  return {
    before: start === before ? before : `…${start.slice(start.indexOf(' ') + 1)}`,
    after: end === after ? after : `${end.slice(0, Math.max(end.lastIndexOf(' '), 0))}…`,
  };
}
