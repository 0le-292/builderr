// The Timeline scale (M3.2): where a World Date lies on screen at a given zoom, which axis
// ticks to show, and how far the author may zoom. No React, so it is tested quickly
// (test/timeline-scale.test.ts). Positions are measured in years from the left edge of the
// track, so even Millions of years never turn into one gigantic scroll width.

import { calendarStart, calendarYear } from '../../../shared/calendar';

/** What the track shows: the year at its left edge and the zoom in pixels per year. */
export interface TimelineView {
  left: number;
  ppy: number;
}

/** A World Date as a fractional year: exact at every 1 January, linear within the year. */
export function yearsOf(value: number): number {
  const year = calendarYear(value);
  const start = calendarStart(year);
  return year + (value - start) / (calendarStart(year + 1) - start);
}

/** Pixels from the left edge of the track. */
export function xOf(view: TimelineView, value: number): number {
  return (yearsOf(value) - view.left) * view.ppy;
}

/** What an axis tick says. The interface formats it with the language file. */
export type TickLabel =
  | { unit: 'month'; year: number; month: number }
  | { unit: 'year'; year: number }
  | { unit: 'million'; millions: number };

export interface AxisTick {
  /** The World Date of the tick. */
  value: number;
  x: number;
  label: TickLabel;
}

const MONTH_STEPS = [1, 3, 6] as const;
const MILLION = 1_000_000;

/** The smallest of the year steps 1, 2, 5, 10, 20, 50 … that leaves `gap` pixels at this zoom. */
function yearStep(ppy: number, gap: number): number {
  const wanted = gap / ppy;
  for (let magnitude = 1; ; magnitude *= 10) {
    for (const factor of [1, 2, 5]) if (factor * magnitude >= wanted) return factor * magnitude;
  }
}

/**
 * The ticks between the left and right edge of a track `width` pixels wide. `gap` is the least
 * room labels need (design variable timeline-tick-gap); the step is the smallest that keeps it.
 */
export function axisTicks(view: TimelineView, width: number, gap: number): AxisTick[] {
  const right = view.left + width / view.ppy;
  const ticks: AxisTick[] = [];
  const monthStep = MONTH_STEPS.find((months) => (months / 12) * view.ppy >= gap);
  if (monthStep) {
    for (let year = Math.floor(view.left); year <= right; year++) {
      for (let month = 1; month <= 12; month += monthStep) {
        const value = calendarStart(year, month);
        const x = xOf(view, value);
        if (x >= 0 && x <= width) ticks.push({ value, x, label: { unit: 'month', year, month } });
      }
    }
    return ticks;
  }
  const step = yearStep(view.ppy, gap);
  for (let year = Math.ceil(view.left / step) * step; year <= right; year += step) {
    const value = calendarStart(year);
    const label: TickLabel = step >= MILLION ? { unit: 'million', millions: year / MILLION } : { unit: 'year', year };
    ticks.push({ value, x: xOf(view, value), label });
  }
  return ticks;
}

/** The finest zoom: one month is about 60 pixels wide. */
const MAX_PPY = 720;
/** Zoomed out fully, the track still shows at least this many years. */
const MIN_SHOWN_YEARS = 1000;
/** Fit all leaves this share of the track free, half on each side. */
const FIT_ROOM = 0.1;
/** Fit all on one single date still shows this many years around it. */
const FIT_MIN_YEARS = 10;
/** Where a zoom button puts the Present, as a share of the track width. */
const PRESENT_AT = 0.85;

/** The zoom buttons, in pixels per year (design "Timeline"). */
export const ZOOM_PRESETS = { millennia: 0.6, centuries: 3, decades: 7, years: 40 } as const;
export type ZoomPreset = keyof typeof ZOOM_PRESETS;

/** First and last World Date to show, the Present included. */
export interface Extent {
  start: number;
  end: number;
}

export interface ZoomLimits {
  min: number;
  max: number;
}

function fitPpy(width: number, extent: Extent): number {
  const years = Math.max(FIT_MIN_YEARS, yearsOf(extent.end) - yearsOf(extent.start));
  return width / (years * (1 + FIT_ROOM));
}

/** A zoom kept within the limits. */
export const clampZoom = (ppy: number, limits: ZoomLimits) => Math.min(limits.max, Math.max(limits.min, ppy));

/** Zoomed out as far as Fit all, or until a millennium is shown, whichever shows more. */
export function zoomLimits(width: number, extent: Extent): ZoomLimits {
  return { min: Math.min(fitPpy(width, extent), width / MIN_SHOWN_YEARS, MAX_PPY), max: MAX_PPY };
}

/** Everything in view, centered. */
export function fitAll(width: number, extent: Extent): TimelineView {
  const ppy = clampZoom(fitPpy(width, extent), zoomLimits(width, extent));
  const middle = (yearsOf(extent.start) + yearsOf(extent.end)) / 2;
  return { ppy, left: middle - width / 2 / ppy };
}

/** A new zoom that keeps the year under the mouse (`x` pixels into the track) where it is. */
export function zoomAt(view: TimelineView, ppy: number, x: number, limits: ZoomLimits): TimelineView {
  const next = clampZoom(ppy, limits);
  const year = view.left + x / view.ppy;
  return { ppy: next, left: year - x / next };
}

/** A zoom button: that zoom, with the Present near the right edge. */
export function presetView(ppy: number, present: number, width: number, limits: ZoomLimits): TimelineView {
  const next = clampZoom(ppy, limits);
  return { ppy: next, left: yearsOf(present) - (width * PRESENT_AT) / next };
}
