import { describe, expect, it } from 'vitest';
import { NetworkLayout } from '../src/renderer/src/network/layout';

const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('Network layout', () => {
  it('spreads a network out without overlapping Entries and comes to rest', () => {
    const layout = new NetworkLayout();
    const entries = ['Kira', 'Mara', 'Rebellion', 'Kethra IV', 'Tovan', 'Free Worlds', 'Saga'].map((id) => ({ id, radius: 50 }));
    const lines: Array<[string, string]> = [['Mara', 'Kira'], ['Kira', 'Rebellion'], ['Kira', 'Kethra IV'], ['Mara', 'Rebellion'], ['Tovan', 'Rebellion'], ['Free Worlds', 'Rebellion'], ['Saga', 'Kira']];
    layout.update(entries, lines, () => 'Kira');

    expect(layout.settle(1000)).toBe(true);
    for (const a of entries)
      for (const b of entries)
        if (a.id < b.id) expect(distance(layout.position(a.id)!, layout.position(b.id)!)).toBeGreaterThanOrEqual(99);
    // Linked Entries stay close enough to read the network.
    for (const [a, b] of lines) expect(distance(layout.position(a)!, layout.position(b)!)).toBeLessThan(400);
  });

  it('keeps a dragged Entry where it was dropped and places unfolded Entries next to their Entry', () => {
    const layout = new NetworkLayout();
    layout.update([{ id: 'Kira', radius: 40 }, { id: 'Mara', radius: 40 }], [['Kira', 'Mara']], () => 'Kira');
    layout.settle(1000);
    layout.drag('Mara', 600, -300);
    layout.drop('Mara');

    layout.update(
      [{ id: 'Kira', radius: 40 }, { id: 'Mara', radius: 40 }, { id: 'Neri', radius: 40 }],
      [['Kira', 'Mara'], ['Mara', 'Neri']],
      () => 'Mara',
    );
    expect(distance(layout.position('Neri')!, { x: 600, y: -300 })).toBeLessThan(250);
    layout.settle(1000);
    expect(layout.position('Mara')).toMatchObject({ x: 600, y: -300 });
  });
});

describe('Network layout kept across a restart (Issue #53)', () => {
  const kira = [{ id: 'Kira', radius: 40 }, { id: 'Mara', radius: 40 }, { id: 'Rebellion', radius: 40 }];
  const lines: Array<[string, string]> = [['Kira', 'Mara'], ['Kira', 'Rebellion']];

  it('puts a kept arrangement back exactly and leaves it at rest', () => {
    const first = new NetworkLayout();
    first.update(kira, lines, () => 'Kira');
    first.settle(1000);
    first.drag('Mara', 500, 200);
    first.drop('Mara');
    first.settle(1000);
    const kept = first.snapshot();
    expect(kept.Mara).toEqual({ x: 500, y: 200, fixed: true });

    const second = new NetworkLayout();
    second.restore(kept);
    second.update(kira, lines, () => 'Kira');
    expect(second.settled).toBe(true);
    for (const { id } of kira) expect(second.position(id)).toEqual({ x: kept[id]!.x, y: kept[id]!.y });
    // The boxes get their measured size: nothing that was apart moves.
    second.update(kira.map((e) => ({ ...e, radius: 45 })), lines, () => 'Kira');
    expect(second.position('Rebellion')).toEqual({ x: kept.Rebellion!.x, y: kept.Rebellion!.y });
    // Dragged Entries stay dragged: they do not move when the rest arranges again.
    second.update([...kira, { id: 'Tovan', radius: 40 }], [...lines, ['Rebellion', 'Tovan']], () => 'Rebellion');
    second.settle(1000);
    expect(second.position('Mara')).toEqual({ x: 500, y: 200 });
  });

  it('forgets everything on reset, also dragged places', () => {
    const layout = new NetworkLayout();
    layout.update(kira, lines, () => 'Kira');
    layout.drag('Mara', 900, 900);
    layout.reset();
    layout.update(kira, lines, () => 'Kira');
    layout.settle(1000);
    expect(layout.snapshot().Mara!.fixed).toBe(false);
    expect(distance(layout.position('Mara')!, { x: 900, y: 900 })).toBeGreaterThan(500);
  });
});
