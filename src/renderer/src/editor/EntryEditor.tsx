// The text of an Entry (ADR 0004). Saves by itself: shortly after the author stops
// typing, when the editor loses focus, when another Entry is opened and before the
// window closes (the desktop app asks before closing). A failed save is kept and tried again.

import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { IMAGE_MEDIA_TYPES, type EntryDetail } from '../../../shared/api';
import type { TextDoc } from '../../../shared/text';
import { api, ApiError } from '../api/client';
import { connectionState, holdsLock, otherHolder, updateConnection, useConnection } from '../api/connection';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';
import { requestContextMenu } from '../ui/ContextMenu';
import { editorExtensions, requestLinkCard } from './extensions';
import { insertInlineImage } from './inline-images';
import { LinkSuggestionMarks, useLinkSuggestions, type LinkSuggestionOptions } from './LinkSuggestions';
import { LinkCard, openWebLink } from './LinkCard';
import { attachTextSave, detachTextSave, textSaveFor, type TextSave } from './text-saves';
import { EditorWorldContext, type EditorWorld } from './world';

interface Props {
  worldId: string;
  clipboardSourceId: string;
  entry: EntryDetail;
  world: EditorWorld;
  linkSuggestions: LinkSuggestionOptions;
  onSaved: (entry: EntryDetail) => void;
  onEntryChanged: (entry: EntryDetail) => void;
  /** The server kept the text as a Revision because someone changed the Entry while this program was offline (#65). */
  onStale?: () => void;
}

export function EntryEditor({ worldId, clipboardSourceId, entry, world, linkSuggestions, onSaved, onEntryChanged, onStale }: Props) {
  const entryName = useRef(entry.name);
  entryName.current = entry.name;
  const worldRef = useRef(world);
  worldRef.current = world;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const onStaleRef = useRef(onStale);
  onStaleRef.current = onStale;
  const [session] = useState<TextSave>(() => textSaveFor(worldId, entry, {
    send: (doc, base) => api.setText(worldId, entry.id, doc, base),
    remote: () => connectionState().worldId === worldId,
    revisionOf: (error) => {
      if (!(error instanceof ApiError) || !error.details.savedAsRevision) return null;
      const code = error.code === 'entry_changed_offline' || error.code === 'entry_trashed' ? error.code : 'entry_locked';
      return { code, revisionId: error.details.revisionId, writerName: error.details.writerName ?? '' };
    },
    onEntryChanged,
  }));
  const { saver } = session;
  const [failed, setFailed] = useState(saver.failed);
  const { online } = useConnection();
  const claiming = useRef(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  // Built once per opened Entry: new objects on every render would make the editor reload its settings.
  const [options] = useState(() => ({
    extensions: [LinkSuggestionMarks, ...editorExtensions({
      world: worldRef,
      worldId,
      clipboardSourceId,
      entryName: () => entryName.current,
      chooseImage: () => imageInput.current?.click(),
      onImageError: setImageError,
    })],
    content: saver.draft ?? entry.text ?? undefined,
    editorProps: {
      attributes: {
        class: 'entry-editor wb-prose text-prose',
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
  // Refresh the label and empty-text hint after a rename, preserving the editor and its history.
  const editorProps = useMemo(() => ({
    ...options.editorProps,
    attributes: { ...options.editorProps.attributes, 'aria-label': t('editor.label', { name: entry.name }) },
  }), [options, entry.name]);
  const editor = useEditor({
    ...options,
    editorProps,
    onUpdate: ({ editor: ed }) => {
      saver.changed(ed.getJSON() as TextDoc);
      claimLock();
    },
    onBlur: () => void saver.flush(),
  });
  const links = useLinkSuggestions(editor, world, linkSuggestions);
  // Every Mention reads this. The page draws often (typing, saving), so only a change of what a Mention shows may
  // reach them. The functions are new each time: they are looked up when they are called.
  const { entryId, entries, mentioned, types, canonLists } = world;
  const shownWorld = useMemo<EditorWorld>(() => ({
    entryId, entries, mentioned, types, canonLists,
    entryMenu: (id, actions) => worldRef.current.entryMenu?.(id, actions) ?? actions,
    openEntry: (id) => worldRef.current.openEntry(id),
    createEntry: (name) => worldRef.current.createEntry(name),
  }), [entryId, entries, mentioned, types, canonLists]);
  const editorRef = useRef(editor);
  editorRef.current = editor;

  useEffect(() => {
    attachTextSave(worldId, entry.id, session);
    session.onSaved = (saved) => onSavedRef.current(saved);
    session.onFailed = setFailed;
    // Its base is outdated: no more typing here until the page has loaded the Entry anew.
    session.onStale = () => {
      editorRef.current.setEditable(false);
      onStaleRef.current?.();
    };
    if (session.stale) session.onStale();
    saver.open();
    setFailed(saver.failed);
    return () => {
      session.onSaved = undefined;
      session.onFailed = undefined;
      session.onStale = undefined;
      void saver.close();
      detachTextSave(worldId, entry.id, session);
    };
  }, [worldId, entry.id, saver, session]);

  return (
    <EditorWorldContext.Provider value={shownWorld}>
      <div
        className="editor-frame"
        ref={frame}
        onClick={links.onClick}
        onContextMenu={(e) => {
          if (links.onContextMenu(e)) return;
          const link = (e.target as Element).closest('a.web-link');
          const href = link?.getAttribute('href');
          if (!link || !href) return;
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
            if (file) insertInlineImage(editor, file);
          }} />
        <EditorContent editor={editor} />
        {links.card}
        <LinkCard editor={editor} frame={frame} />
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
