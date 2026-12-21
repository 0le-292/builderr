// The sidebar filter by Canon Status and how it follows "Discarded entries in lists" (M12).
import { describe, expect, it } from 'vitest';
import { filterAfterModeChange, filterToStore, sidebarCanonStatuses } from '../src/shared/canon-lists';

describe('Sidebar filter by Canon Status', () => {
  it('shows everything but hidden Discarded Entries until the Author picks', () => {
    expect(sidebarCanonStatuses(null, 'dimmed')).toEqual(['idea', 'draft', 'canon', 'discarded']);
    expect(sidebarCanonStatuses(null, 'hidden')).toEqual(['idea', 'draft', 'canon']);
    expect(sidebarCanonStatuses(['idea'], 'hidden')).toEqual(['idea']);
  });

  it('follows Appearance again once the selection is back at the default', () => {
    // Idea off and on again while Discarded Entries are dimmed, then Appearance goes to "Hidden".
    const stored = filterToStore(['idea', 'draft', 'canon', 'discarded'], 'dimmed');
    expect(stored).toBeNull();
    expect(sidebarCanonStatuses(filterAfterModeChange(stored, 'hidden'), 'hidden')).not.toContain('discarded');
    expect(filterToStore(['idea', 'draft', 'canon', 'discarded'], 'hidden')).toEqual(['idea', 'draft', 'canon', 'discarded']);
  });

  it('takes Discarded out of or into a selection when Appearance changes, and keeps the rest', () => {
    expect(filterAfterModeChange(['draft', 'discarded'], 'hidden')).toEqual(['draft']);
    expect(filterAfterModeChange(['draft'], 'dimmed')).toEqual(['draft', 'discarded']);
    expect(filterAfterModeChange(['idea', 'draft', 'canon'], 'dimmed')).toBeNull();
    // A selection of Discarded alone would leave an empty sidebar.
    expect(filterAfterModeChange(['discarded'], 'hidden')).toBeNull();
  });
});
