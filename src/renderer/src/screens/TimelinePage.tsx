// The Timeline (M3.2, design "Timeline"): every dated Character, Event, Organization and State
// on one time axis, in collapsible groups, with the Present as a line and the Undated below.
// The name column stays put; the track moves by dragging, Shift + wheel and zooms with
// Ctrl + wheel around the mouse. Where things lie on screen comes from timeline/scale.ts and
// timeline/marks.ts; this file only draws and handles the mouse.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { LIMITS, type EntryTypeInfo, type Timeline, type TimelineEntry, type TimelineGroupId, type TimelineRow, type WorldInfo } from '../../../shared/api';
import { calendarStart } from '../../../shared/calendar';
import { dateRange, type TimeBoundary, type TimeSpan } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { errorText, formatYear, t, typeLabel } from '../i18n/i18n';
import { formatTimeSpan } from '../i18n/time-span';
import { timeSpanMarks, type MarkSizes, type TimelineMark } from '../timeline/marks';
import {
  axisTicks, clampZoom, fitAll, presetView, xOf, zoomAt, zoomLimits, ZOOM_PRESETS,
  type Extent, type TickLabel, type TimelineView, type ZoomPreset,
} from '../timeline/scale';
import { Button, Icon, TypeIcon } from '../ui/components';

/** What the Timeline keeps while the World is open, so Back returns to it as it was. Not stored. */
export interface TimelineMemory {
  closed: Set<TimelineGroupId>;
  view: TimelineView | null;
}

export function newTimelineMemory(): TimelineMemory {
  return { closed: new Set(), view: null };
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
  }, [world.id, world.presentYear, highlight, reloadKey, attempt]);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page) return;
    const px = (name: string) => parseFloat(getComputedStyle(page).getPropertyValue(name)) || 0;
    setMetrics({ fade: px('--timeline-fade'), arrowGap: px('--timeline-arrow-gap'), minBar: px('--timeline-bar-min'), tickGap: px('--timeline-tick-gap') });
  }, []);

  // The track width follows the window.
  const hasTrack = !!data && data.groups.some((g) => g.rows.length > 0);
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(() => setWidth(track.clientWidth));
    observer.observe(track);
    setWidth(track.clientWidth);
    return () => observer.disconnect();
  }, [hasTrack]);

  const present = calendarStart(data?.presentYear ?? world.presentYear);
  const presentYear = data?.presentYear ?? world.presentYear;
  const extent: Extent = useMemo(() => {
    const values = [present];
    for (const group of data?.groups ?? []) for (const row of group.rows) values.push(...spanValues(row.timeSpan));
    return { start: Math.min(...values), end: Math.max(...values) };
  }, [data, present]);
  const limits = useMemo(() => zoomLimits(Math.max(1, width), extent), [width, extent]);

  // On first opening: the Present in view at the Decades zoom, like the design.
  useEffect(() => {
    if (!view && width > 0 && data) setView(presetView(ZOOM_PRESETS.decades, presentYear, width, limits));
  }, [view, width, data, presentYear, limits, setView]);

  /** The highlighted Entry and the Events it took part in. */
  const highlighted = useMemo(() => {
    const ids = new Set<string>();
    if (data?.highlight) {
      ids.add(data.highlight.entryId);
      for (const id of data.highlight.eventIds) ids.add(id);
    }
    return ids;
  }, [data]);

  // "Show on timeline": the highlighted Entry comes into view, sideways and up/down.
  useEffect(() => {
    const target = data?.highlight?.entryId ?? null;
    if (!target || !view || !metrics || revealed.current === target) return;
    revealed.current = target;
    const row = findRow(data!, target);
    if (row) {
      const marks = timeSpanMarks(row.timeSpan, present, view, metrics);
      const first = Math.min(...marks.map((m) => m.x));
      if (marks.length && (first < 0 || first > width)) setView((v) => ({ ...v, left: v.left + (first - width * REVEAL_AT) / v.ppy }));
      if (closed.size) setClosed(new Set([...closed].filter((id) => !data!.groups.some((g) => g.id === id && g.rows.includes(row)))));
    }
    requestAnimationFrame(() => {
      const el = pageRef.current?.querySelector(`[data-timeline-id="${CSS.escape(target)}"]`);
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
  }, [data, view, metrics, width, present]);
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

  const highlightName = data?.highlight
    ? (findRow(data, data.highlight.entryId)?.entry.name ?? data.undated.find((u) => u.id === data.highlight!.entryId)?.name)
    : undefined;
  const allClosed = !!data && data.groups.every((g) => closed.has(g.id));
  const ticks = view && metrics && width > 0 ? axisTicks(view, width, metrics.tickGap) : [];
  // The Present as the scale places it (exact at 1 January). Left of the track, all is after it.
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
            <span className="timeline-present text-caption">{t('timeline.present', { date: formatYear(presentYear, world.eraSuffix) })}</span>
          </div>
          <div className="timeline-tools">
            {highlightName !== undefined && (
              <div className="timeline-highlight text-ui">
                <span className="timeline-highlight-dot" aria-hidden="true" />
                <span className="timeline-highlight-label">{t('timeline.highlighted')}</span>
                <span>{highlightName}</span>
                <Button variant="ghost" size="sm" icon="x" iconOnly onClick={() => onHighlight(null)}>
                  {t('timeline.clearHighlight')}
                </Button>
              </div>
            )}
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
                  onClick={() => setView(presetView(ZOOM_PRESETS[preset], presentYear, width, limits))}
                >
                  {t(`timeline.zoomLevels.${preset}`)}
                </Button>
              ))}
            </div>
          </div>
        </div>
        <Legend />
      </header>

      {data && !hasTrack && <p className="timeline-empty text-ui">{t('timeline.empty')}</p>}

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
                        <span className="timeline-count text-caption">{group.rows.length}</span>
                      </button>
                    </div>
                    <div className="timeline-lane-track">
                      {isClosed && group.rows.map((row) => (
                        <div key={row.entry.id} className={`tl-marks tl-mini${highlighted.has(row.entry.id) ? ' is-highlighted' : ''}`}>
                          {drawMarks(marksOf(row))}
                        </div>
                      ))}
                    </div>
                  </div>
                  {!isClosed && group.rows.map((row) => {
                    const type = types.get(row.entry.typeId);
                    return (
                      <div
                        key={row.entry.id}
                        className={`timeline-lane timeline-row${highlighted.has(row.entry.id) ? ' is-highlighted' : ''}`}
                        data-entry-id={row.entry.id}
                        data-timeline-id={row.entry.id}
                      >
                        <div className="timeline-names timeline-row-names" title={row.entry.name}>
                          <EntryButton entry={row.entry} type={type} className="timeline-entry text-ui" onOpen={onOpenEntry} />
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

function findRow(data: Timeline, id: string): TimelineRow | undefined {
  for (const group of data.groups) for (const row of group.rows) if (row.entry.id === id) return row;
  return undefined;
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
