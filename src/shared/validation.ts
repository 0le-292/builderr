// Checks used by the server (authoritative) and the interface (instant feedback).
// Each check returns an error code or null.

import { LIMITS, type BaseType, type ErrorCode, type FieldDef, type FieldValue, type RelationEnd, type RelationTypeInfo } from './api';

/** Compatible Base Types for the other end, if the Entry can use this direction. */
export function relationOtherTypes(
  type: Pick<RelationTypeInfo, 'directed' | 'sourceTypes' | 'targetTypes'>,
  baseType: BaseType,
  end: RelationEnd,
): BaseType[] | null {
  if (end === 'source') return type.sourceTypes.includes(baseType) ? type.targetTypes : null;
  return type.directed && type.targetTypes.includes(baseType) ? type.sourceTypes : null;
}

export function checkWorldName(name: string): ErrorCode | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'name_required';
  if (trimmed.length > LIMITS.nameMaxLength) return 'name_too_long';
  if (worldFolderName(trimmed) === '') return 'name_required';
  return null;
}

export function checkAuthorName(name: string): ErrorCode | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'name_required';
  if (trimmed.length > LIMITS.authorNameMaxLength) return 'name_too_long';
  return null;
}

export function checkEraSuffix(suffix: string): ErrorCode | null {
  const trimmed = suffix.trim();
  if (trimmed.length > LIMITS.eraSuffixMaxLength) return 'era_suffix_too_long';
  // A pasted "12.3.50214 14:30" would read as a time, not as a date with Era Suffix (#52).
  if (/^\d{1,2}:\d{2}$/.test(trimmed)) return 'era_suffix_looks_like_time';
  return null;
}

export function checkPresentYear(year: number): ErrorCode | null {
  if (!Number.isSafeInteger(year) || Math.abs(year) > LIMITS.yearAbsMax) return 'present_year_invalid';
  return null;
}

/** Reads a year typed by a person: "50214", "50.214", "50 214", "-1200". Returns null if it is not a whole number. */
export function parseYear(text: string): number | null {
  const t = text.trim().replace(/^−/, '-');
  // Thousands separators only in groups of three, so "1.5" is rejected instead of read as 15.
  if (!/^-?(\d+|\d{1,3}([\s.,'_]\d{3})+)$/.test(t)) return null;
  const n = Number(t.replace(/[\s.,'_]/g, ''));
  return Number.isSafeInteger(n) ? n : null;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

/**
 * The folder name for a new World. Keeps the name readable but removes
 * everything Windows, macOS or Linux would reject. Returns '' if nothing usable is left.
 */
export function worldFolderName(name: string): string {
  let folder = name
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  if (folder.length > 80) folder = folder.slice(0, 80).trim().replace(/[. ]+$/, '');
  if (WINDOWS_RESERVED.test(folder)) folder = `${folder}_`;
  return folder;
}

export function checkEntryName(name: string): ErrorCode | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'name_required';
  if (trimmed.length > LIMITS.nameMaxLength) return 'name_too_long';
  return null;
}

/** Compares names the way an author reads them: "Ilya" and "ilya " are the same. */
export function sameName(a: string, b: string): boolean {
  return a.trim().normalize('NFC').toLowerCase() === b.trim().normalize('NFC').toLowerCase();
}

/**
 * Checks the full alias list of an Entry against itself and the Entry's name.
 * Expects trimmed aliases.
 */
export function checkAliases(entryName: string, aliases: string[]): ErrorCode | null {
  if (aliases.length > LIMITS.aliasesMax) return 'too_many_aliases';
  for (let i = 0; i < aliases.length; i++) {
    const a = aliases[i]!;
    if (a.length === 0) return 'alias_required';
    if (a.length > LIMITS.nameMaxLength) return 'alias_too_long';
    if (sameName(a, entryName)) return 'alias_same_as_name';
    if (aliases.slice(0, i).some((b) => sameName(a, b))) return 'alias_duplicate';
  }
  return null;
}

/** Names of own types, Fields and options. */
export function checkLabel(name: string): ErrorCode | null {
  const trimmed = name.trim();
  if (trimmed.length === 0) return 'name_required';
  if (trimmed.length > LIMITS.labelMaxLength) return 'name_too_long';
  return null;
}

export function checkUnit(unit: string): ErrorCode | null {
  return unit.trim().length > LIMITS.unitMaxLength ? 'unit_too_long' : null;
}

/** Why a typed number was not accepted. */
export type NumberProblem = 'number_invalid' | 'number_decimal_point';

/**
 * Reads a number typed by a person, German style: dot or space between thousands,
 * comma before decimals. "1.200.000", "1 200 000", "1.200" (= 1200), "0,8", "-3,5", "1.200,5".
 *
 * Nothing is guessed: a dot that is not followed by exactly three digits ("1.5", "0.8")
 * is refused with its own reason, because it would otherwise turn into a wrong value
 * without anyone noticing. "1,200" is read as 1,2; the preview under the field shows that.
 */
export function readNumber(text: string): { value: number } | { error: NumberProblem } {
  const t = text.trim().replace(/^−/, '-').replace(/ | /g, ' ');
  // Whole part: plain digits, or groups of three with the same separator throughout.
  const m = /^(-?)(\d+|\d{1,3}(?:([. ])\d{3})(?:\3\d{3})*)?(?:,(\d+))?$/.exec(t);
  if (!m || (m[2] === undefined && m[4] === undefined)) {
    // "0.8", "12.5", "1.2345": looks like an English decimal point.
    if (/^-?\d*\.\d+$/.test(t) || /^-?\d{1,3}(\.\d{3})+\.\d+$/.test(t)) return { error: 'number_decimal_point' };
    return { error: 'number_invalid' };
  }
  const whole = (m[2] ?? '0').replace(/[. ]/g, '');
  const n = Number(`${m[1]}${whole}${m[4] ? `.${m[4]}` : ''}`);
  if (!Number.isFinite(n) || Math.abs(n) > LIMITS.numberAbsMax) return { error: 'number_invalid' };
  return { value: n === 0 ? 0 : n };
}

/** Same as readNumber, null when it is not accepted. */
export function parseNumber(text: string): number | null {
  const r = readNumber(text);
  return 'value' in r ? r.value : null;
}

/**
 * Checks a value for a Field and brings it into its stored form. `null` means
 * "empty": the value is removed. `optionIds` are the options of the Field's list.
 */
export function normalizeFieldValue(
  def: Pick<FieldDef, 'kind' | 'multiple'>,
  value: unknown,
  optionIds: ReadonlySet<string>,
): { value: FieldValue | null } | { error: ErrorCode } {
  // Reference Fields are written through the Relation store.
  if (def.kind === 'reference') return { error: 'field_value_invalid' };
  if (value === null || value === undefined) return { value: null };
  switch (def.kind) {
    case 'text': {
      if (typeof value !== 'string') return { error: 'field_value_invalid' };
      const v = value.trim();
      if (v.length > LIMITS.textValueMaxLength) return { error: 'text_too_long' };
      return { value: v === '' ? null : v };
    }
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > LIMITS.numberAbsMax) return { error: 'number_invalid' };
      return { value };
    case 'boolean':
      return typeof value === 'boolean' ? { value } : { error: 'field_value_invalid' };
    case 'choice': {
      if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) return { error: 'field_value_invalid' };
      const ids = [...new Set(value as string[])];
      if (!def.multiple && ids.length > 1) return { error: 'field_value_invalid' };
      if (ids.some((id) => !optionIds.has(id))) return { error: 'option_not_found' };
      return { value: ids.length === 0 ? null : ids };
    }
  }
}
