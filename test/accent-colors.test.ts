import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accentColors, contrastRatio, DEFAULT_ACCENT, DEFAULT_APPEARANCE_TOGGLES, parseAccentHex } from '../src/shared/accent-colors';
import { ACCENT_CHOICES, THEMES, THEME_ACCENTS, THEME_ACCENT_CONTRAST } from '../src/shared/design.generated';
import { tempDir, testServer } from './helpers';

describe.each(THEMES)('%s accents', (theme) => {
  const cases = [
    ...ACCENT_CHOICES.map((id) => [{ kind: 'choice', id }, THEME_ACCENTS[theme][id]] as const),
    ...['#000000', '#080212', '#3d3d3d', '#777777', '#ff0000', '#0000ff', '#ffffe8', '#ffffff'].map(
      (hex) => [{ kind: 'custom', hex }, hex] as const,
    ),
  ];

  it.each(cases)('keeps %j readable', (setting, hex) => {
    const { variables: css } = accentColors(theme, setting);
    expect(css['--accent']).toBe(hex);
    expect(contrastRatio(css['--accent-text'], THEME_ACCENT_CONTRAST[theme].raised)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(css['--accent-text-active'], THEME_ACCENT_CONTRAST[theme].active)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(css['--on-accent'], hex)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(css['--on-accent-hover'], css['--accent-hover'])).toBeGreaterThanOrEqual(4.5);
  });

  it('only shows the notice after a substantial lightness change', () => {
    expect(accentColors(theme, { kind: 'custom', hex: '#3d3d3d' }).lightened).toBe(true);
    expect(accentColors(theme, { kind: 'custom', hex: '#ffffff' }).lightened).toBe(false);
  });
});

it('normalizes valid hex codes and rejects other input', () => {
  expect(parseAccentHex(' #A1B2C3 ')).toBe('#a1b2c3');
  for (const invalid of ['#123', '#0a1b2z', 'red', '#12345678', null, 123456]) {
    expect(parseAccentHex(invalid)).toBeNull();
  }
});

describe('installation appearance settings', () => {
  it('defaults to Lapis for older settings or an invalid saved hex code', async () => {
    const appDataDir = tempDir();
    const settings = join(appDataDir, 'settings.json');
    for (const fields of [{ theme: 'ink' }, { theme: 'ink', accent: { kind: 'custom', hex: '#what?' } }]) {
      writeFileSync(settings, JSON.stringify(fields));
      const { call } = testServer(appDataDir);
      expect((await call('GET', '/api/app')).body)
        .toMatchObject({ theme: 'ink', accent: DEFAULT_ACCENT, ...DEFAULT_APPEARANCE_TOGGLES });
    }
  });

  it('persists theme and accent independently and falls back on invalid API values', async () => {
    const { call, appDataDir } = testServer();
    const route = '/api/app/appearance';
    expect((await call('PATCH', route, { theme: 'ink' })).body)
      .toEqual({ theme: 'ink', accent: DEFAULT_ACCENT, ...DEFAULT_APPEARANCE_TOGGLES });
    expect((await call('PATCH', route, { accent: { kind: 'custom', hex: '#ABCDEF' } })).body)
      .toEqual({ theme: 'ink', accent: { kind: 'custom', hex: '#abcdef' }, ...DEFAULT_APPEARANCE_TOGGLES });
    expect((await call('PATCH', route, { theme: 'unknown' })).status).toBe(400);
    const restarted = testServer(appDataDir);
    expect((await restarted.call('GET', '/api/app')).body)
      .toMatchObject({ theme: 'ink', accent: { kind: 'custom', hex: '#abcdef' } });
    expect((await restarted.call('PATCH', route, { accent: { kind: 'custom', hex: 'red' } })).body)
      .toEqual({ theme: 'ink', accent: DEFAULT_ACCENT, ...DEFAULT_APPEARANCE_TOGGLES });
  });

  it('saves each appearance switch independently and rejects invalid values without applying the patch', async () => {
    const { call, appDataDir } = testServer();
    const route = '/api/app/appearance';
    const saved = { coloredTypeIcons: false, underlineEntryNames: false, dashboardSectionFrames: true };
    expect((await call('PATCH', route, { coloredTypeIcons: false })).status).toBe(200);
    expect((await call('PATCH', route, { underlineEntryNames: false })).body).toMatchObject(saved);
    expect((await call('PATCH', route, { coloredTypeIcons: true, dashboardSectionFrames: 'false' })).status).toBe(400);
    const restarted = testServer(appDataDir);
    expect((await restarted.call('GET', '/api/app')).body).toMatchObject(saved);
  });
});
