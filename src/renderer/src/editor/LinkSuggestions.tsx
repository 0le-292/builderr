import { Extension, type Editor } from '@tiptap/core';
import { skipTrailingNodeMeta } from '@tiptap/extensions';
import { closeHistory } from '@tiptap/pm/history';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import type { SuggestionStyle } from '../../../shared/accent-colors';
import { findLinkSuggestions, linkNames, type LinkSuggestion } from '../../../shared/link-suggestions';
import { MENTION_NODE, MENTION_TEXT, type TextDoc } from '../../../shared/text';
import { t } from '../i18n/i18n';
import { ListCanonBadge } from '../ui/CanonStatus';
import { requestContextMenu, textMenu, type MenuAction } from '../ui/ContextMenu';
import { TypeIcon } from '../ui/components';
import { WordCard } from './WordCard';
import type { EditorWorld } from './world';

const marks = new PluginKey<DecorationSet>('linkSuggestions');
const PAUSE_MS = 1000;

// Even a metadata-only transaction can make TipTap append a paragraph after a final
// image or heading. Keep decoration changes out of the document and its undo history.
function displayMarks(editor: Editor, set: DecorationSet) {
  editor.view.dispatch(editor.state.tr.setMeta(marks, set).setMeta(skipTrailingNodeMeta, true));
}

// Discard all positions immediately on a text change, including undo and paste.
export const LinkSuggestionMarks = Extension.create({
  name: 'linkSuggestions',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: marks,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, previous) => tr.docChanged ? DecorationSet.empty : tr.getMeta(marks) ?? previous,
      },
      props: { decorations: (state) => marks.getState(state) },
    })];
  },
});

export interface SuggestionOptions {
  style: SuggestionStyle | null;
  ignored: string[];
  onIgnore: (hit: LinkSuggestion) => void;
  offline: boolean;
}

export function useLinkSuggestions(editor: Editor, world: EditorWorld, options: SuggestionOptions) {
  const { entryId, entries, types } = world;
  const { style, ignored } = options;
  const canonStatusEnabled = !!world.canonLists;
  const [popup, setPopup] = useState<LinkSuggestion | null>(null);
  const due = useRef(0);

  useLayoutEffect(() => {
    setPopup(null);
    if (!style || !editor.isEditable) {
      displayMarks(editor, DecorationSet.empty);
      return;
    }
    const names = linkNames(entries, types, { canonStatusEnabled });
    let timer: number;
    const refresh = () => {
      if (editor.isDestroyed || !editor.isEditable) return;
      const hits = findLinkSuggestions(editor.getJSON() as TextDoc, names, { entryId, ignored });
      displayMarks(editor, DecorationSet.create(editor.state.doc, hits.map((hit) => Decoration.inline(hit.from, hit.to, {
        class: `link-suggestion ${style}`, 'data-link-from': String(hit.from),
      }, { hit }))));
    };
    const afterTyping = () => {
      setPopup(null);
      window.clearTimeout(timer);
      due.current = performance.now() + PAUSE_MS;
      timer = window.setTimeout(refresh, PAUSE_MS);
    };
    // A save also refreshes the Entry list. Keep the original deadline.
    const remaining = due.current - performance.now();
    if (remaining > 0) timer = window.setTimeout(refresh, remaining);
    else refresh();
    editor.on('update', afterTyping);
    return () => {
      window.clearTimeout(timer);
      editor.off('update', afterTyping);
    };
  }, [editor, entryId, entries, types, canonStatusEnabled, style, ignored]);

  const hitAt = (event: MouseEvent): LinkSuggestion | undefined => {
    const element = (event.target as Element).closest<HTMLElement>('[data-link-from]');
    // The keyboard context menu targets the editor itself.
    const keyboard = event.type === 'contextmenu' && event.target === editor.view.dom && event.button !== 2;
    if (!element && !keyboard) return;
    const pos = element ? Number(element.dataset.linkFrom) : editor.state.selection.from;
    return marks.getState(editor.state)?.find(pos, pos).find((d) => d.from <= pos && d.to > pos)?.spec.hit;
  };

  const actions = (hit: LinkSuggestion): MenuAction[] => {
    const valid = () => !editor.isDestroyed && editor.isEditable &&
      marks.getState(editor.state)?.find(hit.from, hit.to).some((d) => d.spec.hit === hit);
    const targets = hit.targetIds.flatMap((id) => {
      const entry = entries.find((candidate) => candidate.id === id);
      if (!entry) return [];
      return [{
        label: t('linkSuggestions.linkTo', { name: entry.name }),
        leading: <TypeIcon type={types.get(entry.typeId)?.baseType ?? 'note'} />,
        trailing: <ListCanonBadge lists={world.canonLists ?? null} status={entry.canonStatus} />,
        onSelect: () => {
          if (!valid()) return;
          const { from, to, text } = hit;
          const { doc, tr, schema } = editor.state;
          // Keep the formatting shared by the entire word, just like linkInText.
          const common = doc.resolve(from).nodeAfter!.marks.filter((mark) => {
            let shared = true;
            doc.nodesBetween(from, to, (node) => {
              if (node.isText && !mark.isInSet(node.marks)) shared = false;
            });
            return shared;
          });
          const mention = schema.node(MENTION_NODE, { id, [MENTION_TEXT]: text === entry.name ? null : text }, undefined, common);
          editor.view.dispatch(closeHistory(tr).replaceWith(from, to, mention));
          editor.view.focus();
        },
      }];
    });
    return [...targets, {
      label: t('linkSuggestions.ignore'), disabled: options.offline,
      onSelect: () => { if (valid()) options.onIgnore(hit); },
    }];
  };

  return {
    onClick(event: MouseEvent) {
      if (event.detail > 1 || !editor.state.selection.empty) return;
      setPopup(hitAt(event) ?? null);
    },
    onContextMenu(event: MouseEvent) {
      setPopup(null);
      const hit = hitAt(event);
      if (!hit) return false;
      const items = actions(hit);
      const ignore = items.pop()!;
      requestContextMenu(event, (info) => [...items, 'separator', ignore, 'separator', ...textMenu(info)]);
      return true;
    },
    card: popup && <SuggestionPopup key={popup.from} editor={editor} hit={popup} items={actions(popup)}
      close={() => setPopup(null)} />,
  };
}

