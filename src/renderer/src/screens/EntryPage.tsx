// The entry page (approved design "Entry page"): type, name, Aliases, who edited
// it last, the text column with the editor (M1.4) and the right column with the
// Fields, Connections and incoming Mentions.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CanonStatus, EntryConnections, EntryDetail, EntrySummary, EntryTypeInfo, RelationInfo, WorldTime, WorldTypes } from '../../../shared/api';
import { isStructureType } from '../../../shared/api';
import { changesFamilyName } from '../../../shared/family-name';
import type { FamilyProposal } from './FamilyRenameDialog';
import { entryBaseTypes } from '../../../shared/find-entries';
import { entryTimeRules } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { connectionState, holdsLock, otherHolder, useConnection } from '../api/connection';
import { assumeLock, onLockChange } from '../api/live';
import type { LinkSuggestionStyle } from '../../../shared/accent-colors';
import type { MenuEntry } from '../ui/ContextMenu';
import { NotLinked, type LinkSuggestionActions } from './NotLinked';
import { EntryEditor } from '../editor/EntryEditor';
import { hasUnsavedEntryText, seenWithSameText, whenSaved } from '../editor/text-saves';
import { errorText, formatRelative, t, typeLabel } from '../i18n/i18n';
import { CanonStatusPicker, useCanonLists } from '../ui/CanonStatus';
import { Button, MenuItem, TypeTag, useMenu } from '../ui/components';
import { focusLastInput, TextRows } from '../ui/TextRows';
import { ConnectionsPanel } from './ConnectionsPanel';
import { EntryImagePanel, type EntryImageActions } from './EntryImagePanel';
import { EntryTimePanel } from './EntryTimePanel';
import { FieldsPanel, visibleEntryFields } from './FieldsPanel';
import { EntryReader } from './TrashPage';
import { PlaceOverview } from './PlaceOverview';

interface Props {
  worldId: string;
  clipboardSourceId: string;
  readOnly?: boolean;
  worldTime: WorldTime;
  entryId: string;
  type: EntryTypeInfo | undefined;
  catalog: WorldTypes;
  /** All Entries not in the Trash: for the suggestion list and the names in Mentions. */
  entries: EntrySummary[];
  types: Map<string, EntryTypeInfo>;
  panelOpen: boolean;
  linkSuggestionStyle: LinkSuggestionStyle | null;
  linkSuggestionActions: LinkSuggestionActions;
  entryMenu: (id: string, actions: MenuEntry[]) => MenuEntry[];
  imageActions: EntryImageActions;
  connectionsRevision: number;
  onConnectionsChanged: () => void;
  onConnectionRemoved: (relation: RelationInfo, name: string) => void;
  onOpenEntry: (id: string) => void;
  /** The "Network" button: shows this Entry's Network. */
  onNetwork: () => void;
  mapAction?: { hasMap: boolean; open: () => void };
  onShowOnMap: () => void;
  onFamilyTree: () => void;
  onStructure: () => void;
  /** "Show on timeline", for every Entry (#62). */
  onTimeline: () => void;
  onChanges: (revisionId?: number) => void;
  /** "Create entry" in the suggestion list: asks for the type, resolves to the new Entry or null. */
  onCreateEntry: (name: string) => Promise<EntrySummary | null>;
  onChanged: (entry: EntryDetail) => void;
  onFamilyRename: (proposal: FamilyProposal) => void;
  outsideEdit?: OutsideEdit;
  canonBusy: boolean;
  onCanonStatus: (entry: EntryDetail, status: CanonStatus) => Promise<void>;
  /** A change on the page also changed a Template (e.g. "show on all"). */
  onTypes: (types: WorldTypes) => void;
  onTrash: (entry: EntryDetail) => void;
  /** The entry is gone (e.g. moved to the trash meanwhile). */
  onMissing: () => void;
  /** Server World (M6.5): raised when another program changed this Entry. */
  liveRevision?: number;
  /** Text written offline that became a Revision because someone else changed the Entry. */
  revisionNotice?: { writerName: string; text: string; revisionId?: number } | null;
  onDismissRevision?: () => void;
}

/** A change to the open Entry made outside its page: a right-click, the image, Canon Status, the family dialog or an Undo. */
export type OutsideEdit = Pick<EntryDetail, 'id' | 'updatedAt' | 'updatedBy'>
  & Partial<Pick<EntryDetail, 'name' | 'favorite' | 'entryImageId' | 'canonStatus'>>;

