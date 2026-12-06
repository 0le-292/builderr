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
import { EditorWorldContext, type EditorWorld } from './world';
import { saveBeforeClose } from '../api/before-close';

/** Quiet time after the last key press before saving. */
const SAVE_DELAY_MS = 800;
/** Wait before trying a failed save again. */
const RETRY_MS = 5000;

/** Saves still running, per Entry. Opening an Entry waits for them, so it never shows an older text. */
const running = new Map<string, Promise<unknown>>();

export function whenSaved(entryId?: string): Promise<unknown> {
  return entryId === undefined ? Promise.all(running.values()) : running.get(entryId) ?? Promise.resolve();
}

/** Every open editor's saver. Before the window closes, all of them save what is left. */
const savers = new Set<Saver>();
saveBeforeClose(() => Promise.all([...savers].map((s) => s.flush())));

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
  const saver = useRef<Saver | null>(null);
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
    savers.add(s);
    return () => {
      savers.delete(s);
      void s.close();
    };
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

/**
 * Sends the newest text to the server, one save at a time. Changes made while a save
 * runs are sent right after it. A failed text stays pending and is tried again.
 */
class Saver {
  private pending: TextDoc | null = null;
  private timer: number | undefined;
  private current: Promise<void> | null = null;
  private closed = false;

  constructor(
    private readonly send: (doc: TextDoc) => Promise<EntryDetail>,
    private readonly onSaved: (entry: EntryDetail) => void,
    private readonly onFailed: (failed: boolean) => void,
    private readonly track: (p: Promise<unknown>) => void,
  ) {}

  changed(doc: TextDoc): void {
    this.pending = doc;
    this.schedule(SAVE_DELAY_MS);
  }

  /** Saves what is left once and stops retrying. For when the editor goes away. */
  close(): Promise<void> {
    const done = this.flush();
    this.closed = true;
    return done;
  }

  /** Saves now. Resolves when everything is saved (or the save failed). */
  flush(): Promise<void> {
    window.clearTimeout(this.timer);
    if (this.current) return this.current.then(() => (this.pending ? this.flush() : undefined));
    if (!this.pending) return Promise.resolve();
    const doc = this.pending;
    this.pending = null;
    this.current = this.send(doc).then(
      (entry) => {
        this.onFailed(false);
        this.onSaved(entry);
      },
      () => {
        // Keep the newest text: a change typed meanwhile is newer than the failed one.
        this.pending ??= doc;
        this.onFailed(true);
        this.schedule(RETRY_MS);
      },
    );
    const done = this.current.finally(() => {
      this.current = null;
      if (this.pending) this.schedule(SAVE_DELAY_MS);
    });
    this.track(done);
    return done;
  }

  private schedule(ms: number): void {
    window.clearTimeout(this.timer);
    if (this.closed) return;
    this.timer = window.setTimeout(() => void this.flush(), ms);
  }
}
