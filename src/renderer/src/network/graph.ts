// What the Network view shows (M2.4). The view keeps the neighborhoods of every Entry the
// author unfolded; this joins them and applies the switches. Kept apart from React so it
// can be tested quickly.

import type { EntryNeighborhood, NetworkLine, NetworkEntry, NetworkRelationLine } from '../../../shared/api';

export interface NetworkFilter {
  /** "Hide uncertain": leave out rumor and disputed Relations. */
  hideUncertain: boolean;
  /** Show only Relations of this Relation Group. Null: all groups. */
  groupId: string | null;
  /** Show Mentions as thin lines. */
  mentions: boolean;
}

export interface VisibleNetwork {
  entries: NetworkEntry[];
  lines: NetworkLine[];
}

export function lineKey(line: NetworkLine): string {
  return line.kind === 'relation' ? line.id : `mention:${line.sourceId}:${line.targetId}`;
}

/**
 * Joins the neighborhoods, keeps the lines that pass the filter and the Entries that can
 * still be reached from the start Entry over them. An Entry hanging only on a hidden line
 * disappears with it, and so does everything behind it.
 */
export function visibleNetwork(
  rootId: string,
  parts: readonly EntryNeighborhood[],
  filter: NetworkFilter,
  groupOf: (relationTypeId: string) => string | undefined,
): VisibleNetwork {
  const entries = new Map<string, NetworkEntry>();
  const lines = new Map<string, NetworkLine>();
  for (const part of parts) {
    for (const e of part.entries) entries.set(e.id, e);
    for (const l of part.lines) lines.set(lineKey(l), l);
  }

  const mentions: NetworkLine[] = [];
  const relations = new Map<string, NetworkRelationLine>();
  for (const line of lines.values()) {
    if (line.kind === 'mention') {
      if (filter.mentions) mentions.push(line);
      continue;
    }
    if (filter.hideUncertain && line.certainty !== 'confirmed') continue;
    if (filter.groupId !== null && groupOf(line.typeId) !== filter.groupId) continue;
    const key = JSON.stringify([line.typeId, line.sourceId, line.targetId]);
    const previous = relations.get(key);
    if (!previous || (!previous.appliesAtPresent && line.appliesAtPresent)) relations.set(key, line);
  }
  const shown = [...relations.values(), ...mentions];

  const neighbors = new Map<string, string[]>();
  for (const l of shown) {
    neighbors.set(l.sourceId, [...(neighbors.get(l.sourceId) ?? []), l.targetId]);
    neighbors.set(l.targetId, [...(neighbors.get(l.targetId) ?? []), l.sourceId]);
  }
  const reached = new Set<string>(entries.has(rootId) ? [rootId] : []);
  const queue = [...reached];
  while (queue.length > 0) {
    for (const next of neighbors.get(queue.shift()!) ?? []) {
      if (entries.has(next) && !reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }

  return {
    entries: [...entries.values()].filter((e) => reached.has(e.id)),
    lines: shown.filter((l) => reached.has(l.sourceId) && reached.has(l.targetId)),
  };
}
