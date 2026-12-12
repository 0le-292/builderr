// The text of an Entry (ADR 0004). Saves by itself: shortly after the author stops
// typing, when the editor loses focus, when another Entry is opened and before the
// window closes (the desktop app asks before closing). A failed save is kept and tried again.

import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { IMAGE_MEDIA_TYPES, type EntryDetail } from '../../../shared/api';
import type { TextDoc } from '../../../shared/text';
import { api, ApiError } from '../api/client';
import { connectionState, holdsLock, otherHolder, updateConnection, useConnection } from '../api/connection';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';
import { requestContextMenu } from '../ui/ContextMenu';
import { editorExtensions, requestLinkCard } from './extensions';
import { insertInlineImage } from './inline-images';
import { LinkCard, openWebLink } from './LinkCard';
import { Saver } from './saver';
import { EditorWorldContext, type EditorWorld } from './world';

/** Text the server kept as a Revision instead of the Entry's text (Server Mode, M6.5). */
export interface TextConflict {
  worldId: string;
  entryId: string;
  code: 'entry_locked' | 'entry_changed_offline' | 'entry_trashed';
  writerName: string;
  doc: TextDoc;
}

const conflictListeners = new Set<(conflict: TextConflict) => void>();

export function onTextConflict(listener: (conflict: TextConflict) => void): () => void {
  conflictListeners.add(listener);
  return () => void conflictListeners.delete(listener);
}

interface EditorSave {
  saver: Saver<TextDoc, EntryDetail | null>;
  /** The Entry's `updatedAt` this program saw last (Server Mode: offline text never overwrites others). */
  base: string;
  onSaved?: (entry: EntryDetail) => void;
  onFailed?: (failed: boolean) => void;
}

// Keep one saver per Entry while open or unsaved, including across a return to the page.
const editorSaves = new Map<string, EditorSave>();
const saveKey = (worldId: string, entryId: string) => `${worldId}:${entryId}`;

export function whenSaved(worldId: string, entryId?: string): Promise<unknown> {
  if (entryId !== undefined) return editorSaves.get(saveKey(worldId, entryId))?.saver.saving ?? Promise.resolve();
  return Promise.all([...editorSaves.values()].map(({ saver }) => saver.saving));
}

/** Text of this Entry typed but not yet saved. */
export function hasUnsavedEntryText(worldId: string, entryId: string): boolean {
  return editorSaves.get(saveKey(worldId, entryId))?.saver.unsaved ?? false;
}

export async function saveEntryText(worldId: string, entryId: string): Promise<boolean> {
  const saver = editorSaves.get(saveKey(worldId, entryId))?.saver;
  await saver?.flush();
  return !saver?.unsaved;
}

interface Props {
  worldId: string;
  clipboardSourceId: string;
  entry: EntryDetail;
  world: EditorWorld;
  onSaved: (entry: EntryDetail) => void;
  onEntryChanged: (entry: EntryDetail) => void;
}

