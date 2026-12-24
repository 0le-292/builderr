import { describe, expect, it } from 'vitest';
import type { Certainty, EntryNeighborhood, NetworkFilter, NetworkLine } from '../src/shared/api';
import { foldLevel, shownLevel, unfoldLevel, visibleNetwork } from '../src/renderer/src/network/graph';

const entry = (name: string) => ({ id: name, typeId: 'character', name });
const rel = (id: string, typeId: string, sourceId: string, targetId: string, certainty: Certainty = 'confirmed', appliesAtPresent = true): NetworkLine =>
  ({ kind: 'relation', id, typeId, sourceId, targetId, certainty, role: '', parentage: null, appliesAtPresent });
const groups: Record<string, string> = { 'parent-of': 'family', 'member-of': 'organization', 'allied-with': 'diplomacy' };
const groupOf = (typeId: string) => groups[typeId];
const all: NetworkFilter = { hideUncertain: false, groupIds: null, mentions: false };

// Kira's network, then the Rebellion unfolded.
const kira: EntryNeighborhood = {
  entryId: 'Kira',
  entries: ['Kira', 'Mara', 'Rebellion'].map(entry),
  lines: [rel('r1', 'parent-of', 'Mara', 'Kira'), rel('r2', 'member-of', 'Kira', 'Rebellion', 'rumor'), rel('r3', 'member-of', 'Mara', 'Rebellion')],
};
const rebellion: EntryNeighborhood = {
  entryId: 'Rebellion',
  entries: ['Kira', 'Mara', 'Rebellion', 'Tovan', 'Free Worlds'].map(entry),
  lines: [
    rel('r2', 'member-of', 'Kira', 'Rebellion', 'rumor'),
    rel('r3', 'member-of', 'Mara', 'Rebellion'),
    rel('r4', 'member-of', 'Tovan', 'Rebellion'),
    rel('r5', 'allied-with', 'Free Worlds', 'Rebellion', 'disputed'),
  ],
};
const ids = (v: ReturnType<typeof visibleNetwork>) => ({
  entries: v.entries.map((n) => n.id).sort(),
  lines: v.lines.map((l) => (l.kind === 'relation' ? l.id : `${l.sourceId}>${l.targetId}`)).sort(),
});

describe('What the Network shows', () => {
  it('draws recurring Relations as one line and uses the visible Relation at the Present', () => {
    const past = rel('past', 'member-of', 'Kira', 'Rebellion', 'confirmed', false);
    const current = rel('current', 'member-of', 'Kira', 'Rebellion', 'rumor');
    const part = { ...kira, lines: [past, current] };
    expect(visibleNetwork('Kira', [part], all, groupOf).lines).toEqual([current]);
    expect(visibleNetwork('Kira', [part], { ...all, hideUncertain: true }, groupOf).lines).toEqual([past]);
  });
  it('joins unfolded Entries without doubling Entries or lines', () => {
    expect(ids(visibleNetwork('Kira', [kira, rebellion], all, groupOf))).toEqual({
      entries: ['Free Worlds', 'Kira', 'Mara', 'Rebellion', 'Tovan'],
      lines: ['r1', 'r2', 'r3', 'r4', 'r5'],
    });
  });

  it('hides rumors and disputes, and the Entries only reachable through them', () => {
    expect(ids(visibleNetwork('Kira', [kira, rebellion], { ...all, hideUncertain: true }, groupOf))).toEqual({
      // The Rebellion stays: Mara is a confirmed member. The Free Worlds hang on a dispute.
      entries: ['Kira', 'Mara', 'Rebellion', 'Tovan'],
      lines: ['r1', 'r3', 'r4'],
    });
  });

  it('shows one Relation Group only', () => {
    expect(ids(visibleNetwork('Kira', [kira, rebellion], { ...all, groupIds: ['family'] }, groupOf))).toEqual({
      entries: ['Kira', 'Mara'],
      lines: ['r1'],
    });
  });

  it('shows Mentions only when switched on', () => {
    const withMention: EntryNeighborhood = {
      entryId: 'Kira',
      entries: [...kira.entries, entry('Saga')],
      lines: [...kira.lines, { kind: 'mention', sourceId: 'Saga', targetId: 'Kira' }],
    };
    expect(ids(visibleNetwork('Kira', [withMention], all, groupOf)).entries).not.toContain('Saga');
    expect(ids(visibleNetwork('Kira', [withMention], { ...all, mentions: true, groupIds: ['family'] }, groupOf))).toEqual({
      entries: ['Kira', 'Mara', 'Saga'],
      lines: ['Saga>Kira', 'r1'],
    });
  });
});

describe('Levels of the Network (Issue #53)', () => {
  // Kira – Rebellion – Tovan – Free Worlds, one ring at a time.
  const chain = (...names: string[]): EntryNeighborhood[] =>
    names.map((name, i) => ({
      entryId: name,
      entries: [names[i - 1], name, names[i + 1]].filter((n): n is string => n !== undefined).map(entry),
      lines: [i > 0 ? rel(`${names[i - 1]}-${name}`, 'member-of', names[i - 1]!, name) : null, i < names.length - 1 ? rel(`${name}-${names[i + 1]}`, 'member-of', name, names[i + 1]!) : null].filter((l): l is NetworkLine => l !== null),
    }));
  const names = ['Kira', 'Rebellion', 'Tovan', 'Free Worlds'];
  const shown = (unfolded: string[]) => visibleNetwork('Kira', chain(...names).filter((p) => unfolded.includes(p.entryId)), all, groupOf);

  it('"+" unfolds every shown Entry, so one more ring appears', () => {
    let unfolded = ['Kira'];
    expect(shownLevel('Kira', unfolded, shown(unfolded))).toBe(1);
    unfolded = unfoldLevel(unfolded, shown(unfolded));
    expect(unfolded).toEqual(['Kira', 'Rebellion']);
    expect(shownLevel('Kira', unfolded, shown(unfolded))).toBe(2);
    unfolded = unfoldLevel(unfolded, shown(unfolded));
    expect(ids(shown(unfolded)).entries).toEqual(['Free Worlds', 'Kira', 'Rebellion', 'Tovan']);
  });

  it('"−" folds the ring farthest out, also one unfolded by hand, never the start Entry', () => {
    const unfolded = ['Kira', 'Rebellion', 'Tovan'];
    expect(foldLevel('Kira', unfolded, shown(unfolded))).toEqual(['Kira', 'Rebellion']);
    expect(foldLevel('Kira', ['Kira', 'Rebellion'], shown(['Kira', 'Rebellion']))).toEqual(['Kira']);
    expect(foldLevel('Kira', ['Kira'], shown(['Kira']))).toEqual(['Kira']);
  });
});
