// What the Network around an Entry looked like when it was last left (Issue #53): unfolded
// Entries, switches and arrangement. Kept per installation, like the folded side panels: it is
// the author's own way of looking, not part of the World. One small JSON file per World in the
// app's data folder; the World file stays untouched (no new structure version).

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { NetworkFilter, NetworkPosition, NetworkView } from '../shared/api';

/** Networks kept per World. Opening more forgets the one left longest ago. */
export const NETWORK_VIEWS_MAX = 100;
/** Entries kept per Network (unfolded and positions each). More is cut off, never refused. */
export const NETWORK_VIEW_ENTRIES_MAX = 5000;
/** Positions further out than this are nonsense and are not taken. */
const POSITION_MAX = 1e7;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

interface StoredFile {
  version: 1;
  /** The most recently left Network first. */
  views: Array<{ entryId: string; view: NetworkView }>;
}

export class NetworkViewStore {
  constructor(private readonly dir: string) {}

  get(worldId: string, entryId: string): NetworkView | null {
    return this.load(worldId).find((v) => v.entryId === entryId)?.view ?? null;
  }

  set(worldId: string, entryId: string, view: NetworkView): void {
    const file = this.file(worldId);
    if (!file || !ID.test(entryId)) return;
    const rest = this.load(worldId).filter((v) => v.entryId !== entryId);
    const content: StoredFile = { version: 1, views: [{ entryId, view }, ...rest].slice(0, NETWORK_VIEWS_MAX) };
    mkdirSync(this.dir, { recursive: true });
    // Write to a temporary file first so a crash never leaves half a file behind.
    const tmp = `${file}.tmp`;
    writeFileSync(tmp, JSON.stringify(content));
    renameSync(tmp, file);
  }

  private load(worldId: string): StoredFile['views'] {
    const file = this.file(worldId);
    if (!file || !existsSync(file)) return [];
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8')) as Partial<StoredFile>;
      if (!Array.isArray(raw.views)) return [];
      const views: StoredFile['views'] = [];
      for (const item of raw.views) {
        const view = asNetworkView(item?.view);
        if (typeof item?.entryId === 'string' && ID.test(item.entryId) && view) views.push({ entryId: item.entryId, view });
      }
      return views.slice(0, NETWORK_VIEWS_MAX);
    } catch {
      // A damaged file only costs the remembered arrangement, never the start of the app.
      return [];
    }
  }

  /** The file of a World. World ids come from the World file; anything odd is simply not kept. */
  private file(worldId: string): string | null {
    return ID.test(worldId) ? join(this.dir, `${worldId}.json`) : null;
  }
}

/** Checks a Network view (from the interface or the file). Unknown parts are dropped, too many Entries cut off. */
export function asNetworkView(raw: unknown): NetworkView | null {
  if (!raw || typeof raw !== 'object') return null;
  const { unfolded, filter, positions } = raw as Record<string, unknown>;
  if (!Array.isArray(unfolded) || !unfolded.every((id) => typeof id === 'string' && ID.test(id))) return null;
  const checkedFilter = asFilter(filter);
  if (!checkedFilter || !positions || typeof positions !== 'object' || Array.isArray(positions)) return null;

  const checkedPositions: Record<string, NetworkPosition> = {};
  let count = 0;
  for (const [id, p] of Object.entries(positions as Record<string, unknown>)) {
    if (count >= NETWORK_VIEW_ENTRIES_MAX) break;
    const position = asPosition(p);
    if (!ID.test(id) || !position) return null;
    checkedPositions[id] = position;
    count++;
  }
  return { unfolded: [...new Set(unfolded as string[])].slice(0, NETWORK_VIEW_ENTRIES_MAX), filter: checkedFilter, positions: checkedPositions };
}

function asFilter(raw: unknown): NetworkFilter | null {
  if (!raw || typeof raw !== 'object') return null;
  const { hideUncertain, groupId, mentions } = raw as Record<string, unknown>;
  if (typeof hideUncertain !== 'boolean' || typeof mentions !== 'boolean') return null;
  if (groupId !== null && !(typeof groupId === 'string' && ID.test(groupId))) return null;
  return { hideUncertain, groupId, mentions };
}

function asPosition(raw: unknown): NetworkPosition | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, fixed } = raw as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= POSITION_MAX;
  return ok(x) && ok(y) && typeof fixed === 'boolean' ? { x, y, fixed } : null;
}
