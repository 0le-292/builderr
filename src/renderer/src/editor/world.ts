// What the editor needs to know about the World: which Entries exist (for the
// suggestion list and the names shown in Mentions), their types, and how to open
// or create an Entry. The page keeps it up to date; the editor parts read it.

import { createContext, useContext } from 'react';
import type { MenuEntry } from '../ui/ContextMenu';
import type { CanonListPreferences } from '../ui/CanonStatus';
import type { BaseType, EntrySummary, EntryTypeInfo, MentionedEntry } from '../../../shared/api';

export interface EditorWorld {
  /** The Entry whose text is being edited. It is left out of the suggestion list. */
  entryId: string;
  /** All Entries that are not in the Trash, with their current names and Aliases. */
  entries: EntrySummary[];
  /** Mentioned Entries as the server reported them, including those in the Trash. */
  mentioned: MentionedEntry[];
  types: Map<string, EntryTypeInfo>;
  canonLists?: CanonListPreferences | null;
  entryMenu?: (id: string, actions: MenuEntry[]) => MenuEntry[];
  openEntry: (id: string) => void;
  /** Opens the "New entry" dialog with the name filled in. Resolves to the new Entry, or null if cancelled. */
  createEntry: (name: string) => Promise<EntrySummary | null>;
}

export const EditorWorldContext = createContext<EditorWorld | null>(null);

export function useEditorWorld(): EditorWorld {
  const world = useContext(EditorWorldContext);
  if (!world) throw new Error('EditorWorldContext missing');
  return world;
}

/** What a Mention shows for an Entry id. Null when the Entry does not exist anymore. */
export interface MentionTarget {
  id: string;
  name: string;
  type: EntryTypeInfo | undefined;
  baseType: BaseType;
  trashed: boolean;
}

/** The Entry list by id, made once per list: a long text asks for hundreds of Mentions. */
const byId = new WeakMap<EntrySummary[], ReadonlyMap<string, EntrySummary>>();
function entriesById(entries: EntrySummary[]): ReadonlyMap<string, EntrySummary> {
  let known = byId.get(entries);
  if (!known) byId.set(entries, known = new Map(entries.map((entry) => [entry.id, entry])));
  return known;
}

export function mentionTarget(world: EditorWorld, id: string): MentionTarget | null {
  const live = entriesById(world.entries).get(id);
  const found = live ? { ...live, trashed: false } : world.mentioned.find((m) => m.id === id);
  if (!found) return null;
  const type = world.types.get(found.typeId);
  return { id, name: found.name, type, baseType: type?.baseType ?? 'note', trashed: found.trashed };
}
