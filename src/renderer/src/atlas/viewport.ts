import { useLayoutEffect, useRef, useState } from 'react';
import { useDiagramPan } from '../ui/DiagramControls';
import { zoomDiagramAt } from '../ui/diagram-zoom';
import type { MarkerPosition } from '../../../shared/maps';

export function useAtlasViewport(width: number, height: number) {
  const canvas = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [minimum, setMinimum] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const scale = Math.max(minimum, zoom ?? 0);
  const [metrics] = useState(() => {
    const css = getComputedStyle(document.documentElement);
    return { diameter: parseFloat(css.getPropertyValue('--size-control')), threshold: parseFloat(css.getPropertyValue('--space-1')) };
  });
  const pan = useDiagramPan(metrics.threshold);
  const pending = useRef<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const node = canvas.current!;
    const observer = new ResizeObserver(() => {
      setMinimum(Math.min(2, node.clientWidth / width, node.clientHeight / height));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [width, height]);

  useLayoutEffect(() => {
    if (pending.current) {
      canvas.current!.scrollTo(pending.current);
      pending.current = null;
    }
  }, [scale]);

  const change = (delta: number, focus?: MarkerPosition, pointer?: MarkerPosition) => {
    const node = canvas.current!;
    const bounds = node.getBoundingClientRect();
    const image = sheet.current!.getBoundingClientRect();
    const at = pointer ?? { x: bounds.width / 2, y: bounds.height / 2 };
    const view = { x: image.left - bounds.left, y: image.top - bounds.top, scale };
    if (focus) {
      view.x = at.x - focus.x * image.width;
      view.y = at.y - focus.y * image.height;
    }
    const next = zoomDiagramAt(view, at, delta, minimum);
    if (next === view) return;
    pending.current = { left: -next.x, top: -next.y };
    setZoom(next.scale === minimum ? null : next.scale);
  };

  useLayoutEffect(() => {
    const node = canvas.current!;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = node.getBoundingClientRect();
      change(event.deltaY, undefined, { x: event.clientX - bounds.left, y: event.clientY - bounds.top });
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  });

  return { canvas, sheet, pan, scale, minimum, diameter: metrics.diameter, change, fit: () => setZoom(null) };
}