export function EntryPage(props: Props) {
  const { worldId, readOnly, entryId, type, catalog, entries, types, panelOpen, onOpenEntry, onNetwork, onFamilyTree, onStructure, onTimeline, onCreateEntry, onChanged, onTypes, onTrash, onMissing } = props;
  const { connectionsRevision, onConnectionsChanged, onConnectionRemoved, outsideEdit } = props;
  const canonLists = useCanonLists();
  const [canonError, setCanonError] = useState<string | null>(null);
  const [entry, setEntry] = useState<EntryDetail | null>(null);
  const entryRef = useRef(entry);
  entryRef.current = entry;
  const [renaming, setRenaming] = useState(false);
  // Server World (M6.5): who else is writing here, and whether this page may write.
  const connection = useConnection();
  const remote = connection.worldId === worldId;
  const writer = remote ? otherHolder(entryId, connection) : null;
  const offline = remote && !connection.online;
  const [takenOverBy, setTakenOverBy] = useState<string | null>(null);
  /** False while the newest text is loaded after someone else stopped writing. */
  const [fresh, setFresh] = useState(true);
  const [editorKey, setEditorKey] = useState(0);
  const [lockError, setLockError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  /** Shows the server's current state; a new editor only if the text itself changed. */
  const showFromServer = (e: EntryDetail) => {
    if (e.trashedAt) return onMissing();
    const before = entryRef.current;
    if (before && JSON.stringify(before.text) !== JSON.stringify(e.text)) setEditorKey((k) => k + 1);
    else seenWithSameText(worldId, e);
    setEntry(e);
  };

  useEffect(() => onLockChange((event) => {
    if (event.entryId !== entryId) return;
    const me = connectionState().clientId;
    if (event.reason === 'taken_over' && event.previous?.clientId === me && event.holder) setTakenOverBy(event.holder.writerName);
    else if (!event.holder || event.holder.clientId === me) setTakenOverBy(null);
    // Someone else stopped writing: load their last words before this page may write.
    if (!event.holder && event.previous && event.previous.clientId !== me) {
      setFresh(false);
      void api.entry(worldId, entryId).then(showFromServer, () => undefined).finally(() => setFresh(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [worldId, entryId]);

  useEffect(() => {
    if (!props.liveRevision) return;
    let alive = true;
    void api.entry(worldId, entryId).then((e) => {
      if (!alive) return;
      // The other Author may ignore a name even while we hold the Edit Lock.
      // A completed Undo in the source Entry also refreshes its text, even with our own lock.
      if (hasUnsavedEntryText(worldId, entryId) || (holdsLock(entryId) && entryRef.current && e.updatedAt <= entryRef.current.updatedAt)) {
        setEntry((current) => current && { ...current, ignoredLinkSuggestions: e.ignoredLinkSuggestions });
      } else showFromServer(e);
    }, () => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.liveRevision]);

  // Leaving the page ends this program's Edit Lock, once the last words are saved.
  useEffect(() => () => {
    setTimeout(() => {
      void whenSaved(worldId, entryId).then(() => {
        if (connectionState().worldId === worldId && holdsLock(entryId)) return api.releaseEntry(worldId, entryId);
      }).catch(() => undefined);
    }, 0);
  }, [worldId, entryId]);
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

  // Taken over without replacing the editor.
  useEffect(() => {
    if (outsideEdit) setEntry((e) => e && e.updatedAt <= outsideEdit.updatedAt ? { ...e, ...outsideEdit } : e);
  }, [outsideEdit]);

  const [connections, setConnections] = useState<EntryConnections | null>(null);
  const [connectionsError, setConnectionsError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const fields = useMemo(() => entry ? visibleEntryFields(entry, catalog) : [], [entry, catalog]);
  const baseTypes = useMemo(() => entryBaseTypes(entries, types), [entries, types]);
  const referenceIds = fields.filter((f) => f.kind === 'reference').map((f) => f.id).join(',');
  // Asked for together with the Entry, not after it: on a Server World every request in a row costs a round trip.
  // The server puts them together from the Reference Fields, so a Field added or removed later asks again.
  const firstReferenceIds = useRef<string | null>(null);
  if (entry) firstReferenceIds.current ??= referenceIds;
  const changedReferenceIds = entry && referenceIds !== firstReferenceIds.current ? referenceIds : null;
  useEffect(() => {
    if (!panelOpen) return;
    let alive = true;
    setConnectionsError(null);
    void whenSaved(worldId).then(() => alive ? api.connectionsOf(worldId, entryId) : undefined).then(
      (result) => { if (alive && result) setConnections(result); },
      (err) => { if (alive) setConnectionsError(errorText(codeOf(err))); },
    );
    return () => { alive = false; };
  }, [worldId, entryId, panelOpen, connectionsRevision, changedReferenceIds, retry, props.worldTime.present]);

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

  const contentLocked = !!writer || !!takenOverBy || !fresh;
  /** Text, Fields, Aliases and the Entry Image: not while someone else writes or without connection. */
  const fieldsBlocked = !readOnly && (contentLocked || offline);
  const changeCanonStatus = async (status: CanonStatus) => {
    if (readOnly || fieldsBlocked || props.canonBusy) return;
    setCanonError(null);
    try {
      await props.onCanonStatus(entry, status);
    } catch (error) {
      setCanonError(errorText(codeOf(error)));
    }
  };
  const canonPicker = canonLists && <CanonStatusPicker status={entry.canonStatus}
    disabled={!!readOnly || fieldsBlocked || props.canonBusy}
    onChange={(status) => void changeCanonStatus(status)} />;

  /** Relations and settings only need the connection. */
  const relationsBlocked = !readOnly && offline;

  /**
   * The server kept the text as a Revision because someone changed the Entry while this program
   * was offline (#65). Load their state and start a new editor on it, even while holding the Edit
   * Lock; text typed meanwhile becomes a Revision as well when the old editor closes.
   */
  const reloadAfterRevision = () => {
    setFresh(false);
    void api.entry(worldId, entryId).then((e) => {
      if (e.trashedAt) return onMissing();
      setEntry(e);
      setEditorKey((k) => k + 1);
    }, () => undefined).finally(() => setFresh(true));
  };

  const takeOver = async () => {
    setLockError(null);
    try {
      const latest = await api.takeOver(worldId, entryId);
      assumeLock(entryId, '');
      setTakenOverBy(null);
      setEditorKey((k) => k + 1);
      setEntry(latest);
    } catch (err) {
      setLockError(errorText(codeOf(err)));
    }
  };

  const copyRevision = async () => {
    if (!props.revisionNotice) return;
    await navigator.clipboard.writeText(props.revisionNotice.text).catch(() => undefined);
    setCopied(true);
  };

  const lastEdit = connections && connections.updatedAt > entry.updatedAt ? connections : entry;
  const timeRules = entryTimeRules(type?.baseType);
  const favLabel = entry.favorite ? t('entry.favoriteRemove') : t('entry.favoriteAdd');
  const connectionContext = {
    worldId, readOnly: readOnly || relationsBlocked, blocked: relationsBlocked, worldTime: props.worldTime, entryId, baseType: type?.baseType, types, entries, baseTypes, onOpenEntry,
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
            {props.mapAction && (props.mapAction.hasMap || !readOnly) && (
              <Button variant="ghost" size="sm" icon={props.mapAction.hasMap ? 'map' : 'plus'}
                onClick={props.mapAction.open}>
                {t(props.mapAction.hasMap ? 'atlas.map' : 'atlas.addMap')}
              </Button>
            )}
            {type?.baseType === 'character' && (
              <Button variant="ghost" size="sm" icon="family-tree" onClick={onFamilyTree}>{t('entry.familyTree')}</Button>
            )}
            {isStructureType(type?.baseType) && (
              <Button variant="ghost" size="sm" icon="structure" onClick={onStructure}>{t('entry.structure')}</Button>
            )}
            <Button variant="ghost" size="sm" icon="timeline" onClick={onTimeline}>
              {t('entry.timeline')}
            </Button>
            <Button variant="ghost" size="sm" icon="place" onClick={props.onShowOnMap}>
              {t('atlas.showOnMap')}
            </Button>
            {!readOnly && <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={entry.favorite ? 'star-filled' : 'star'}
              className={entry.favorite ? 'is-on' : undefined}
              aria-pressed={entry.favorite}
              disabled={offline}
              onClick={toggleFavorite}
            >
              {favLabel}
            </Button>}
            <MoreMenu
              readOnly={readOnly}
              onChanges={() => props.onChanges()}
              renameDisabled={fieldsBlocked}
              onReset={entry.ignoredLinkSuggestions.length ? props.linkSuggestionActions.onReset : undefined}
              resetDisabled={offline || props.linkSuggestionActions.busy}
              trashDisabled={offline}
              onRename={() => setRenaming(true)}
              onTrash={() => onTrash(entry)}
            />
          </div>
        </div>

        {readOnly || fieldsBlocked ? <>
          <h1 className="wb-entry-title text-entry-title" aria-label={entry.name}>{entry.name}{canonPicker}</h1>
          {entry.aliases.length > 0 && <p className="wb-entry-aliases text-ui">{t('entry.aliasesLabel')} {entry.aliases.join(', ')}</p>}
        </> : <>
          <EntryTitle worldId={worldId} entry={entry} editing={renaming} onEditing={setRenaming} onSaved={apply}
            type={type} onFamilyRename={props.onFamilyRename} trailing={canonPicker} />
          <AliasLine worldId={worldId} entry={entry} onSaved={apply} />
        </>}
        {canonLists && canonError && <p className="wb-field-error-text text-label" role="alert">{canonError}</p>}
        <p className="wb-entry-meta text-caption">
          {t('entry.lastEdited', { author: lastEdit.updatedBy, when: formatRelative(lastEdit.updatedAt) })}
        </p>
        {writer && (
          <LiveNotice
            title={t(takenOverBy ? 'live.takenOverTitle' : 'live.lockedTitle', { name: writer.writerName })}
            detail={takenOverBy ? t('live.takenOverDetail') : t('live.lockedDetail', { name: writer.writerName })}
            error={lockError}
            action={<Button size="sm" className="live-take-over" disabled={offline} onClick={() => void takeOver()}>{t('live.takeOver')}</Button>}
          />
        )}
        {props.revisionNotice && (
          <LiveNotice
            title={t('live.revisionTitle', { name: props.revisionNotice.writerName })}
            detail={t('live.revisionDetail')}
            action={<>
              <Button size="sm" onClick={() => props.onChanges(props.revisionNotice?.revisionId)}>{t('changes.view')}</Button>
              <Button size="sm" onClick={() => void copyRevision()}>{copied ? t('live.copied') : t('live.copy')}</Button>
              <Button variant="ghost" size="sm" iconOnly icon="x" onClick={props.onDismissRevision}>{t('entry.dismiss')}</Button>
            </>}
          />
        )}
      </header>

      <div className="entry-body">
        <div className="entry-text">
          {readOnly || contentLocked ? <EntryReader worldId={worldId} clipboardSourceId={props.clipboardSourceId} entry={entry} world={{
            entryId: entry.id, entries, mentioned: entry.mentioned, types,
            openEntry: onOpenEntry, createEntry: async () => null,
          }} /> : <EntryEditor
            key={editorKey}
            worldId={worldId}
            clipboardSourceId={props.clipboardSourceId}
            entry={entry}
            world={{ entryId: entry.id, entries, mentioned: entry.mentioned, types, openEntry: onOpenEntry, createEntry: onCreateEntry, canonLists, entryMenu: props.entryMenu }}
            linkSuggestions={{
              style: props.linkSuggestionStyle, ignored: entry.ignoredLinkSuggestions, ignoreDisabled: offline || props.linkSuggestionActions.busy,
              onIgnore: ({ names, text }) => props.linkSuggestionActions.onIgnore({ entry, names, text }),
            }}
            onSaved={setEntry}
            onEntryChanged={onChanged}
            onStale={reloadAfterRevision}
          />}
        </div>
        {panelOpen && (
          <EntryImagePanel worldId={worldId} entryName={entry.name} imageId={entry.entryImageId}
            actions={fieldsBlocked ? { ...props.imageActions, disabled: true } : props.imageActions} readOnly={readOnly}>
            {timeRules && (
              <EntryTimePanel worldId={worldId} worldTime={props.worldTime} entry={entry} rules={timeRules} onSaved={apply} readOnly={readOnly || fieldsBlocked} />
            )}
            <FieldsPanel
              worldId={worldId}
              entry={entry}
              type={type}
              catalog={catalog}
              fields={fields}
              references={connections?.references}
              connectionContext={{ ...connectionContext, readOnly: readOnly || fieldsBlocked, blocked: fieldsBlocked }}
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
            >
              {props.linkSuggestionStyle && <NotLinked context={connectionContext} actions={props.linkSuggestionActions} revision={connectionsRevision} />}
            </ConnectionsPanel>
          </EntryImagePanel>
        )}
      </div>
    </article>
  );
}

// --- Name -------------------------------------------------------------------------

interface TitleProps extends Pick<Props, 'type' | 'onFamilyRename'> {
  worldId: string;
  entry: EntryDetail;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  trailing: ReactNode;
  onSaved: (entry: EntryDetail) => void;
}

/** The name as a big title. A click turns it into a text box; Enter or clicking away saves, Escape cancels. */
function EntryTitle({ worldId, entry, type, editing, onEditing, onSaved, onFamilyRename, trailing }: TitleProps) {
  const [draft, setDraft] = useState(entry.name);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const saving = useRef(false);

  useLayoutEffect(() => {
    if (!editing) return;
    setDraft(entry.name);
    setError(null);
    cancelled.current = false;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing, entry.name]);

  const save = async () => {
    if (cancelled.current || saving.current) return;
    const to = draft.trim();
    if (to === entry.name) return onEditing(false);
    saving.current = true;
    try {
      if (changesFamilyName(type?.baseType, entry.name, to)) {
        const relatives = await api.familyMembers(worldId, entry.id);
        if (cancelled.current) return;
        if (relatives.length) {
          onEditing(false);
          onFamilyRename({ id: entry.id, from: entry.name, to, relatives });
          return;
        }
      }
      onSaved(await api.updateEntry(worldId, entry.id, { name: to }));
      onEditing(false);
    } catch (err) {
      setError(errorText(codeOf(err)));
      inputRef.current?.focus();
    } finally {
      saving.current = false;
    }
  };

  if (!editing)
    return (
      <h1 className="wb-entry-title text-entry-title" aria-label={entry.name}>
        <button type="button" data-entry-id={entry.id} className="entry-title-button" title={t('entry.renameHint')} onClick={() => onEditing(true)}>
          {entry.name}
        </button>{trailing}
      </h1>
    );

  return (
    <div className="wb-entry-title">
      <div className="entry-title-edit-row">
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
        />{trailing}
      </div>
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

  const start = () => {
    setDrafts(entry.aliases.length > 0 ? entry.aliases : ['']);
    setError(null);
    focusLastInput(listRef);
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
      <TextRows
        values={drafts}
        label={t('entry.aliasesLabel')}
        placeholder={t('entry.aliasPlaceholder')}
        removeLabel={(name) => t('entry.removeAlias', { name })}
        onChange={(next) => {
          setDrafts(next);
          setError(null);
        }}
      />
      {error && <p className="wb-field-error-text text-caption">{error}</p>}
      <div className="alias-actions">
        <Button
          variant="ghost"
          size="sm"
          icon="plus"
          onClick={() => {
            setDrafts([...drafts, '']);
            focusLastInput(listRef);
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
  readOnly?: boolean;
  onChanges: () => void;
  onReset?: () => void;
  resetDisabled: boolean;
  renameDisabled: boolean;
  trashDisabled: boolean;
  onRename: () => void;
  onTrash: () => void;
}

function MoreMenu({ readOnly, onChanges, onReset, resetDisabled, renameDisabled, trashDisabled, onRename, onTrash }: MoreProps) {
  const { open, setOpen, ref, pick } = useMenu();
  return (
    <div className="menu-anchor" ref={ref}>
      <Button variant="ghost" size="sm" iconOnly icon="more" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('entry.moreActions')}
      </Button>
      {open && (
        <div className="menu menu-end" role="menu">
          {!readOnly && <MenuItem icon="feather" disabled={renameDisabled} onSelect={pick(onRename)}>{t('entry.rename')}</MenuItem>}
          <MenuItem icon="list" onSelect={pick(onChanges)}>{t('changes.title')}</MenuItem>
          {!readOnly && onReset && <MenuItem icon="link" disabled={resetDisabled} onSelect={pick(onReset)}>{t('linkSuggestions.reset')}</MenuItem>}
          {!readOnly && <>
            <div className="menu-sep" />
            <MenuItem icon="trash" disabled={trashDisabled} onSelect={pick(onTrash)}>{t('entry.moveToTrash')}</MenuItem>
          </>}
        </div>
      )}
    </div>
  );
}

// --- Working at the same time (M6.5) --------------------------------------------------------

function LiveNotice({ title, detail, action, error }: { title: string; detail: string; action?: ReactNode; error?: string | null }) {
  return (
    <div className="live-notice text-ui">
      <div role="status">
        <strong className="text-ui-strong">{title}</strong>
        <p className="text-label">{error ?? detail}</p>
      </div>
      {action && <div className="live-notice-actions">{action}</div>}
    </div>
  );
}
