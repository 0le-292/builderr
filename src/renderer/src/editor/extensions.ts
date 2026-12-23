// The editor's building blocks (TipTap): which blocks exist, Mentions after "@"
// and "[[", Web Links, and the block menu after "/". Everything else in the text is
// plain writing: bold, italic, lists, quotes, tables.

import { Extension, mergeAttributes, type Editor, type Range } from '@tiptap/core';
import Heading from '@tiptap/extension-heading';
import Link, { type LinkOptions } from '@tiptap/extension-link';
import Mention, { type MentionOptions } from '@tiptap/extension-mention';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder, TrailingNode } from '@tiptap/extensions';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer, ReactRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Suggestion, { findSuggestionMatch, type SuggestionOptions, type SuggestionProps } from '@tiptap/suggestion';
import type { ComponentType, RefAttributes, RefObject } from 'react';
import { findEntries, fold } from '../../../shared/find-entries';
import { isMentionText, MENTION_DELETED_NAME, MENTION_NODE, MENTION_TEXT, shownMention, type TextNode } from '../../../shared/text';
import { normalizeWebAddress } from '../../../shared/web-address';
import { t, type TextKey } from '../i18n/i18n';
import { InlineImage } from './inline-images';
import { MentionView } from './MentionView';
import { BlockMenu, CLOSE_BRACKETS, EntrySuggestList, suggestEntries, type BlockChoice, type EntryChoice, type KeyHandler } from './SuggestionMenus';
import type { EditorWorld } from './world';


interface Options {
  /** Always the current World; read when the suggestion list opens or changes. */
  world: RefObject<EditorWorld>;
  /** Name of the Entry, for the empty-text hint. */
  entryName: () => string;
  worldId: string;
  clipboardSourceId: string;
  chooseImage?: () => void;
  onImageError?: (message: string | null) => void;
}

export function editorExtensions({ world, entryName, worldId, clipboardSourceId, chooseImage, onImageError }: Options) {
  // Shared by plain-text and HTML clipboard output. The default HTML includes the trigger.
  const shownText = ({ attrs }: Pick<TextNode, 'attrs'>) =>
    shownMention({ type: MENTION_NODE, attrs }, (id) => nameFor(world.current, id)) ?? '';
  return [
    StarterKit.configure({
      // The Entry's name is the only first-level title; the text starts at level 2.
      heading: false,
      // Writers, not programmers: no code blocks.
      code: false,
      codeBlock: false,
      // Replaced by WebLink below.
      link: false,
      // Replaced by ParagraphAtEnd below.
      trailingNode: false,
    }),
    ParagraphAtEnd,
    ProseHeading.configure({ levels: [2, 3] }),
    WebLink.configure({
      // A click puts the cursor in the link (to edit it); the link card or Ctrl+click opens it.
      openOnClick: false,
      enableClickSelection: false,
      autolink: true,
      linkOnPaste: true,
      defaultProtocol: 'https',
      isAllowedUri: (url) => normalizeWebAddress(url) !== null,
      HTMLAttributes: { class: 'web-link', target: null, rel: 'noopener noreferrer' },
    }),
    TableKit.configure({ table: { resizable: false } }),
    Placeholder.configure({ placeholder: () => t('editor.placeholder', { name: entryName() }) }),
    Mention.extend({
      name: MENTION_NODE,
      addNodeView: () => ReactNodeViewRenderer(MentionView, { as: 'span' }),
      // The last name of an Entry deleted forever (set by the server). Kept, or the next save would drop it.
      addAttributes() {
        const attributes = this.parent?.() ?? {};
        return {
          ...attributes,
          // Pasted from another program: a text the server refuses would keep the whole Entry from being saved.
          [MENTION_TEXT]: {
            ...attributes[MENTION_TEXT],
            parseHTML: (el: HTMLElement) => {
              const text = el.getAttribute('data-label');
              return isMentionText(text) ? text : null;
            },
          },
          [MENTION_DELETED_NAME]: {
            default: null,
            parseHTML: (el: HTMLElement) => el.getAttribute('data-deleted-name'),
            renderHTML: (attrs: Record<string, unknown>) =>
              typeof attrs[MENTION_DELETED_NAME] === 'string' ? { 'data-deleted-name': attrs[MENTION_DELETED_NAME] } : {},
          },
        };
      },
    }).configure({
      // Copy the displayed word, without the trigger character.
      renderText: ({ node }) => shownText(node),
      renderHTML: ({ node, options }) => ['span', options.HTMLAttributes, shownText(node)],
      // Our list items are richer than the extension's default ({ id, label }); the command handles them.
      suggestions: [mentionTrigger(world, '[['), mentionTrigger(world, '@')] as unknown as MentionOptions['suggestions'],
    }),
    InlineImage.configure({ worldId, clipboardSourceId, onError: onImageError }),
    BlockCommands.configure({ chooseImage }),
    TightPunctuation,
  ];
}

