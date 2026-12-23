// The Network (M2.4): an Entry and its neighbors as a graph. A click on an Entry unfolds it
// (brings its neighbors in), a double-click opens it; "+" and "−" unfold or fold a whole Level.
// Entries can be dragged; the view zooms with the wheel and moves by dragging the empty space.
// The arrangement comes about by itself (network/layout.ts). Unfolded Entries, switches and
// arrangement are kept per installation and come back after a restart (Issue #53); "Reset"
// starts over. No Relations are made here.
// The line style shows the Certainty only; the label appears when the mouse is over a line.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { STRUCTURE_RELATION_GROUPS, type EntryNeighborhood, type EntryTypeInfo, type NetworkFilter, type NetworkLine, type NetworkView, type WorldRelationTypes } from '../../../shared/api';
import { saveBeforeClose } from '../api/before-close';
import { api, codeOf } from '../api/client';
import { errorText, relationGroupLabel, relationLabel, t, typeLabel } from '../i18n/i18n';
import { foldLevel, lineKey, shownLevel, unfoldLevel, visibleNetwork } from '../network/graph';
import { NetworkLayout, type LayoutLine, type LayoutPoint } from '../network/layout';
import { Button, CertaintyLine, MenuItem, Toggle, TypeIcon, useMenu } from '../ui/components';

/**
 * What the Network around one Entry keeps while the World is open, so Back returns to it as it
 * was. Unfolded Entries, switches and arrangement are also saved for the next start; the view
 * (zoom, position) is not: the Network opens fitted.
 */
export interface NetworkMemory {
  unfolded: string[];
  filter: NetworkFilter;
  view: View | null;
  layout: NetworkLayout;
  /** The saved state was asked for (once per World opening). */
  restored: boolean;
  /** False when the saved state could not be read: then nothing is saved over it. */
  keep: boolean;
}

export function newNetworkMemory(rootId: string): NetworkMemory {
  return {
    unfolded: [rootId],
    filter: { hideUncertain: false, groupIds: null, mentions: false },
    view: null,
    layout: new NetworkLayout(),
    restored: false,
    keep: true,
  };
}

/** Quiet time after the last change before the Network is saved. */
const SAVE_DELAY_MS = 500;
const groupList = new Intl.ListFormat(t('app.locale'), { style: 'short' });

/** Saves waiting for their quiet time, by Network. The window does them before it closes. */
const waitingSaves = new Map<NetworkMemory, () => Promise<void>>();
const activeSaves = new Map<NetworkMemory, Promise<void>>();
saveBeforeClose(() => Promise.all([...waitingSaves.values()].map((save) => save()).concat([...activeSaves.values()])));

/** Saves a Network as it is now: what is unfolded, the switches and every place. */
function saveNetwork(worldId: string, rootId: string, memory: NetworkMemory): Promise<void> {
  waitingSaves.delete(memory);
  if (!memory.keep) return Promise.resolve();
  const view: NetworkView = { unfolded: memory.unfolded, filter: memory.filter, positions: memory.layout.snapshot() };
  // A failed save only loses the arrangement, never data of the World: no message for it.
  const pending = activeSaves.get(memory) ?? Promise.resolve();
  const save = pending.then(() => api.saveNetworkView(worldId, rootId, view)).catch(() => undefined);
  activeSaves.set(memory, save);
  void save.then(() => {
    if (activeSaves.get(memory) === save) activeSaves.delete(memory);
  });
  return save;
}

export async function prepareStructureNetwork(worldId: string, rootId: string, memory?: NetworkMemory) {
  if (memory) await (waitingSaves.get(memory)?.() ?? activeSaves.get(memory));
  await api.setStructureNetwork(worldId, rootId);
  if (memory) memory.restored = false;
}

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface Size {
  w: number;
  h: number;
}

