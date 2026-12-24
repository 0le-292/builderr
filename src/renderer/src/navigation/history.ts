// Back/Forward like in a browser (Issue #22): which pages were opened one after another
// in the open World. Kept apart from React so it can be tested quickly. Lives as long as
// the World window; opening a World starts it new.

/** A page of the World window. */
export type Place =
  | { kind: 'dashboard' }
  | { kind: 'entry'; id: string }
  | { kind: 'changes'; id: string; revisionId?: number }
  | { kind: 'trash' }
  | { kind: 'trashed-entry'; id: string }
  /** The Map of a Place, or an empty Atlas before the first Map exists. */
  | { kind: 'atlas'; id: string | null; highlight?: string }
  /** The Network around an Entry (M2.4). */
  | { kind: 'network'; id: string }
  | { kind: 'family-tree'; id: string }
  | { kind: 'structure'; id: string }
  /** The Timeline (M3.2), optionally with a highlighted Entry. */
  | { kind: 'timeline'; highlight: string | null }
  | { kind: 'search'; query: string }
  | { kind: 'settings' };

/** More steps back are rarely wanted; this keeps the list small. */
export const HISTORY_MAX = 100;

export class NavHistory {
  private places: Place[] = [];
  private index = -1;

  get current(): Place | null {
    return this.places[this.index] ?? null;
  }

  /**
   * A page was opened by the author (not by Back/Forward). Drops everything ahead, like a browser.
   * Typing on the search page changes the words of the current step instead of adding one per key.
   */
  visit(place: Place): void {
    const cur = this.current;
    if (cur && samePlace(cur, place)) return;
    if ((cur?.kind === 'search' && place.kind === 'search') ||
        (cur?.kind === 'atlas' && cur.id === null && place.kind === 'atlas')) {
      this.places[this.index] = place;
      return;
    }
    this.places = this.places.slice(0, this.index + 1);
    this.places.push(place);
    if (this.places.length > HISTORY_MAX) this.places.shift();
    this.index = this.places.length - 1;
  }

  /**
   * One step back, over pages that cannot be shown any more (an Entry now in the Trash).
   * Returns the page to show, or null when there is nothing further back.
   */
  back(gone: (p: Place) => boolean = () => false): Place | null {
    return this.step(-1, gone);
  }

  forward(gone: (p: Place) => boolean = () => false): Place | null {
    return this.step(1, gone);
  }

  canGoBack(gone: (p: Place) => boolean = () => false): boolean {
    return this.find(-1, gone) !== null;
  }

  canGoForward(gone: (p: Place) => boolean = () => false): boolean {
    return this.find(1, gone) !== null;
  }

  private step(dir: -1 | 1, gone: (p: Place) => boolean): Place | null {
    const i = this.find(dir, gone);
    if (i === null) return null;
    this.index = i;
    return this.places[i]!;
  }

  private find(dir: -1 | 1, gone: (p: Place) => boolean): number | null {
    const cur = this.current;
    for (let i = this.index + dir; i >= 0 && i < this.places.length; i += dir) {
      const p = this.places[i]!;
      // Skipping a gone page can bring two equal pages next to each other: skip the copy too.
      if (!gone(p) && !(cur && samePlace(cur, p))) return i;
    }
    return null;
  }
}

function samePlace(a: Place, b: Place): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'atlas') return a.id === (b as typeof a).id && a.highlight === (b as typeof a).highlight;
  if (a.kind === 'changes' && b.kind === 'changes') return a.id === b.id && a.revisionId === b.revisionId;
  if (a.kind === 'entry' || a.kind === 'trashed-entry' || a.kind === 'network' || a.kind === 'family-tree' || a.kind === 'structure') return a.id === (b as typeof a).id;
  if (a.kind === 'search') return a.query === (b as typeof a).query;
  if (a.kind === 'timeline') return a.highlight === (b as typeof a).highlight;
  return true;
}
