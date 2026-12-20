// The small card for Web Links, under the link or the cursor:
// - with the cursor in a link: its address, and Open / Edit / Remove
// - after Ctrl+K or "/link": Text and Web address, to create or change a link
// Links open in the author's normal browser, never inside the app.

import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { normalizeWebAddress } from '../../../shared/web-address';
import { shortcutText, t } from '../i18n/i18n';
import { Button, Input } from '../ui/components';
import { requestLinkCard } from './extensions';

export function openWebLink(href: string): void {
  if (window.wb) void window.wb.openWebLink(href);
  else window.open(href, '_blank', 'noopener,noreferrer');
}

interface Draft {
  from: number;
  to: number;
  text: string;
  url: string;
  /** Text and range of an existing link or selection; unchanged text keeps its formatting. */
  originalText: string;
}

interface Props {
  editor: Editor;
  /** The element the card is placed in (positioned), around the editor. */
  frame: RefObject<HTMLDivElement | null>;
}

export function LinkCard({ editor, frame }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      inLink: e.isActive('link') && e.state.selection.empty,
      href: (e.getAttributes('link').href as string | undefined) ?? '',
      at: e.state.selection.from,
      focused: e.isFocused,
    }),
  });

  // Ctrl+K and "/link" open the form for the selection or the link under the cursor.
  useEffect(() => {
    const storage = (editor.storage as unknown as Record<string, { request: (() => void) | null }>).link;
    if (!storage) return;
    storage.request = () => {
      if (editor.isActive('link')) editor.chain().extendMarkRange('link').run();
      const { from, to } = editor.state.selection;
      const text = editor.state.doc.textBetween(from, to, ' ');
      setDraft({ from, to, text, url: (editor.getAttributes('link').href as string | undefined) ?? '', originalText: text });
      setError(null);
    };
    return () => {
      storage.request = null;
    };
  }, [editor]);

  const showView = !draft && state.inLink && state.focused && state.href !== '';
  const anchor = draft ? draft.from : state.at;

  // Under the line of the link or cursor, kept inside the text column.
  useLayoutEffect(() => {
    if (!draft && !showView) return setPos(null);
    const box = frame.current?.getBoundingClientRect();
    const card = cardRef.current;
    if (!box || !card) return;
    const at = editor.view.coordsAtPos(Math.min(anchor, editor.state.doc.content.size));
    const left = Math.max(0, Math.min(at.left - box.left, box.width - card.offsetWidth));
    setPos({ top: at.bottom - box.top, left });
  }, [draft, showView, anchor, editor, frame]);

  if (!draft && !showView) return null;

  // The editor's own focus() waits for the next frame; a key typed meanwhile would be lost. Focus right away.
  const backToText = () => editor.view.focus();

  const close = () => {
    setDraft(null);
    backToText();
  };

  const save = () => {
    if (!draft) return;
    const href = normalizeWebAddress(draft.url);
    if (!href) return setError(t('editor.link.urlInvalid'));
    const text = draft.text.trim() || draft.url.trim();
    const chain = editor.chain().focus();
    if (draft.from !== draft.to && text === draft.originalText) {
      // Same text: only set the address, so bold or italic inside it stay.
      chain.setTextSelection({ from: draft.from, to: draft.to }).setLink({ href }).setTextSelection(draft.to).run();
    } else {
      chain
        .insertContentAt({ from: draft.from, to: draft.to }, { type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
        .setTextSelection(draft.from + text.length)
        .run();
    }
    setDraft(null);
    backToText();
  };

  const style = pos ? { top: pos.top, left: pos.left } : { visibility: 'hidden' as const };

  if (draft)
    return (
      <div
        ref={cardRef}
        className="link-card link-card-form"
        style={style}
        role="group"
        aria-label={t('editor.link.title')}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
          if (e.key === 'Escape') {
            e.preventDefault();
            close();
          }
        }}
      >
        <Input
          size="sm"
          label={t('editor.link.textLabel')}
          placeholder={t('editor.link.textPlaceholder')}
          value={draft.text}
          autoFocus={!draft.text}
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
        />
        <Input
          size="sm"
          label={t('editor.link.urlLabel')}
          placeholder={t('editor.link.urlPlaceholder')}
          value={draft.url}
          error={error}
          autoFocus={!!draft.text}
          onChange={(e) => {
            setDraft({ ...draft, url: e.target.value });
            setError(null);
          }}
        />
        <div className="link-card-actions">
          <Button variant="ghost" size="sm" onClick={close}>
            {t('editor.link.cancel')}
          </Button>
          <Button variant="primary" size="sm" onClick={save}>
            {t('editor.link.save')}
          </Button>
        </div>
      </div>
    );

  return (
    <div
      ref={cardRef}
      className="link-card link-card-view"
      style={style}
      // Clicks on the card must not take the focus from the editor, or the card would vanish first.
      onMouseDown={(e) => e.preventDefault()}
    >
      <span className="link-card-url text-ui" title={state.href}>
        {state.href.replace(/^(mailto:|https?:\/\/)/, '').replace(/\/$/, '')}
      </span>
      <Button variant="ghost" size="sm" icon="external-link" title={shortcutText('editor.link.openHint')} onClick={() => openWebLink(state.href)}>
        {t('editor.link.open')}
      </Button>
      <Button variant="ghost" size="sm" iconOnly icon="pencil" onClick={() => requestLinkCard(editor)}>
        {t('editor.link.edit')}
      </Button>
      <Button variant="ghost" size="sm" iconOnly icon="unlink" onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()}>
        {t('editor.link.remove')}
      </Button>
    </div>
  );
}
