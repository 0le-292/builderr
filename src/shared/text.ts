// The text of an Entry (ADR 0004): stored as the editor's JSON, plus a plain
// text version for the search. Mentions keep the id of the Entry they point to;
// the name is looked up whenever the text is shown or searched, unless the
// Mention has a Mention Text of its own (M11).
// Used by the server (authoritative) and the interface.

import { LIMITS } from './api';

/** One node of the editor's JSON (TipTap/ProseMirror). Only the parts we read are typed. */
export interface TextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TextNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

/** The whole text of an Entry. */
export interface TextDoc extends TextNode {
  type: 'doc';
}

/** What the editor stores when nothing is written. */
export const EMPTY_TEXT: TextDoc = { type: 'doc', content: [{ type: 'paragraph' }] };

/** Name of the editor node that holds a Mention. Its `id` attribute is the Entry id. */
export const MENTION_NODE = 'mention';

export const INLINE_IMAGE_NODE = 'inlineImage';
export const INLINE_IMAGE_SIZES = ['small', 'medium', 'full'] as const;
export type InlineImageSize = (typeof INLINE_IMAGE_SIZES)[number];

export function isInlineImageSize(value: unknown): value is InlineImageSize {
  return INLINE_IMAGE_SIZES.some((size) => size === value);
}

/**
 * Attribute a Mention gets when its Entry is deleted forever: the Entry's last name.
 * The Mention then shows this name, greyed out and without a link.
 */
export const MENTION_DELETED_NAME = 'deletedName';

/** The last name stored in a Mention of an Entry deleted forever, or null. */
export function deletedNameOf(node: Pick<TextNode, 'attrs'>): string | null {
  const name = node.attrs?.[MENTION_DELETED_NAME];
  return typeof name === 'string' && name ? name : null;
}

/** Attribute of a Mention with its Mention Text. Null or missing: it shows the Entry's current name. */
export const MENTION_TEXT = 'label';

/** The word a Mention shows instead of the Entry's name, or null. */
export function mentionTextOf(node: Pick<TextNode, 'attrs'>): string | null {
  const text = node.attrs?.[MENTION_TEXT];
  return typeof text === 'string' && text ? text : null;
}

/** One line with something in it, not longer than LIMITS allows. */
export function isMentionText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= LIMITS.mentionTextMaxLength && !/[\n\r\u2028\u2029]/.test(value);
}

/** The Mention Text to store for a word: without spaces around it. Null when it is the Entry's name, so the Mention follows the next rename. */
export function ownMentionText(text: string | null, name: string | null): string | null {
  const own = text?.trim();
  return own && own !== name ? own : null;
}

/**
 * What a Mention shows: its Mention Text, else the current name of its Entry, else the
 * last name of an Entry deleted forever. Null if there is neither.
 */
export function shownMention(node: TextNode, nameOf: (id: string) => string | null): string | null {
  const id = node.attrs?.id;
  return mentionTextOf(node) ?? (typeof id === 'string' ? nameOf(id) : null) ?? deletedNameOf(node);
}

/** Nodes that start a new line in the plain text. */
const BLOCKS = new Set(['paragraph', 'heading', 'blockquote', 'listItem', 'bulletList', 'orderedList', 'tableRow', 'horizontalRule']);
const CELLS = new Set(['tableCell', 'tableHeader']);
const MAX_DEPTH = 40;

/**
 * Checks that a value looks like editor JSON and is not too big. Returns the document or null.
 * The editor itself decides which nodes it understands; unknown nodes are dropped when it loads.
 */
export function checkTextDoc(value: unknown): TextDoc | null {
  if (!isNode(value, 0) || value.type !== 'doc') return null;
  return value as TextDoc;
}

