import { describe, expect, it } from 'vitest';
import { parseWorldDate } from '../src/shared/calendar';
import { axisTicks, fitAll, presetView, xOf, yearsOf, ZOOM_PRESETS, zoomAt, zoomLimits } from '../src/renderer/src/timeline/scale';

function at(text: string): number {
  const date = parseWorldDate(text);
  if ('error' in date) throw new Error(`${text}: ${date.error}`);
  return date.value.value;
}

const GAP = 56;

describe('Timeline scale', () => {
  it('places a World Date by years from the left edge, months and negative years included', () => {
    const decades = { left: 50200, ppy: 7 };
    expect(xOf(decades, at('50214'))).toBe(98);
    expect(xOf(decades, at('50200'))).toBe(0);
    expect(xOf(decades, at('50190'))).toBe(-70);

    // One month at the finest zoom: 720 pixels per year, so 60 per month on average.
    const months = { left: 50214, ppy: 720 };
    expect(xOf(months, at('1.50214'))).toBe(0);
    expect(xOf(months, at('7.50214'))).toBeCloseTo(720 * (181 / 365), 6);
    expect(xOf(months, at('50215'))).toBe(720);

    const deepPast = { left: -3_000_000, ppy: 0.0001 };
    expect(xOf(deepPast, at('-2000000'))).toBeCloseTo(100, 6);
    expect(xOf(deepPast, at('0'))).toBeCloseTo(300, 6);
  });

  it('labels the axis in steps that fit the zoom, from millions of years to months', () => {
    const decades = axisTicks({ left: 50120, ppy: 7 }, 770, GAP);
    expect(decades.map((tick) => tick.label)).toEqual(
      [50120, 50130, 50140, 50150, 50160, 50170, 50180, 50190, 50200, 50210, 50220, 50230].map((year) => ({ unit: 'year', year })),
    );
    expect(decades[1]!.x).toBe(70);

    expect(axisTicks({ left: 50000, ppy: 0.6 }, 600, GAP).map((tick) => tick.label)).toEqual(
      [50000, 50100, 50200, 50300, 50400, 50500, 50600, 50700, 50800, 50900, 51000].map((year) => ({ unit: 'year', year })),
    );

    const months = axisTicks({ left: 50214, ppy: 720 }, 200, GAP);
    expect(months.map((tick) => tick.label)).toEqual([1, 2, 3, 4].map((month) => ({ unit: 'month', year: 50214, month })));
    expect(months[2]!.value).toBe(at('1.3.50214'));

    const millions = axisTicks({ left: -3_000_000, ppy: 0.0001 }, 400, GAP);
    expect(millions.map((tick) => tick.label)).toEqual([-3, -2, -1, 0, 1].map((n) => ({ unit: 'million', millions: n })));
  });

  it('limits the zoom between a month of about 60 pixels and everything, but never less than a millennium', () => {
    const lifespans = { start: at('50098'), end: at('50214') };
    expect(zoomLimits(1000, lifespans)).toEqual({ min: 1, max: 720 });

    const deepPast = zoomLimits(1000, { start: at('-3000000'), end: at('50214') });
    expect(deepPast.max).toBe(720);
    // Fit all shows the full three million years, so zooming out further is pointless.
    expect(deepPast.min * 3_050_214).toBeLessThan(1000);
    expect(deepPast.min * 3_050_214).toBeGreaterThan(800);
  });

  it('fits all dates into the track with a little room on both sides', () => {
    const extent = { start: at('50098'), end: at('50214') };
    const view = fitAll(1000, extent);
    const first = xOf(view, extent.start);
    const last = xOf(view, extent.end);
    expect(first).toBeGreaterThan(0);
    expect(last).toBeLessThan(1000);
    expect(last - first).toBeGreaterThan(800);
    expect(first).toBeCloseTo(1000 - last, 6);

    // A single date (only the Present) still shows a few years around it, not one day.
    const single = fitAll(1000, { start: at('50214'), end: at('50214') });
    expect(single.ppy).toBeLessThan(720);
    expect(xOf(single, at('50214'))).toBeCloseTo(500, 6);
  });

  it('zooms around the mouse position and stays within the limits', () => {
    const limits = { min: 1, max: 720 };
    const view = { left: 50100, ppy: 7 };
    const underMouse = 50100 + 300 / 7;
    const closer = zoomAt(view, 40, 300, limits);
    expect(closer.ppy).toBe(40);
    expect(closer.left + 300 / closer.ppy).toBeCloseTo(underMouse, 9);

    expect(zoomAt(view, 5000, 300, limits).ppy).toBe(720);
    expect(zoomAt(view, 0.01, 300, limits).ppy).toBe(1);
  });

  it('jumps to the zoom buttons with the Present in view', () => {
    expect(ZOOM_PRESETS).toEqual({ millennia: 0.6, centuries: 3, decades: 7, years: 40 });
    const limits = { min: 0.1, max: 720 };
    const present = at('12.3.50214');
    const view = presetView(ZOOM_PRESETS.decades, present, 1000, limits);
    expect(view.ppy).toBe(7);
    expect(xOf(view, present)).toBeCloseTo(850, 6);
    expect(xOf(view, at('50214'))).toBeLessThan(850);
    // Outside the limits the button zooms as far as allowed.
    expect(presetView(ZOOM_PRESETS.millennia, present, 1000, { min: 1, max: 720 }).ppy).toBe(1);
    expect(yearsOf(at('50214'))).toBe(50214);
  });
});
