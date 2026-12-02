// Checks used by the server (authoritative) and the interface (instant feedback).
// Each check returns an error code or null.

import { LIMITS, type ErrorCode } from './api';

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
  return suffix.trim().length > LIMITS.eraSuffixMaxLength ? 'era_suffix_too_long' : null;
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
