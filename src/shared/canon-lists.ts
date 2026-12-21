// The sidebar filter by Canon Status (M12). Stored as null while the Author follows Appearance
// ("Discarded entries in lists"), otherwise as the selection the Author made.
import type { DiscardedListMode } from './accent-colors';
import { CANON_STATUSES, type CanonStatus } from './api';

type StoredFilter = CanonStatus[] | null;

/** What the sidebar shows. Without a selection everything except hidden Discarded Entries. */
export function sidebarCanonStatuses(stored: StoredFilter, mode: DiscardedListMode): CanonStatus[] {
  return stored ?? CANON_STATUSES.filter((canonStatus) => canonStatus !== 'discarded' || mode === 'dimmed');
}

/** A selection equal to the default is none: otherwise it would no longer follow Appearance. */
export function filterToStore(selection: readonly CanonStatus[], mode: DiscardedListMode): StoredFilter {
  const byDefault = sidebarCanonStatuses(null, mode);
  const same = selection.length === byDefault.length && byDefault.every((canonStatus) => selection.includes(canonStatus));
  return same ? null : [...selection];
}

/** The latest choice counts: changing the mode in Appearance also decides about Discarded in a selection. */
export function filterAfterModeChange(stored: StoredFilter, mode: DiscardedListMode): StoredFilter {
  if (!stored) return null;
  const selection = CANON_STATUSES.filter((canonStatus) => canonStatus === 'discarded' ? mode === 'dimmed' : stored.includes(canonStatus));
  // Discarded was the only one selected: rather the default than an empty sidebar.
  return selection.length === 0 && stored.length > 0 ? null : filterToStore(selection, mode);
}
