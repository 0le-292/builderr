import {
  ACCENT_CHOICES, LIGHT_THEMES, THEME_ACCENTS, THEME_ACCENT_CONTRAST, THEME_DEFAULT_ACCENTS, THEME_SURFACE, type ThemeId,
} from './design.generated';

export type Accent = { kind: 'theme' } | { kind: 'choice'; id: (typeof ACCENT_CHOICES)[number] } | { kind: 'custom'; hex: string };

export const DISCARDED_LIST_MODES = ['dimmed', 'hidden'] as const;
export type DiscardedListMode = (typeof DISCARDED_LIST_MODES)[number];

export const LINK_SUGGESTION_STYLES = ['muted', 'accent', 'shaded'] as const;
export type LinkSuggestionStyle = (typeof LINK_SUGGESTION_STYLES)[number];
export const DEFAULT_LINK_SUGGESTION_STYLE: LinkSuggestionStyle = 'muted';

export interface AppearancePreferences {
  theme: ThemeId;
  accent: Accent;
  coloredTypeIcons: boolean;
  underlineEntryNames: boolean;
  dashboardSectionFrames: boolean;
  showCanonStatusInLists: boolean;
  linkSuggestions: boolean;
  linkSuggestionStyle: LinkSuggestionStyle;
  discardedEntriesInLists: DiscardedListMode;
}

export const APPEARANCE_TOGGLES = ['coloredTypeIcons', 'underlineEntryNames', 'showCanonStatusInLists', 'dashboardSectionFrames', 'linkSuggestions'] as const;
export const DEFAULT_APPEARANCE_TOGGLES = {
  coloredTypeIcons: true,
  underlineEntryNames: true,
  showCanonStatusInLists: true,
  dashboardSectionFrames: true,
  linkSuggestions: true,
};

export const DEFAULT_DISCARDED_LIST_MODE: DiscardedListMode = 'dimmed';

export const DEFAULT_ACCENT: Accent = { kind: 'theme' };

export function parseAccentHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const hex = value.trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(hex) ? hex : null;
}

export function storedAccent(value: unknown): Accent {
  if (value && typeof value === 'object' && 'kind' in value) {
    if (value.kind === 'theme') return { kind: 'theme' };
    if (value.kind === 'choice' && 'id' in value) {
      const id = ACCENT_CHOICES.find((id) => id === value.id);
      if (id) return { kind: 'choice', id };
    }
    if (value.kind === 'custom' && 'hex' in value) {
      const hex = parseAccentHex(value.hex);
      if (hex) return { kind: 'custom', hex };
    }
  }
  return DEFAULT_ACCENT;
}

export function accentHex(theme: ThemeId, accent: Accent): string {
  if (accent.kind === 'theme') return THEME_DEFAULT_ACCENTS[theme];
  if (accent.kind === 'choice') return THEME_ACCENTS[theme][accent.id];
  return accent.hex;
}

const MIN_CONTRAST = 4.5;
type Triplet = readonly [number, number, number];

function rgb(hex: string): Triplet {
  const channel = (start: number) => Number.parseInt(hex.slice(start, start + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

function linear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function srgb(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

function toHex(channels: Triplet): string {
  return '#' + channels.map((channel) => Math.round(Math.min(1, Math.max(0, channel)) * 255).toString(16).padStart(2, '0')).join('');
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

export function contrastRatio(first: string, second: string): number {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// OKLab's a/b components let us keep the OKLCH hue when reducing chroma.
function toOklab(hex: string): Triplet {
  const [r, g, b] = rgb(hex);
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function fromOklab(lightness: number, a: number, b: number): Triplet {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    srgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    srgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    srgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
  ];
}

function inGamut(channels: Triplet): boolean {
  return channels.every((channel) => channel >= 0 && channel <= 1);
}

function atLightness(lightness: number, a: number, b: number): string {
  const full = fromOklab(lightness, a, b);
  if (inGamut(full)) return toHex(full);

  // For a color outside sRGB, keep lightness and hue and reduce chroma.
  let low = 0;
  let high = 1;
  for (let step = 0; step < 16; step++) {
    const scale = (low + high) / 2;
    if (inGamut(fromOklab(lightness, a * scale, b * scale))) low = scale;
    else high = scale;
  }
  return toHex(fromOklab(lightness, a * low, b * low));
}

function readableAccent(accent: string, surface: string, [lightness, a, b]: Triplet, endpoint: number): string {
  if (contrastRatio(accent, surface) >= MIN_CONTRAST) return accent;

  let unreadableLightness = lightness;
  let readableLightness = endpoint;
  let readable = atLightness(endpoint, a, b);
  for (let step = 0; step < 16; step++) {
    const next = (unreadableLightness + readableLightness) / 2;
    const candidate = atLightness(next, a, b);
    // Check the rounded color actually passed to CSS.
    if (contrastRatio(candidate, surface) >= MIN_CONTRAST) {
      readable = candidate;
      readableLightness = next;
    } else {
      unreadableLightness = next;
    }
  }
  return readable;
}

function foreground(fill: string, light: string, dark: string): string {
  const lightContrast = contrastRatio(fill, light);
  const darkContrast = contrastRatio(fill, dark);
  if (Math.max(lightContrast, darkContrast) >= MIN_CONTRAST) return lightContrast >= darkContrast ? light : dark;
  // Some midtones need an sRGB endpoint for 4.5:1.
  const black = toHex([0, 0, 0]);
  const white = toHex([1, 1, 1]);
  return contrastRatio(fill, black) >= contrastRatio(fill, white) ? black : white;
}

export function accentColors(theme: ThemeId, setting: Accent) {
  const accent = accentHex(theme, setting);
  const lab = toOklab(accent);
  const [lightness, a, b] = lab;
  const { raised, active, light, dark } = THEME_ACCENT_CONTRAST[theme];
  const lightTheme = LIGHT_THEMES.includes(theme);
  const endpoint = lightTheme ? 0 : 1;
  const hoverLightness = lightTheme ? Math.max(0, lightness - 0.05) : Math.min(1, lightness + 0.05);
  const hover = atLightness(hoverLightness, a, b);
  const [r, g, blue] = rgb(accent);
  const [sr, sg, sb] = rgb(THEME_SURFACE[theme]);
  const blend = (color: number, surface: number) => color * 0.18 + surface * 0.82;
  const text = readableAccent(accent, raised, lab, endpoint);

  return {
    variables: {
      '--accent': accent,
      '--accent-hover': hover,
      '--accent-soft': toHex([blend(r, sr), blend(g, sg), blend(blue, sb)]),
      '--accent-text': text,
      '--accent-text-active': readableAccent(accent, active, lab, endpoint),
      '--on-accent': foreground(accent, light, dark),
      '--on-accent-hover': foreground(hover, light, dark),
    },
    textAdjusted: Math.abs(toOklab(text)[0] - lightness) > 0.15,
  };
}
