// Search over names, Aliases, Field values (M1.6) and texts of a World (M1.5). Uses the
// full-text index of the World file (migrations 5 and 6), so it stays fast with thousands of Entries.
// Every search word must appear somewhere (name, an Alias, a Field or the text), as a whole
// word or part of one; case and accents do not matter. Entries in the Trash are left out.

import { SEARCH_LIMIT, SEARCH_MIN_TEXT_CHARS, type CanonStatus, type EntrySummary, type SearchHit, type SearchResult } from '../shared/api';
import { fold, matchRange } from '../shared/find-entries';
import { notDiscarded } from './canon-status';
import type { WorldDb } from './db/world-db';

interface Row {
  id: string;
  type_id: string;
  updated_at: string;
  favorite: number;
  canon_status: CanonStatus;
  name: string;
  aliases: string;
  fields: string;
  plain: string;
}

/** Characters of text shown around a match. */
const EXCERPT_CHARS = 160;
const EXCERPT_BEFORE = 50;
/** Full-text hits read before sorting by name/Alias/text. More than shown, so the sorting has room. */
const CANDIDATES = SEARCH_LIMIT * 5;

export function searchWorld(
  db: WorldDb, authorId: string, query: string, projectText?: (id: string, plain: string) => string,
  /** Applied before the candidate and result limits. */
  { canonStatus, hideDiscarded }: { canonStatus?: CanonStatus; hideDiscarded?: boolean } = {},
): SearchResult {
  const words = searchWords(query);
  if (words.length === 0) return { query, hits: [], more: false, textSearched: false };
  const long = words.filter((w) => [...w].length >= SEARCH_MIN_TEXT_CHARS);
  const short = words.filter((w) => !long.includes(w));
  const textSearched = long.length > 0;
  const onlyStatus = hideDiscarded ? `AND ${notDiscarded('e')}` : canonStatus === undefined ? '' : 'AND e.canon_status = ?';
  const statusArgs = hideDiscarded || canonStatus === undefined ? [] : [canonStatus];

  // With a long word the index does the work. Only short words: names and Aliases of all Entries.
  const rows = (
    textSearched
      ? db
          .prepare(
            `${SELECT} WHERE entry_search MATCH ? AND e.trashed_at IS NULL ${onlyStatus}
             ORDER BY bm25(entry_search, 10.0, 5.0, 3.0, 1.0) LIMIT ${CANDIDATES}`,
          )
          .all(authorId, long.map(phrase).join(' AND '), ...statusArgs)
      : db.prepare(`${SELECT} WHERE e.trashed_at IS NULL ${onlyStatus}`).all(authorId, ...statusArgs)
  ) as unknown as Row[];

  const hits: Array<{ hit: SearchHit; tier: number; order: number }> = [];
  rows.forEach((r, order) => {
    const name = fold(r.name);
    const aliases = r.aliases ? r.aliases.split('\n') : [];
    const fieldLines = textSearched && r.fields ? r.fields.split('\n') : [];
    const plain = textSearched ? projectText?.(r.id, r.plain) ?? r.plain : '';
    const folded = { name, aliases: aliases.map(fold), fields: fieldLines.map(fold), plain: fold(plain) };
    const all = [folded.name, ...folded.aliases, ...folded.fields, folded.plain].join('\n');
    // The index covers the long words in the stored text. Check them again if that text changed.
    const unchecked = textSearched && plain !== r.plain ? words : short;
    if (!unchecked.every((w) => all.includes(w))) return;

    const inName = words.every((w) => name.includes(w));
    const aliasIndex = inName ? -1 : folded.aliases.findIndex((a) => words.every((w) => a.includes(w) || name.includes(w)));
    const alias = aliasIndex >= 0 ? aliases[aliasIndex]! : null;
    // Found through Fields: every word is in the name, an Alias or a Field, and at least one in a Field.
    const known = [folded.name, ...folded.aliases, ...folded.fields].join('\n');
    const fieldIndex =
      inName || alias || !words.every((w) => known.includes(w)) ? -1 : folded.fields.findIndex((f) => words.some((w) => f.includes(w)));
    const field = fieldIndex >= 0 ? fieldLines[fieldIndex]! : null;
    const excerpt = inName || alias || field || !textSearched ? null : excerptOf(plain, words);
    // Name before Alias before Field before text; within that the order of the full-text index.
    const tier = inName ? nameRank(name, words) : alias ? 5 : field ? 6 : 7;
    hits.push({ hit: { entry: summary(r), alias, field, excerpt }, tier, order });
  });

  hits.sort((a, b) => a.tier - b.tier || a.order - b.order || a.hit.entry.name.localeCompare(b.hit.entry.name));
  return { query, hits: hits.slice(0, SEARCH_LIMIT).map((h) => h.hit), more: hits.length > SEARCH_LIMIT, textSearched };
}

