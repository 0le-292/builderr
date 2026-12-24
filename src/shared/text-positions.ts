// Positions in a text (its editor JSON) as the editor counts them (ProseMirror), so the server can find
// and change the very place the editor means, without the editor.

import { INLINE_IMAGE_NODE, MENTION_NODE, type TextDoc, type TextNode } from './text';

/** Nodes that take one position in the editor. Every other node except text takes one before and one after its content. */
const LEAVES = new Set([MENTION_NODE, INLINE_IMAGE_NODE, 'hardBreak', 'horizontalRule']);
const isTextOrLeaf = (node: TextNode) => node.type === 'text' || LEAVES.has(node.type);

function sizeOf(node: TextNode): number {
  if (node.type === 'text') return node.text?.length ?? 0;
  return LEAVES.has(node.type) ? 1 : 2 + (node.content ?? []).reduce((size, child) => size + sizeOf(child), 0);
}

/** A paragraph or heading: what stands in it, and the position where that starts. */
export interface TextBlock {
  from: number;
  nodes: TextNode[];
}

/** Every block with text in it, from top to bottom. */
export function textBlocks(doc: TextDoc): TextBlock[] {
  const blocks: TextBlock[] = [];
  const visit = (content: TextNode[], start: number) => {
    if (content.some((node) => node.type === 'text')) blocks.push({ from: start, nodes: content });
    let position = start;
    for (const node of content) {
      if (!isTextOrLeaf(node) && node.content) visit(node.content, position + 1);
      position += sizeOf(node);
    }
  };
  visit(doc.content ?? [], 0);
  return blocks;
}

/** The part of a block between two positions counted from its start. Text is cut where needed. */
export function sliceBlock(nodes: readonly TextNode[], start: number, end: number): TextNode[] {
  const result: TextNode[] = [];
  let position = 0;
  for (const node of nodes) {
    const size = sizeOf(node);
    const [from, to] = [Math.max(start - position, 0), Math.min(end - position, size)];
    if (from < to) result.push(node.type === 'text' ? { ...node, text: node.text!.slice(from, to) } : node);
    position += size;
  }
  return result;
}

/** The text with other content in the block around a position. Null when there is no such block. */
export function withBlock(doc: TextDoc, at: number, change: (nodes: TextNode[], offset: number) => TextNode[] | null): TextDoc | null {
  const visit = (parent: TextNode, start: number): TextNode | null => {
    const content = parent.content ?? [];
    let position = start;
    for (const [i, node] of content.entries()) {
      const size = sizeOf(node);
      if (at < position + size) {
        if (isTextOrLeaf(node)) {
          const changed = change(content, at - start);
          return changed && { ...parent, content: changed };
        }
        const changed = at > position ? visit(node, position + 1) : null;
        return changed && { ...parent, content: content.with(i, changed) };
      }
      position += size;
    }
    return null;
  };
  return visit(doc, 0) as TextDoc | null;
}

/** Neighboring text with the same formatting is one node, as in the editor. */
export function joined(nodes: readonly TextNode[]): TextNode[] {
  const result: TextNode[] = [];
  for (const node of nodes) {
    const last = result.at(-1);
    if (last?.type === 'text' && node.type === 'text' && JSON.stringify(last.marks ?? []) === JSON.stringify(node.marks ?? [])) {
      result[result.length - 1] = { ...last, text: (last.text ?? '') + (node.text ?? '') };
    } else result.push(node);
  }
  return result;
}