function SuggestionPopup({ editor, hit, items, close }: {
  editor: Editor;
  hit: LinkSuggestion;
  items: MenuAction[];
  close: () => void;
}) {
  const [active, setActive] = useState(-1);
  useLayoutEffect(() => {
    const current = marks.getState(editor.state);
    if (!current) return;
    const highlight = Decoration.inline(hit.from, hit.to, { class: 'active' });
    displayMarks(editor, current.add(editor.state.doc, [highlight]));
    return () => {
      if (editor.isDestroyed) return;
      const set = marks.getState(editor.state);
      if (set) displayMarks(editor, set.remove([highlight]));
    };
  }, [editor, hit]);

  // Keep the caret in the word. Hover alone must never turn Enter into a link.
  useLayoutEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      if (['Control', 'Alt', 'Meta', 'Shift'].includes(e.key)) return;
      const arrow = e.key === 'ArrowDown' || e.key === 'ArrowUp';
      const pick = e.key === 'Enter' && active >= 0;
      if (arrow || pick || e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
      if (arrow) {
        const count = items.at(-1)?.disabled ? items.length - 1 : items.length;
        const next = e.key === 'ArrowDown' ? (active + 1) % count : active <= 0 ? count - 1 : active - 1;
        setActive(next);
        return;
      }
      close();
      if (pick) items[active]?.onSelect();
    };
    window.addEventListener('keydown', keyDown, true);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('keydown', keyDown, true);
      window.removeEventListener('blur', close);
    };
  }, [items, active, close]);

  return (
    <WordCard editor={editor} at={hit.from} dismiss={close} className="menu suggestion-popup wb-scroll"
      role="menu" aria-label={t('editor.linkTitle')} onMouseDown={(e) => e.preventDefault()}>
      {items.map((item, index) => (
        <div key={index}>
          {index === items.length - 1 && <div className="menu-sep" role="separator" />}
          <button type="button" className={`menu-item text-ui${active === index ? ' is-active' : ''}`}
            role="menuitem" disabled={item.disabled} tabIndex={-1}
            ref={(button) => { if (active === index) button?.scrollIntoView({ block: 'nearest' }); }}
            onClick={() => { close(); item.onSelect(); }}>
            {item.leading}<span className="menu-item-label">{item.label}</span>{item.trailing}
          </button>
        </div>
      ))}
    </WordCard>
  );
}