export function EntryEditor({ worldId, clipboardSourceId, entry, world, onSaved, onEntryChanged }: Props) {
  const worldRef = useRef(world);
  worldRef.current = world;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const key = saveKey(worldId, entry.id);
  const [session] = useState<EditorSave>(() => {
    const existing = editorSaves.get(key);
    if (existing) return existing;
    const save: EditorSave = {
      base: entry.updatedAt,
      saver: new Saver(
        async (doc) => {
          const remote = connectionState().worldId === worldId;
          try {
            const saved = await api.setText(worldId, entry.id, doc, remote ? save.base : undefined);
            save.base = saved.updatedAt;
            return saved;
          } catch (error) {
            // Nothing is lost: the server kept the text as a Revision.
            if (!(error instanceof ApiError) || !error.details.savedAsRevision) throw error;
            const code = error.code === 'entry_changed_offline' || error.code === 'entry_trashed' ? error.code : 'entry_locked';
            const conflict: TextConflict = { worldId, entryId: entry.id, code, writerName: error.details.writerName ?? '', doc };
            for (const listener of conflictListeners) listener(conflict);
            return null;
          }
        },
        (saved) => {
          if (!saved) return;
          save.onSaved?.(saved);
          onEntryChanged(saved);
        },
        (failed) => {
          save.onFailed?.(failed);
          if (save.saver.closed && !save.saver.unsaved && editorSaves.get(key) === save) editorSaves.delete(key);
        },
      ),
    };
    return save;
  });
  const { saver } = session;
  const [failed, setFailed] = useState(saver.failed);
  const { online } = useConnection();
  const claiming = useRef(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  // Built once per opened Entry: new objects on every render would make the editor reload its settings.
  const [options] = useState(() => ({
    extensions: editorExtensions({
      world: worldRef,
      worldId,
      clipboardSourceId,
      entryName: entry.name,
      chooseImage: () => imageInput.current?.click(),
      onImageError: setImageError,
    }),
    content: saver.draft ?? entry.text ?? undefined,
    editorProps: {
      attributes: {
        class: 'entry-editor wb-prose text-prose',
        'aria-label': t('editor.label', { name: entry.name }),
        spellcheck: 'true',
      },
      // Ctrl+click (Cmd+click on a Mac) on a Web Link opens it right away.
      handleClick: (_view: unknown, _pos: number, event: MouseEvent) => {
        if (!event.ctrlKey && !event.metaKey) return false;
        const href = (event.target as HTMLElement | null)?.closest('a.web-link')?.getAttribute('href');
        if (!href) return false;
        openWebLink(href);
        return true;
      },
    },
  }));
  const frame = useRef<HTMLDivElement>(null);
  /** In a Server World the first change takes the Edit Lock at once, before the text is saved (M6.5). */
  const claimLock = () => {
    const state = connectionState();
    if (state.worldId !== worldId || !state.online || claiming.current || holdsLock(entry.id, state)) return;
    claiming.current = true;
    api.lockEntry(worldId, entry.id).catch((error: unknown) => {
      // Someone was faster: the page turns read only, and what was typed is kept as a Revision.
      if (error instanceof ApiError && error.code === 'entry_locked' && !otherHolder(entry.id)) {
        const holder = { clientId: '', accountId: '', writerName: error.details.writerName ?? '' };
        updateConnection({ locks: new Map(connectionState().locks).set(entry.id, holder) });
      }
    }).finally(() => { claiming.current = false; });
  };
  const editor = useEditor({
    ...options,
    onUpdate: ({ editor: ed }) => {
      saver.changed(ed.getJSON() as TextDoc);
      claimLock();
    },
    onBlur: () => void saver.flush(),
  });

  useEffect(() => {
    editorSaves.set(key, session);
    session.onSaved = (saved) => onSavedRef.current(saved);
    session.onFailed = setFailed;
    saver.open();
    setFailed(saver.failed);
    return () => {
      session.onSaved = undefined;
      session.onFailed = undefined;
      void saver.close();
      if (!saver.unsaved) editorSaves.delete(key);
    };
  }, [key, saver, session]);

  return (
    <EditorWorldContext.Provider value={world}>
      <div
        className="editor-frame"
        ref={frame}
        // Right-click on a Web Link (Issue #21). The rest of the text gets the usual text menu.
        onContextMenu={(e) => {
          const link = (e.target as Element).closest('a.web-link');
          const href = link?.getAttribute('href');
          if (!editor || !link || !href) return;
          // A place inside the link, so Edit and Remove act on this link.
          const inside = editor.view.posAtDOM(link, 0) + 1;
          requestContextMenu(e, () => [
            { label: t('contextMenu.openLink'), icon: 'external-link', onSelect: () => openWebLink(href) },
            { label: t('contextMenu.copyAddress'), icon: 'link', onSelect: () => void navigator.clipboard.writeText(href).catch(() => undefined) },
            'separator',
            {
              label: t('contextMenu.editLink'),
              icon: 'pencil',
              onSelect: () => {
                editor.chain().focus().setTextSelection(inside).run();
                requestLinkCard(editor);
              },
            },
            {
              label: t('contextMenu.removeLink'),
              icon: 'unlink',
              onSelect: () => editor.chain().focus().setTextSelection(inside).extendMarkRange('link').unsetLink().run(),
            },
          ]);
        }}
      >
        <input ref={imageInput} type="file" accept={IMAGE_MEDIA_TYPES.join(',')} hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (editor && file) insertInlineImage(editor, file);
          }} />
        <EditorContent editor={editor} />
        {editor && <LinkCard editor={editor} frame={frame} />}
      </div>
      {imageError && <p className="entry-image-error text-ui" role="alert">{imageError}</p>}
      {failed && online && (
        <div className="editor-status text-ui" role="alert">
          <span>{t('editor.saveFailed')}</span>
          <Button variant="ghost" size="sm" onClick={() => void saver.flush()}>
            {t('editor.retry')}
          </Button>
        </div>
      )}
    </EditorWorldContext.Provider>
  );
}
