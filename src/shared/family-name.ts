import type { BaseType, Certainty, ConnectionEntry, EntryDetail } from './api';
import { fold } from './find-entries';

export function familyName(name: string): string | null {
  const words = name.trim().split(/\s+/);
  return words.length > 1 ? words.at(-1)! : null;
}

export function changesFamilyName(type: BaseType | undefined, from: string, to: string): boolean {
  const before = familyName(from);
  const after = familyName(to);
  return type === 'character' && before !== null && after !== null && fold(before) !== fold(after);
}

export interface FamilyMember extends ConnectionEntry {
  relation: string;
  certainty: Certainty;
  via: string;
}

/** Keep the original spelling of each name, including accents, for Undo. */
export interface FamilyRename {
  from: string;
  to: string;
  relatives: ConnectionEntry[];
}

export interface FamilyRenameResult {
  changed: Pick<EntryDetail, 'id' | 'name' | 'updatedAt' | 'updatedBy'>[];
  skipped: { name: string; writerName: string }[];
}