/** Design variables the drawing needs as numbers, read once when the page opens. */
interface Metrics {
  arrow: number;
  /** How far apart several lines between the same two Entries bend. */
  bend: number;
  /** Space between a line's end and the Entry box. */
  lineGap: number;
  /** Space kept around everything by "Fit to view". */
  fitMargin: number;
  /** Width of an Entry box before it has been measured. */
  entryWidth: number;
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
/** A press that moves less than this (screen pixels) is a click, not a drag. */
const DRAG_THRESHOLD = 4;
/** Simulation steps per drawn frame. */
const STEPS_PER_FRAME = 2;
/** A second click within this time on the same Entry belongs to a double-click. */
const DOUBLE_CLICK_MS = 500;

type Gesture =
  | { kind: 'entry'; id: string; x: number; y: number; moved: boolean }
  | { kind: 'pan'; x: number; y: number; view: View };

/** One loaded neighborhood, for the Mentions setting and the data state it was asked with. */
const partKey = (id: string, mentions: boolean, revision: number) => `${revision}|${mentions ? 'm' : '-'}|${id}`;

/** Asks for the saved state of this Network once, then shows it. */
export function NetworkPage(props: Props) {
  const { worldId, rootId, memory } = props;
  const [restored, setRestored] = useState(memory.restored);

  useEffect(() => {
    if (memory.restored) return;
    let alive = true;
    api.networkView(worldId, rootId).then(
      (saved) => {
        if (!alive) return;
        memory.keep = true;
        if (saved) {
          memory.unfolded = saved.unfolded.includes(rootId) ? saved.unfolded : [rootId, ...saved.unfolded];
          memory.filter = saved.filter;
          memory.layout.restore(saved.positions);
        }
      },
      // Unreadable: start fresh, but do not save over what is there.
      () => { if (alive) memory.keep = false; },
    ).finally(() => {
      if (!alive) return;
      memory.restored = true;
      setRestored(true);
    });
    return () => {
      alive = false;
    };
  }, [worldId, rootId, memory]);

  return restored ? <LoadedNetwork {...props} /> : <div className="network-page" aria-busy="true" />;
}

function LoadedNetwork({ worldId, rootId, types, memory, revision, onOpenEntry }: Props) {
  const [catalog, setCatalog] = useState<WorldRelationTypes | null>(null);
  const [parts, setParts] = useState<Map<string, EntryNeighborhood>>(new Map());
  const [unfolded, setUnfolded] = useState(memory.unfolded);
  const [filter, setFilter] = useState(memory.filter);
  const [view, setView] = useState<View | null>(memory.view);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [, setFrame] = useState(0);
  const [hoverLine, setHoverLine] = useState<string | null>(null);
  const [hoverEntry, setHoverEntry] = useState<string | null>(null);
  /** Counts "Reset"s, so the arrangement is made anew even when nothing else changed. */
  const [arrangement, setArrangement] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const measured = useRef(false);
  const sizes = useRef(new Map<string, Size>());
  const requested = useRef(new Set<string>());
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const lastUnfold = useRef<{ id: string; at: number } | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  const layout = memory.layout;
  const groupMenu = useMenu();

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    memory.unfolded = unfolded;
    memory.filter = filter;
    memory.view = view;
  }, [memory, unfolded, filter, view]);

  // --- Saving for the next start: shortly after the last change, and when the page is left ---
  const saveTimer = useRef<number | null>(null);
  const saveSoon = useCallback(() => {
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    const save = () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
      return saveNetwork(worldId, rootId, memory);
    };
    waitingSaves.set(memory, save);
    saveTimer.current = window.setTimeout(() => void save(), SAVE_DELAY_MS);
  }, [worldId, rootId, memory]);
  useEffect(
    () => () => {
      // Leaving the page (another page, Back, closing the World): save right away. A double-click
      // may just have taken back its unfolding in `memory`, which is why the save reads from there.
      const waiting = waitingSaves.get(memory);
      if (waiting) void waiting();
    },
    [memory],
  );
  const firstChange = useRef(true);
  useEffect(() => {
    // Opening alone changes nothing worth saving.
    if (firstChange.current) {
      firstChange.current = false;
      return;
    }
    saveSoon();
  }, [unfolded, filter, saveSoon]);

  // Measures from the Design System, once.
  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const px = (name: string) => parseFloat(getComputedStyle(canvas).getPropertyValue(name)) || 0;
    layout.spacing = { lineLength: px('--network-line-length'), gap: px('--space-2') };
    setMetrics({ arrow: px('--network-arrow'), bend: px('--space-12'), lineGap: px('--space-1'), fitMargin: px('--space-12'), entryWidth: px('--width-network-entry') });
  }, [layout]);

  useEffect(() => {
    api.relationTypes(worldId).then(setCatalog, (err) => alive.current && setError(errorText(codeOf(err))));
  }, [worldId, retry]);

  // A saved group filter whose groups were deleted meanwhile would hide everything without saying why.
  useEffect(() => {
    if (!catalog || !filter.groupIds) return;
    const left = filter.groupIds.filter((id) => catalog.groups.some((g) => g.id === id));
    if (left.length < filter.groupIds.length) setFilter({ ...filter, groupIds: left.length > 0 ? left : null });
  }, [catalog, filter]);

  // The neighborhood of every unfolded Entry. Each is asked for once per Mentions setting and
  // data state; a change elsewhere (revision) asks again.
  useEffect(() => {
    for (const id of unfolded) {
      const key = partKey(id, filter.mentions, revision);
      if (requested.current.has(key)) continue;
      requested.current.add(key);
      api.network(worldId, rootId, id, filter.mentions).then(
        (part) => {
          if (!alive.current) return;
          setParts((current) => {
            const next = new Map([...current].filter(([k]) => k.startsWith(`${revision}|`)));
            return next.set(key, part);
          });
        },
        (err) => {
          requested.current.delete(key);
          if (!alive.current) return;
          // An unfolded neighbor that went to the Trash or was Discarded meanwhile is simply folded again.
          if (id !== rootId && codeOf(err) === 'entry_not_found') setUnfolded((list) => list.filter((x) => x !== id));
          else setError(errorText(codeOf(err)));
        },
      );
    }
  }, [worldId, rootId, unfolded, filter.mentions, revision, retry]);

  const groupOf = useMemo(() => {
    const byType = new Map(catalog?.types.map((type) => [type.id, type.groupId]));
    return (typeId: string) => byType.get(typeId);
  }, [catalog]);
  const visible = useMemo(() => {
    const loaded = unfolded
      .map((id) => parts.get(partKey(id, filter.mentions, revision)))
      .filter((p): p is EntryNeighborhood => p !== undefined);
    return visibleNetwork(rootId, loaded, filter, groupOf);
  }, [rootId, unfolded, parts, filter, revision, groupOf]);
  const entryById = useMemo(() => new Map(visible.entries.map((e) => [e.id, e])), [visible]);
  const ready = catalog !== null && metrics !== null && parts.has(partKey(rootId, filter.mentions, revision));
  /** Every unfolded part is there. Until then the arrangement waits, so parts arriving one by one do not shake it. */
  const allLoaded = unfolded.every((id) => parts.has(partKey(id, filter.mentions, revision)));

  // Which unfolded Entry brought an Entry in first: new Entries appear next to it.
  const anchors = useMemo(() => {
    const result = new Map<string, string>();
    for (const id of unfolded) {
      for (const e of parts.get(partKey(id, filter.mentions, revision))?.entries ?? []) if (!result.has(e.id)) result.set(e.id, id);
    }
    return result;
  }, [unfolded, parts, filter.mentions, revision]);

  // --- The simulation runs frame by frame until it rests ---
  const run = useCallback(() => {
    if (running.current) return;
    running.current = true;
    const frame = () => {
      let moving = false;
      for (let i = 0; i < STEPS_PER_FRAME; i++) moving = layout.tick();
      if (!alive.current) {
        running.current = false;
        return;
      }
      setFrame((n) => n + 1);
      if (moving) requestAnimationFrame(frame);
      else running.current = false;
    };
    requestAnimationFrame(frame);
  }, [layout]);

  const syncLayout = useCallback(() => {
    if (!metrics) return;
    layout.update(
      visible.entries.map((e) => ({ id: e.id, radius: (sizes.current.get(e.id)?.w ?? metrics.entryWidth) / 2 })),
      visible.lines.map((l): LayoutLine => [l.sourceId, l.targetId]),
      (id) => anchors.get(id),
    );
    run();
  }, [layout, metrics, visible, anchors, run]);
  useEffect(() => {
    if (ready && allLoaded) syncLayout();
  }, [ready, allLoaded, syncLayout, arrangement]);

  // Real box sizes, measured when an Entry's box first appears: arrows stop at the box, boxes
  // keep apart. The layout learns them right after that drawing (a cheap check per frame).
  const measure = (id: string, el: HTMLElement | null) => {
    if (!el || sizes.current.has(id)) return;
    sizes.current.set(id, { w: el.offsetWidth, h: el.offsetHeight });
    measured.current = true;
  };
  useEffect(() => {
    if (!measured.current) return;
    measured.current = false;
    syncLayout();
  });
  const drawn = ready && view !== null;

  // --- View: start centred, fit once the first arrangement rests ---
  const fit = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !metrics || visible.entries.length === 0) return;
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of visible.entries) {
      const p = layout.position(e.id);
      const s = sizes.current.get(e.id) ?? { w: 0, h: 0 };
      if (!p) continue;
      minX = Math.min(minX, p.x - s.w / 2);
      maxX = Math.max(maxX, p.x + s.w / 2);
      minY = Math.min(minY, p.y - s.h / 2);
      maxY = Math.max(maxY, p.y + s.h / 2);
    }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const margin = metrics.fitMargin;
    const zoom = clamp(Math.min((width - 2 * margin) / Math.max(maxX - minX, 1), (height - 2 * margin) / Math.max(maxY - minY, 1), 1), ZOOM_MIN, ZOOM_MAX);
    setView({ zoom, x: width / 2 - ((minX + maxX) / 2) * zoom, y: height / 2 - ((minY + maxY) / 2) * zoom });
  }, [layout, metrics, visible]);

  const fitted = useRef(memory.view !== null);
  const settled = ready && layout.settled;
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!view && canvas) setView({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2, zoom: 1 });
  }, [view]);
  // Fit once every unfolded part is there, the arrangement rests and every box has its real
  // size. A saved arrangement rests from the start, so it would otherwise fit a part of it.
  useLayoutEffect(() => {
    if (settled && allLoaded && !fitted.current && visible.entries.every((e) => sizes.current.has(e.id))) {
      fitted.current = true;
      fit();
    }
  });

  // Every time the arrangement comes to rest (after unfolding, dragging, a Reset), keep it.
  const wasSettled = useRef(settled);
  useEffect(() => {
    if (settled && !wasSettled.current) saveSoon();
    wasSettled.current = settled;
  }, [settled, saveSoon]);

  // --- Mouse: drag Entries, move and zoom the view ---
  const toWorld = (clientX: number, clientY: number): LayoutPoint => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const v = view ?? { x: 0, y: 0, zoom: 1 };
    return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
  };

  const onEntryDown = (e: ReactPointerEvent, id: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { kind: 'entry', id, x: e.clientX, y: e.clientY, moved: false };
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
    if (g?.kind === 'entry' && g.moved) {
      layout.drop(g.id);
      suppressClick.current = true;
      saveSoon();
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
    if (unfolded.includes(id)) return;
    lastUnfold.current = { id, at: Date.now() };
    setUnfolded([...unfolded, id]);
  };

  // --- Levels and Reset ---
  const level = shownLevel(rootId, unfolded, visible);
  const canUnfoldLevel = ready && visible.entries.some((e) => !unfolded.includes(e.id));
  const canFoldLevel = ready && level > 1;
  const reset = () => {
    layout.reset();
    fitted.current = false;
    setUnfolded([rootId]);
    setArrangement((n) => n + 1);
    saveSoon();
  };

  /** A double-click starts with a click; that click's unfolding is taken back before the Entry opens. */
  const open = (id: string) => {
    const last = lastUnfold.current;
    if (last?.id === id && Date.now() - last.at < DOUBLE_CLICK_MS) memory.unfolded = unfolded.filter((x) => x !== id);
    onOpenEntry(id);
  };

  // --- Drawing ---
  const rootEntry = entryById.get(rootId) ?? parts.get(partKey(rootId, filter.mentions, revision))?.entries.find((e) => e.id === rootId);
  const rootType = rootEntry ? types.get(rootEntry.typeId) : undefined;
  const relationTypes = useMemo(() => new Map(catalog?.types.map((type) => [type.id, type])), [catalog]);
  const filtered = filter.hideUncertain || filter.groupIds !== null;
  const onlyRoot = ready && visible.entries.length <= 1;

  // Several lines between the same two Entries bend apart so each can be seen and pointed at.
  const lines = useMemo(() => {
    const pairKey = (l: NetworkLine) => [l.sourceId, l.targetId].sort().join('|');
    const pairs = new Map<string, NetworkLine[]>();
    for (const l of visible.lines) pairs.set(pairKey(l), [...(pairs.get(pairKey(l)) ?? []), l]);
    return visible.lines.map((line) => {
      const same = pairs.get(pairKey(line))!;
      return { line, bend: same.indexOf(line) - (same.length - 1) / 2 };
    });
  }, [visible]);

  const shapeOf = (l: NetworkLine, bend: number) => {
    const p = layout.position(l.sourceId);
    const q = layout.position(l.targetId);
    if (!p || !q || !metrics) return null;
    const d = direction(p, q);
    const control = { x: (p.x + q.x) / 2 - d.y * bend * metrics.bend, y: (p.y + q.y) / 2 + d.x * bend * metrics.bend };
    const start = boxEdge(control, p, sizes.current.get(l.sourceId), metrics.lineGap);
    const end = boxEdge(control, q, sizes.current.get(l.targetId), metrics.lineGap);
    // The middle of the curve, where the label appears.
    const mid = { x: (start.x + 2 * control.x + end.x) / 4, y: (start.y + 2 * control.y + end.y) / 4 };
    return { start, control, end, mid };
  };

  const describe = (l: NetworkLine): { line: string; details: string } => {
    const source = entryById.get(l.sourceId)?.name ?? '';
    const target = entryById.get(l.targetId)?.name ?? '';
    if (l.kind === 'mention') return { line: t('network.mentionLine', { source, target }), details: '' };
    const type = relationTypes.get(l.typeId);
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

  const hovered = lines.find(({ line }) => lineKey(line) === hoverLine);
  const hoveredShape = hovered && shapeOf(hovered.line, hovered.bend);
  const tooltip = hovered && hoveredShape && view
    ? { ...describe(hovered.line), x: view.x + hoveredShape.mid.x * view.zoom, y: view.y + hoveredShape.mid.y * view.zoom }
    : null;

  const groups = catalog?.groups ?? [];
  const structureGroups = STRUCTURE_RELATION_GROUPS.flatMap((key) => groups.filter((group) => group.key === key));
  const selectedGroups = filter.groupIds?.flatMap((id) => groups.filter((group) => group.id === id));
  const groupName = selectedGroups
    ? groupList.format(selectedGroups.map(relationGroupLabel)) || t('network.noGroups')
    : t('network.allGroups');
  const chooseGroups = (groupIds: string[] | null) => {
    groupMenu.setOpen(false);
    setFilter({ ...filter, groupIds });
  };

  return (
    <div className="network-page">
      <header className="network-head">
        <h1 className="network-title text-title">
          {rootType && <TypeIcon type={rootType.baseType} />}
          <span>{t('network.title', { name: rootEntry?.name ?? '' })}</span>
        </h1>
        <div className="network-tools">
          <div className="menu-anchor" ref={groupMenu.ref}>
            <Button
              variant="ghost"
              size="sm"
              icon="chevron-down"
              className={filter.groupIds !== null ? 'is-on' : undefined}
              aria-haspopup="menu"
              aria-expanded={groupMenu.open}
              aria-label={t('network.group')}
              onClick={() => groupMenu.setOpen(!groupMenu.open)}
            >
              {groupName}
            </Button>
            {groupMenu.open && (
              <div className="menu menu-start" role="menu" aria-label={t('network.group')}>
                {[null, ...groups.map((g) => g.id)].map((id) => {
                  const group = groups.find((g) => g.id === id);
                  return (
                    <MenuItem
                      key={id ?? 'all'}
                      single
                      checked={id === null ? filter.groupIds === null : filter.groupIds?.length === 1 && filter.groupIds[0] === id}
                      onSelect={() => chooseGroups(id === null ? null : [id])}
                    >
                      {group ? relationGroupLabel(group) : t('network.allGroups')}
                    </MenuItem>
                  );
                })}
                {structureGroups.length === STRUCTURE_RELATION_GROUPS.length && (
                  <MenuItem
                    single
                    checked={selectedGroups?.length === structureGroups.length
                      && structureGroups.every((group) => filter.groupIds?.includes(group.id))}
                    onSelect={() => chooseGroups(structureGroups.map(({ id }) => id))}
                  >
                    {groupList.format(structureGroups.map(relationGroupLabel))}
                  </MenuItem>
                )}
              </div>
            )}
          </div>
          <Toggle on={filter.hideUncertain} onChange={(on) => setFilter({ ...filter, hideUncertain: on })}>
            {t('network.hideUncertain')}
          </Toggle>
          <Toggle on={filter.mentions} onChange={(on) => setFilter({ ...filter, mentions: on })}>
            {t('network.mentions')}
          </Toggle>
          <div className="network-levels" role="group" aria-label={t('network.levels')}>
            <Button variant="ghost" size="sm" icon="minus" iconOnly disabled={!canFoldLevel} onClick={() => setUnfolded(foldLevel(rootId, unfolded, visible))}>
              {t('network.levelLess')}
            </Button>
            <span className="network-level text-ui" aria-live="polite">
              {t('network.level', { count: level })}
            </span>
            <Button variant="ghost" size="sm" icon="plus" iconOnly disabled={!canUnfoldLevel} onClick={() => setUnfolded(unfoldLevel(unfolded, visible))}>
              {t('network.levelMore')}
            </Button>
          </div>
          <Button variant="ghost" size="sm" onClick={fit}>
            {t('network.fit')}
          </Button>
          <Button variant="ghost" size="sm" title={t('network.resetHint')} disabled={!ready} onClick={reset}>
            {t('network.reset')}
          </Button>
          <Legend mentions={filter.mentions} />
        </div>
        <p className="network-hint text-caption">{t('network.hint')}</p>
      </header>

      <div
        ref={canvasRef}
        className="network-canvas"
        role="application"
        aria-label={t('network.canvas', { name: rootEntry?.name ?? '' })}
        data-settled={settled ? 'true' : 'false'}
        onPointerDown={onCanvasDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {error ? (
          <div className="network-note text-ui" role="alert">
            <span>{t('network.loadError')} {error}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(null);
                setRetry((n) => n + 1);
              }}
            >
              {t('network.retry')}
            </Button>
          </div>
        ) : onlyRoot && rootEntry ? (
          <p className="network-note text-ui">{filtered ? t('network.nothingShown') : t('network.noRelations', { name: rootEntry.name })}</p>
        ) : null}

        {drawn && (
          <div className="network-stage" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
            <svg className="network-lines" aria-hidden="true">
              {lines.map(({ line, bend }) => {
                const shape = shapeOf(line, bend);
                if (!shape) return null;
                const key = lineKey(line);
                const active = key === hoverLine || (hoverEntry !== null && (line.sourceId === hoverEntry || line.targetId === hoverEntry));
                const d = `M ${shape.start.x} ${shape.start.y} Q ${shape.control.x} ${shape.control.y} ${shape.end.x} ${shape.end.y}`;
                const className = line.kind === 'mention' ? 'network-mention'
                  : `network-relation is-${line.certainty}${line.appliesAtPresent ? '' : ' is-outside-present'}`;
                const directed = line.kind === 'mention' || relationTypes.get(line.typeId)?.directed;
                return (
                  <g key={key} className={`${className}${active ? ' is-active' : ''}`} data-line={key}>
                    <path className="network-line" d={d} />
                    {directed && <path className="network-arrow" d={arrowHead(shape.control, shape.end, metrics.arrow)} />}
                    <path
                      className="network-hit"
                      d={d}
                      onPointerEnter={() => setHoverLine(key)}
                      onPointerLeave={() => setHoverLine((k) => (k === key ? null : k))}
                    />
                  </g>
                );
              })}
            </svg>
            {visible.entries.map((entry) => {
              const p = layout.position(entry.id);
              const type = types.get(entry.typeId);
              if (!p) return null;
              const isRoot = entry.id === rootId;
              const isUnfolded = unfolded.includes(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  ref={(el) => measure(entry.id, el)}
                  className={`network-entry text-ui${isRoot ? ' is-root' : ''}${isUnfolded ? ' is-unfolded' : ''}`}
                  style={{ left: p.x, top: p.y }}
                  data-entry-id={entry.id}
                  aria-label={t('network.entry', { name: entry.name, type: type ? typeLabel(type) : '' })}
                  aria-pressed={isUnfolded}
                  onPointerDown={(e) => onEntryDown(e, entry.id)}
                  onPointerEnter={() => setHoverEntry(entry.id)}
                  onPointerLeave={() => setHoverEntry((h) => (h === entry.id ? null : h))}
                  onClick={() => unfold(entry.id)}
                  onDoubleClick={() => open(entry.id)}
                >
                  {type && <TypeIcon type={type.baseType} />}
                  <span className="network-entry-name">{entry.name}</span>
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

/** What the line styles mean. Neutral like the lines themselves: only the style carries the Certainty. */
function Legend({ mentions }: { mentions: boolean }) {
  return (
    <ul className="network-legend text-caption">
      {(['confirmed', 'rumor', 'disputed'] as const).map((certainty) => (
        <LegendItem key={certainty} className={`wb-certainty-${certainty}`} label={t(`connections.certainty.${certainty}`)} />
      ))}
      {mentions && <LegendItem className="network-legend-mention" label={t('network.legendMention')} />}
    </ul>
  );
}

function LegendItem({ className, label }: { className: string; label: string }) {
  return (
    <li className={`wb-certainty ${className}`}>
      <CertaintyLine />
      <span className="wb-certainty-label">{label}</span>
    </li>
  );
}

/** Unit direction from p to q (any direction when both are the same point). */
function direction(p: LayoutPoint, q: LayoutPoint): LayoutPoint {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const length = Math.hypot(dx, dy);
  return length === 0 ? { x: 1, y: 0 } : { x: dx / length, y: dy / length };
}

/** Where a line coming from `from` meets the box of the Entry centred at `centre`, plus `gap`. */
function boxEdge(from: LayoutPoint, centre: LayoutPoint, size: Size | undefined, gap: number): LayoutPoint {
  if (!size) return centre;
  const d = direction(centre, from);
  const reach = Math.min(d.x === 0 ? Infinity : size.w / 2 / Math.abs(d.x), d.y === 0 ? Infinity : size.h / 2 / Math.abs(d.y));
  const length = Math.hypot(from.x - centre.x, from.y - centre.y);
  const distance = Math.min(reach + gap, length);
  return { x: centre.x + d.x * distance, y: centre.y + d.y * distance };
}

/** A small filled triangle at `tip`, pointing away from `from`. */
function arrowHead(from: LayoutPoint, tip: LayoutPoint, size: number): string {
  const d = direction(from, tip);
  const bx = tip.x - d.x * size;
  const by = tip.y - d.y * size;
  const half = size / 2;
  return `M ${tip.x} ${tip.y} L ${bx - d.y * half} ${by + d.x * half} L ${bx + d.y * half} ${by - d.x * half} Z`;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