/**
 * A Web Link: text that points to a web page. Typing right after it does not extend
 * it. "/link" asks the page to open the link card through `request`. Ctrl+K does the
 * same, but only on selected text or inside a link (like Notion); otherwise the key is
 * left to the window, where it opens the Quick Switcher.
 */
const WebLink = Link.extend<LinkOptions, { request: (() => void) | null }>({
  inclusive: () => false,
  addStorage: () => ({ request: null }),
  addKeyboardShortcuts() {
    return {
      'Mod-k': () => {
        if (this.editor.state.selection.empty && !this.editor.isActive('link')) return false;
        this.storage.request?.();
        return true;
      },
    };
  },
});

/** Opens the link card for the current selection, if the editor page listens. */
export function requestLinkCard(editor: Editor): void {
  (editor.storage as unknown as Record<string, { request: (() => void) | null } | undefined>).link?.request?.();
}

/** Headings carry the Design System's prose type styles. */
const ProseHeading = Heading.extend({
  renderHTML({ node, HTMLAttributes }) {
    const level = node.attrs.level as number;
    return [`h${level}`, mergeAttributes(HTMLAttributes, { class: level === 2 ? 'text-prose-h2' : 'text-prose-h3' }), 0];
  },
});

/**
 * Keeps an empty paragraph after a final heading, image, list or table, so writing can go on there.
 * TipTap adds it on any transaction, even when the author only clicks into the text or a word gets
 * marked. That would save the text and take the Edit Lock. Here it comes with the first real change.
 */
const ParagraphAtEnd = TrailingNode.extend({
  addProseMirrorPlugins() {
    return (this.parent?.() ?? []).map(({ spec }) => new Plugin({
      ...spec,
      appendTransaction(transactions, before, after) {
        return transactions.some((tr) => tr.docChanged) ? spec.appendTransaction?.call(this, transactions, before, after) : null;
      },
    }));
  },
});

function nameFor(world: EditorWorld, id: string): string | null {
  return world.entries.find((e) => e.id === id)?.name ?? world.mentioned.find((m) => m.id === id)?.name ?? null;
}

// --- Mentions ---------------------------------------------------------------------------------

type MentionTrigger = Omit<SuggestionOptions<EntryChoice, EntryChoice>, 'editor'>;

function mentionTrigger(world: RefObject<EditorWorld>, char: '@' | '[['): MentionTrigger {
  const candidates = () => world.current.entries.filter((e) => e.id !== world.current.entryId);
  return {
    char,
    pluginKey: new PluginKey(char === '@' ? 'mention-at' : 'mention-brackets'),
    // Names have spaces ("Kethra IV").
    allowSpaces: true,
    // After "@" a space with nothing matching means the author is just writing, e.g. "meet @ noon".
    findSuggestionMatch: (config) => {
      const match = findSuggestionMatch(config);
      if (match && char === '@' && /\s/.test(match.query) && findEntries(candidates(), match.query, 1).length === 0) return null;
      return match;
    },
    items: ({ query }) => {
      const list = candidates();
      const { canonLists } = world.current;
      const closing = char === '[[' && query.endsWith(CLOSE_BRACKETS);
      const name = closing ? query.slice(0, -CLOSE_BRACKETS.length) : query;
      // Closing brackets must not link a partial match just because an exact hit was demoted or hidden.
      if (closing && canonLists) {
        const [best] = findEntries(list, name, 1);
        if (best?.entry.canonStatus === 'discarded' && fold(best.alias ?? best.entry.name) === fold(name.trim())) {
          return canonLists.discardedEntriesInLists === 'hidden' ? [] : [{ kind: 'entry', ...best }];
        }
      }
      return suggestEntries(list, name, canonLists);
    },
    command: ({ editor, range, props }) => {
      if (props.kind === 'entry') return insertMention(editor, range, props.entry.id, char, props.alias);
      // A new Entry needs a type: the "New entry" dialog asks for it. The typed text stays until then.
      void world.current.createEntry(props.name).then((created) => {
        if (created) insertMention(editor, range, created.id, char);
        else editor.commands.focus(range.to);
      });
    },
    render: popup(EntrySuggestList),
  };
}

export function insertMention(editor: Editor, range: Range, id: string, char: string, alias: string | null = null): void {
  // A space after the Mention, unless one follows already, so the author can keep typing.
  const after = editor.state.doc.textBetween(range.to, Math.min(range.to + 1, editor.state.doc.content.size), ' ');
  editor
    .chain()
    .focus()
    .insertContentAt(range, [
      { type: MENTION_NODE, attrs: { id, [MENTION_TEXT]: isMentionText(alias) ? alias : null, mentionSuggestionChar: char } },
      ...(after === ' ' ? [] : [{ type: 'text', text: ' ' }]),
    ])
    .run();
}

/**
 * A Mention is followed by a space so the author can keep typing. A punctuation mark
 * typed right after it replaces that space: "Kethra IV." instead of "Kethra IV .".
 */
