// The Network (M2.4): an Entry and its neighbors as a graph. A click on a node brings that
// Entry's neighbors in, a double-click opens it. Nodes can be dragged; the view zooms with
// the wheel and moves by dragging the empty space. The arrangement comes about by itself
// (network/layout.ts) and is not stored. No Relations are made here.
// The line style shows the Certainty only; the label appears when the mouse is over a line.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { EntryNeighborhood, EntryTypeInfo, NetworkLink, NetworkNode, WorldRelationTypes } from '../../../shared/api';
import { api, codeOf } from '../api/client';
import { errorText, relationGroupLabel, relationLabel, t, typeLabel } from '../i18n/i18n';
import { linkKey, visibleNetwork, type NetworkFilter } from '../network/graph';
import { NetworkLayout, type LayoutPoint } from '../network/layout';
import { Button, Icon, MenuItem, TypeIcon, useMenu } from '../ui/components';

/** What the Network around one Entry keeps while the World is open, so Back returns to it as it was. */
export interface NetworkMemory {
  unfolded: string[];
  filter: NetworkFilter;
  view: View | null;
  layout: NetworkLayout;
}

export function newNetworkMemory(rootId: string): NetworkMemory {
  return { unfolded: [rootId], filter: { hideUncertain: false, groupId: null, mentions: false }, view: null, layout: new NetworkLayout() };
}

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface Props {
  worldId: string;
  rootId: string;
  types: Map<string, EntryTypeInfo>;
  memory: NetworkMemory;
  /** Changes when Relations or Entries changed elsewhere (e.g. an Entry went to the Trash). */
  revision: number;
  onOpenEntry: (id: string) => void;
}

const ZOOM_MIN = 0.2;
const ZOOM_MAX = 3;
/** A press that moves less than this is a click, not a drag. */
const DRAG_THRESHOLD = 4;
/** Simulation steps per drawn frame. */
const STEPS_PER_FRAME = 2;

type Gesture =
  | { kind: 'node'; id: string; x: number; y: number; moved: boolean }
  | { kind: 'pan'; x: number; y: number; view: View };

