// All interface text comes from the language file. German follows later as de.json
// with the same keys.

import en from './en.json';
import type { ErrorCode } from '../../../shared/api';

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

export function errorText(code: ErrorCode): string {
  return t(`errors.${code}` as TextKey);
}

/** A year as the author reads it: "50214 GZ", "-1200". */
export function formatYear(year: number, eraSuffix: string): string {
  const y = String(year);
  return eraSuffix ? t('date.yearWithEra', { year: y, era: eraSuffix }) : t('date.year', { year: y });
}
