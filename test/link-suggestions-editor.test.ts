// M11.4 Link Suggestions in the editor itself, without a window: marking, linking, undo and copied Mentions.
import { Editor } from '@tiptap/core';
import { undo } from '@tiptap/pm/history';
import { EditorState, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EntrySummary, EntryTypeInfo } from '../src/shared/api';
import { findLinkSuggestions, linkInText, linkNames, type LinkSuggestion } from '../src/shared/link-suggestions';
import type { TextDoc, TextNode } from '../src/shared/text';

const types = new Map<string, EntryTypeInfo>([['character', { id: 'character', baseType: 'character', name: null }]]);
const varos: EntrySummary = { id: 'varos', typeId: 'character', name: 'Kael Varos', aliases: ['The Baron'], canonStatus: 'draft', updatedAt: '', favorite: false };
const names = linkNames([varos], types, { canonStatusEnabled: true });

const txt = (text: string, ...marks: string[]): TextNode => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
const p = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const heading = (text: string): TextNode => ({ type: 'heading', attrs: { level: 2 }, content: [txt(text)] });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

// Typed for the browser, which this side's types do not know: loaded without them.
type View = { state: EditorState; dispatch: (tr: Transaction) => void };
let open: (text: TextDoc) => Editor;
/** With the plugins, which TipTap itself only adds once there is a window. */
const stateOf = (text: TextDoc) => {
  const { state: { doc }, extensionManager: { plugins } } = open(text);
  return EditorState.create({ doc, plugins });
};
let marksTransaction: (state: EditorState, set: DecorationSet) => Transaction;
let linkSuggestionAt: (state: EditorState, pos: number) => LinkSuggestion | undefined;
let linkWord: (view: View, hit: LinkSuggestion, target: { id: string; name: string }) => void;
let insertMention: (editor: Editor, range: { from: number; to: number }, id: string, char: string, alias?: string | null) => void;

beforeAll(async () => {
  vi.stubGlobal('window', {});
  const folder: string = '../src/renderer/src/editor/';
  const extensions = await import(folder + 'extensions');
  const suggestions = await import(folder + 'LinkSuggestions');
  ({ insertMention } = extensions);
  ({ marksTransaction, linkSuggestionAt, linkWord } = suggestions);
  const world = { current: { entries: [varos], mentioned: [] } };
  open = (text) => new Editor({
    element: null, content: text,
    extensions: [suggestions.LinkSuggestionMarks, ...extensions.editorExtensions({ world, entryName: () => '', worldId: '', clipboardSourceId: '' })],
  });
});

const hitsIn = (state: EditorState) => findLinkSuggestions(state.doc.toJSON() as TextDoc, names, { entryId: '', ignored: [] });
const marked = (state: EditorState) => state.apply(marksTransaction(state, DecorationSet.create(state.doc,
  hitsIn(state).map((hit) => Decoration.inline(hit.from, hit.to, {}, { hit })))));
const viewOf = (state: EditorState): View => ({ state, dispatch(tr) { this.state = this.state.apply(tr); } });

describe('marking', () => {
  it('and setting the caret change nothing, also when the text ends in a heading', () => {
    const state = stateOf(doc(p(txt('Kael left.')), heading('Kael returns')));
    const set = DecorationSet.create(state.doc, []);
    for (const tr of [marksTransaction(state, set), state.tr.setMeta('pointer', true)]) {
      const applied = state.applyTransaction(tr);
      expect(applied.transactions).toHaveLength(1);
      expect(applied.state.doc.eq(state.doc)).toBe(true);
    }
    // The first real change still brings the paragraph to go on writing in.
    expect(state.apply(state.tr.insertText('So ', 1)).doc.lastChild?.type.name).toBe('paragraph');
  });

  it('finds the word from its first letter to the caret right after the last one', () => {
    const state = marked(stateOf(doc(p(txt('So Kael left.')))));
    const at = (pos: number) => linkSuggestionAt(state, pos)?.text;
    expect([3, 4, 6, 8, 9].map(at)).toEqual([undefined, 'Kael', 'Kael', 'Kael', undefined]);
  });

  it('is gone as soon as the text changes', () => {
    const state = marked(stateOf(doc(p(txt('Kael left.')))));
    expect(linkSuggestionAt(state.apply(state.tr.insertText('So ', 1)), 5)).toBeUndefined();
  });
});