function isNode(value: unknown, depth: number): value is TextNode {
  if (depth > MAX_DEPTH || !value || typeof value !== 'object' || Array.isArray(value)) return false;
  const n = value as Record<string, unknown>;
  if (typeof n.type !== 'string' || n.type.length === 0) return false;
  if (n.text !== undefined && typeof n.text !== 'string') return false;
  if (n.attrs !== undefined && (typeof n.attrs !== 'object' || n.attrs === null || Array.isArray(n.attrs))) return false;
  if (n.type === INLINE_IMAGE_NODE) {
    const attrs = n.attrs as TextNode['attrs'];
    return typeof attrs?.imageId === 'string' && attrs.imageId.length > 0
      && isInlineImageSize(attrs.size) && typeof attrs.caption === 'string'
      && n.text === undefined && n.content === undefined && n.marks === undefined;
  }
  if (n.type === MENTION_NODE) {
    const text = (n.attrs as TextNode['attrs'])?.[MENTION_TEXT];
    if (text !== undefined && text !== null && !isMentionText(text)) return false;
  }
  if (n.marks !== undefined && !Array.isArray(n.marks)) return false;
  if (n.content !== undefined) {
    if (!Array.isArray(n.content)) return false;
    for (const child of n.content) if (!isNode(child, depth + 1)) return false;
  }
  return true;
}

/** Every Entry the text mentions, each once, in order of first appearance. */
export function mentionIds(doc: TextNode): string[] {
  const ids = new Set<string>();
  walk(doc, (n) => {
    const id = n.type === MENTION_NODE ? n.attrs?.id : undefined;
    if (typeof id === 'string' && id) ids.add(id);
  });
  return [...ids];
}

/** Inline Image attachments, including repeated uses of the same Image File. */
export function inlineImageIds(doc: TextDoc): string[] {
  const ids: string[] = [];
  walk(doc, (node) => {
    const id = node.type === INLINE_IMAGE_NODE ? node.attrs?.imageId : undefined;
    if (typeof id === 'string') ids.push(id);
  });
  return ids.sort();
}

/** A copy of the text with other attributes on some Mentions. The given one is left as it is. */
function withMentionAttrs(doc: TextDoc, change: (id: string, mention: TextNode) => TextNode['attrs']): TextDoc {
  const copy = (n: TextNode): TextNode => {
    const next: TextNode = { ...n };
    const id = n.type === MENTION_NODE ? n.attrs?.id : undefined;
    if (typeof id === 'string') next.attrs = { ...n.attrs, ...change(id, n) };
    if (n.content) next.content = n.content.map(copy);
    return next;
  };
  return copy(doc) as TextDoc;
}

/** The text with every Mention of an Entry in `names` (id → last name) carrying that name, because the Entry is deleted forever. */
export function withDeletedNames(doc: TextDoc, names: ReadonlyMap<string, string>): TextDoc {
  return withMentionAttrs(doc, (id) => (names.has(id) ? { [MENTION_DELETED_NAME]: names.get(id) } : {}));
}

/** The text without Mention Texts that equal the Entry's current name, so those Mentions follow the next rename. */
export function withoutNamesAsMentionText(doc: TextDoc, nameOf: (id: string) => string | null): TextDoc {
  return withMentionAttrs(doc, (id, mention) => {
    const text = mentionTextOf(mention);
    return text === null ? {} : { [MENTION_TEXT]: ownMentionText(text, nameOf(id)) };
  });
}

/** The plain text for the search: one line per block, Mentions as they show (see shownMention). */
export function plainText(doc: TextNode, nameOf: (id: string) => string | null, imageText = (caption: string) => caption): string {
  return draftText(doc, nameOf, imageText)
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** Plain text for copying a draft. Preserve spaces and blank paragraphs exactly as typed. */
export function draftText(doc: TextNode, nameOf: (id: string) => string | null, imageText = (caption: string) => caption): string {
  const out: string[] = [];
  const visit = (n: TextNode) => {
    if (n.type === 'text') out.push(n.text ?? '');
    else if (n.type === MENTION_NODE) out.push(shownMention(n, nameOf) ?? '');
    else if (n.type === INLINE_IMAGE_NODE) {
      out.push('\n', imageText(typeof n.attrs?.caption === 'string' ? n.attrs.caption : ''), '\n');
    } else if (n.type === 'hardBreak') out.push('\n');
    if (CELLS.has(n.type) && out.length > 0 && !out[out.length - 1]!.endsWith('\n')) out.push(' ');
    n.content?.forEach(visit);
    if (BLOCKS.has(n.type) && (n.type === 'paragraph' || n.type === 'heading' || out.at(-1) !== '\n')) out.push('\n');
  };
  visit(doc);
  return out.join('').replace(/\n$/, '');
}

function walk(n: TextNode, visit: (n: TextNode) => void): void {
  visit(n);
  n.content?.forEach((c) => walk(c, visit));
}
