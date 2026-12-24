import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '../design/tokens.json';
import { accentColors, contrastRatio, DEFAULT_ACCENT, DEFAULT_APPEARANCE_TOGGLES, DEFAULT_DISCARDED_LIST_MODE, parseAccentHex, storedAccent } from '../src/shared/accent-colors';
import { ACCENT_CHOICES, LIGHT_THEMES, THEMES, THEME_ACCENTS, THEME_ACCENT_CONTRAST, THEME_PREVIEW } from '../src/shared/design.generated';
import { tempDir, testServer } from './helpers';

describe.each(THEMES)('%s accents', (theme) => {
  const cases = [
    [DEFAULT_ACCENT, theme === 'ember' ? '#f06f2b' : '#69a1e8'] as const,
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
    const lightTheme = LIGHT_THEMES.includes(theme);
    for (const [hex, adjusted] of [['#000000', !lightTheme], ['#ffffff', lightTheme]] as const) {
      expect(accentColors(theme, { kind: 'custom', hex }).textAdjusted).toBe(adjusted);
    }
  });

  it('moves hover toward more contrast against the theme surface', () => {
    const { variables: css } = accentColors(theme, DEFAULT_ACCENT);
    const { raised } = THEME_ACCENT_CONTRAST[theme];
    expect(contrastRatio(css['--accent-hover'], raised)).toBeGreaterThan(contrastRatio(css['--accent'], raised));
  });
});

describe.each(THEMES)('%s palette', (theme) => {
  const color = (name: string) => {
    const token = tokens.color.tokens.find((token) => token.name === name);
    if (!token) throw new Error(`Missing color token: ${name}`);
    return token.value[theme];
  };
  const surfaces = ['surface', 'surface-raised', 'surface-sunken', 'surface-hover', 'surface-active'];

  it('keeps the preview label legible at rest and on hover', () => {
    const { ink, surface, hover } = THEME_PREVIEW[theme];
    expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ink, hover)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['ink', 'ink-secondary', 'ink-muted'])('keeps %s legible on its surfaces', (name) => {
    for (const surface of surfaces) {
      expect(contrastRatio(color(name), color(surface)), surface).toBeGreaterThanOrEqual(4.5);
    }
  });
  it.each(['being', 'place', 'group', 'happening', 'thing', 'idea', 'note'])('keeps %s icons visible', (kind) => {
    for (const surface of surfaces) {
      expect(contrastRatio(color(`kind-${kind}`), color(surface)), surface).toBeGreaterThanOrEqual(3);
    }
  });
});

it('reads an explicit Theme default without returning the fallback object', () => {
  const accent = storedAccent({ kind: 'theme' });
  expect(accent).toEqual({ kind: 'theme' });
  expect(accent).not.toBe(DEFAULT_ACCENT);
});

it('normalizes valid hex codes and rejects other input', () => {
  expect(parseAccentHex(' #A1B2C3 ')).toBe('#a1b2c3');
  for (const invalid of ['#123', '#0a1b2z', 'red', '#12345678', null, 123456]) {
    expect(parseAccentHex(invalid)).toBeNull();
  }
});

describe('installation appearance settings', () => {
  it('keeps a chosen preset after a restart and recovers from unknown stored values', async () => {
    const appDataDir = tempDir();
    const settings = join(appDataDir, 'settings.json');
    writeFileSync(settings, JSON.stringify({ theme: 'unknown', accent: { kind: 'choice', id: 'unknown' } }));
    const { call } = testServer(appDataDir);
    expect((await call('GET', '/api/app')).body).toMatchObject({ theme: 'graphite', accent: DEFAULT_ACCENT });

    const selected = { theme: 'ember', accent: { kind: 'choice', id: 'lapis' } };
    await call('PATCH', '/api/app/appearance', selected);
    expect((await testServer(appDataDir).call('GET', '/api/app')).body).toMatchObject(selected);
  });

  it('persists theme and accent independently and falls back on invalid API values', async () => {
    const { call, appDataDir } = testServer();
    const route = '/api/app/appearance';
    expect((await call('PATCH', route, { theme: 'ink' })).body)
      .toEqual({ theme: 'ink', accent: DEFAULT_ACCENT, ...DEFAULT_APPEARANCE_TOGGLES, discardedEntriesInLists: DEFAULT_DISCARDED_LIST_MODE, linkSuggestionStyle: 'muted' });
    expect((await call('PATCH', route, { accent: { kind: 'custom', hex: '#ABCDEF' } })).body)
      .toEqual({ theme: 'ink', accent: { kind: 'custom', hex: '#abcdef' }, ...DEFAULT_APPEARANCE_TOGGLES, discardedEntriesInLists: DEFAULT_DISCARDED_LIST_MODE, linkSuggestionStyle: 'muted' });
    expect((await call('PATCH', route, { theme: 'unknown' })).status).toBe(400);
    const restarted = testServer(appDataDir);
    expect((await restarted.call('GET', '/api/app')).body)
      .toMatchObject({ theme: 'ink', accent: { kind: 'custom', hex: '#abcdef' } });
    expect((await restarted.call('PATCH', route, { accent: { kind: 'custom', hex: 'red' } })).body)
      .toEqual({ theme: 'ink', accent: DEFAULT_ACCENT, ...DEFAULT_APPEARANCE_TOGGLES, discardedEntriesInLists: DEFAULT_DISCARDED_LIST_MODE, linkSuggestionStyle: 'muted' });
  });

  it('keeps Link Suggestions and their style per installation, even when turned off', async () => {
    const { call, appDataDir } = testServer();
    const route = '/api/app/appearance';
    expect((await call('GET', '/api/app')).body).toMatchObject({ linkSuggestions: true, linkSuggestionStyle: 'muted' });
    const saved = { linkSuggestions: false, linkSuggestionStyle: 'shaded' };
    expect((await call('PATCH', route, saved)).body).toMatchObject(saved);
    expect((await call('PATCH', route, { linkSuggestions: true, linkSuggestionStyle: 'other' })).status).toBe(400);
    expect((await testServer(appDataDir).call('GET', '/api/app')).body).toMatchObject(saved);
    expect((await testServer().call('GET', '/api/app')).body).toMatchObject({ linkSuggestions: true, linkSuggestionStyle: 'muted' });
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
