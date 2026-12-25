// Finds Entries by name and Alias, e.g. for the suggestion list after "@" or "[[".
// Case and accents do not matter ("kethra" finds "Kéthra IV").

import type { EntrySummary, EntryTypeInfo } from './api';

export function entryBaseTypes(entries: readonly EntrySummary[], types: ReadonlyMap<string, EntryTypeInfo>) {
  return new Map(entries.map((entry) => [entry.id, types.get(entry.typeId)?.baseType]));
}

export interface NamedEntry {
  id: string;
  name: string;
  aliases: string[];
}

export interface EntryMatch<E extends NamedEntry> {
  entry: E;
  /** Set when the Entry was found through one of its Aliases, not its name. */
  alias: string | null;
}

/** Lower case without accents, so the comparison ignores both. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * How well `text` fits `query`, lower is better, null for no match:
 * 0 exact, 1 starts with it, 2 a word starts with it, 3 contains it.
 */
function rank(text: string, query: string): number | null {
  const t = fold(text);
  if (t === query) return 0;
  if (t.startsWith(query)) return 1;
  if (!t.includes(query)) return null;
  if (t.split(/[\s\-–—_'’.,:;()]+/).some((w) => w.startsWith(query))) return 2;
  return 3;
}

/**
 * Entries whose name or an Alias fits the query, best first. A name beats an Alias
 * of the same rank; ties are sorted by name. An empty query lists every Entry.
 */
export function findEntries<E extends NamedEntry>(entries: readonly E[], query: string, limit = 8): Array<EntryMatch<E>> {
  const q = fold(query.trim());
  const hits: Array<{ match: EntryMatch<E>; score: number }> = [];
  for (const entry of entries) {
    if (!q) {
      hits.push({ match: { entry, alias: null }, score: 0 });
      continue;
    }
    const byName = rank(entry.name, q);
    let best: { score: number; alias: string | null } | null = byName === null ? null : { score: byName * 2, alias: null };
    for (const alias of entry.aliases) {
      const r = rank(alias, q);
      if (r !== null && (best === null || r * 2 + 1 < best.score)) best = { score: r * 2 + 1, alias };
    }
    if (best) hits.push({ match: { entry, alias: best.alias }, score: best.score });
  }
  hits.sort((a, b) => a.score - b.score || a.match.entry.name.localeCompare(b.match.entry.name));
  return hits.slice(0, limit).map((h) => h.match);
}

/** Start and end of the query inside `text`, ignoring case and accents, for highlighting. */
export function matchRange(text: string, query: string): [number, number] | null {
  const q = fold(query.trim());
  if (!q) return null;
  // Every Latin-1 character folds to exactly one UTF-16 unit, so offsets stay valid.
  if (!/[^\x00-\xff]/.test(text)) {
    const start = fold(text).indexOf(q);
    return start < 0 ? null : [start, start + q.length];
  }
  // Other scripts and combining marks can change length. Keep the original offsets.
  const chars = [...text];
  const folded = chars.map(fold);
  for (let start = 0; start < chars.length; start++) {
    let acc = '';
    for (let end = start; end < chars.length; end++) {
      acc += folded[end];
      if (acc === q) return [chars.slice(0, start).join('').length, chars.slice(0, end + 1).join('').length];
      if (!q.startsWith(acc)) break;
    }
  }
  return null;
}

/**
 * Every place in `text` where one of `words` appears, ignoring case and accents,
 * sorted and without overlaps. For highlighting search words in names and text pieces.
 */
export function matchRanges(text: string, words: readonly string[]): Array<[number, number]> {
  const found: Array<[number, number]> = [];
  for (const word of words) {
    let offset = 0;
    while (offset < text.length) {
      const range = matchRange(text.slice(offset), word);
      if (!range) break;
      found.push([offset + range[0], offset + range[1]]);
      offset += Math.max(range[1], 1);
    }
  }
  found.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const r of found) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}
