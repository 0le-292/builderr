import { useState, type ReactNode } from 'react';
import { api } from '../api/client';
import { t } from '../i18n/i18n';
import { Button, Icon } from '../ui/components';
import { ImageViewer } from '../ui/ImageViewer';

export interface EntryImageActions {
  uploading: boolean;
  disabled: boolean;
  error?: string;
  choose: () => void;
  upload: (file: File) => void;
  remove: () => void;
}

export function EntryImagePanel({ worldId, entryName, imageId, actions, readOnly, children }: {
  worldId: string;
  entryName: string;
  imageId: string | null;
  actions: EntryImageActions;
  readOnly?: boolean;
  children: ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const dropActive = dragging && !actions.disabled;

  return (
    <aside
      className={`entry-panel${dropActive ? ' entry-panel-drop' : ''}`}
      aria-label={t('connections.panel')}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = actions.disabled ? 'none' : 'copy';
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file && !actions.disabled) actions.upload(file);
      }}
    >
      {dropActive && <div className="entry-image-drop-label text-ui"><Icon name="image" />{t('images.drop')}</div>}
      {actions.uploading ? (
        <div className="entry-image-placeholder text-ui" role="status"><Icon name="image" />{t('images.adding')}</div>
      ) : imageId && (
        <div className="entry-image">
          <button type="button" className="entry-image-open" aria-label={t('images.open')} onClick={() => setViewing(imageId)}>
            <img src={api.imageUrl(worldId, imageId, true)} alt={entryName} draggable={false} />
          </button>
          {!readOnly && <div className="entry-image-actions">
            <Button variant="ghost" size="sm" onClick={actions.choose} disabled={actions.disabled}>{t('images.replace')}</Button>
            <Button variant="ghost" size="sm" onClick={actions.remove} disabled={actions.disabled}>{t('images.remove')}</Button>
          </div>}
        </div>
      )}
      {children}
      {(!imageId && !actions.uploading || actions.error) && (
        <div>
          {!readOnly && !imageId && !actions.uploading && <Button variant="ghost" size="sm" icon="plus" onClick={actions.choose} disabled={actions.disabled}>{t('images.add')}</Button>}
          {actions.error && <p className="entry-image-error text-ui" role="alert">{actions.error}</p>}
        </div>
      )}
      {viewing && <ImageViewer src={api.imageUrl(worldId, viewing)} title={entryName} onClose={() => setViewing(null)} />}
    </aside>
  );
}
