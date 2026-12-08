// The entry page (approved design "Entry page"): type, name, Aliases, who edited
// it last, the text column with the editor (M1.4) and the right column with the
// Fields, Connections and incoming Mentions.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { EntryConnections, EntryDetail, EntrySummary, EntryTypeInfo, RelationInfo, WorldTime, WorldTypes } from '../../../shared/api';
import { isStructureType } from '../../../shared/api';
import { entryBaseTypes } from '../../../shared/find-entries';
import { entryTimeRules } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { EntryEditor, whenSaved } from '../editor/EntryEditor';
import { errorText, formatRelative, t, typeLabel } from '../i18n/i18n';
import { Button, Icon, Input, TypeTag, useDismiss } from '../ui/components';
import { ConnectionsPanel } from './ConnectionsPanel';
import { EntryImagePanel, type EntryImageActions } from './EntryImagePanel';
import { EntryTimePanel } from './EntryTimePanel';
import { FieldsPanel, visibleEntryFields } from './FieldsPanel';
import { EntryReader } from './TrashPage';
import { PlaceOverview } from './PlaceOverview';

interface Props {
  worldId: string;
  readOnly?: boolean;
  worldTime: WorldTime;
  entryId: string;
  type: EntryTypeInfo | undefined;
  catalog: WorldTypes;
  /** All Entries not in the Trash: for the suggestion list and the names in Mentions. */
  entries: EntrySummary[];
  types: Map<string, EntryTypeInfo>;
  panelOpen: boolean;
  imageActions: EntryImageActions;
  imageEdit?: Pick<EntryDetail, 'updatedAt' | 'updatedBy'>;
  connectionsRevision: number;
  onConnectionsChanged: () => void;
  onConnectionRemoved: (relation: RelationInfo, name: string) => void;
  onOpenEntry: (id: string) => void;
  /** The "Network" button: shows this Entry's Network. */
  onNetwork: () => void;
  onFamilyTree: () => void;
  onStructure: () => void;
  /** "Show on timeline", for every Entry (#62). */
  onTimeline: () => void;
  /** "Create entry" in the suggestion list: asks for the type, resolves to the new Entry or null. */
  onCreateEntry: (name: string) => Promise<EntrySummary | null>;
  onChanged: (entry: EntryDetail) => void;
  /** A change on the page also changed a Template (e.g. "show on all"). */
  onTypes: (types: WorldTypes) => void;
  onTrash: (entry: EntryDetail) => void;
  /** The entry is gone (e.g. moved to the trash meanwhile). */
  onMissing: () => void;
}

