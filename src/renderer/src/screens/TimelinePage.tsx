// The Timeline (M3.2, M3.4, design "Timeline"): every dated Character, Event, Organization and
// State and every Relation with a Time Span on one time axis, in collapsible groups, with the
// Present as a line and the Undated below.
// The name column stays put; the track moves by dragging, Shift + wheel and zooms with
// Ctrl + wheel around the mouse. Where things lie on screen comes from timeline/scale.ts and
// timeline/marks.ts; this file only draws and handles the mouse.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  LIMITS, type EntryTypeInfo, type Timeline, type TimelineEntry, type TimelineGroup, type TimelineGroupId,
  type TimelineRelation, type TimelineRow, type WorldInfo,
} from '../../../shared/api';
import { dateRange, type TimeBoundary, type TimeSpan } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { errorText, formatWorldDateWithEra, relationLabel, t, typeLabel } from '../i18n/i18n';
import { formatTimeSpan } from '../i18n/time-span';
import { timeSpanMarks, type MarkSizes, type TimelineMark } from '../timeline/marks';
import {
  axisTicks, clampZoom, fitAll, presetView, xOf, zoomAt, zoomLimits, ZOOM_PRESETS,
  type Extent, type TickLabel, type TimelineView, type ZoomPreset,
} from '../timeline/scale';
import { Button, CertaintyLine, Icon, Toggle, TypeIcon } from '../ui/components';

/** What the Timeline keeps while the World is open, so Back returns to it as it was. Not stored. */
export interface TimelineMemory {
  closed: Set<TimelineGroupId>;
  view: TimelineView | null;
  /** "Hide uncertain": Relations with Certainty rumor or disputed are left out. */
  hideUncertain: boolean;
}

export function newTimelineMemory(): TimelineMemory {
  return { closed: new Set(), view: null, hideUncertain: false };
}

interface Props {
  world: WorldInfo;
  types: Map<string, EntryTypeInfo>;
  /** Entry to mark in the accent color, with the Events it took part in. */
  highlight: string | null;
  memory: TimelineMemory;
  /**
   * Loads the Timeline again when it changes while the page is shown (Relations, Entries
   * created or moved to the Trash). Other changes are seen anyway: the page is rebuilt
   * every time it opens.
   */
  reloadKey: string;
  onOpenEntry: (id: string) => void;
  onHighlight: (id: string | null) => void;
}

/** Sizes from the design variables, read once when the page opens. */
interface Metrics extends MarkSizes {
  tickGap: number;
}

/** How strongly one wheel step zooms. */
const WHEEL_ZOOM = 0.0015;
/** A press only becomes a drag after moving this far, so clicks stay clicks. */
const DRAG_THRESHOLD = 5;
/** Where "Show on timeline" puts the start of the highlighted Entry, as a share of the track. */
const REVEAL_AT = 0.15;
/** Bars far outside the track are cut to this much beyond its edges, so the browser never draws huge boxes. */
const CLIP_SHARE = 0.5;
const PRESET_ORDER: ZoomPreset[] = ['millennia', 'centuries', 'decades', 'years'];
const ZOOM_EPSILON = 1e-9;
/** Tick labels give way to the "Present" label for this many label gaps right of the line. */
const PRESENT_LABEL_ROOM = 1.5;

/** The id a row stands for: its Entry or its Relation. */
function rowId(row: TimelineRow): string {
  return row.kind === 'entry' ? row.entry.id : row.relation.id;
}

/** "Hide uncertain" works on Relations only; Entries carry no Certainty. */
function shownRows(group: TimelineGroup, hideUncertain: boolean): TimelineRow[] {
  if (!hideUncertain) return group.rows;
  return group.rows.filter((row) => row.kind === 'entry' || row.relation.certainty === 'confirmed');
}

/** Every date a Time Span reaches, for "Fit all". */
function spanValues(span: TimeSpan): number[] {
  const values: number[] = [];
  const add = (boundary: TimeBoundary | undefined) => {
    if (boundary?.kind !== 'date') return;
    const range = dateRange(boundary);
    values.push(boundary.date.value, ...[range.start, range.end].filter((v): v is number => v !== null));
  };
  add(span.start);
  add(span.end);
  return values;
}