const TightPunctuation = Extension.create({
  name: 'tightPunctuation',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('tight-punctuation'),
        props: {
          handleTextInput(view, from, to, text) {
            if (from !== to || !/^[.,;:!?)]$/.test(text)) return false;
            const { doc } = view.state;
            if (doc.resolve(from).nodeBefore?.text !== ' ') return false;
            if (doc.resolve(from - 1).nodeBefore?.type.name !== MENTION_NODE) return false;
            view.dispatch(view.state.tr.insertText(text, from - 1, from));
            return true;
          },
        },
      }),
    ];
  },
});

// --- Blocks after "/" --------------------------------------------------------------------------

interface Block extends BlockChoice {
  /** Only offered when this is true, e.g. table actions inside a table. */
  when?: (editor: Editor) => boolean;
  run: (editor: Editor, chooseImage?: () => void) => void;
}

const inTable = (e: Editor) => e.isActive('table');
const outsideTable = (e: Editor) => !e.isActive('table');

const BLOCKS: Block[] = [
  { id: 'paragraph', label: 'editor.blocks.paragraph', icon: 'pilcrow', run: (e) => e.chain().focus().setParagraph().run() },
  { id: 'heading', label: 'editor.blocks.heading', icon: 'heading-2', shortcut: '##', run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
  { id: 'subheading', label: 'editor.blocks.subheading', icon: 'heading-3', shortcut: '###', run: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
  { id: 'bulletList', label: 'editor.blocks.bulletList', icon: 'list', shortcut: '-', run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: 'orderedList', label: 'editor.blocks.orderedList', icon: 'list-ordered', shortcut: '1.', run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: 'quote', label: 'editor.blocks.quote', icon: 'text-quote', shortcut: '>', run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: 'link', label: 'editor.blocks.link', icon: 'link', shortcut: 'Ctrl+K', run: (e) => requestLinkCard(e) },
  { id: 'divider', label: 'editor.blocks.divider', icon: 'minus', shortcut: '---', run: (e) => e.chain().focus().setHorizontalRule().run() },
  {
    id: 'table',
    label: 'editor.blocks.table',
    icon: 'table',
    when: outsideTable,
    run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  { id: 'image', label: 'editor.blocks.image', icon: 'image', run: (_editor, chooseImage) => chooseImage?.() },
  { id: 'addRow', label: 'editor.blocks.addRow', icon: 'rows-3', when: inTable, run: (e) => e.chain().focus().addRowAfter().run() },
  { id: 'addColumn', label: 'editor.blocks.addColumn', icon: 'columns-3', when: inTable, run: (e) => e.chain().focus().addColumnAfter().run() },
  { id: 'deleteRow', label: 'editor.blocks.deleteRow', icon: 'trash', when: inTable, run: (e) => e.chain().focus().deleteRow().run() },
  { id: 'deleteColumn', label: 'editor.blocks.deleteColumn', icon: 'trash', when: inTable, run: (e) => e.chain().focus().deleteColumn().run() },
  { id: 'deleteTable', label: 'editor.blocks.deleteTable', icon: 'trash', when: inTable, run: (e) => e.chain().focus().deleteTable().run() },
];

const BlockCommands = Extension.create<{ chooseImage?: () => void }>({
  name: 'blockCommands',
  addProseMirrorPlugins() {
    return [
      Suggestion<BlockChoice, BlockChoice>({
        editor: this.editor,
        char: '/',
        pluginKey: new PluginKey('block-commands'),
        items: ({ query, editor }) => {
          const q = fold(query);
          return BLOCKS.filter((b) => !b.when || b.when(editor))
            .map((b) => ({ ...b, label: t(b.label as TextKey) }))
            .filter((b) => fold(b.label).includes(q));
        },
        command: ({ editor, range, props }) => {
          editor.chain().focus().deleteRange(range).run();
          BLOCKS.find((b) => b.id === props.id)?.run(editor, this.options.chooseImage);
        },
        render: popup(BlockMenu),
      }),
    ];
  },
});

// --- Popup ---------------------------------------------------------------------------------------

/** Shows a list component next to the cursor while a suggestion is open, and passes keys to it. */
function popup<I, S>(Component: ComponentType<SuggestionProps<I, S> & RefAttributes<KeyHandler>>) {
  return () => {
    let renderer: ReactRenderer<KeyHandler, SuggestionProps<I, S>> | null = null;
    let unmount: (() => void) | null = null;
    return {
      onStart: (props: SuggestionProps<I, S>) => {
        renderer = new ReactRenderer<KeyHandler, SuggestionProps<I, S>>(Component, { props, editor: props.editor });
        unmount = props.mount(renderer.element);
      },
      onUpdate: (props: SuggestionProps<I, S>) => renderer?.updateProps(props),
      onKeyDown: ({ event }: { event: KeyboardEvent }) => renderer?.ref?.onKeyDown(event) ?? false,
      onExit: () => {
        unmount?.();
        renderer?.destroy();
        renderer = null;
        unmount = null;
      },
    };
  };
}
