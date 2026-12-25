import { Extension, type Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { LinkSuggestionStyle } from '../../../shared/accent-colors';
import type { EntrySummary, EntryTypeInfo } from '../../../shared/api';
import { findLinkSuggestions, linkNames, type LinkNames, type LinkSuggestion } from '../../../shared/link-suggestions';
import { MENTION_NODE, MENTION_TEXT, ownMentionText, type TextDoc } from '../../../shared/text';
import { t } from '../i18n/i18n';
import { ListCanonBadge } from '../ui/CanonStatus';
import { requestContextMenu, textMenu, type MenuAction } from '../ui/ContextMenu';
import { TypeIcon } from '../ui/components';
import { WordCard } from './WordCard';
import type { EditorWorld } from './world';

const marks = new PluginKey<DecorationSet>('linkSuggestions');
const PAUSE_MS = 1000;

/** Changes only what is displayed, never the document or its undo history. */
export const marksTransaction = (state: EditorState, set: DecorationSet) => state.tr.setMeta(marks, set);

function displayMarks(editor: Editor, set: DecorationSet) {
  editor.view.dispatch(marksTransaction(editor.state, set));
}

const samePlace = (a: LinkSuggestion, b: LinkSuggestion) => a.from === b.from && a.to === b.to && a.text === b.text;

/** The marked place at a position. The caret after the last letter still belongs to the word, as after typing it. */
export function linkSuggestionAt(state: EditorState, pos: number): LinkSuggestion | undefined {
  const found = marks.getState(state)?.find(pos, pos).filter((mark) => mark.spec.hit) ?? [];
  return (found.find((mark) => mark.from <= pos && mark.to > pos) ?? found.find((mark) => mark.to === pos))?.spec.hit;
}

/** Replaces the word with a Mention that shows it. */
export function linkWord(view: Pick<EditorView, 'state' | 'dispatch'>, { from, to, text }: LinkSuggestion, target: { id: string; name: string }) {
  const { doc, tr, schema } = view.state;
  // Keep the formatting shared by the entire word, just like linkInText.
  const common = doc.resolve(from).nodeAfter!.marks.filter((mark) => {
    let shared = true;
    doc.nodesBetween(from, to, (node) => {
      if (node.isText && !mark.isInSet(node.marks)) shared = false;
    });
    return shared;
  });
  const mention = schema.node(MENTION_NODE, { id: target.id, [MENTION_TEXT]: ownMentionText(text, target.name) }, undefined, common);
  // An undo step of its own: Ctrl+Z takes back neither what was typed before nor what comes next with it.
  view.dispatch(closeHistory(tr).replaceWith(from, to, mention));
  view.dispatch(closeHistory(view.state.tr));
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

type NameSources = [entries: EntrySummary[], types: ReadonlyMap<string, EntryTypeInfo>, canonStatusEnabled: boolean];

/** What decides about the names of a World, whatever else a save changed or reordered in the Entry list. */
const keys = new WeakMap<EntrySummary[], { types: NameSources[1]; canonStatusEnabled: boolean; key: string }>();
function namesKey(...[entries, types, canonStatusEnabled]: NameSources): string {
  const known = keys.get(entries);
  if (known?.types === types && known.canonStatusEnabled === canonStatusEnabled) return known.key;
  const key = JSON.stringify([canonStatusEnabled, entries.map((entry) => [
    entry.id, entry.name, entry.aliases, entry.canonStatus, types.get(entry.typeId)?.baseType,
  ].flat().join('\n')).sort()]);
  keys.set(entries, { types, canonStatusEnabled, key });
  return key;
}

/** The names of the open World. Preparing them takes a while in a large World, and most Entries are opened without a change to them. */
let prepared: { key: string; names: LinkNames } | null = null;
function preparedNames(...sources: NameSources): LinkNames {
  const key = namesKey(...sources);
  if (prepared?.key !== key) prepared = { key, names: linkNames(sources[0], sources[1], { canonStatusEnabled: sources[2] }) };
  return prepared.names;
}

export interface LinkSuggestionOptions {
  style: LinkSuggestionStyle | null;
  ignored: string[];
  onIgnore: (hit: LinkSuggestion) => void;
  ignoreDisabled: boolean;
}

export function useLinkSuggestions(editor: Editor, world: EditorWorld, options: LinkSuggestionOptions) {
  const { entryId, entries, types } = world;
  const { style, ignored } = options;
  const canonStatusEnabled = !!world.canonLists;
  const [popup, setPopup] = useState<LinkSuggestion | null>(null);
  const due = useRef(0);

  // Every save, also one of the other Author, brings a new and reordered Entry list. Only what decides
  // about matches may touch the marks: otherwise an open popup or menu would lose its place.
  const relevant = useMemo(() => JSON.stringify([ignored, namesKey(entries, types, canonStatusEnabled)]), [entries, types, ignored, canonStatusEnabled]);

  useLayoutEffect(() => {
    if (!style || !editor.isEditable) {
      setPopup(null);
      displayMarks(editor, DecorationSet.empty);
      return;
    }
    let timer: number;
    let frame = 0;
    const refresh = () => {
      if (editor.isDestroyed || !editor.isEditable) return;
      const names = preparedNames(entries, types, canonStatusEnabled);
      const hits = findLinkSuggestions(editor.getJSON() as TextDoc, names, { entryId, ignored });
      displayMarks(editor, DecorationSet.create(editor.state.doc, hits.map((hit) => Decoration.inline(hit.from, hit.to, {
        class: `link-suggestion ${style}`, 'data-link-from': String(hit.from),
      }, { hit }))));
      setPopup((open) => open && (hits.find((hit) => samePlace(hit, open)) ?? null));
    };
    const afterTyping = () => {
      setPopup(null);
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      due.current = performance.now() + PAUSE_MS;
      timer = window.setTimeout(refresh, PAUSE_MS);
    };
    // A save also refreshes the Entry list. Keep the original deadline.
    const remaining = due.current - performance.now();
    if (remaining > 0) timer = window.setTimeout(refresh, remaining);
    // First show the text, then look for names in it.
    else frame = window.requestAnimationFrame(() => { timer = window.setTimeout(refresh, 0); });
    editor.on('update', afterTyping);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      editor.off('update', afterTyping);
    };
    // `relevant` stands for entries, types, ignored and canonStatusEnabled.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, entryId, relevant, style]);

  const hitAt = (event: MouseEvent): LinkSuggestion | undefined => {
    const element = (event.target as Element).closest<HTMLElement>('[data-link-from]');
    // The keyboard context menu targets the editor itself.
    const keyboard = event.type === 'contextmenu' && event.target === editor.view.dom && event.button !== 2;
    if (!element && !keyboard) return;
    return linkSuggestionAt(editor.state, element ? Number(element.dataset.linkFrom) : editor.state.selection.from);
  };

  const actions = (hit: LinkSuggestion): LinkSuggestionChoices => {
    /** The place as it is marked now. Undefined once the text or the names have changed. */
    const current = () => {
      const now = editor.isDestroyed || !editor.isEditable ? undefined : linkSuggestionAt(editor.state, hit.from);
      return now && samePlace(now, hit) ? now : undefined;
    };
    const targets = hit.targetIds.flatMap((id) => {
      const entry = entries.find((candidate) => candidate.id === id);
      if (!entry) return [];
      return [{
        label: t('linkSuggestions.linkTo', { name: entry.name }),
        leading: <TypeIcon type={types.get(entry.typeId)?.baseType ?? 'note'} />,
        trailing: <ListCanonBadge lists={world.canonLists ?? null} status={entry.canonStatus} />,
        onSelect: () => {
          if (!current()?.targetIds.includes(id)) return;
          linkWord(editor.view, hit, entry);
          editor.view.focus();
        },
      }];
    });
    return { targets, ignore: {
      label: t('linkSuggestions.ignore'), disabled: options.ignoreDisabled,
      onSelect: () => {
        const now = current();
        if (now) options.onIgnore(now);
      },
    } };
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
      const { targets, ignore } = actions(hit);
      requestContextMenu(event, (info) => [...targets, 'separator', ignore, 'separator', ...textMenu(info)]);
      return true;
    },
    card: popup && <LinkSuggestionPopup key={[popup.from, ...popup.targetIds].join()} editor={editor} hit={popup} choices={actions(popup)}
      close={() => setPopup(null)} />,
  };
}

interface LinkSuggestionChoices {
  targets: MenuAction[];
  ignore: MenuAction;
}

function LinkSuggestionPopup({ editor, hit, choices: { targets, ignore }, close }: {
  editor: Editor;
  hit: LinkSuggestion;
  choices: LinkSuggestionChoices;
  close: () => void;
}) {
  const items = [...targets, ignore];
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
        const count = ignore.disabled ? targets.length : items.length;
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
    <WordCard editor={editor} at={hit.from} dismiss={close} className="menu link-suggestion-popup wb-scroll"
      role="menu" aria-label={t('editor.linkTitle')} onMouseDown={(e) => e.preventDefault()}>
      {items.map((item, index) => (
        <div key={index}>
          {item === ignore && <div className="menu-sep" role="separator" />}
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
