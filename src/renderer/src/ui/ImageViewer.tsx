import { useEffect, useRef } from 'react';
import { t } from '../i18n/i18n';
import { Button, Keys } from './components';

export function ImageViewer({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="image-viewer"
      aria-label={title || t('images.viewer')}
      aria-modal="true"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={onClose}
    >
      <div className="image-viewer-bar text-ui" onClick={(event) => event.stopPropagation()}>
        <span className="text-ui-strong">{title}</span>
        <span className="image-viewer-hint"><Keys keys={[t('images.escape')]} /></span>
        <Button variant="ghost" size="sm" iconOnly icon="x" onClick={onClose}>{t('images.close')}</Button>
      </div>
      <img src={src} alt={title} draggable={false} />
    </dialog>
  );
}