export function EntryPage(props: Props) {
  const { worldId, readOnly, entryId, type, catalog, entries, types, panelOpen, onOpenEntry, onNetwork, onFamilyTree, onStructure, onTimeline, onCreateEntry, onChanged, onTypes, onTrash, onMissing } = props;
  const { connectionsRevision, onConnectionsChanged, onConnectionRemoved } = props;
  const [entry, setEntry] = useState<EntryDetail | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    // A save of this Entry's text may still be running from a moment ago.
    whenSaved(worldId, entryId)
      .then(() => api.entry(worldId, entryId))
      .then(
      (e) => alive && (e.trashedAt ? onMissing() : setEntry(e)),
      () => alive && onMissing(),
    );
    return () => {
      alive = false;
    };
    // onMissing is a fresh function on every render of the parent; only the entry matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldId, entryId]);

  // The star can also change from a right-click elsewhere (sidebar, search): follow the list.
  const listedEntry = entries.find((e) => e.id === entryId);
  const listedFavorite = listedEntry?.favorite;
  useEffect(() => {
    if (listedFavorite !== undefined) setEntry((e) => (e && e.favorite !== listedFavorite ? { ...e, favorite: listedFavorite } : e));
  }, [listedFavorite]);

  const [connections, setConnections] = useState<EntryConnections | null>(null);
  const [connectionsError, setConnectionsError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const fields = useMemo(() => entry ? visibleEntryFields(entry, catalog) : [], [entry, catalog]);
  const baseTypes = useMemo(() => entryBaseTypes(entries, types), [entries, types]);
  const referenceIds = fields.filter((f) => f.kind === 'reference').map((f) => f.id).join(',');
  const ready = entry !== null;
  useEffect(() => {
    if (!ready || !panelOpen) return;
    let alive = true;
    setConnectionsError(null);
    void whenSaved(worldId).then(() => alive ? api.connectionsOf(worldId, entryId) : undefined).then(
      (result) => { if (alive && result) setConnections(result); },
      (err) => { if (alive) setConnectionsError(errorText(codeOf(err))); },
    );
    return () => { alive = false; };
  }, [worldId, entryId, ready, panelOpen, connectionsRevision, referenceIds, retry, props.worldTime.present]);

  if (!entry) return <div className="entry-page" />;

  const apply = (e: EntryDetail) => {
    setEntry(e);
    onChanged(e);
  };

  const toggleFavorite = async () => {
    if (busy) return;
    setBusy(true);
    try {
      apply(await api.setFavorite(worldId, entry.id, !entry.favorite));
    } finally {
      setBusy(false);
    }
  };

  const connectionEdit = connections && connections.updatedAt > entry.updatedAt ? connections : entry;
  const lastEdit = props.imageEdit && props.imageEdit.updatedAt >= connectionEdit.updatedAt ? props.imageEdit : connectionEdit;
  const imageId = listedEntry ? listedEntry.entryImageId ?? null : entry.entryImageId;
  const timeRules = entryTimeRules(type?.baseType);
  const favLabel = entry.favorite ? t('entry.favoriteRemove') : t('entry.favoriteAdd');
  const connectionContext = {
    worldId, readOnly, worldTime: props.worldTime, entryId, baseType: type?.baseType, types, entries, baseTypes, onOpenEntry,
    onCreatedEntry: onChanged,
    onChanged: onConnectionsChanged,
    onRemoved: onConnectionRemoved,
  };

  return (
    <article className={`entry-page${panelOpen ? '' : ' no-panel'}`}>
      <header className="wb-entry-head">
        <div className="wb-entry-head-top">
          {type ? <TypeTag type={type.baseType} label={typeLabel(type)} /> : <span />}
          <div className="wb-entry-head-actions">
            <Button variant="ghost" size="sm" icon="network" onClick={onNetwork}>
              {t('entry.network')}
            </Button>
            {type?.baseType === 'character' && (
              <Button variant="ghost" size="sm" icon="family-tree" onClick={onFamilyTree}>{t('entry.familyTree')}</Button>
            )}
            {isStructureType(type?.baseType) && (
              <Button variant="ghost" size="sm" icon="structure" onClick={onStructure}>{t('entry.structure')}</Button>
            )}
            <Button variant="ghost" size="sm" icon="timeline" onClick={onTimeline}>
              {t('entry.timeline')}
            </Button>
            {!readOnly && <><Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={entry.favorite ? 'star-filled' : 'star'}
              className={entry.favorite ? 'is-on' : undefined}
              aria-pressed={entry.favorite}
              onClick={toggleFavorite}
            >
              {favLabel}
            </Button>
            <MoreMenu
              open={menuOpen}
              onToggle={setMenuOpen}
              onRename={() => setRenaming(true)}
              onTrash={() => onTrash(entry)}
            /></>}
          </div>
        </div>

        {readOnly ? <>
          <h1 className="wb-entry-title text-entry-title">{entry.name}</h1>
          {entry.aliases.length > 0 && <p className="wb-entry-aliases text-ui">{t('entry.aliasesLabel')} {entry.aliases.join(', ')}</p>}
        </> : <>
          <EntryTitle worldId={worldId} entry={entry} editing={renaming} onEditing={setRenaming} onSaved={apply} />
          <AliasLine worldId={worldId} entry={entry} onSaved={apply} />
        </>}
        <p className="wb-entry-meta text-caption">
          {t('entry.lastEdited', { author: lastEdit.updatedBy, when: formatRelative(lastEdit.updatedAt) })}
        </p>
      </header>

      <div className="entry-body">
        <div className="entry-text">
          {readOnly ? <EntryReader worldId={worldId} entry={entry} world={{
            entryId: entry.id, entries, mentioned: entry.mentioned, types,
            openEntry: onOpenEntry, createEntry: async () => null,
          }} /> : <EntryEditor
            worldId={worldId}
            entry={entry}
            world={{ entryId: entry.id, entries, mentioned: entry.mentioned, types, openEntry: onOpenEntry, createEntry: onCreateEntry }}
            onSaved={setEntry}
            onEntryChanged={onChanged}
          />}
        </div>
        {panelOpen && (
          <EntryImagePanel worldId={worldId} entryName={entry.name} imageId={imageId} actions={props.imageActions} readOnly={readOnly}>
            {timeRules && (
              <EntryTimePanel worldId={worldId} worldTime={props.worldTime} entry={entry} rules={timeRules} onSaved={apply} readOnly={readOnly} />
            )}
            <FieldsPanel
              worldId={worldId}
              entry={entry}
              type={type}
              catalog={catalog}
              fields={fields}
              references={connections?.references}
              connectionContext={connectionContext}
              onEntry={apply}
              onBoth={(r) => {
                onTypes(r.types);
                apply(r.entry);
              }}
            />
            {type?.baseType === 'place' && (
              <PlaceOverview
                worldId={worldId}
                entryId={entryId}
                worldTime={props.worldTime}
                revision={connectionsRevision}
                onOpenEntry={onOpenEntry}
              />
            )}
            <ConnectionsPanel
              context={connectionContext}
              data={connections}
              error={connectionsError}
              onRetry={() => setRetry((n) => n + 1)}
            />
          </EntryImagePanel>
        )}
      </div>
    </article>
  );
}

// --- Name -------------------------------------------------------------------------

interface TitleProps {
  worldId: string;
  entry: EntryDetail;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  onSaved: (entry: EntryDetail) => void;
}

/** The name as a big title. A click turns it into a text box; Enter or clicking away saves, Escape cancels. */
function EntryTitle({ worldId, entry, editing, onEditing, onSaved }: TitleProps) {
  const [draft, setDraft] = useState(entry.name);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!editing) return;
    setDraft(entry.name);
    setError(null);
    cancelled.current = false;
    requestAnimationFrame(() => inputRef.current?.select());
  }, [editing, entry.name]);

  const save = async () => {
    if (cancelled.current) return;
    if (draft.trim() === entry.name) return onEditing(false);
    try {
      onSaved(await api.updateEntry(worldId, entry.id, { name: draft }));
      onEditing(false);
    } catch (err) {
      setError(errorText(codeOf(err)));
      inputRef.current?.focus();
    }
  };

  if (!editing)
    return (
      <h1 className="wb-entry-title text-entry-title">
        <button type="button" data-entry-id={entry.id} className="entry-title-button" title={t('entry.renameHint')} onClick={() => onEditing(true)}>
          {entry.name}
        </button>
      </h1>
    );

  return (
    <div className="wb-entry-title">
      <input
        ref={inputRef}
        className="entry-title-input text-entry-title"
        value={draft}
        aria-label={t('entry.rename')}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
          if (e.key === 'Escape') {
            cancelled.current = true;
            onEditing(false);
          }
        }}
        onBlur={() => void save()}
      />
      {error && <p className="wb-field-error-text text-caption entry-title-error">{error}</p>}
    </div>
  );
}

