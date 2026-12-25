// All interface text comes from the language file. German follows later as de.json
// with the same keys.

import en from './en.json';
import type { ApiErrorDetails, ErrorCode } from '../../../shared/api';
import { formatWorldDate, type WorldDate } from '../../../shared/calendar';

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

export type TextKey = Leaves<typeof en>;

const strings: unknown = en;

/** Text for a key, with {placeholders} filled in. */
export function t(key: TextKey, params: Record<string, string | number> = {}): string {
  const value = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], strings);
  if (typeof value !== 'string') return key;
  return value.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

/** True when the program runs on a Mac (shortcuts use ⌘ instead of Ctrl there). */
const IS_MAC = typeof navigator !== 'undefined' && /^Mac/.test(navigator.platform);

/**
 * Text that names a keyboard shortcut. On a Mac it uses the variant with the same key plus
 * "Mac" (⌘ instead of Ctrl), if the language file has one (#222).
 */
export function shortcutText(key: TextKey, mac: boolean = IS_MAC): string {
  const macKey = `${key}Mac` as TextKey;
  if (mac) {
    const macText = t(macKey);
    if (macText !== macKey) return macText;
  }
  return t(key);
}

export function errorText(code: ErrorCode, details: ApiErrorDetails = {}): string {
  return t(`errors.${code}` as TextKey, {
    entries: details.entries?.join(t('app.listSeparator')) ?? '',
    worlds: details.worlds?.map((world) => world.name).join(t('app.listSeparator')) ?? '',
  });
}

export function formatWorldDateWithEra(date: WorldDate, eraSuffix: string): string {
  return formatDateWithEra(formatWorldDate(date), eraSuffix);
}

/** Adds the world's Era Suffix to a date already formatted by its Calendar. */
export function formatDateWithEra(date: string, eraSuffix: string): string {
  return eraSuffix ? t('date.yearWithEra', { year: date, era: eraSuffix }) : t('date.year', { year: date });
}

/** Name of an Entry Type: own types carry their name, built-in ones come from the language file. */
export function typeLabel(type: { baseType: string; name: string | null }, form: 'one' | 'many' | 'few' = 'one'): string {
  if (type.name) return type.name;
  return t(`types.${type.baseType}.${form}` as TextKey);
}

/** How long ago a computer timestamp was, e.g. "2 days ago". Not for World Dates (ADR 0003). */
export function formatRelative(iso: string, nowMs: number = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - nowMs) / 1000);
  if (!Number.isFinite(seconds) || Math.abs(seconds) < 60) return t('entry.justNow');
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['minute', 60],
    ['hour', 3600],
    ['day', 86400],
    ['week', 604800],
    ['month', 2629800],
    ['year', 31557600],
  ];
  let unit: Intl.RelativeTimeFormatUnit = 'minute';
  let size = 60;
  for (const [u, s] of steps) if (Math.abs(seconds) >= s) [unit, size] = [u, s];
  return new Intl.RelativeTimeFormat(t('app.locale'), { numeric: 'auto' }).format(Math.round(seconds / size), unit);
}

/** Name of a Field: an own name, or the name it came with from the language file. */
export function fieldLabel(field: { key: string | null; name: string | null }): string {
  return field.name ?? t(`fields.${field.key}` as TextKey);
}

/** Name of a choice option, same rule as fieldLabel. */
export function optionLabel(option: { key: string | null; name: string | null }): string {
  return option.name ?? t(`options.${option.key}` as TextKey);
}

/**
 * A number as the authors write it: "1.200.000", "0,8". Same format as typing it
 * (shared/validation.ts readNumber), so a shown number can be typed back unchanged.
 * Comes from its own key, not the interface language: the English interface still uses German numbers.
 */
export function formatNumber(n: number): string {
  return new Intl.NumberFormat(t('app.numberLocale'), { maximumFractionDigits: 6 }).format(n);
}

/**
 * Same format as formatNumber, but without rounding: for a box that edits the number,
 * so saving it unchanged keeps every decimal place (#52).
 */
export function formatNumberExact(n: number): string {
  const sign = n < 0 ? '-' : '';
  const [mantissa, exponent = '0'] = String(Math.abs(n)).split('e') as [string, string?];
  const [whole, fraction = ''] = mantissa.split('.') as [string, string?];
  const digits = whole + fraction;
  const point = whole.length + Number(exponent);
  const integer = point <= 0 ? '0' : digits.slice(0, point).padEnd(point, '0');
  const decimals = point < 0 ? '0'.repeat(-point) + digits : digits.slice(point);
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return sign + grouped + (decimals ? `,${decimals}` : '');
}

/** Label of a Relation Type from one side: an own label, or the one it came with from the language file. */
export function relationLabel(type: { key: string | null; forwardName: string | null; backwardName: string | null }, side: 'forward' | 'backward'): string {
  const own = side === 'forward' ? type.forwardName : type.backwardName;
  return own ?? t(`relationTypes.${type.key}.${side}` as TextKey);
}

/** Name of a Relation Group, same rule as fieldLabel. */
export function relationGroupLabel(group: { key: string | null; name: string | null }): string {
  return group.name ?? t(`relationGroups.${group.key}` as TextKey);
}
