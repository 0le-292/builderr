import { describe, expect, it } from 'vitest';
import { zoomDiagramAt } from '../src/renderer/src/ui/diagram-zoom';

describe('Diagram zoom', () => {
  const view = { x: -180, y: 120, scale: 1 };
  const pointer = { x: 340, y: 260 };

  it('limits the scale to 10–200% and stops moving the diagram at each limit', () => {
    const smallest = zoomDiagramAt(view, pointer, 10_000);
    const largest = zoomDiagramAt(view, pointer, -10_000);
    expect(smallest.scale).toBe(0.1);
    expect(largest.scale).toBe(2);
    expect(zoomDiagramAt(smallest, pointer, 500)).toEqual(smallest);
    expect(zoomDiagramAt(largest, pointer, -500)).toEqual(largest);
  });

  it.each([-10_000, -300, 300, 10_000])('keeps the diagram point below the cursor for wheel delta %d', (delta) => {
    const start = { ...view, scale: 1.4 };
    const next = zoomDiagramAt(start, pointer, delta);
    expect(next.scale > start.scale).toBe(delta < 0);
    expect((pointer.x - next.x) / next.scale).toBeCloseTo((pointer.x - start.x) / start.scale);
    expect((pointer.y - next.y) / next.scale).toBeCloseTo((pointer.y - start.y) / start.scale);
  });
});
