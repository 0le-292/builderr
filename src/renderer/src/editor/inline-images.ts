import { Node, type Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model';
import { NodeSelection, Plugin, PluginKey, type Transaction } from '@tiptap/pm/state';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { INLINE_IMAGE_NODE, isInlineImageSize } from '../../../shared/text';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { ICONS } from '../ui/icons';
import { InlineImageView } from './InlineImageView';

const imageWidgets = new PluginKey<DecorationSet>('inline-image-widgets');
const dropMarker = 'drop-marker';

interface ImageOptions {
  worldId: string;
  clipboardSourceId: string;
  onError?: (message: string | null) => void;
}

export const InlineImage = Node.create<ImageOptions>({
  name: INLINE_IMAGE_NODE,
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      imageId: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-image-id'),
        renderHTML: (attrs) => ({ 'data-image-id': attrs.imageId }),
      },
      size: {
        default: 'medium',
        parseHTML: (element) => {
          const size = element.getAttribute('data-image-size');
          return isInlineImageSize(size) ? size : 'medium';
        },
        renderHTML: (attrs) => ({ 'data-image-size': attrs.size }),
      },
      caption: {
        default: '',
        parseHTML: (element) => element.querySelector('figcaption')?.textContent ?? '',
        rendered: false,
      },
    };
  },
  parseHTML: () => [{ tag: 'figure[data-image-id]:not([data-image-id=""])' }],
  renderHTML({ node, HTMLAttributes }) {
    return ['figure', { ...HTMLAttributes, 'data-image-source': this.options.clipboardSourceId },
      ['figcaption', {}, node.attrs.caption || '']];
  },
  renderText: ({ node }) => node.attrs.caption,
  addNodeView: () => ReactNodeViewRenderer(InlineImageView),

  addProseMirrorPlugins() {
    const { editor, options } = this;
    return [
      new Plugin({
        key: imageWidgets,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, previous) {
            const widgets = previous.map(tr.mapping, tr.doc);
            const change = tr.getMeta(imageWidgets) as { key: string; widget?: Decoration } | undefined;
            if (!change) return widgets;
            const remaining = widgets.remove(widgets.find(undefined, undefined, (spec) => spec.key === change.key));
            return change.widget ? remaining.add(tr.doc, [change.widget]) : remaining;
          },
        },
        props: {
          decorations: (state) => imageWidgets.getState(state),
          handlePaste(_view, event, slice) {
            const sources = pastedImageSources(event.clipboardData, slice, options.clipboardSourceId);
            if (sources.size) {
              void pasteCopiedImages(editor, options, slice, sources);
              return true;
            }
            const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
            if (!files.length) return false;
            void uploadInlineImages(editor, options, files);
            return true;
          },
          handleDOMEvents: {
            dragover(view, event) {
              if (!event.dataTransfer?.types.includes('Files') || !editor.isEditable) return false;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
              const pos = dropPosition(view, event);
              if (findWidget(view, dropMarker)?.from !== pos) {
                setWidget(view, dropMarker, Decoration.widget(pos, () => {
                  const marker = document.createElement('div');
                  marker.className = 'inline-image-drop text-label';
                  marker.textContent = t('images.drop');
                  return marker;
                }, { key: dropMarker, side: -1 }));
              }
              return true;
            },
            dragleave(view, event) {
              if (!(event.relatedTarget instanceof globalThis.Node) || !view.dom.contains(event.relatedTarget)) {
                clearDropMarker(view);
              }
              return false;
            },
            drop(view, event) {
              const marker = findWidget(view, dropMarker);
              clearDropMarker(view);
              const files = Array.from(event.dataTransfer?.files ?? []);
              if (!files.length || !editor.isEditable) return false;
              event.preventDefault();
              void uploadInlineImages(editor, options, files, marker?.from ?? dropPosition(view, event));
              return true;
            },
          },
        },
      }),
    ];
  },
});

function pastedImageSources(clipboard: DataTransfer | null, slice: Slice, clipboardSourceId: string) {
  const imageIds = new Set<string>();
  slice.content.descendants((node) => {
    if (node.type.name === INLINE_IMAGE_NODE) imageIds.add(node.attrs.imageId);
  });
  const sources = new Map<string, string>();
  if (!clipboard || !imageIds.size) return sources;

  // The source is clipboard metadata. Only the new Image File ID belongs in the Entry text.
  const markup = document.createElement('template');
  markup.innerHTML = clipboard.getData('text/html');
  for (const figure of markup.content.querySelectorAll('figure[data-image-source][data-image-id]')) {
    const sourceWorldId = figure.getAttribute('data-image-source')!;
    const id = figure.getAttribute('data-image-id')!;
    if (sourceWorldId && sourceWorldId !== clipboardSourceId && imageIds.has(id)) sources.set(id, sourceWorldId);
  }
  return sources;
}