describe('linking', () => {
  const link = (text: TextDoc) => {
    const view = viewOf(stateOf(text));
    linkWord(view, hitsIn(view.state)[0]!, varos);
    return view;
  };

  it('undo takes back the link alone, also after typing on at once', () => {
    const view = viewOf(stateOf(doc(p(txt('Kael')))));
    view.dispatch(view.state.tr.insertText(' left', 5));
    linkWord(view, hitsIn(view.state)[0]!, varos);
    view.dispatch(view.state.tr.insertText(' Varos', 2));
    const shown = () => view.state.doc.textBetween(0, view.state.doc.content.size, '', (node) => `[${node.attrs.label}]`);
    expect(shown()).toBe('[Kael] Varos left');
    undo(view.state, view.dispatch.bind(view));
    expect(shown()).toBe('[Kael] left');
    undo(view.state, view.dispatch.bind(view));
    expect(shown()).toBe('Kael left');
  });

  it('leaves the same text as linking from the other side ("Not linked")', () => {
    for (const parts of [
      [txt('So '), txt('Kael', 'bold'), txt(' left')], [txt('So '), txt('Ka', 'bold', 'italic'), txt('el', 'italic'), txt(' left')], [txt('Ka', 'bold'), txt('el left')],
    ]) {
      const state = stateOf(doc(p(...parts)));
      const before = state.doc.toJSON() as TextDoc;
      const other = state.schema.nodeFromJSON(linkInText(before, hitsIn(state)[0]!, varos.id).doc);
      expect(link(before).state.doc.toJSON()).toEqual(other.toJSON());
    }
  });

  it('stores no Mention Text when the word is the name', () => {
    const mention = link(doc(p(txt('Kael Varos left.')))).state.doc.firstChild!.firstChild!;
    expect(mention.attrs).toMatchObject({ id: 'varos', label: null });
  });
});

describe('a Mention', () => {
  const at = (attrs: Record<string, unknown>): TextNode => ({ type: 'mention', attrs: { mentionSuggestionChar: '@', ...attrs } });

  it('is copied as the word it shows, without the trigger character', () => {
    const copied = (attrs: Record<string, unknown>) => open(doc(p(txt('So '), at(attrs), txt(' left.')))).getText();
    expect(copied({ id: 'varos' })).toBe('So Kael Varos left.');
    expect(copied({ id: 'varos', label: 'the Baron' })).toBe('So the Baron left.');
    expect(copied({ id: 'gone', deletedName: 'Tarin Vess' })).toBe('So Tarin Vess left.');
  });

  it('keeps the Alias it was chosen by', () => {
    for (const alias of ['The Baron', null]) {
      const editor = open(doc(p(txt('So @x'))));
      insertMention(editor, { from: 4, to: 6 }, 'varos', '@', alias);
      expect(editor.state.doc.firstChild!.child(1).attrs).toMatchObject({ id: 'varos', label: alias });
    }
  });

  it('pasted from another program with a text the server refuses shows the name instead', () => {
    const { parseHTML } = open(doc(p())).extensionManager.attributes.find(({ type, name }) => type === 'mention' && name === 'label')!.attribute;
    const pasted = (label: string | null) => parseHTML!({ getAttribute: (name: string) => (name === 'data-label' ? label : null) } as never);
    expect([null, '', ' ', 'Two\nlines', 'x'.repeat(201)].map(pasted)).toEqual(Array(5).fill(null));
    expect(pasted('the Baron')).toBe('the Baron');
  });
});
