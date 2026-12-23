import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { CERTAINTIES } from '../../../shared/api';
import { t } from '../i18n/i18n';
import { Button, CertaintyLine } from './components';
import { zoomDiagramAt, type DiagramPoint, type DiagramViewport, type LabelSize } from './diagram-zoom';

export function DepthControl({ label, less, more, depth, max, disabled, onChange }: {
  label: string;
  less: string;
  more: string;
  depth: number | undefined;
  max: number;
  disabled: boolean;
  onChange: (depth: number) => void;
}) {
  return (
    <div className="network-levels family-depth" role="group" aria-label={label}>
      <span className="network-level text-ui">{label}</span>
      <Button variant="ghost" size="sm" icon="minus" iconOnly disabled={disabled || !depth} onClick={() => onChange(depth! - 1)}>{less}</Button>
      <span className={`network-level text-ui${depth === 0 ? ' is-zero' : ''}`} aria-live="polite">{depth}</span>
      <Button variant="ghost" size="sm" icon="plus" iconOnly disabled={disabled || depth === undefined || depth >= max} onClick={() => onChange(depth! + 1)}>{more}</Button>
    </div>
  );
}

export function DiagramLegend({ children }: { children?: ReactNode }) {
  return (
    <ul className="network-legend family-legend text-caption">
      {CERTAINTIES.map((certainty) => (
        <li key={certainty}><CertaintyLine certainty={certainty} />{t(`certainty.${certainty}`)}</li>
      ))}
      {children}
    </ul>
  );
}

export function DiagramStage({ stage, width, height, children }: {
  stage: RefObject<HTMLDivElement | null>;
  width: number;
  height: number;
  children: ReactNode;
}) {
  return (
    <div className="family-sheet">
      <div className="family-stage" ref={stage} style={{ width, height }}>{children}</div>
    </div>
  );
}

/**
 * How large every line caption (`data-line-caption`) of the drawing really is, localized dates and
 * certainty included, so the layout can make room for it. `data` is what the captions are drawn from.
 */
export function useLabelSizes(stage: RefObject<HTMLElement | null>, data: unknown): ReadonlyMap<string, LabelSize> {
  const [sizes, setSizes] = useState<ReadonlyMap<string, LabelSize>>(() => new Map());
  useLayoutEffect(() => {
    if (!stage.current) return;
    const captions = stage.current.querySelectorAll<HTMLElement>('[data-line-caption]');
    const measure = () => {
      const current = new Map([...captions].map((caption) => {
        const { width, height } = caption.getBoundingClientRect();
        return [caption.dataset.lineCaption!, { width: Math.ceil(width / caption.currentCSSZoom), height: Math.ceil(height / caption.currentCSSZoom) }];
      }));
      setSizes((previous) => previous.size === current.size && [...current].every(([id, { width, height }]) => {
        const known = previous.get(id);
        return known?.width === width && known.height === height;
      }) ? previous : current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const caption of captions) observer.observe(caption);
    return () => observer.disconnect();
  }, [stage, data]);
  return sizes;
}

export function useDiagramViewport({
  canvas, stage, center, cardHeight, layoutKey, memory, memoryKey, threshold,
}: {
  canvas: RefObject<HTMLDivElement | null>;
  stage: RefObject<HTMLDivElement | null>;
  center: DiagramPoint | undefined;
  cardHeight: number;
  layoutKey?: string;
  memory: Map<string, DiagramViewport>;
  memoryKey: string;
  threshold: number;
}) {
  const previousCenter = useRef<DiagramPoint | null>(null);
  const scale = useRef(1);

  useLayoutEffect(() => {
    const scroll = canvas.current;
    const drawing = stage.current;
    if (!scroll) return;
    if (!drawing || !center) {
      const suppressZoom = (event: WheelEvent) => { if (event.ctrlKey) event.preventDefault(); };
      scroll.addEventListener('wheel', suppressZoom, { passive: false });
      return () => scroll.removeEventListener('wheel', suppressZoom);
    }

    const origin = () => {
      const area = scroll.getBoundingClientRect();
      const bounds = drawing.getBoundingClientRect();
      return { x: bounds.left - area.left, y: bounds.top - area.top };
    };
    const centerInContent = () => {
      const at = origin();
      return {
        x: at.x + scroll.scrollLeft + center.x * scale.current,
        y: at.y + scroll.scrollTop + center.y * scale.current,
      };
    };
    const save = () => {
      if (scroll.hasAttribute('data-diagram-zoomed')) {
        memory.set(memoryKey, { ...origin(), scale: scale.current });
      }
    };
    const position = (view: DiagramViewport) => {
      scale.current = view.scale;
      scroll.setAttribute('data-diagram-zoomed', '');
      drawing.style.zoom = String(view.scale);
      const at = origin();
      scroll.scrollLeft += at.x - view.x;
      scroll.scrollTop += at.y - view.y;
      save();
    };

    const previous = previousCenter.current;
    const saved = memory.get(memoryKey);
    if (!previous && saved) position(saved);

    const at = centerInContent();
    if (previous) {
      scroll.scrollLeft += at.x - previous.x;
      scroll.scrollTop += at.y - previous.y;
    } else if (!saved) {
      scroll.scrollLeft = at.x - scroll.clientWidth / 2;
      if (at.y + cardHeight > scroll.clientHeight) scroll.scrollTop = at.y - scroll.clientHeight / 2;
    }
    previousCenter.current = at;

    // React's wheel listener is passive and cannot prevent the browser's own zoom.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const area = scroll.getBoundingClientRect();
      const view = { ...origin(), scale: scale.current };
      const next = zoomDiagramAt(view, { x: event.clientX - area.left, y: event.clientY - area.top }, event.deltaY);
      if (next === view) return;
      position(next);
      previousCenter.current = centerInContent();
    };
    scroll.addEventListener('wheel', onWheel, { passive: false });
    scroll.addEventListener('scroll', save, { passive: true });
    return () => {
      scroll.removeEventListener('wheel', onWheel);
      scroll.removeEventListener('scroll', save);
    };
  }, [canvas, stage, center, cardHeight, layoutKey, memory, memoryKey]);

  return useDiagramPan(threshold);
}

export function useDiagramPan(threshold: number) {
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const preventClick = useRef(false);

  const pointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };
  return {
    dragging,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 || drag.current) return;
        preventClick.current = false;
        drag.current = {
          id: e.pointerId, x: e.clientX, y: e.clientY,
          left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop, moved: false,
        };
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        const active = drag.current;
        if (!active || active.id !== e.pointerId) return;
        const x = e.clientX - active.x;
        const y = e.clientY - active.y;
        if (!active.moved && Math.hypot(x, y) < threshold) return;
        if (!active.moved) {
          active.moved = true;
          preventClick.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }
        e.currentTarget.scrollLeft = active.left - x;
        e.currentTarget.scrollTop = active.top - y;
      },
      onPointerUp: pointerEnd,
      onPointerLeave: (e: PointerEvent<HTMLDivElement>) => { if (!drag.current?.moved) pointerEnd(e); },
      onPointerCancel: pointerEnd,
      onLostPointerCapture: pointerEnd,
      onClickCapture: (e: MouseEvent<HTMLDivElement>) => {
        if (e.detail && preventClick.current) {
          preventClick.current = false;
          e.stopPropagation();
        }
      },
    },
  };
}
