import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import type { EntryDetail, EntrySummary, EntryTypeInfo, TrashedEntry } from '../../../shared/api';
import { CanonBadge, isDiscarded, ListCanonBadge, useCanonLists } from '../ui/CanonStatus';
import { api, codeOf } from '../api/client';
import { editorExtensions } from '../editor/extensions';
import { openWebLink } from '../editor/LinkCard';
import { EditorWorldContext, type EditorWorld } from '../editor/world';
import { errorText, formatRelative, t, typeLabel } from '../i18n/i18n';
import { Button, Dialog, Icon, TypeIcon, TypeTag } from '../ui/components';

export type TrashConfirmation = { entry: TrashedEntry } | { count: number };

interface TrashActions {
  busy: boolean;
  readOnly?: boolean;
  onRestore: (id: string) => void;
  onDelete: (entry: TrashedEntry, trigger: HTMLButtonElement) => void;
}

interface TrashPageProps extends TrashActions {
  entries: TrashedEntry[] | null;
  types: Map<string, EntryTypeInfo>;
  loadError: string | null;
  actionError: string | null;
  onRetry: () => void;
  onOpen: (id: string) => void;
  onEmpty: (trigger: HTMLButtonElement) => void;
}

export function TrashPage({ entries, types, loadError, actionError, onRetry, onOpen, onEmpty, ...actions }: TrashPageProps) {
  const canonLists = useCanonLists();
  const visible = canonLists?.discardedEntriesInLists === 'hidden'
    ? entries?.filter((entry) => entry.canonStatus !== 'discarded') : entries;
  return (
    <section className="shell-page trash-page" aria-busy={!entries && !loadError}>
      <header className="trash-header">
        <h1 className="trash-title text-title"><Icon name="trash" />{t('trash.title')}</h1>
        {!actions.readOnly && !!entries?.length && (
          <Button size="sm" disabled={actions.busy} onClick={(event) => onEmpty(event.currentTarget)}>
            {t('trash.emptyTrash')}
          </Button>
        )}
      </header>
      {loadError && <TrashError message={loadError} onRetry={onRetry} />}
      {actionError && <p className="trash-error text-ui" role="alert">{actionError}</p>}
      {entries?.length === 0 && <p className="trash-empty text-ui">{t('trash.empty')}</p>}
      {visible?.length !== entries?.length && <p className="trash-empty text-ui">{t('trash.hidden')}</p>}
      {!!visible?.length && (
        <table className="trash-items text-ui">
          <thead>
            <tr>
              <th scope="col" className="text-label">{t('trash.entry')}</th>
              <th scope="col" className="text-label" aria-sort="descending">{t('trash.deleted')}</th>
              <th scope="col" className="text-label">{t('trash.deletedBy')}</th>
              <th scope="col" aria-label={t('trash.actions')} />
            </tr>
          </thead>
          <tbody>
            {visible.map((entry) => {
              const type = types.get(entry.typeId);
              const deleted = new Date(entry.trashedAt);
              return (
                <tr key={entry.id}>
                  <td>
                    <button type="button" className="trash-entry-link wb-entry-link" aria-label={entry.name}
                      aria-description={canonLists?.showCanonStatusInLists && entry.canonStatus !== 'canon' ? t(`canonStatus.${entry.canonStatus}`) : undefined}
                      data-discarded={isDiscarded(!!canonLists, entry.canonStatus) || undefined} onClick={() => onOpen(entry.id)}>
                      {type && <TypeIcon type={type.baseType} size={14} />}
                      <span className="wb-entry-link-name">{entry.name}</span>
                      <ListCanonBadge status={entry.canonStatus} lists={canonLists} />
                    </button>
                  </td>
                  <td><time dateTime={entry.trashedAt} title={deleted.toLocaleString(t('app.locale'))}>{formatRelative(entry.trashedAt)}</time></td>
                  <td>{entry.trashedBy || t('trash.unknownAuthor')}</td>
                  <td><EntryActions entry={entry} {...actions} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function EntryActions({ entry, busy, readOnly, onRestore, onDelete }: TrashActions & { entry: TrashedEntry }) {
  if (readOnly) return null;
  return (
    <div className="trash-actions">
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => onRestore(entry.id)}>{t('trash.restore')}</Button>
      <Button variant="ghost" size="sm" disabled={busy} onClick={(event) => onDelete(entry, event.currentTarget)}>
        {t('trash.deleteForever')}
      </Button>
    </div>
  );
}

function TrashError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="trash-error text-ui" role="alert">
      {message}
      <Button variant="ghost" size="sm" onClick={onRetry}>{t('trash.retry')}</Button>
    </div>
  );
}

interface TrashedEntryPageProps extends TrashActions {
  worldId: string;
  clipboardSourceId: string;
  entry: TrashedEntry;
  entries: EntrySummary[];
  types: Map<string, EntryTypeInfo>;
  error: string | null;
  onOpenEntry: (id: string) => void;
}

export function TrashedEntryPage({ worldId, clipboardSourceId, entry, entries, types, error, onOpenEntry, ...actions }: TrashedEntryPageProps) {
  const canonLists = useCanonLists();
  const [detail, setDetail] = useState<EntryDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoadError(null);
    void api.entry(worldId, entry.id).then(
      (result) => { if (active) setDetail(result); },
      (err) => { if (active) setLoadError(errorText(codeOf(err))); },
    );
    return () => { active = false; };
  }, [worldId, entry.id, retry]);

  const type = types.get(entry.typeId);
  return (
    <article className="entry-page no-panel" aria-busy={!detail && !loadError}>
      <header className="wb-entry-head">
        <div className="wb-entry-head-top">{type && <TypeTag type={type.baseType} label={typeLabel(type)} />}</div>
        <h1 className="wb-entry-title text-entry-title" aria-label={entry.name}>{entry.name}{canonLists && <> <CanonBadge status={entry.canonStatus} /></>}</h1>
      </header>
      <div className="trash-read-status">
        <span className="text-label"><Icon name="trash" />{t('trash.readOnly')}</span>
        <EntryActions entry={entry} {...actions} />
      </div>
      {error && <p className="trash-error text-ui" role="alert">{error}</p>}
      {loadError && <TrashError message={loadError} onRetry={() => setRetry((n) => n + 1)} />}
      {detail?.text && (
        <EntryReader worldId={worldId} clipboardSourceId={clipboardSourceId} entry={detail} world={{
          entryId: entry.id, entries, types, mentioned: detail.mentioned,
          openEntry: onOpenEntry, createEntry: async () => null,
        }} />
      )}
    </article>
  );
}

export function EntryReader({ worldId, clipboardSourceId, entry, world }: { worldId: string; clipboardSourceId: string; entry: EntryDetail; world: EditorWorld }) {
  const worldRef = useRef(world);
  worldRef.current = world;
  const [options] = useState(() => ({
    editable: false,
    extensions: editorExtensions({ world: worldRef, worldId, clipboardSourceId, entryName: () => entry.name }),
    content: entry.text ?? undefined,
    editorProps: { attributes: { class: 'wb-prose text-prose' } },
  }));
  const editor = useEditor(options);
  return (
    <EditorWorldContext.Provider value={world}>
      <div onClick={(event) => {
        const href = (event.target as Element).closest('a.web-link')?.getAttribute('href');
        if (href) {
          event.preventDefault();
          openWebLink(href);
        }
      }}>
        <EditorContent editor={editor} />
      </div>
    </EditorWorldContext.Provider>
  );
}

export function TrashDialog({ confirmation, busy, error, onClose, onConfirm }: {
  confirmation: TrashConfirmation;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const single = 'entry' in confirmation;
  const label = single ? t('trash.deleteForever') : t('trash.emptyTrash');
  // Keep the entry name bold without fixing the word order in the component.
  const [before, after] = t('trash.deleteBody').split('{name}');
  return (
    <Dialog
      title={single ? t('trash.deleteTitle') : t('trash.emptyTitle')}
      onClose={onClose}
      onSubmit={onConfirm}
      actions={<>
        <Button type="button" disabled={busy} onClick={onClose}>{t('trash.cancel')}</Button>
        <Button type="submit" variant="danger" disabled={busy}>{label}</Button>
      </>}
    >
      <p>{single
        ? <>{before}<strong>{confirmation.entry.name}</strong>{after}</>
        : t(confirmation.count === 1 ? 'trash.emptyOne' : 'trash.emptyMany', { count: confirmation.count })}
      </p>
      <p>{t('trash.irreversible')}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
    </Dialog>
  );
}
