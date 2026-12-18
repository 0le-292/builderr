import { useLayoutEffect, useRef, useState } from 'react';
import { useDiagramPan } from '../ui/DiagramControls';
import { useScrollingClass } from '../ui/components';
import { zoomDiagramAt, type DiagramPoint } from '../ui/diagram-zoom';
import type { MarkerPosition } from '../../../shared/maps';

export function useAtlasViewport(width: number, height: number) {
  const canvas = useScrollingClass<HTMLDivElement>();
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
    let previousWidth = node.offsetWidth;
    const observer = new ResizeObserver(() => {
      // Fit against the available space, including the scrollbars that disappear at fit.
      setMinimum(Math.min(2, node.offsetWidth / width, node.offsetHeight / height));
      // Keep the same centre as the side panel opens or closes. Never hide a newly
      // selected marker behind the panel when it was near the right edge.
      const change = previousWidth - node.offsetWidth;
      previousWidth = node.offsetWidth;
      if (!change || node.scrollWidth <= node.clientWidth) return;
      let shift = change / 2;
      const selected = node.querySelector('.atlas-marker[aria-pressed="true"]');
      if (change > 0 && selected) {
        const marker = selected.getBoundingClientRect();
        const x = marker.left - node.getBoundingClientRect().left + marker.width / 2;
        if (x >= 0 && x <= node.clientWidth + change) {
          const margin = Math.min(marker.width, node.clientWidth / 2);
          shift = Math.min(x - margin, Math.max(shift, x + margin - node.clientWidth));
        }
      }
      node.scrollLeft += shift;
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [canvas, width, height]);

  useLayoutEffect(() => {
    if (pending.current) {
      canvas.current!.scrollTo(pending.current);
      pending.current = null;
    }
  }, [scale]);

  const change = (delta: number, focus?: MarkerPosition, pointer?: DiagramPoint) => {
    if (!scale) return;
    const node = canvas.current!;
    const bounds = node.getBoundingClientRect();
    const image = sheet.current!.getBoundingClientRect();
    const at = pointer ?? { x: node.clientWidth / 2, y: node.clientHeight / 2 };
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