// --- Aliases ------------------------------------------------------------------------

interface AliasProps {
  worldId: string;
  entry: EntryDetail;
  onSaved: (entry: EntryDetail) => void;
}

function AliasLine({ worldId, entry, onSaved }: AliasProps) {
  const [drafts, setDrafts] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const focusLast = () =>
    requestAnimationFrame(() => {
      const inputs = listRef.current?.querySelectorAll('input');
      inputs?.[inputs.length - 1]?.focus();
    });

  const start = () => {
    const list = entry.aliases.length > 0 ? [...entry.aliases] : [''];
    setDrafts(list);
    setError(null);
    focusLast();
  };

  const save = async () => {
    if (!drafts) return;
    try {
      // Boxes left empty are simply dropped.
      onSaved(await api.updateEntry(worldId, entry.id, { aliases: drafts.map((a) => a.trim()).filter(Boolean) }));
      setDrafts(null);
    } catch (err) {
      setError(errorText(codeOf(err)));
    }
  };

  if (!drafts) {
    if (entry.aliases.length === 0)
      return (
        <div className="entry-aliases-add">
          <Button variant="ghost" size="sm" icon="plus" onClick={start}>
            {t('entry.addAlias')}
          </Button>
        </div>
      );
    return (
      <p className="wb-entry-aliases text-ui">
        <button type="button" className="entry-aliases-button" title={t('entry.editAliases')} onClick={start}>
          <span>{t('entry.aliasesLabel')}</span> {entry.aliases.join(', ')}
        </button>
      </p>
    );
  }

  return (
    <div
      className="alias-editor"
      ref={listRef}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void save();
        }
        if (e.key === 'Escape') setDrafts(null);
      }}
    >
      <span className="wb-field-label text-label">{t('entry.aliasesLabel')}</span>
      {drafts.map((a, i) => (
        <div className="alias-row" key={i}>
          <Input
            size="sm"
            className="form-grow"
            value={a}
            placeholder={t('entry.aliasPlaceholder')}
            aria-label={t('entry.aliasesLabel')}
            onChange={(e) => {
              setDrafts(drafts.map((d, j) => (j === i ? e.target.value : d)));
              setError(null);
            }}
          />
          <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}>
            {t('entry.removeAlias', { name: a || t('entry.aliasPlaceholder') })}
          </Button>
        </div>
      ))}
      {error && <p className="wb-field-error-text text-caption">{error}</p>}
      <div className="alias-actions">
        <Button
          variant="ghost"
          size="sm"
          icon="plus"
          onClick={() => {
            setDrafts([...drafts, '']);
            focusLast();
          }}
        >
          {t('entry.addAlias')}
        </Button>
        <span className="form-grow" />
        <Button variant="ghost" size="sm" onClick={() => setDrafts(null)}>
          {t('entry.cancel')}
        </Button>
        <Button variant="primary" size="sm" onClick={() => void save()}>
          {t('entry.saveAliases')}
        </Button>
      </div>
    </div>
  );
}

// --- More actions ---------------------------------------------------------------------

interface MoreProps {
  open: boolean;
  onToggle: (open: boolean) => void;
  onRename: () => void;
  onTrash: () => void;
}

function MoreMenu({ open, onToggle, onRename, onTrash }: MoreProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => onToggle(false));
  const pick = (action: () => void) => () => {
    onToggle(false);
    action();
  };
  return (
    <div className="menu-anchor" ref={ref}>
      <Button variant="ghost" size="sm" iconOnly icon="more" aria-haspopup="menu" aria-expanded={open} onClick={() => onToggle(!open)}>
        {t('entry.moreActions')}
      </Button>
      {open && (
        <div className="menu menu-end" role="menu">
          <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(onRename)}>
            <Icon name="feather" />
            {t('entry.rename')}
          </button>
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(onTrash)}>
            <Icon name="trash" />
            {t('entry.moveToTrash')}
          </button>
        </div>
      )}
    </div>
  );
}
