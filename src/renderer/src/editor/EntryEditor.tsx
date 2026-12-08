// The text of an Entry (ADR 0004). Saves by itself: shortly after the author stops
// typing, when the editor loses focus, when another Entry is opened and before the
// window closes (the desktop app asks before closing). A failed save is kept and tried again.

import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { IMAGE_MEDIA_TYPES, type EntryDetail } from '../../../shared/api';
import type { TextDoc } from '../../../shared/text';
import { api } from '../api/client';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';
import { requestContextMenu } from '../ui/ContextMenu';
import { editorExtensions, requestLinkCard } from './extensions';
import { insertInlineImage } from './inline-images';
import { LinkCard, openWebLink } from './LinkCard';
import { Saver } from './saver';
import { EditorWorldContext, type EditorWorld } from './world';

interface EditorSave {
  saver: Saver<TextDoc, EntryDetail>;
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

export async function saveEntryText(worldId: string, entryId: string): Promise<boolean> {
  const saver = editorSaves.get(saveKey(worldId, entryId))?.saver;
  await saver?.flush();
  return !saver?.unsaved;
}

interface Props {
  worldId: string;
  entry: EntryDetail;
  world: EditorWorld;
  onSaved: (entry: EntryDetail) => void;
  onEntryChanged: (entry: EntryDetail) => void;
}

export function EntryEditor({ worldId, entry, world, onSaved, onEntryChanged }: Props) {
  const worldRef = useRef(world);
  worldRef.current = world;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const key = saveKey(worldId, entry.id);
  const [session] = useState<EditorSave>(() => {
    const existing = editorSaves.get(key);
    if (existing) return existing;
    const save: EditorSave = {
      saver: new Saver(
        (doc) => api.setText(worldId, entry.id, doc),
        (saved) => {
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
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  // Built once per opened Entry: new objects on every render would make the editor reload its settings.
  const [options] = useState(() => ({
    extensions: editorExtensions({
      world: worldRef,
      worldId,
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
  const editor = useEditor({
    ...options,
    onUpdate: ({ editor: ed }) => saver.changed(ed.getJSON() as TextDoc),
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
      {failed && (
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
