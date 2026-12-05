// What the Network view shows (M2.4). The view keeps the neighborhoods of every Entry the
// author unfolded; this joins them and applies the switches. Kept apart from React so it
// can be tested quickly.

import type { EntryNeighborhood, NetworkLink, NetworkNode } from '../../../shared/api';

export interface NetworkFilter {
  /** "Hide uncertain": leave out rumor and disputed Relations. */
  hideUncertain: boolean;
  /** Show only Relations of this Relation Group. Null: all groups. */
  groupId: string | null;
  /** Show Mentions as thin lines. */
  mentions: boolean;
}

export interface VisibleNetwork {
  nodes: NetworkNode[];
  links: NetworkLink[];
}

export function linkKey(link: NetworkLink): string {
  return link.kind === 'relation' ? link.id : `mention:${link.sourceId}:${link.targetId}`;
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
  const nodes = new Map<string, NetworkNode>();
  const links = new Map<string, NetworkLink>();
  for (const part of parts) {
    for (const n of part.nodes) nodes.set(n.id, n);
    for (const l of part.links) links.set(linkKey(l), l);
  }

  const shown = [...links.values()].filter((l) => {
    if (l.kind === 'mention') return filter.mentions;
    if (filter.hideUncertain && l.certainty !== 'confirmed') return false;
    return filter.groupId === null || groupOf(l.typeId) === filter.groupId;
  });

  const around = new Map<string, string[]>();
  for (const l of shown) {
    around.set(l.sourceId, [...(around.get(l.sourceId) ?? []), l.targetId]);
    around.set(l.targetId, [...(around.get(l.targetId) ?? []), l.sourceId]);
  }
  const reached = new Set<string>(nodes.has(rootId) ? [rootId] : []);
  const queue = [...reached];
  while (queue.length > 0) {
    for (const next of around.get(queue.shift()!) ?? []) {
      if (nodes.has(next) && !reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }

  return {
    nodes: [...nodes.values()].filter((n) => reached.has(n.id)),
    links: shown.filter((l) => reached.has(l.sourceId) && reached.has(l.targetId)),
  };
}
