// The text of an Entry (ADR 0004). Saves by itself: shortly after the author stops
// typing, when the editor loses focus, when another Entry is opened and before the
// window closes (the desktop app asks before closing). A failed save is kept and tried again.

import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import type { EntryDetail } from '../../../shared/api';
import type { TextDoc } from '../../../shared/text';
import { api } from '../api/client';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';
import { requestContextMenu } from '../ui/ContextMenu';
import { editorExtensions, requestLinkCard } from './extensions';
import { LinkCard, openWebLink } from './LinkCard';
import { saveAllEditors, Saver } from './saver';
import { EditorWorldContext, type EditorWorld } from './world';
import { saveBeforeClose } from '../api/before-close';

/** Saves still running, per Entry. Opening an Entry waits for them, so it never shows an older text. */
const running = new Map<string, Promise<unknown>>();

export function whenSaved(entryId?: string): Promise<unknown> {
  return entryId === undefined ? Promise.all(running.values()) : running.get(entryId) ?? Promise.resolve();
}

// Before the window closes, every open editor saves what is left. All close tasks go through
// one listener (before-close.ts), because the desktop part closes after the first answer.
saveBeforeClose(() => saveAllEditors());

interface Props {
  worldId: string;
  entry: EntryDetail;
  world: EditorWorld;
  onSaved: (entry: EntryDetail) => void;
}

export function EntryEditor({ worldId, entry, world, onSaved }: Props) {
  const worldRef = useRef(world);
  worldRef.current = world;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const [failed, setFailed] = useState(false);

  // One saver per opened Entry; lives as long as the editor.
  const saver = useRef<Saver<TextDoc, EntryDetail> | null>(null);
  saver.current ??= new Saver(
    (doc) => api.setText(worldId, entry.id, doc),
    (e) => onSavedRef.current(e),
    setFailed,
    (p) => {
      running.set(entry.id, p);
      void p.finally(() => running.get(entry.id) === p && running.delete(entry.id));
    },
  );

  // Built once per opened Entry: new objects on every render would make the editor reload its settings.
  const [options] = useState(() => ({
    extensions: editorExtensions({ world: worldRef, entryName: entry.name }),
    content: entry.text ?? undefined,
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
    onUpdate: ({ editor: ed }) => saver.current?.changed(ed.getJSON() as TextDoc),
    onBlur: () => void saver.current?.flush(),
  });

  // Registered while the editor is open; when the page goes (another Entry opened,
  // writing mode, ...) it saves what is left once, without retrying after.
  useEffect(() => {
    const s = saver.current!;
    s.open();
    return () => void s.close();
  }, []);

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
        <EditorContent editor={editor} />
        {editor && <LinkCard editor={editor} frame={frame} />}
      </div>
      {failed && (
        <div className="editor-status text-ui" role="alert">
          <span>{t('editor.saveFailed')}</span>
          <Button variant="ghost" size="sm" onClick={() => void saver.current?.flush()}>
            {t('editor.retry')}
          </Button>
        </div>
      )}
    </EditorWorldContext.Provider>
  );
}