async function pasteCopiedImages(editor: Editor, { worldId, onError }: ImageOptions, slice: Slice, sources: Map<string, string>) {
  if (!editor.isEditable) return;
  const { view } = editor;
  let bookmark = view.state.selection.getBookmark();
  const mapBookmark = ({ transaction }: { transaction: Transaction }) => {
    bookmark = bookmark.map(transaction.mapping);
  };
  editor.on('transaction', mapBookmark);
  try {
    onError?.(null);
    const copiedIds = new Map<string, string>();
    for (const [imageId, sourceWorldId] of sources) {
      const file = await api.clipboardImage(sourceWorldId, imageId);
      if (editor.isDestroyed || !editor.isEditable) return;
      copiedIds.set(imageId, (await api.uploadImage(worldId, file)).id);
    }
    if (editor.isDestroyed || !editor.isEditable) return;

    const replaceIds = (fragment: Fragment): Fragment => {
      const nodes: ProseMirrorNode[] = [];
      fragment.forEach((node) => {
        const id = node.type.name === INLINE_IMAGE_NODE ? copiedIds.get(node.attrs.imageId) : undefined;
        if (id) nodes.push(node.type.create({ ...node.attrs, imageId: id }));
        else nodes.push(node.isLeaf ? node : node.copy(replaceIds(node.content)));
      });
      return Fragment.fromArray(nodes);
    };
    const copied = new Slice(replaceIds(slice.content), slice.openStart, slice.openEnd);
    const { state } = view;
    const selection = bookmark.resolve(state.doc);
    const tr = closeHistory(state.tr).setMeta('paste', true).setMeta('uiEvent', 'paste');
    if (selection.eq(state.selection)) tr.replaceSelection(copied).scrollIntoView();
    else tr.replaceRange(selection.from, selection.to, copied);
    view.dispatch(tr);
  } catch (error) {
    if (!editor.isDestroyed) onError?.(errorText(codeOf(error)));
  } finally {
    editor.off('transaction', mapBookmark);
  }
}

function setWidget(view: EditorView, key: string, widget?: Decoration) {
  view.dispatch(view.state.tr.setMeta(imageWidgets, { key, widget }));
}

function clearDropMarker(view: EditorView) {
  if (findWidget(view, dropMarker)) setWidget(view, dropMarker);
}

function findWidget(view: EditorView, key: string) {
  return imageWidgets.getState(view.state)?.find(undefined, undefined, (spec) => spec.key === key)[0];
}

function dropPosition(view: EditorView, event: DragEvent) {
  const { doc } = view.state;
  const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
  const point = doc.resolve(hit?.pos ?? doc.content.size);
  if (!point.depth) return point.pos;
  const start = point.before(1);
  const block = view.nodeDOM(start);
  const bounds = block instanceof Element ? block.getBoundingClientRect() : null;
  return bounds && event.clientY < bounds.top + bounds.height / 2 ? start : point.after(1);
}

function insertionPoint(view: EditorView) {
  const { $from } = view.state.selection;
  if (!$from.depth) return { pos: $from.pos, replaceEmpty: false };
  if ($from.depth === 1 && !$from.parent.content.size) return { pos: $from.before(1), replaceEmpty: true };
  const atStart = $from.depth === 1 && $from.parentOffset === 0;
  return { pos: atStart ? $from.before(1) : $from.after(1), replaceEmpty: false };
}

export function insertInlineImage(editor: Editor, file: File) {
  const extension = editor.extensionManager.extensions.find(({ name }) => name === INLINE_IMAGE_NODE);
  if (extension) void uploadInlineImages(editor, extension.options, [file]);
}

async function uploadInlineImages(
  editor: Editor,
  { worldId, onError }: ImageOptions,
  files: File[],
  drop?: number,
) {
  if (editor.isDestroyed || !editor.isEditable) return;
  const { view } = editor;
  const { pos, replaceEmpty } = drop === undefined ? insertionPoint(view) : { pos: drop, replaceEmpty: false };
  const key = crypto.randomUUID();
  onError?.(null);
  // Decorations follow document edits during the upload without being saved or added to Undo.
  setWidget(view, key, Decoration.widget(pos, () => {
    const placeholder = document.createElement('div');
    placeholder.className = 'inline-image-placeholder entry-image-placeholder text-ui';
    placeholder.setAttribute('role', 'status');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'wb-icon');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('width', '16');
    icon.setAttribute('height', '16');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '2.25');
    icon.innerHTML = ICONS.image;
    placeholder.append(icon, t('images.adding'));
    return placeholder;
  }, { key, side: 1 }));

  const results = await Promise.allSettled(files.map((file) => api.uploadImage(worldId, file)));
  if (editor.isDestroyed || view.isDestroyed) return;
  const { state } = view;
  const widget = findWidget(view, key);
  const error = results.find((result) => result.status === 'rejected');
  if (error) onError?.(errorText(codeOf(error.reason)));
  const nodes = results.flatMap((result) => result.status === 'fulfilled'
    ? [editor.schema.nodes[INLINE_IMAGE_NODE]!.create({ imageId: result.value.id, size: 'medium', caption: '' })]
    : []);
  const tr = state.tr.setMeta(imageWidgets, { key });
  if (widget && nodes.length) {
    const { from } = widget;
    const next = state.doc.nodeAt(from);
    const empty = replaceEmpty && next?.isTextblock && !next.content.size;
    const select = drop === undefined && insertionPoint(view).pos === from;
    closeHistory(tr).replaceWith(from, empty ? from + next.nodeSize : from, nodes);
    if (select) tr.setSelection(NodeSelection.create(tr.doc, from));
  }
  view.dispatch(tr);
}