const SELECT = `
  SELECT e.id, e.type_id, e.updated_at, e.canon_status, s.name, s.aliases, s.fields, s.plain,
         EXISTS (SELECT 1 FROM favorite f WHERE f.entry_id = e.id AND f.author = ?) AS favorite
  FROM entry_search s
  JOIN search_key k ON k.doc = s.rowid
  JOIN entry e ON e.id = k.entry_id`;

/**
 * How well a (folded) name that contains every word fits them, lower is better:
 * 0 exactly the words, 1 starts with them as whole words ("Kethra Prime" for "kethra"),
 * 2 starts with them ("Kethran Navy"), 3 a word starts with the first one, 4 somewhere inside.
 */
function nameRank(name: string, words: readonly string[]): number {
  const q = words.join(' ');
  if (name === q) return 0;
  if (name.startsWith(q)) return /[\p{L}\p{N}]/u.test(name.charAt(q.length)) ? 2 : 1;
  if (name.split(/[\s\-–—_'’.,:;()]+/).some((w) => w.startsWith(words[0]!))) return 3;
  return 4;
}

/** The query as folded words, each once. */
function searchWords(query: string): string[] {
  return [...new Set(fold(query).split(/\s+/).filter(Boolean))];
}

/** A word as an exact piece for the full-text index. Quotes inside are doubled, so nothing in it is read as an operator. */
function phrase(word: string): string {
  return `"${word.replace(/"/g, '""')}"`;
}

/**
 * The line of the text with the first match of any word, cut to about EXCERPT_CHARS
 * around it at word borders. "…" marks where it was cut.
 */
export function excerptOf(plain: string, words: readonly string[]): string | null {
  let best: { line: string; start: number } | null = null;
  for (const line of plain.split('\n')) {
    for (const w of words) {
      const range = matchRange(line, w);
      if (range && (!best || line !== best.line || range[0] < best.start)) best = { line, start: range[0] };
    }
    if (best) break;
  }
  if (!best) return null;
  const { line, start } = best;
  if (line.length <= EXCERPT_CHARS) return line;
  let from = Math.max(0, start - EXCERPT_BEFORE);
  if (from > 0) {
    const space = line.indexOf(' ', from);
    from = space >= 0 && space < start ? space + 1 : from;
  }
  let to = Math.min(line.length, from + EXCERPT_CHARS);
  if (to < line.length) {
    const space = line.lastIndexOf(' ', to);
    to = space > start ? space : to;
  }
  return `${from > 0 ? '…' : ''}${line.slice(from, to).trim()}${to < line.length ? '…' : ''}`;
}

function summary(r: Row): EntrySummary {
  return {
    id: r.id,
    typeId: r.type_id,
    name: r.name,
    aliases: r.aliases ? r.aliases.split('\n') : [],
    updatedAt: r.updated_at,
    favorite: r.favorite === 1,
    canonStatus: r.canon_status,
  };
}
