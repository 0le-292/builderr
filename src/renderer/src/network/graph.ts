// What the Network view shows (M2.4). The view keeps the neighborhoods of every Entry the
// author unfolded; this joins them and applies the switches. Kept apart from React so it
// can be tested quickly.

import type { EntryNeighborhood, NetworkFilter, NetworkLine, NetworkEntry, NetworkRelationLine } from '../../../shared/api';

export type { NetworkFilter };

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
  const selectedGroups = filter.groupIds ? new Set(filter.groupIds) : null;
  for (const line of lines.values()) {
    if (line.kind === 'mention') {
      if (filter.mentions) mentions.push(line);
      continue;
    }
    if (filter.hideUncertain && line.certainty !== 'confirmed') continue;
    const group = groupOf(line.typeId);
    if (selectedGroups ? !group || !selectedGroups.has(group) : filter.groupId !== null && group !== filter.groupId) continue;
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

/** Steps from the start Entry to every shown Entry, over the shown lines. */
export function stepsFromRoot(rootId: string, network: VisibleNetwork): Map<string, number> {
  const neighbors = new Map<string, string[]>();
  for (const l of network.lines) {
    neighbors.set(l.sourceId, [...(neighbors.get(l.sourceId) ?? []), l.targetId]);
    neighbors.set(l.targetId, [...(neighbors.get(l.targetId) ?? []), l.sourceId]);
  }
  const steps = new Map<string, number>(network.entries.some((e) => e.id === rootId) ? [[rootId, 0]] : []);
  const queue = [...steps.keys()];
  while (queue.length > 0) {
    const id = queue.shift()!;
    for (const next of neighbors.get(id) ?? []) {
      if (!steps.has(next)) {
        steps.set(next, steps.get(id)! + 1);
        queue.push(next);
      }
    }
  }
  return steps;
}

/**
 * The Level the Network shows: 1 when only the start Entry is unfolded (its neighbors are
 * shown), one more for every further ring that is unfolded. Unfolded Entries the filter hides
 * do not count.
 */
export function shownLevel(rootId: string, unfolded: readonly string[], network: VisibleNetwork): number {
  const steps = stepsFromRoot(rootId, network);
  return 1 + Math.max(0, ...unfolded.map((id) => steps.get(id) ?? 0));
}

/** "+": unfolds every shown Entry that is not unfolded yet, so one more ring appears. */
export function unfoldLevel(unfolded: readonly string[], network: VisibleNetwork): string[] {
  const known = new Set(unfolded);
  return [...unfolded, ...network.entries.map((e) => e.id).filter((id) => !known.has(id))];
}

/** "−": folds the unfolded Entries farthest from the start Entry. The start Entry stays unfolded. */
export function foldLevel(rootId: string, unfolded: readonly string[], network: VisibleNetwork): string[] {
  const steps = stepsFromRoot(rootId, network);
  const farthest = Math.max(0, ...unfolded.map((id) => steps.get(id) ?? 0));
  if (farthest === 0) return [...unfolded];
  return unfolded.filter((id) => id === rootId || steps.get(id) !== farthest);
}
