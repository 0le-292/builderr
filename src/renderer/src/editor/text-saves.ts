// One save session per open Entry text: its Saver and, in a Server World, the last state of the
// Entry this program saw (`base`). Without React, so it can be tested against the server.

import type { EntryDetail } from '../../../shared/api';
import type { TextDoc } from '../../../shared/text';
import { Saver } from './saver';

/** Text the server kept as a Revision instead of the Entry's text (Server Mode, M6.5). */
export interface TextConflict {
  worldId: string;
  entryId: string;
  code: 'entry_locked' | 'entry_changed_offline' | 'entry_trashed';
  writerName: string;
  revisionId?: number;
  doc: TextDoc;
}

/** What a refused save says when the server kept the text as a Revision; null for any other error. */
export type RevisionRefusal = Pick<TextConflict, 'code' | 'writerName' | 'revisionId'> | null;

export interface TextSaveDeps {
  send: (doc: TextDoc, base: string | undefined) => Promise<EntryDetail>;
  /** True while the World is a Server World. Only then is `base` sent. */
  remote: () => boolean;
  revisionOf: (error: unknown) => RevisionRefusal;
  onEntryChanged: (entry: EntryDetail) => void;
}

export interface TextSave {
  saver: Saver<TextDoc, EntryDetail | null>;
  /** The Entry's `updatedAt` this program saw last (Server Mode: offline text never overwrites others). */
  base: string;
  /**
   * Set when the server answered "changed while offline" (#65). The session's `base` is outdated
   * for good: it is no longer handed out, and the page loads the Entry anew. Text still sent through
   * it becomes a Revision like the first, so nothing is lost.
   */
  stale: boolean;
  onSaved?: (entry: EntryDetail) => void;
  onFailed?: (failed: boolean) => void;
  onStale?: () => void;
}

// Keep one session per Entry while open or unsaved, including across a return to the page.
const textSaves = new Map<string, TextSave>();
const saveKey = (worldId: string, entryId: string) => `${worldId}:${entryId}`;

export function takeWorldDrafts(worldId: string) {
  const drafts: Array<{ entryId: string; doc: TextDoc }> = [];
  const prefix = worldId + ':';
  for (const [key, save] of textSaves) {
    if (!key.startsWith(prefix)) continue;
    const draft = save.saver.takeDraft();
    if (draft) drafts.push({ entryId: key.slice(prefix.length), doc: draft });
    textSaves.delete(key);
  }
  return drafts;
}

const conflictListeners = new Set<(conflict: TextConflict) => void>();

export function onTextConflict(listener: (conflict: TextConflict) => void): () => void {
  conflictListeners.add(listener);
  return () => void conflictListeners.delete(listener);
}

export function whenSaved(worldId: string, entryId?: string): Promise<unknown> {
  if (entryId !== undefined) return textSaves.get(saveKey(worldId, entryId))?.saver.saving ?? Promise.resolve();
  return Promise.all([...textSaves.values()].map(({ saver }) => saver.saving));
}

/** Text of this Entry typed but not yet saved. */
export function hasUnsavedEntryText(worldId: string, entryId: string): boolean {
  return textSaves.get(saveKey(worldId, entryId))?.saver.unsaved ?? false;
}

export async function saveEntryText(worldId: string, entryId: string): Promise<boolean> {
  const saver = textSaves.get(saveKey(worldId, entryId))?.saver;
  await saver?.flush();
  return !saver?.unsaved;
}

/**
 * The page shows a newer state of the Entry with the same text, so its editor stays. What is written
 * from now on knows that state. Text typed before keeps its `base`: the server decides about it.
 */
export function seenWithSameText(worldId: string, entry: Pick<EntryDetail, 'id' | 'updatedAt'>): void {
  const save = textSaves.get(saveKey(worldId, entry.id));
  if (save && !save.saver.unsaved && save.base < entry.updatedAt) save.base = entry.updatedAt;
}

/**
 * The session for this Entry's text: the one still holding unsaved text, or a new one. Also a new one when the
 * editor shows a newer text: React asks for it before the old editor and its session with the outdated `base` go away.
 */
export function textSaveFor(worldId: string, entry: Pick<EntryDetail, 'id' | 'updatedAt'>, deps: TextSaveDeps): TextSave {
  const key = saveKey(worldId, entry.id);
  const existing = textSaves.get(key);
  if (existing && (existing.saver.unsaved || existing.base >= entry.updatedAt)) return existing;
  const save: TextSave = {
    base: entry.updatedAt,
    stale: false,
    saver: new Saver(
      async (doc) => {
        try {
          const saved = await deps.send(doc, deps.remote() ? save.base : undefined);
          save.base = saved.updatedAt;
          return saved;
        } catch (error) {
          // Nothing is lost: the server kept the text as a Revision.
          const refusal = deps.revisionOf(error);
          if (!refusal) throw error;
          const conflict: TextConflict = { worldId, entryId: entry.id, ...refusal, doc };
          for (const listener of conflictListeners) listener(conflict);
          if (refusal.code === 'entry_changed_offline' && !save.stale) {
            save.stale = true;
            if (textSaves.get(key) === save) textSaves.delete(key);
            save.onStale?.();
          }
          return null;
        }
      },
      (saved) => {
        if (!saved) return;
        save.onSaved?.(saved);
        deps.onEntryChanged(saved);
      },
      (failed) => {
        save.onFailed?.(failed);
        if (save.saver.closed && !save.saver.unsaved && textSaves.get(key) === save) textSaves.delete(key);
      },
    ),
  };
  return save;
}

/** The editor shows this session (on mount). A stale session is never handed out again. */
export function attachTextSave(worldId: string, entryId: string, save: TextSave): void {
  if (!save.stale) textSaves.set(saveKey(worldId, entryId), save);
}

/** The editor went away (on unmount). Unsaved text keeps the session for a return to the page. */
export function detachTextSave(worldId: string, entryId: string, save: TextSave): void {
  const key = saveKey(worldId, entryId);
  if (!save.saver.unsaved && textSaves.get(key) === save) textSaves.delete(key);
}