export function NetworkPage({ worldId, rootId, types, memory, revision, onOpenEntry }: Props) {
  const [catalog, setCatalog] = useState<WorldRelationTypes | null>(null);
  const [parts, setParts] = useState<Map<string, EntryNeighborhood>>(new Map());
  const [unfolded, setUnfolded] = useState(memory.unfolded);
  const [filter, setFilter] = useState(memory.filter);
  const [view, setView] = useState<View | null>(memory.view);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [, setFrame] = useState(0);
  const [hoverLink, setHoverLink] = useState<string | null>(null);
  const [hoverNode, setHoverNode] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());
  const sizes = useRef(new Map<string, { w: number; h: number }>());
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const running = useRef(false);
  const layout = memory.layout;
  const groupMenu = useMenu();

  useEffect(() => {
    memory.unfolded = unfolded;
    memory.filter = filter;
    memory.view = view;
  }, [memory, unfolded, filter, view]);

  useEffect(() => {
    api.relationTypes(worldId).then(setCatalog, (err) => setError(errorText(codeOf(err))));
  }, [worldId, retry]);

  // The neighborhood of every unfolded Entry, again after changes elsewhere.
  const partKey = (id: string) => `${id}|${filter.mentions ? 'm' : ''}`;
  const [fetched, setFetched] = useState(revision);
  useEffect(() => {
    if (fetched !== revision) {
      setFetched(revision);
      setParts(new Map());
    }
  }, [fetched, revision]);
  useEffect(() => {
    let alive = true;
    const missing = unfolded.filter((id) => !parts.has(partKey(id)));
    for (const id of missing) {
      api.network(worldId, id, filter.mentions).then(
        (part) => alive && setParts((current) => new Map(current).set(partKey(id), part)),
        (err) => {
          if (!alive) return;
          // An unfolded neighbor that went to the Trash meanwhile is simply folded again.
          if (id !== rootId && codeOf(err) === 'entry_not_found') setUnfolded((list) => list.filter((x) => x !== id));
          else setError(errorText(codeOf(err)));
        },
      );
    }
    return () => {
      alive = false;
    };
    // partKey only depends on filter.mentions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, rootId, unfolded, parts, filter.mentions, retry]);

  const groupOf = useMemo(() => {
    const byType = new Map(catalog?.types.map((type) => [type.id, type.groupId]));
    return (typeId: string) => byType.get(typeId);
  }, [catalog]);
  const loaded = unfolded.map((id) => parts.get(partKey(id))).filter((p): p is EntryNeighborhood => p !== undefined);
  const visible = useMemo(() => visibleNetwork(rootId, loaded, filter, groupOf), [rootId, loaded.length, parts, filter, groupOf]); // eslint-disable-line react-hooks/exhaustive-deps
  const nodeById = useMemo(() => new Map(visible.nodes.map((n) => [n.id, n])), [visible]);
  const ready = catalog !== null && parts.has(partKey(rootId));

  // Which unfolded Entry brought a node in first: new nodes appear next to it.
  const anchors = useMemo(() => {
    const result = new Map<string, string>();
    for (const id of unfolded) for (const n of parts.get(partKey(id))?.nodes ?? []) if (!result.has(n.id)) result.set(n.id, id);
    return result;
  }, [unfolded, parts]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- The simulation runs frame by frame until it rests ---
  const run = useCallback(() => {
    if (running.current) return;
    running.current = true;
    const frame = () => {
      let moving = false;
      for (let i = 0; i < STEPS_PER_FRAME; i++) moving = layout.tick();
      setFrame((n) => n + 1);
      if (moving) requestAnimationFrame(frame);
      else running.current = false;
    };
    requestAnimationFrame(frame);
  }, [layout]);

  const syncLayout = useCallback(() => {
    layout.update(
      visible.nodes.map((n) => ({ id: n.id, radius: radiusOf(n, sizes.current.get(n.id)) })),
      visible.links.map((l) => [l.sourceId, l.targetId] as [string, string]),
      (id) => anchors.get(id),
    );
    run();
  }, [layout, visible, anchors, run]);
  useEffect(() => {
    if (ready) syncLayout();
  }, [ready, syncLayout]);

  // Real node sizes, measured after drawing: arrows stop at the node's edge, nodes keep apart.
  useLayoutEffect(() => {
    let changed = false;
    for (const [id, el] of nodeRefs.current) {
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      const known = sizes.current.get(id);
      if (!known || known.w !== size.w || known.h !== size.h) {
        sizes.current.set(id, size);
        changed = true;
      }
    }
    if (changed && ready) syncLayout();
  });

  // --- View: start centred, fit once the first arrangement rests ---
  const fit = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || visible.nodes.length === 0) return;
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const n of visible.nodes) {
      const p = layout.position(n.id);
      const s = sizes.current.get(n.id) ?? { w: 0, h: 0 };
      if (!p) continue;
      minX = Math.min(minX, p.x - s.w / 2);
      maxX = Math.max(maxX, p.x + s.w / 2);
      minY = Math.min(minY, p.y - s.h / 2);
      maxY = Math.max(maxY, p.y + s.h / 2);
    }
    const margin = cssPx(canvas, '--space-12');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const zoom = clamp(Math.min((width - 2 * margin) / Math.max(maxX - minX, 1), (height - 2 * margin) / Math.max(maxY - minY, 1), 1), ZOOM_MIN, ZOOM_MAX);
    setView({ zoom, x: width / 2 - ((minX + maxX) / 2) * zoom, y: height / 2 - ((minY + maxY) / 2) * zoom });
  }, [layout, visible]);

  const fitted = useRef(memory.view !== null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!view && canvas) setView({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2, zoom: 1 });
    if (ready && !fitted.current && layout.settled) {
      fitted.current = true;
      fit();
    }
  });

  // --- Mouse: drag nodes, move and zoom the view ---
  const toWorld = (clientX: number, clientY: number): LayoutPoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const v = view ?? { x: 0, y: 0, zoom: 1 };
    return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
  };

  const onNodeDown = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { kind: 'node', id, x: e.clientX, y: e.clientY, moved: false };
  };
  const onCanvasDown = (e: ReactPointerEvent) => {
    if (e.button !== 0 || !view) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { kind: 'pan', x: e.clientX, y: e.clientY, view };
  };
  const onMove = (e: ReactPointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pan') {
      setView({ ...g.view, x: g.view.x + e.clientX - g.x, y: g.view.y + e.clientY - g.y });
      return;
    }
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < DRAG_THRESHOLD) return;
    g.moved = true;
    const p = toWorld(e.clientX, e.clientY);
    layout.drag(g.id, p.x, p.y);
    run();
  };
  const onUp = () => {
    const g = gesture.current;
    gesture.current = null;
    if (g?.kind === 'node' && g.moved) {
      layout.drop(g.id);
      suppressClick.current = true;
    }
  };

  // Wheel zoom around the mouse. Not a React handler: it must be able to stop the page from scrolling.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      setView((v) => {
        if (!v) return v;
        const zoom = clamp(v.zoom * Math.exp(-e.deltaY * 0.0015), ZOOM_MIN, ZOOM_MAX);
        return { zoom, x: cx - ((cx - v.x) * zoom) / v.zoom, y: cy - ((cy - v.y) * zoom) / v.zoom };
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const unfold = (id: string) => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    setUnfolded((list) => (list.includes(id) ? list : [...list, id]));
  };

  // --- Drawing ---
  const rootNode = nodeById.get(rootId) ?? parts.get(partKey(rootId))?.nodes.find((n) => n.id === rootId);
  const rootType = rootNode ? types.get(rootNode.typeId) : undefined;
  const typeById = new Map(catalog?.types.map((type) => [type.id, type]));
  const arrow = canvasRef.current ? cssPx(canvasRef.current, '--network-arrow') : 0;
  const filtered = filter.hideUncertain || filter.groupId !== null;
  const lonely = ready && visible.nodes.length <= 1;

  // Several lines between the same two Entries bend apart so each can be seen and pointed at.
  const lines = useMemo(() => {
    const pairs = new Map<string, NetworkLink[]>();
    for (const l of visible.links) {
      const key = [l.sourceId, l.targetId].sort().join('|');
      pairs.set(key, [...(pairs.get(key) ?? []), l]);
    }
    return visible.links.map((l) => {
      const siblings = pairs.get([l.sourceId, l.targetId].sort().join('|'))!;
      return { link: l, bend: siblings.indexOf(l) - (siblings.length - 1) / 2 };
    });
  }, [visible]);

  const describe = (l: NetworkLink): { line: string; details: string } => {
    const source = nodeById.get(l.sourceId)?.name ?? '';
    const target = nodeById.get(l.targetId)?.name ?? '';
    if (l.kind === 'mention') return { line: t('network.mentionLine', { source, target }), details: '' };
    const type = typeById.get(l.typeId);
    const details = [
      l.certainty !== 'confirmed' ? t(`connections.certainty.${l.certainty}`) : '',
      // Like on the entry page: only a Parentage other than biological is worth a word.
      l.parentage && l.parentage !== 'biological' ? t(`connections.parentage.${l.parentage}`) : '',
      l.role,
    ].filter(Boolean);
    return {
      line: t('network.relationLine', { source, target, label: type ? relationLabel(type, 'forward') : '' }),
      details: details.join(t('network.detailsSeparator')),
    };
  };

  const hovered = lines.find(({ link }) => linkKey(link) === hoverLink);
  const tooltip = hovered && view ? (() => {
    const g = geometry(hovered.link, hovered.bend);
    if (!g) return null;
    return { ...describe(hovered.link), x: view.x + g.mid.x * view.zoom, y: view.y + g.mid.y * view.zoom };
  })() : null;

  function geometry(l: NetworkLink, bend: number) {
    const p = layout.position(l.sourceId);
    const q = layout.position(l.targetId);
    if (!p || !q) return null;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const length = Math.max(Math.hypot(dx, dy), 1);
    const spread = cssPx(canvasRef.current!, '--space-6');
    const c = { x: (p.x + q.x) / 2 - (dy / length) * bend * spread * 2, y: (p.y + q.y) / 2 + (dx / length) * bend * spread * 2 };
    const start = edge(c, p, sizes.current.get(l.sourceId));
    const end = edge(c, q, sizes.current.get(l.targetId));
    // The middle of the curve, where the label appears.
    const mid = { x: (start.x + 2 * c.x + end.x) / 4, y: (start.y + 2 * c.y + end.y) / 4 };
    return { start, c, end, mid };
  }

  const groups = catalog?.groups ?? [];
  const groupName = filter.groupId ? groups.find((g) => g.id === filter.groupId) : undefined;

  return (
    <div className="network-page">
      <header className="network-head">
        <h1 className="network-title text-title">
          {rootType && <TypeIcon type={rootType.baseType} />}
          <span>{t('network.title', { name: rootNode?.name ?? '' })}</span>
        </h1>
        <div className="network-tools">
          <div className="menu-anchor" ref={groupMenu.ref}>
            <Button
              variant="ghost"
              size="sm"
              icon="chevron-down"
              className={filter.groupId ? 'is-on' : undefined}
              aria-haspopup="menu"
              aria-expanded={groupMenu.open}
              aria-label={t('network.group')}
              onClick={() => groupMenu.setOpen(!groupMenu.open)}
            >
              {groupName ? relationGroupLabel(groupName) : t('network.allGroups')}
            </Button>
            {groupMenu.open && (
              <div className="menu menu-start" role="menu" aria-label={t('network.group')}>
                {[null, ...groups.map((g) => g.id)].map((id) => {
                  const group = groups.find((g) => g.id === id);
                  return (
                    <MenuItem
                      key={id ?? 'all'}
                      single
                      checked={filter.groupId === id}
                      onSelect={() => {
                        groupMenu.setOpen(false);
                        setFilter({ ...filter, groupId: id });
                      }}
                    >
                      {group ? relationGroupLabel(group) : t('network.allGroups')}
                    </MenuItem>
                  );
                })}
              </div>
            )}
          </div>
          <Toggle on={filter.hideUncertain} onChange={(on) => setFilter({ ...filter, hideUncertain: on })}>
            {t('network.hideUncertain')}
          </Toggle>
          <Toggle on={filter.mentions} onChange={(on) => setFilter({ ...filter, mentions: on })}>
            {t('network.mentions')}
          </Toggle>
          <Button variant="ghost" size="sm" onClick={fit}>
            {t('network.fit')}
          </Button>
          <Legend mentions={filter.mentions} />
        </div>
        <p className="network-hint text-caption">{t('network.hint')}</p>
      </header>

      <div
        ref={canvasRef}
        className="network-canvas"
        role="application"
        aria-label={t('network.canvas', { name: rootNode?.name ?? '' })}
        data-settled={ready && layout.settled ? 'true' : 'false'}
        onPointerDown={onCanvasDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {error ? (
          <div className="network-note text-ui" role="alert">
            <span>{t('network.loadError')} {error}</span>
            <Button variant="ghost" size="sm" onClick={() => { setError(null); setRetry((n) => n + 1); }}>
              {t('network.retry')}
            </Button>
          </div>
        ) : lonely && rootNode ? (
          <p className="network-note text-ui">{filtered ? t('network.nothingShown') : t('network.noRelations', { name: rootNode.name })}</p>
        ) : null}

        {ready && view && (
          <div className="network-stage" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
            <svg className="network-lines" aria-hidden="true">
              {lines.map(({ link, bend }) => {
                const g = geometry(link, bend);
                if (!g) return null;
                const key = linkKey(link);
                const active = key === hoverLink || (hoverNode !== null && (link.sourceId === hoverNode || link.targetId === hoverNode));
                const d = `M ${g.start.x} ${g.start.y} Q ${g.c.x} ${g.c.y} ${g.end.x} ${g.end.y}`;
                const kind = link.kind === 'mention' ? 'network-mention' : `network-link is-${link.certainty}`;
                const directed = link.kind === 'mention' || typeById.get(link.typeId)?.directed;
                return (
                  <g key={key} className={`${kind}${active ? ' is-active' : ''}`} data-link={key}>
                    <path className="network-line" d={d} />
                    {directed && arrow > 0 && <path className="network-arrow" d={arrowHead(g.c, g.end, arrow)} />}
                    <path
                      className="network-hit"
                      d={d}
                      onPointerEnter={() => setHoverLink(key)}
                      onPointerLeave={() => setHoverLink((k) => (k === key ? null : k))}
                    />
                  </g>
                );
              })}
            </svg>
            {visible.nodes.map((n) => {
              const p = layout.position(n.id);
              const type = types.get(n.typeId);
              if (!p) return null;
              const isRoot = n.id === rootId;
              const isUnfolded = unfolded.includes(n.id);
              return (
                <button
                  key={n.id}
                  type="button"
                  ref={(el) => {
                    if (el) nodeRefs.current.set(n.id, el);
                    else nodeRefs.current.delete(n.id);
                  }}
                  className={`network-node text-ui${isRoot ? ' is-root' : ''}${isUnfolded ? ' is-unfolded' : ''}`}
                  style={{ left: p.x, top: p.y }}
                  data-entry-id={n.id}
                  aria-label={t('network.node', { name: n.name, type: type ? typeLabel(type) : '' })}
                  aria-pressed={isUnfolded}
                  onPointerDown={(e) => onNodeDown(e, n.id)}
                  onPointerEnter={() => setHoverNode(n.id)}
                  onPointerLeave={() => setHoverNode((h) => (h === n.id ? null : h))}
                  onClick={() => unfold(n.id)}
                  onDoubleClick={() => onOpenEntry(n.id)}
                >
                  {type && <TypeIcon type={type.baseType} />}
                  <span className="network-node-name">{n.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {tooltip && (
          <div className="network-tooltip" role="tooltip" style={{ left: tooltip.x, top: tooltip.y }}>
            <span className="text-ui">{tooltip.line}</span>
            {tooltip.details && <span className="network-tooltip-details text-caption">{tooltip.details}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: string }) {
  return (
    <Button variant="ghost" size="sm" icon={on ? 'check' : undefined} className={on ? 'is-on' : undefined} aria-pressed={on} onClick={() => onChange(!on)}>
      {children}
    </Button>
  );
}

/** What the line styles mean. Neutral like the lines themselves: only the style carries the Certainty. */
function Legend({ mentions }: { mentions: boolean }) {
  return (
    <ul className="network-legend text-caption">
      {(['confirmed', 'rumor', 'disputed'] as const).map((certainty) => (
        <li key={certainty} className={`wb-certainty wb-certainty-${certainty}`}>
          <svg className="wb-certainty-line" viewBox="0 0 20 8" aria-hidden="true">
            <line x1="1" y1="4" x2="19" y2="4" />
          </svg>
          <span className="wb-certainty-label">{t(`connections.certainty.${certainty}`)}</span>
        </li>
      ))}
      {mentions && (
        <li className="wb-certainty network-legend-mention">
          <svg className="wb-certainty-line" viewBox="0 0 20 8" aria-hidden="true">
            <line x1="1" y1="4" x2="19" y2="4" />
          </svg>
          <span>{t('network.legendMention')}</span>
        </li>
      )}
    </ul>
  );
}

/** Half the width of a node, as the layout keeps nodes apart. Estimated until it has been measured. */
function radiusOf(node: NetworkNode, size: { w: number; h: number } | undefined): number {
  return size ? size.w / 2 : 24 + node.name.length * 3.5;
}

/** Where a line from `from` towards the centre `to` meets the edge of the node drawn there. */
function edge(from: LayoutPoint, to: LayoutPoint, size: { w: number; h: number } | undefined): LayoutPoint {
  if (!size) return to;
  const dx = from.x - to.x;
  const dy = from.y - to.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) return to;
  const ux = dx / length;
  const uy = dy / length;
  const reach = Math.min(ux === 0 ? Infinity : size.w / 2 / Math.abs(ux), uy === 0 ? Infinity : size.h / 2 / Math.abs(uy));
  const gap = Math.min(reach + 2, length);
  return { x: to.x + ux * gap, y: to.y + uy * gap };
}

/** A small filled triangle at `tip`, pointing away from `from`. */
function arrowHead(from: LayoutPoint, tip: LayoutPoint, size: number): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.max(Math.hypot(dx, dy), 1);
  const ux = dx / length;
  const uy = dy / length;
  const bx = tip.x - ux * size;
  const by = tip.y - uy * size;
  const half = size / 2;
  return `M ${tip.x} ${tip.y} L ${bx - uy * half} ${by + ux * half} L ${bx + uy * half} ${by - ux * half} Z`;
}

/** A design variable in pixels, e.g. --space-6. */
function cssPx(el: Element, name: string): number {
  return parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
