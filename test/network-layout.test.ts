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