function tickText(label: TickLabel): string {
  if (label.unit === 'month') return t('timeline.month', { month: label.month, year: label.year });
  if (label.unit === 'million') return t('timeline.millions', { n: label.millions });
  return String(label.year);
}

export function TimelinePage({ world, types, highlight, memory, reloadKey, onOpenEntry, onHighlight }: Props) {
  const [data, setData] = useState<Timeline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [closed, setClosedState] = useState(memory.closed);
  const [hideUncertain, setHideUncertainState] = useState(memory.hideUncertain);
  const [view, setViewState] = useState<TimelineView | null>(memory.view);
  const [width, setWidth] = useState(0);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [dragging, setDragging] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean; id: number } | null>(null);
  /** The highlight that was last scrolled to, so it happens once per "Show on timeline". */
  const revealed = useRef<string | null>(null);

  const setView = useCallback((next: TimelineView | ((v: TimelineView) => TimelineView)) => {
    setViewState((current) => {
      if (!current && typeof next === 'function') return current;
      const value = typeof next === 'function' ? next(current!) : next;
      // Never further than the Calendar reaches.
      const span = width > 0 ? width / value.ppy : 0;
      const left = Math.min(LIMITS.yearAbsMax, Math.max(-LIMITS.yearAbsMax - span, value.left));
      const clamped = { ...value, left };
      memory.view = clamped;
      return clamped;
    });
  }, [memory, width]);

  const setClosed = (next: Set<TimelineGroupId>) => {
    memory.closed = next;
    setClosedState(next);
  };
  const setHideUncertain = (next: boolean) => {
    memory.hideUncertain = next;
    setHideUncertainState(next);
  };

  useEffect(() => {
    let live = true;
    api.timeline(world.id, highlight)
      .then((result) => {
        if (!live) return;
        setData(result);
        setError(null);
      })
      .catch((err) => live && setError(errorText(codeOf(err))));
    return () => {
      live = false;
    };
  }, [world.id, world.present, highlight, reloadKey, attempt]);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const px = (name: string) => parseFloat(getComputedStyle(page).getPropertyValue(name)) || 0;
    setMetrics({ fade: px('--timeline-fade'), arrowGap: px('--timeline-arrow-gap'), minBar: px('--timeline-bar-min'), tickGap: px('--timeline-tick-gap') });
  }, []);

  // The track width follows the window. Axis and Present line show even without dated rows (#62).
  const hasTrack = !!data;
  const hasRows = !!data && data.groups.some((g) => g.rows.length > 0);
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(() => setWidth(track.clientWidth));
    observer.observe(track);
    setWidth(track.clientWidth);
    return () => observer.disconnect();
  }, [hasTrack]);

  const presentDate = data?.present ?? world.present;
  const present = presentDate.value;
  const extent: Extent = useMemo(() => {
    const values = [present];
    for (const group of data?.groups ?? []) for (const row of group.rows) values.push(...spanValues(row.timeSpan));
    return { start: Math.min(...values), end: Math.max(...values) };
  }, [data, present]);
  const limits = useMemo(() => zoomLimits(Math.max(1, width), extent), [width, extent]);

  // On first opening: the Present in view at the Decades zoom, like the design.
  useEffect(() => {
    if (!view && width > 0 && data) setView(presetView(ZOOM_PRESETS.decades, present, width, limits));
  }, [view, width, data, present, limits, setView]);

  /** The highlighted Entry, the Events it took part in and its Relations with a Time Span. */
  const highlighted = useMemo(() => {
    const ids = new Set<string>();
    if (data?.highlight) {
      ids.add(data.highlight.entryId);
      for (const id of data.highlight.eventIds) ids.add(id);
      for (const id of data.highlight.relationIds) ids.add(id);
    }
    return ids;
  }, [data]);

  /**
   * Where "Show on timeline" goes (#62): the Entry's own row, else its first shown Relation row,
   * else its card under Undated. Nothing when the Entry has none of these.
   */
  const reveal = useMemo(() => {
    const target = data?.highlight;
    if (!data || !target) return null;
    const row = findRow(data, target.entryId) ?? firstRelationRow(data, target.relationIds, hideUncertain);
    if (row) return { id: rowId(row), row };
    if (data.undated.some((u) => u.id === target.entryId)) return { id: target.entryId, row: null };
    return null;
  }, [data, hideUncertain]);

  // "Show on timeline": the highlighted Entry comes into view, sideways and up/down.
  useEffect(() => {
    const target = data?.highlight?.entryId ?? null;
    if (!target || !view || !metrics || revealed.current === target) return;
    revealed.current = target;
    const row = reveal?.row;
    if (row) {
      const marks = timeSpanMarks(row.timeSpan, present, view, metrics);
      const first = Math.min(...marks.map((m) => m.x));
      if (marks.length && (first < 0 || first > width)) setView((v) => ({ ...v, left: v.left + (first - width * REVEAL_AT) / v.ppy }));
      if (closed.size) setClosed(new Set([...closed].filter((id) => !data!.groups.some((g) => g.id === id && g.rows.includes(row)))));
    }
    if (!reveal) return;
    requestAnimationFrame(() => {
      const el = pageRef.current?.querySelector(`[data-timeline-id="${CSS.escape(reveal.id)}"]`);
      const scroller = scrollRef.current;
      if (!el) return;
      // A row scrolls within the track area only, so the header with the highlight stays in view.
      if (scroller?.contains(el)) {
        const box = el.getBoundingClientRect();
        const area = scroller.getBoundingClientRect();
        scroller.scrollTop += box.top - area.top - (area.height - box.height) / 2;
      } else {
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }, [data, reveal, view, metrics, width, present]);
  useEffect(() => {
    if (!highlight) revealed.current = null;
  }, [highlight]);

  // Ctrl + wheel zooms around the mouse, Shift + wheel (and sideways wheels) move the track.
  // Native listener: React's wheel events cannot stop the browser's own zoom.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent) => {
      const track = trackRef.current;
      if (!track) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const x = e.clientX - track.getBoundingClientRect().left;
        setView((v) => zoomAt(v, v.ppy * Math.exp(-e.deltaY * WHEEL_ZOOM), x, limits));
        return;
      }
      const sideways = e.shiftKey ? e.deltaY || e.deltaX : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
      if (!sideways) return;
      e.preventDefault();
      setView((v) => ({ ...v, left: v.left + sideways / v.ppy }));
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [limits, setView, hasTrack]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const scroller = scrollRef.current;
    if (e.button !== 0 || !scroller || !view || (e.target as Element).closest('button, a, input')) return;
    drag.current = { x: e.clientX, y: e.clientY, left: view.left, top: scroller.scrollTop, moved: false, id: e.pointerId };
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    const scroller = scrollRef.current;
    if (!d || !scroller) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
      scroller.setPointerCapture(d.id);
    }
    setView((v) => ({ ...v, left: d.left - dx / v.ppy }));
    scroller.scrollTop = d.top - dy;
  };
  const onPointerUp = () => {
    drag.current = null;
    setDragging(false);
  };

  if (error) {
    return (
      <div className="timeline-page shell-page" ref={pageRef}>
        <p className="text-ui">{t('timeline.loadError')} {error}</p>
        <Button variant="secondary" size="sm" onClick={() => setAttempt((n) => n + 1)}>{t('timeline.retry')}</Button>
      </div>
    );
  }

  const highlightName = data?.highlight?.name;
  const allClosed = !!data && data.groups.every((g) => closed.has(g.id));
  const ticks = view && metrics && width > 0 ? axisTicks(view, width, metrics.tickGap) : [];
  // Left of the track, the whole track is after the Present.
  const presentX = view ? xOf(view, present) : Infinity;
  const darkFrom = Math.max(0, presentX);
  const presentShown = presentX >= 0 && presentX <= width;
  const pressed = (preset: ZoomPreset) => !!view && Math.abs(view.ppy - clampZoom(ZOOM_PRESETS[preset], limits)) < ZOOM_EPSILON;

  const marksOf = (row: TimelineRow) => (view && metrics ? timeSpanMarks(row.timeSpan, present, view, metrics) : []);
  const drawMarks = (marks: TimelineMark[]) =>
    marks.map((mark, i) => {
      const reach = width * CLIP_SHARE;
      if (mark.kind === 'core' || mark.kind === 'fuzz') {
        const from = Math.max(-reach, mark.x);
        const to = Math.min(width + reach, mark.x + mark.width);
        if (to < -reach || from > width + reach) return null;
        const fade = mark.kind === 'fuzz' && mark.fade ? ` is-fade-${mark.fade}` : '';
        return <span key={i} className={`tl-mark tl-${mark.kind}${fade}`} style={{ left: from, width: Math.max(0, to - from) }} />;
      }
      if (mark.x < -reach || mark.x > width + reach) return null;
      return <span key={i} className={`tl-mark tl-${mark.kind}`} style={{ left: mark.x }} />;
    });

  return (
    <div className="timeline-page" ref={pageRef}>
      <header className="timeline-head">
        <div className="timeline-title-row">
          <div className="timeline-title">
            <h1 className="text-title">{t('timeline.title')}</h1>
            <span className="timeline-present text-caption">{t('timeline.present', { date: formatWorldDateWithEra(presentDate, world.eraSuffix) })}</span>
          </div>
          <div className="timeline-tools">
            {highlightName !== undefined && (
              <div className="timeline-highlight text-ui">
                <span className="timeline-highlight-dot" aria-hidden="true" />
                <span className="timeline-highlight-label">{t('timeline.highlighted')}</span>
                <span>{highlightName}</span>
                {!reveal && <span className="timeline-highlight-none text-caption">{t('timeline.nothingDated')}</span>}
                <Button variant="ghost" size="sm" icon="x" iconOnly onClick={() => onHighlight(null)}>
                  {t('timeline.clearHighlight')}
                </Button>
              </div>
            )}
            <Toggle on={hideUncertain} onChange={setHideUncertain}>{t('timeline.hideUncertain')}</Toggle>
            <div className="timeline-zoom" role="group" aria-label={t('timeline.zoom')}>
              <Button variant="ghost" size="sm" disabled={!hasTrack} onClick={() => setView(fitAll(width, extent))}>
                {t('timeline.fitAll')}
              </Button>
              {PRESET_ORDER.map((preset) => (
                <Button
                  key={preset}
                  variant={pressed(preset) ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={pressed(preset)}
                  disabled={!hasTrack}
                  onClick={() => setView(presetView(ZOOM_PRESETS[preset], present, width, limits))}
                >
                  {t(`timeline.zoomLevels.${preset}`)}
                </Button>
              ))}
            </div>
          </div>
        </div>
        <Legend />
      </header>

      {data && !hasRows && <p className="timeline-empty text-ui">{t('timeline.empty')}</p>}

      {data && hasTrack && (
        <div
          className={`timeline-scroll wb-scroll${dragging ? ' is-dragging' : ''}`}
          ref={scrollRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="timeline-axis-row">
            <div className="timeline-names">
              <Button
                variant="ghost"
                size="sm"
                icon={allClosed ? 'chevrons-up-down' : 'chevrons-down-up'}
                onClick={() => setClosed(allClosed ? new Set() : new Set(data.groups.map((g) => g.id)))}
              >
                {allClosed ? t('timeline.expandAll') : t('timeline.collapseAll')}
              </Button>
            </div>
            <div className="timeline-track" ref={trackRef}>
              {darkFrom < width && <div className="timeline-after-present" style={{ left: darkFrom }} aria-hidden="true" />}
              {ticks.map((tick) => {
                const half = (metrics?.tickGap ?? 0) / 2;
                const nearPresent = metrics && presentShown && tick.x > presentX - half && tick.x < presentX + metrics.tickGap * PRESENT_LABEL_ROOM;
                // Labels are centred on their tick; at the edges they would be cut off.
                const atEdge = tick.x < half || tick.x > width - half;
                return (
                  <span key={tick.value} className="timeline-tick-label text-caption" style={{ left: tick.x }}>
                    {nearPresent || atEdge ? '' : tickText(tick.label)}
                  </span>
                );
              })}
              {presentShown && (
                <span className="timeline-present-label text-caption" style={{ left: presentX }}>{t('timeline.presentLine')}</span>
              )}
            </div>
          </div>

          <div className="timeline-body">
            <div className="timeline-backdrop" aria-hidden="true">
              {darkFrom < width && <div className="timeline-after-present" style={{ left: darkFrom }} />}
              {ticks.map((tick) => <span key={tick.value} className="timeline-gridline" style={{ left: tick.x }} />)}
              {presentShown && <span className="timeline-present-line" style={{ left: presentX }} />}
            </div>

            {data.groups.map((group) => {
              const isClosed = closed.has(group.id);
              const rows = shownRows(group, hideUncertain);
              return (
                <div className="timeline-group" key={group.id}>
                  <div className="timeline-lane timeline-group-lane">
                    <div className="timeline-names">
                      <button
                        type="button"
                        className="timeline-group-toggle"
                        aria-expanded={!isClosed}
                        onClick={() => {
                          const next = new Set(closed);
                          if (!next.delete(group.id)) next.add(group.id);
                          setClosed(next);
                        }}
                      >
                        <Icon name={isClosed ? 'chevron-right' : 'chevron-down'} />
                        <span className="text-label">{t(`timeline.groups.${group.id}`)}</span>
                        <span className="timeline-count text-caption">{rows.length}</span>
                      </button>
                    </div>
                    <div className="timeline-lane-track">
                      {isClosed && rows.map((row) => (
                        <div key={rowId(row)} className={`tl-marks tl-mini${highlighted.has(rowId(row)) ? ' is-highlighted' : ''}`}>
                          {drawMarks(marksOf(row))}
                        </div>
                      ))}
                    </div>
                  </div>
                  {!isClosed && rows.map((row) => {
                    const id = rowId(row);
                    return (
                      <div
                        key={id}
                        className={`timeline-lane timeline-row${row.kind === 'relation' ? ' is-relation' : ''}${highlighted.has(id) ? ' is-highlighted' : ''}`}
                        data-entry-id={row.kind === 'entry' ? id : undefined}
                        data-relation-id={row.kind === 'relation' ? id : undefined}
                        data-timeline-id={id}
                      >
                        <div className="timeline-names timeline-row-names" title={row.kind === 'entry' ? row.entry.name : relationName(row.relation)}>
                          {row.kind === 'entry'
                            ? <EntryButton entry={row.entry} type={types.get(row.entry.typeId)} className="timeline-entry text-ui" onOpen={onOpenEntry} />
                            : <RelationName relation={row.relation} onOpen={onOpenEntry} />}
                          <span className="timeline-row-date text-caption">{formatTimeSpan(row.timeSpan, world.eraSuffix)}</span>
                        </div>
                        <div className="timeline-lane-track">
                          <div className="tl-marks">{drawMarks(marksOf(row))}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
            <div className="timeline-lane timeline-end" aria-hidden="true"><div className="timeline-names" /></div>
          </div>
        </div>
      )}

      {data && data.undated.length > 0 && (
        <section className="timeline-undated" aria-labelledby="timeline-undated-title">
          <div className="timeline-undated-head">
            <h2 id="timeline-undated-title" className="text-section">{t('timeline.undated')}</h2>
            <span className="timeline-count text-caption">{data.undated.length}</span>
          </div>
          <p className="timeline-undated-hint text-caption">{t('timeline.undatedHint')}</p>
          <div className="timeline-undated-list">
            {data.undated.map((entry) => {
              const type = types.get(entry.typeId);
              return (
                <span
                  key={entry.id}
                  className={`timeline-undated-card text-ui${highlighted.has(entry.id) ? ' is-highlighted' : ''}`}
                  data-entry-id={entry.id}
                  data-timeline-id={entry.id}
                >
                  <EntryButton entry={entry} type={type} onOpen={onOpenEntry} />
                  {type && <span className="timeline-undated-type text-caption">{typeLabel(type)}</span>}
                </span>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/** The row of an Entry; Relations are never looked up by Entry. */
function findRow(data: Timeline, id: string): TimelineRow | undefined {
  for (const group of data.groups) for (const row of group.rows) if (row.kind === 'entry' && row.entry.id === id) return row;
  return undefined;
}

/** The first of these Relations that the Timeline shows, in the order of the groups. */
function firstRelationRow(data: Timeline, ids: readonly string[], hideUncertain: boolean): TimelineRow | undefined {
  if (ids.length === 0) return undefined;
  const wanted = new Set(ids);
  for (const group of data.groups) for (const row of shownRows(group, hideUncertain)) if (row.kind === 'relation' && wanted.has(row.relation.id)) return row;
  return undefined;
}

/** "Ilya Corrin, member of Kethran Navy" as plain text, for the tooltip. */
function relationName(relation: TimelineRelation): string {
  return t('timeline.relationName', { source: relation.source.name, label: relationLabel(relation.type, 'forward'), target: relation.target.name });
}

/**
 * A Relation row's name: the Certainty as a line (and as a small word unless confirmed), then
 * "Ilya Corrin, member of Kethran Navy" with both names opening their Entry. The order of the
 * parts comes from the language file.
 */
function RelationName({ relation, onOpen }: { relation: TimelineRelation; onOpen: (id: string) => void }) {
  const { certainty } = relation;
  const parts = t('timeline.relationName', { source: '\u0000source\u0000', label: relationLabel(relation.type, 'forward'), target: '\u0000target\u0000' })
    .split('\u0000')
    .filter((part) => part !== '');
  return (
    <span className="timeline-relation text-ui">
      <CertaintyLine certainty={certainty} />
      {certainty !== 'confirmed' && (
        <span className={`timeline-certainty text-caption wb-certainty-text-${certainty}`}>{t(`connections.certainty.${certainty}`)}</span>
      )}
      <span className="timeline-relation-text">
        {parts.map((part, i) => {
          const end = part === 'source' ? relation.source : part === 'target' ? relation.target : null;
          if (!end) return <span key={i}>{part}</span>;
          return (
            <button key={i} type="button" className="wb-entry-link timeline-relation-entry" data-entry-id={end.id} onClick={() => onOpen(end.id)}>
              <span className="wb-entry-link-name">{end.name}</span>
            </button>
          );
        })}
      </span>
    </span>
  );
}

/** An Entry's name as a link with its type icon. */
function EntryButton({ entry, type, className, onOpen }: { entry: TimelineEntry; type: EntryTypeInfo | undefined; className?: string; onOpen: (id: string) => void }) {
  return (
    <button type="button" className={`wb-entry-link${className ? ` ${className}` : ''}`} onClick={() => onOpen(entry.id)}>
      {type && <TypeIcon type={type.baseType} />}
      <span className="wb-entry-link-name">{entry.name}</span>
    </button>
  );
}

function Legend() {
  return (
    <div className="timeline-legend text-caption">
      <span className="timeline-legend-item"><span className="tl-legend-known" />{t('timeline.legendKnown')}</span>
      <span className="timeline-legend-item"><span className="tl-legend-fuzz" />{t('timeline.legendUncertain')}</span>
      <span className="timeline-legend-item">
        <span className="tl-legend-open"><span className="tl-legend-bar" /><span className="tl-legend-arrow" /><span className="tl-legend-present" /></span>
        {t('timeline.legendOpen')}
      </span>
      <span className="timeline-legend-item">
        <span className="tl-legend-open"><span className="tl-legend-fuzz tl-legend-short" /><span className="tl-legend-edge" /></span>
        {t('timeline.legendUnknownEnd')}
      </span>
      <span className="timeline-legend-item"><span className="tl-legend-single" />{t('timeline.legendSingle')}</span>
      <span className="timeline-legend-item">{t('timeline.hint')}</span>
    </div>
  );
}
