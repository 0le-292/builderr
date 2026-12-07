import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { CERTAINTIES } from '../../../shared/api';
import { t } from '../i18n/i18n';
import { Button, CertaintyLine } from './components';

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

export function useDiagramCenter({
  canvas, stage, center, cardHeight, includeStageTop = true, layoutKey,
}: {
  canvas: RefObject<HTMLDivElement | null>;
  stage: RefObject<HTMLDivElement | null>;
  center: { x: number; y: number } | undefined;
  cardHeight: number;
  includeStageTop?: boolean;
  layoutKey?: string;
}) {
  const previousCenter = useRef<{ x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const scroll = canvas.current;
    if (!center || !scroll || !stage.current) return;
    const at = {
      x: center.x + stage.current.offsetLeft,
      y: center.y + (includeStageTop ? stage.current.offsetTop : 0),
    };
    const previous = previousCenter.current;
    if (previous) {
      scroll.scrollLeft += at.x - previous.x;
      scroll.scrollTop += at.y - previous.y;
    } else {
      scroll.scrollLeft = at.x - scroll.clientWidth / 2;
      if (at.y + cardHeight > scroll.clientHeight) scroll.scrollTop = at.y - scroll.clientHeight / 2;
    }
    previousCenter.current = at;
  }, [canvas, stage, center, cardHeight, includeStageTop, layoutKey]);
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
