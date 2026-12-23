// What the Network around an Entry looked like when it was last left (Issue #53): unfolded
// Entries, switches and arrangement. Kept per installation, like the folded side panels: it is
// the author's own way of looking, not part of the World. One small JSON file per World in the
// app's data folder; the World file stays untouched (no new structure version).

import type { NetworkFilter, NetworkPosition, NetworkView } from '../shared/api';
import { EntryViewStore, VIEW_ID as ID } from './entry-views';

/** Networks kept per World. Opening more forgets the one left longest ago. */
export const NETWORK_VIEWS_MAX = 100;
/** Entries kept per Network (unfolded and positions each). More is cut off, never refused. */
const NETWORK_VIEW_ENTRIES_MAX = 5000;
/** Positions further out than this are nonsense and are not taken. */
const POSITION_MAX = 1e7;
export class NetworkViewStore extends EntryViewStore<NetworkView> {
  constructor(dir: string) {
    super(dir, (raw) => asNetworkView(withGroupIds(raw)), NETWORK_VIEWS_MAX);
  }
}

/** Up to M12 a saved Network could name a single group (or null for all) as `groupId`. */
function withGroupIds(raw: unknown): unknown {
  const view = raw as { filter?: { groupId?: unknown } } | null;
  if (view?.filter?.groupId === undefined) return raw;
  const { groupId, ...filter } = view.filter;
  return { ...view, filter: { ...filter, groupIds: groupId === null ? null : [groupId] } };
}

/** Checks a Network view (from the interface or the file). Unknown parts are dropped, too many Entries cut off. */
export function asNetworkView(raw: unknown): NetworkView | null {
  if (!raw || typeof raw !== 'object') return null;
  const { unfolded, filter, positions } = raw as Record<string, unknown>;
  if (!Array.isArray(unfolded) || !unfolded.every((id) => typeof id === 'string' && ID.test(id))) return null;
  const checkedFilter = asFilter(filter);
  if (!checkedFilter || !positions || typeof positions !== 'object' || Array.isArray(positions)) return null;

  const checkedPositions: Record<string, NetworkPosition> = {};
  for (const [id, p] of Object.entries(positions as Record<string, unknown>).slice(0, NETWORK_VIEW_ENTRIES_MAX)) {
    const position = asPosition(p);
    if (!ID.test(id) || !position) return null;
    checkedPositions[id] = position;
  }
  return { unfolded: unfolded.slice(0, NETWORK_VIEW_ENTRIES_MAX), filter: checkedFilter, positions: checkedPositions };
}

function asFilter(raw: unknown): NetworkFilter | null {
  if (!raw || typeof raw !== 'object') return null;
  const { hideUncertain, groupIds, mentions } = raw as Record<string, unknown>;
  if (typeof hideUncertain !== 'boolean' || typeof mentions !== 'boolean') return null;
  if (groupIds !== null && !(Array.isArray(groupIds) && groupIds.every((id) => typeof id === 'string' && ID.test(id)))) return null;
  return { hideUncertain, groupIds, mentions };
}

function asPosition(raw: unknown): NetworkPosition | null {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, fixed } = raw as Record<string, unknown>;
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= POSITION_MAX;
  return ok(x) && ok(y) && typeof fixed === 'boolean' ? { x, y, fixed } : null;
}
