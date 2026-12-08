import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { INLINE_IMAGE_SIZES, isInlineImageSize } from '../../../shared/text';
import { api } from '../api/client';
import { t } from '../i18n/i18n';
import { Button, Input } from '../ui/components';
import { ImageViewer } from '../ui/ImageViewer';

export function InlineImageView({ editor, extension, getPos, node, selected }: NodeViewProps) {
  const { worldId } = extension.options as { worldId: string };
  const { imageId, caption } = node.attrs as { imageId: string; caption: string };
  const size = isInlineImageSize(node.attrs.size) ? node.attrs.size : 'medium';
  const [viewing, setViewing] = useState(false);
  const editing = selected && editor.isEditable;

  const setAttribute = (name: 'size' | 'caption', value: string) => {
    const pos = getPos();
    if (pos === undefined || node.attrs[name] === value) return;
    editor.commands.command(({ tr }) => {
      tr.setNodeAttribute(pos, name, value);
      return true;
    });
  };

  return (
    <NodeViewWrapper className="inline-image-block" contentEditable={false}>
      {editing && (
        <div className="inline-image-tools" role="group" aria-label={t('images.size')}>
          <span className="inline-image-size-label text-caption">{t('images.size')}</span>
          {INLINE_IMAGE_SIZES.map((option) => (
            <Button key={option} variant="ghost" size="sm" aria-pressed={option === size}
              onMouseDown={(event) => event.preventDefault()} onClick={() => setAttribute('size', option)}>
              {t(`images.sizes.${option}`)}
            </Button>
          ))}
        </div>
      )}
      <figure className={`inline-image-figure is-${size}`} data-drag-handle>
        <button type="button" className="inline-image-open" aria-label={t('images.open')}
          onClick={() => {
            const pos = getPos();
            if (pos === undefined) return;
            if (editor.isEditable) editor.commands.setNodeSelection(pos);
            setViewing(true);
          }}>
          <img src={api.imageUrl(worldId, imageId, true)} alt={caption} draggable={false} />
        </button>
        {(editing || caption) && (
          <figcaption className="text-caption">
            {editing ? (
              <Input size="sm" aria-label={t('images.caption')} placeholder={t('images.addCaption')}
                value={caption} onChange={(event) => setAttribute('caption', event.target.value)}
                onKeyDown={(event) => {
                  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
                    event.preventDefault();
                    if (event.shiftKey) editor.commands.redo();
                    else editor.commands.undo();
                  } else if (event.key === 'Enter' || event.key === 'Escape') {
                    event.preventDefault();
                    editor.commands.focus();
                  }
                }} />
            ) : caption}
          </figcaption>
        )}
      </figure>
      {viewing && createPortal(
        <ImageViewer src={api.imageUrl(worldId, imageId)} title={caption} onClose={() => {
          setViewing(false);
          if (editor.isEditable) editor.commands.focus();
        }} />,
        document.body,
      )}
    </NodeViewWrapper>
  );
}
