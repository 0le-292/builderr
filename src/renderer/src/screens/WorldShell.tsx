// The window while a World is open: sidebar, Title Bar, the open Entry (or the
// World's Dashboard, settings, search, Network, Family Tree, Structure or Timeline), Writing Mode and the dialogs.
// Ctrl+K anywhere opens the Quick Switcher (in the editor only without selected text, see WebLink).
// The mouse's side buttons go Back/Forward through the pages opened before (navigation/history.ts).

import { type Dispatch, type SetStateAction, useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { AppearancePreferences } from '../../../shared/accent-colors';
import { filterAfterModeChange } from '../../../shared/canon-lists';
import type { CanonStatus, EntryDetail, EntrySummary, LayoutPrefs, PlaceTreeEntry, RelationInfo, TrashedEntry, WorldInfo, WorldTypes } from '../../../shared/api';
import { IMAGE_MEDIA_TYPES, isStructureType } from '../../../shared/api';
import type { LinkUndo } from '../../../shared/link-suggestions';
import type { LinkSuggestionActions } from './NotLinked';
import type { MapDetail, RemovedMap } from '../../../shared/maps';
import { saveBeforeClose } from '../api/before-close';
import { api, codeOf } from '../api/client';
import { holdsLock, otherHolder, syncStatus, useConnection } from '../api/connection';
import { type AccessEvent, LIVE_RELOAD_MS, onLiveChange, onLockChange, onReconnect, releaseOwnLocks, startLive } from '../api/live';
import { onTextConflict, saveEntryText, takeWorldDrafts, whenSaved } from '../editor/text-saves';
import { draftText, plainText } from '../../../shared/text';
import { AccessNotice, type AccessChange } from './AccessNotice';
import type { LiveScope, WorldAccess } from '../../../shared/server-api';
import { hasClosedSaveFailure, saveAllEditors, subscribeToSavers } from '../editor/saver';
import { errorText, t } from '../i18n/i18n';
import { NavHistory, type Place } from '../navigation/history';
import type { DiagramViewport } from '../ui/diagram-zoom';
import { CanonStatusContext, isDiscarded } from '../ui/CanonStatus';
import { Button, useScrollingClass } from '../ui/components';
import { dismissContextMenu, isTextTarget, requestContextMenu, type MenuEntry } from '../ui/ContextMenu';
import { AtlasPage, type MarkerUndo } from './AtlasPage';
import { firstMap, markerToShow } from '../atlas/layout';
import { ChangesPage } from './ChangesPage';
import { DashboardPage, type DashboardSettings } from './DashboardPage';
import { EntryPage, type OutsideEdit } from './EntryPage';
import type { FamilyRename, FamilyRenameResult } from '../../../shared/family-name';
import { FamilyRenameDialog, familyRenameNotice, type FamilyProposal } from './FamilyRenameDialog';
import { FamilyTreePage } from './FamilyTreePage';
import { NetworkPage, newNetworkMemory, prepareStructureNetwork, type NetworkMemory } from './NetworkPage';
import { NewEntryDialog } from './NewEntryDialog';
import { QuickSwitcher } from './QuickSwitcher';
import { SearchPage } from './SearchPage';
import { MembersDialog } from './ServerDialogs';
import { Sidebar } from './Sidebar';
import { SettingsPage } from './SettingsPage';
import { StructurePage } from './StructurePage';
import { TimelinePage, newTimelineMemory } from './TimelinePage';
import { TitleBar } from './TitleBar';
import { TrashDialog, TrashedEntryPage, TrashPage, type TrashConfirmation } from './TrashPage';
import { useWorldDownloads } from './WorldDownloads';
import { WorldMenu } from './WorldMenu';

interface Props {
  world: WorldInfo;
  authorName: string;
  layout: LayoutPrefs;
  appearance: AppearancePreferences;
  onAppearance: (patch: Partial<AppearancePreferences>) => Promise<void>;
  dashboard: DashboardSettings;
  onWorld: (w: WorldInfo) => void;
  notice?: AccessChange;
  setNotice: Dispatch<SetStateAction<AccessChange | undefined>>;
  onAccessLost: () => void;
  onSwitchWorld: () => Promise<void>;
  onOpenMoved: () => Promise<void>;
}

type UndoNotice =
  | MarkerUndo
  | { kind: 'revision'; entryId: string; previous: number; updatedAt: string; message: string }
  | { kind: 'link'; entryId: string; undo: LinkUndo; message: string }
  | { kind: 'ignore'; entryId: string; names: string[]; message: string }
  | { kind: 'map'; map: RemovedMap; message: string }
  | { kind: 'family'; id: string; input: FamilyRename; message: string }
  | { kind: 'entry'; entry: EntryDetail }
  | { kind: 'canon-status'; entryId: string; previous: CanonStatus; current: CanonStatus }
  | { kind: 'relation'; relation: RelationInfo; name: string }
  | { kind: 'image'; entryId: string; imageId: string };

/** A page shown in place of the open Entry or the Dashboard. */
type View = Exclude<Place, { kind: 'entry' | 'dashboard' }>;
/** These pages are about an Entry outside the Trash and cannot be shown without it. */
const isAboutEntry = (place: Place): place is Extract<Place, { kind: 'network' | 'family-tree' | 'structure' }> =>
  place.kind === 'network' || place.kind === 'family-tree' || place.kind === 'structure';

const TOAST_MS = 8000;

export function WorldShell({ world, notice, setNotice, onAccessLost, authorName, layout: savedLayout, appearance, onAppearance, dashboard, onWorld, onSwitchWorld, onOpenMoved }: Props) {
  const [access, setAccess] = useState<WorldAccess>();
  const session = useId();
  const lastAccess = useRef(world.remote?.access);
  const reader = (access ?? world.remote?.access) === 'read';
  const readOnly = !!world.moved || reader;
  const [membersOpen, setMembersOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const remote = world.remote;
  const openMoved = async () => {
    setServerError(null);
    try {
      await onOpenMoved();
    } catch (error) {
      setServerError(errorText(codeOf(error)));
    }
  };
  const downloads = useWorldDownloads();
  const [catalog, setCatalog] = useState<WorldTypes>({ types: [], fields: [], lists: [] });
  const [entries, setEntries] = useState<EntrySummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState(savedLayout);
  const layoutRef = useRef(savedLayout);
  const layoutWrite = useRef(Promise.resolve());
  const [placeTree, setPlaceTree] = useState<PlaceTreeEntry[]>([]);
  const [sidebarPlaces, setSidebarPlaces] = useState<PlaceTreeEntry[]>([]);
  const [outsideEdit, setOutsideEdit] = useState<OutsideEdit>();
  const [canonBusy, setCanonBusy] = useState(false);
  const canonLists = world.canonStatusEnabled ? appearance : null;
  const restoreWork = useRef<Promise<void> | null>(null);
  const [restoringId, setRestoringId] = useState<string>();
  const canonWork = useRef<Promise<void> | null>(null);
  const [entryToReveal, setEntryToReveal] = useState<{ id: string } | null>(null);
  const [writing, setWriting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState<View | null>(null);
  /** The search page the settings were opened from. Closing them returns to it. */
  const searchBelowSettings = useRef<View | null>(null);
  const [trash, setTrash] = useState<TrashedEntry[] | null>(null);
  const [trashRevision, setTrashRevision] = useState(0);
  const [trashLoadError, setTrashLoadError] = useState<string | null>(null);
  const [trashActionError, setTrashActionError] = useState<string | null>(null);
  const [trashBusy, setTrashBusy] = useState(false);
  const [trashConfirmation, setTrashConfirmation] = useState<TrashConfirmation | null>(null);
  const [trashConfirmError, setTrashConfirmError] = useState<string | null>(null);
  const trashTrigger = useRef<HTMLButtonElement | null>(null);
  const [newEntryOpen, setNewEntryOpen] = useState(false);
  /** Set while the "New entry" dialog was opened from the editor's suggestion list. */
  const [newEntryName, setNewEntryName] = useState<string | null>(null);
  const fromEditor = useRef<((created: EntrySummary | null) => void) | null>(null);
  const [familyProposal, setFamilyProposal] = useState<FamilyProposal | null>(null);
  const closeFamilyDialog = useCallback(() => setFamilyProposal(null), []);
  const [undoNotice, setUndoNotice] = useState<UndoNotice | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [linkSuggestionBusy, setLinkSuggestionBusy] = useState(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const closedSaveFailed = useSyncExternalStore(subscribeToSavers, hasClosedSaveFailure);
  const [retryingSave, setRetryingSave] = useState(false);
  const [switchingWorld, setSwitchingWorld] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const imageTarget = useRef<EntrySummary | null>(null);
  const imageWork = useRef<Promise<void> | null>(null);
  const mapWork = useRef<Promise<void> | null>(null);
  const [mapBusy, setMapBusy] = useState(false);
  const [imageOperation, setImageOperation] = useState<{ id: string; uploading: boolean } | null>(null);
  const [imageError, setImageError] = useState<{ id: string; text: string } | null>(null);
  const [connectionsRevision, setConnectionsRevision] = useState(0);
  const [editRevision, setEditRevision] = useState(0);
  const [switcherOpen, setSwitcherOpen] = useState<'search' | 'family-tree' | 'structure' | null>(null);
  const lastMap = useRef<string | null>(null);
  const mapNavigation = useRef(0);
  const [atlasHighlightRevision, setAtlasHighlightRevision] = useState(0);
  /** Unfolded nodes, filters and arrangement per Network, so Back returns to it as it was. Not stored. */
  const networkMemory = useRef(new Map<string, NetworkMemory>());
  const diagramMemory = useRef(new Map<string, DiagramViewport>());
  /** Collapsed groups and zoom of the Timeline, so Back returns to it as it was. Not stored. */
  const timelineMemory = useRef(newTimelineMemory());
  const contentRef = useScrollingClass<HTMLDivElement>();
  const history = useRef(new NavHistory());
  const [canBack, setCanBack] = useState(false);
  const [canForward, setCanForward] = useState(false);
  // Server World (M6.5): live changes of others, Sync Status, notices.
  const connection = useConnection();
  const live = !!remote && connection.worldId === world.id;
  const offline = live && !connection.online;
  const [liveRevision, setLiveRevision] = useState(0);
  const [revisionNotice, setRevisionNotice] = useState<{ entryId: string; writerName: string; text: string; revisionId?: number } | null>(null);
  const [liveToast, setLiveToast] = useState<string | { message: string; entryId: string; revisionId?: number } | null>(null);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  /** An Entry of this World, also from the Trash. */
  const entryOrTrashed = useCallback((id: string) => entries?.find((e) => e.id === id) ?? trash?.find((e) => e.id === id), [entries, trash]);

  useEffect(() => {
    document.title = t('app.windowTitleWorld', { world: world.name });
    return () => {
      document.title = t('app.name');
    };
  }, [world.name]);

  useEffect(() => {
    Promise.all([api.types(world.id), api.entries(world.id)]).then(([ty, en]) => {
      setCatalog(ty);
      setEntries(en);
    });
  }, [world.id]);

  const refreshTrash = () => setTrashRevision((n) => n + 1);
  useEffect(() => {
    let active = true;
    setTrashLoadError(null);
    void api.listTrash(world.id).then(
      (list) => { if (active) setTrash(list); },
      (err) => { if (active) setTrashLoadError(errorText(codeOf(err))); },
    );
    return () => { active = false; };
  }, [world.id, trashRevision]);

  const nameOf = useEffectEvent((id: string) => entryOrTrashed(id)?.name ?? null);
  const serverAddress = remote?.address;
  const accessChanged = useEffectEvent((event: AccessEvent) => {
    if (!remote) return;
    if (event.type !== 'ended') {
      // A single stream chunk can contain several events before React renders again.
      const previousAccess = lastAccess.current;
      lastAccess.current = event.access;
      setAccess(event.access);
      if (event.access === 'write') {
        setNotice(previous => previous?.drafts.length ? { ...previous, reason: 'write' } : undefined);
        return;
      }
      if (previousAccess === 'read') return;
    }
    dismissContextMenu();
    imageTarget.current = null;
    const drafts = takeWorldDrafts(world.id).map(({ entryId, doc }) => ({
      name: nameOf(entryId), text: draftText(doc, nameOf),
    }));
    setNotice(previous => ({
      session,
      reason: event.type === 'ended' ? event.reason : 'read',
      world: world.name, server: remote.address, drafts: [...(previous?.drafts ?? []), ...drafts],
    }));
    if (event.type === 'ended') onAccessLost();
    else {
      setMembersOpen(false);
      setUndoNotice(null);
      setNewEntryOpen(false);
      setFamilyProposal(null);
      setTrashConfirmation(null);
      setLiveRevision(n => n + 1);
    }
  });
  useEffect(() => (serverAddress ? startLive(world.id, serverAddress, accessChanged) : undefined), [world.id, serverAddress]);

  useEffect(() => {
    if (!remote) return;
    const scopes = new Set<LiveScope>();
    const entryIds = new Set<string | null>();
    let everything = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => {
      timer = undefined;
      const all = everything;
      const has = (scope: LiveScope) => all || scopes.has(scope);
      if (has('types')) void api.types(world.id).then(setCatalog).catch(() => undefined);
      if (has('trash')) {
        // Both lists at once: an Entry on its way to the Trash must not be missing from both, or its open page closes.
        void Promise.all([api.entries(world.id), api.listTrash(world.id)]).then(([list, trashed]) => {
          setEntries(list);
          setTrash(trashed);
          setTrashLoadError(null);
        }, () => {
          void api.entries(world.id).then(setEntries).catch(() => undefined);
          setTrashRevision((n) => n + 1);
        });
      } else if (has('entry') || has('relations')) void api.entries(world.id).then(setEntries).catch(() => undefined);
      if (has('entry')) setEditRevision((n) => n + 1);
      if (has('world')) void api.world(world.id).then(onWorld).catch(() => undefined);
      setConnectionsRevision((n) => n + 1);
      // No id: several Entries changed at once, like those that lose a deleted option.
      if (all || (selectedRef.current && entryIds.has(selectedRef.current)) || (has('entry') && entryIds.has(null))) setLiveRevision((n) => n + 1);
      scopes.clear();
      entryIds.clear();
      everything = false;
    };
    const later = () => { timer ??= setTimeout(reload, LIVE_RELOAD_MS); };
    const stops = [
      onLiveChange((event) => {
        for (const scope of event.scopes) scopes.add(scope);
        entryIds.add(event.entryId);
        later();
      }),
      // Changes made while the connection was gone were never told: reload everything.
      onReconnect(() => {
        everything = true;
        later();
      }),
      onLockChange((event) => {
        if (event.reason === 'trashed' && event.previous?.clientId === connection.clientId) {
          setLiveToast(t('live.trashedWhileWriting', { name: event.by ?? '', entry: nameOf(event.entryId) ?? '' }));
        }
      }),
      onTextConflict((conflict) => {
        if (conflict.worldId !== world.id) return;
        const { entryId, revisionId, writerName, code } = conflict;
        const entry = nameOf(entryId) ?? '';
        const page = history.current.current;
        if (code === 'entry_changed_offline' && page?.kind === 'entry' && page.id === entryId) {
          setRevisionNotice({ entryId, revisionId, writerName, text: plainText(conflict.doc, nameOf) });
          setLiveRevision((n) => n + 1);
        } else {
          const message = code === 'entry_changed_offline'
            ? t('live.revisionElsewhere', { name: writerName, entry }) : t('changes.conflict', { entry });
          setLiveToast({ message, entryId, revisionId });
          setEditRevision(n => n + 1);
        }
      }),
    ];
    return () => {
      clearTimeout(timer);
      for (const stop of stops) stop();
    };
  }, [world.id, remote, onWorld, connection.clientId]);

  useEffect(() => {
    if (!liveToast) return;
    const timer = window.setTimeout(() => setLiveToast(null), TOAST_MS * 2);
    return () => window.clearTimeout(timer);
  }, [liveToast]);

  // Ctrl+K: the editor uses it first for links on selected text and then marks the key as handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      // Not on top of another dialog (new entry, "are you sure?"); a second Ctrl+K closes the switcher.
      if (!switcherOpen && document.querySelector('[aria-modal="true"]')) return;
      setMenuOpen(false);
      setSwitcherOpen((open) => open ? null : 'search');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [switcherOpen]);

  // The Undo notice goes away by itself.
  useEffect(() => {
    if (!undoNotice || undoBusy) return;
    const timer = window.setTimeout(() => setUndoNotice(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [undoNotice, undoBusy]);

  const types = catalog.types;
  const typeById = useMemo(() => new Map(types.map((ty) => [ty.id, ty])), [types]);
  const selected = entries?.find((e) => e.id === selectedId) ?? null;

  const changeLayout = useCallback((patch: Partial<LayoutPrefs>) => {
    const next = { ...layoutRef.current, ...patch };
    layoutRef.current = next;
    setLayout(next);
    // Keep rapid toggles in order, even while the preceding write is still in flight.
    layoutWrite.current = layoutWrite.current.then(async () => { await api.setLayout(next); }).catch(() => undefined);
  }, []);
  /** The sidebar filter follows "Discarded entries in lists", also when the Author has made a selection. */
  const changeAppearance = async (patch: Partial<AppearancePreferences>) => {
    await onAppearance(patch);
    const stored = layoutRef.current.sidebarCanonStatuses;
    if (stored && patch.discardedEntriesInLists) {
      changeLayout({ sidebarCanonStatuses: filterAfterModeChange(stored, patch.discardedEntriesInLists) });
    }
  };
  const finishWrites = useCallback(() => Promise.all([
    layoutWrite.current, imageWork.current, restoreWork.current, mapWork.current?.catch(() => undefined), canonWork.current,
  ]), []);
  useEffect(() => saveBeforeClose(finishWrites), [finishWrites]);
  // Closing the window ends this program's Edit Locks, after the last words are saved.
  useEffect(() => (remote ? saveBeforeClose(async () => {
    if (await saveAllEditors()) await releaseOwnLocks();
  }) : undefined), [remote]);

  const placeEntriesKey = useMemo(() => JSON.stringify(
    (entries ?? []).filter((entry) => typeById.get(entry.typeId)?.baseType === 'place')
      .map(({ id, name, canonStatus }) => [id, name, canonStatus]).sort(),
  ), [entries, typeById]);

  const settingsOpen = view?.kind === 'settings';
  useEffect(() => {
    if (settingsOpen) return;
    let active = true;
    const tree = api.placeTree(world.id);
    const sidebar = world.canonStatusEnabled ? api.placeTree(world.id, true) : tree;
    void tree.then((places) => { if (active) setPlaceTree(places); }).catch(() => undefined);
    void sidebar.then((places) => { if (active) setSidebarPlaces(places); }).catch(() => undefined);
    return () => { active = false; };
  }, [world.id, world.present, world.canonStatusEnabled, placeEntriesKey, connectionsRevision, settingsOpen]);

  const placePath = useMemo(() => {
    const byId = new Map(sidebarPlaces.map((entry) => [entry.id, entry]));
    const place = entryToReveal && byId.get(entryToReveal.id);
    if (!place) return '';
    const path = ['place'];
    for (let id = place.parentId; id; id = byId.get(id)?.parentId ?? null) path.push(id);
    return path.join(' ');
  }, [entryToReveal, sidebarPlaces]);
  useEffect(() => {
    if (!placePath) return;
    const current = layoutRef.current.expandedPlaceTree;
    const next = new Set([...current, ...placePath.split(' ')]);
    if (next.size !== current.length) changeLayout({ expandedPlaceTree: [...next] });
  }, [entryToReveal, placePath, changeLayout]);

  const togglePlaceBranch = (id: string) => {
    const next = new Set(layoutRef.current.expandedPlaceTree);
    if (!next.delete(id)) next.add(id);
    changeLayout({ expandedPlaceTree: [...next] });
  };

  const openEntry = useCallback(
    (id: string, typeId?: string) => {
      setSelectedId(id);
      setEntryToReveal({ id });
      setView(null);
      const ty = typeId ?? entries?.find((e) => e.id === id)?.typeId;
      if (ty && ty !== 'place') setExpanded((s) => (s.has(ty) ? s : new Set(s).add(ty)));
    },
    [entries],
  );

  const upsert = useCallback((e: EntryDetail) => {
    const summary: EntrySummary = { id: e.id, typeId: e.typeId, name: e.name, aliases: e.aliases, updatedAt: e.updatedAt, favorite: e.favorite, canonStatus: e.canonStatus, entryImageId: e.entryImageId };
    setEntries((list) => {
      const rest = (list ?? []).filter((x) => x.id !== e.id);
      return e.trashedAt ? rest : [...rest, summary];
    });
    setEditRevision((revision) => revision + 1);
  }, []);

  /** Takes over an Entry changed outside its page, also on the page if it is open. */
  const applyOutsideEdit = (entry: EntryDetail) => {
    upsert(entry);
    const { id, updatedAt, updatedBy, favorite, entryImageId, canonStatus } = entry;
    setOutsideEdit({ id, updatedAt, updatedBy, favorite, entryImageId, canonStatus });
  };

  const changeImage = (entry: EntrySummary, file?: File) => {
    if (imageWork.current || undoBusy) return;
    const previous = entry.entryImageId ?? null;
    setImageError(null);
    setImageOperation({ id: entry.id, uploading: !!file });
    imageWork.current = (async () => {
      try {
        const image = file ? await api.uploadImage(world.id, file) : null;
        applyOutsideEdit(await api.setEntryImage(world.id, entry.id, image?.id ?? null, previous));
        if (!file && previous) {
          setUndoError(null);
          setUndoNotice({ kind: 'image', entryId: entry.id, imageId: previous });
        } else {
          setUndoNotice((notice) => notice?.kind === 'image' && notice.entryId === entry.id ? null : notice);
        }
      } catch (error) {
        setImageError({ id: entry.id, text: errorText(codeOf(error)) });
      } finally {
        imageWork.current = null;
        setImageOperation(null);
      }
    })();
  };

  const chooseImage = (entry: EntrySummary) => {
    if (imageWork.current || undoBusy) return;
    imageTarget.current = entry;
    imageInput.current?.click();
  };

  /** Into the Trash, from its page or a right-click anywhere. Undo is offered for a while. */
  const moveToTrash = async (id: string) => {
    if (trashBusy || undoBusy) return;
    setTrashBusy(true);
    try {
      if (!(await saveEntryText(world.id, id))) return;
      const result = await api.trashEntry(world.id, id);
      upsert(result);
      if (result.trashedAt) {
        const row = { id, typeId: result.typeId, name: result.name, trashedAt: result.trashedAt, trashedBy: authorName, canonStatus: result.canonStatus };
        setTrash((list) => list && [row, ...list.filter((entry) => entry.id !== id)]);
      }
      setSelectedId((current) => current === id ? null : current);
      if (selectedId === id) setWriting(false);
      setView((current) => current && 'id' in current && current.id === id ? null : current);
      setConnectionsRevision((n) => n + 1);
      refreshTrash();
      setUndoError(null);
      setUndoNotice({ kind: 'entry', entry: result });
    } finally {
      setTrashBusy(false);
    }
  };

  const removeFromTrash = (id: string | null) => {
    setTrash((list) => list?.filter((entry) => id !== null && entry.id !== id) ?? null);
    setView((view) => view?.kind === 'trashed-entry' && (id === null || view.id === id) ? { kind: 'trash' } : view);
    setUndoNotice((notice) => notice?.kind === 'entry' && (id === null || notice.entry.id === id) ? null : notice);
  };

  const restoreFromTrash = async (id: string) => {
    const restored = await api.restoreEntry(world.id, id);
    upsert(restored);
    removeFromTrash(id);
    setConnectionsRevision((n) => n + 1);
    refreshTrash();
    return restored;
  };

  const restoreTrashEntry = async (id: string) => {
    if (trashBusy || undoBusy) return;
    setTrashBusy(true);
    setTrashActionError(null);
    try {
      await restoreFromTrash(id);
    } catch (err) {
      setTrashActionError(errorText(codeOf(err)));
    } finally {
      setTrashBusy(false);
    }
  };

  const askToDelete = (confirmation: TrashConfirmation, trigger: HTMLButtonElement) => {
    trashTrigger.current = trigger;
    setTrashActionError(null);
    setTrashConfirmError(null);
    setTrashConfirmation(confirmation);
  };

  const closeTrashConfirmation = useCallback(() => {
    if (trashBusy) return;
    setTrashConfirmation(null);
    requestAnimationFrame(() => trashTrigger.current?.focus());
  }, [trashBusy]);

  const permanentlyDelete = async () => {
    if (!trashConfirmation || trashBusy || undoBusy) return;
    setTrashBusy(true);
    setTrashConfirmError(null);
    try {
      // The server updates Mentions in stored texts. Flush editor drafts before
      // that rewrite so a later save cannot overwrite the saved names.
      if (!(await saveAllEditors())) {
        setTrashConfirmError(t('editor.saveFailed'));
        return;
      }
      const id = 'entry' in trashConfirmation ? trashConfirmation.entry.id : null;
      if (id === null) await api.emptyTrash(world.id);
      else await api.deleteForever(world.id, id);
      removeFromTrash(id);
      refreshTrash();
      setTrashConfirmation(null);
    } catch (err) {
      setTrashConfirmError(errorText(codeOf(err)));
    } finally {
      setTrashBusy(false);
    }
  };

  /** The kept state of an Entry's Network, made on first use. */
  const memoryOf = (id: string): NetworkMemory => {
    const known = networkMemory.current.get(id);
    if (known) return known;
    const fresh = newNetworkMemory(id);
    networkMemory.current.set(id, fresh);
    return fresh;
  };

  const openView = useCallback((next: View) => {
    setView(next);
    setSwitcherOpen(null);
    setWriting(false);
  }, []);
  const openNetwork = useCallback((id: string) => openView({ kind: 'network', id }), [openView]);
  const openMap = useCallback((id: string) => openView({ kind: 'atlas', id }), [openView]);
  /** The Timeline, optionally highlighting an Entry ("Show on timeline"). */
  const openTimeline = useCallback((highlight: string | null) => openView({ kind: 'timeline', highlight }), [openView]);
  const mapSeen = useCallback((id: string) => { lastMap.current = id; }, []);

  const showOnMap = async (entryId: string) => {
    const origin = history.current.current;
    const request = ++mapNavigation.current;
    const current = () => history.current.current === origin && mapNavigation.current === request;
    try {
      const [markers, tree] = await Promise.all([api.entryMarkers(world.id, entryId), api.placeTree(world.id)]);
      if (!current()) return;
      const target = markerToShow(markers, tree);
      if (target) {
        setLiveToast(null);
        if (origin?.kind === 'atlas' && origin.id === target.mapPlaceId && origin.highlight === target.markerId) {
          setAtlasHighlightRevision(revision => revision + 1);
        }
        openView({ kind: 'atlas', id: target.mapPlaceId, highlight: target.markerId });
      } else setLiveToast(t('atlas.notOnAnyMap'));
    } catch (err) {
      if (current()) setLiveToast(errorText(codeOf(err)));
    }
  };

  const openAtlas = async () => {
    const origin = history.current.current;
    const request = ++mapNavigation.current;
    const current = () => history.current.current === origin && mapNavigation.current === request;
    try {
      const [maps, tree] = await Promise.all([api.maps(world.id), api.placeTree(world.id)]);
      if (!current()) return;
      const id = maps.find(map => map.placeId === lastMap.current)?.placeId ?? firstMap(maps, tree);
      if (origin?.kind !== 'atlas' || origin.id !== id) openView({ kind: 'atlas', id });
    } catch (err) {
      if (current()) setLiveToast(errorText(codeOf(err)));
    }
  };

  const setFavorite = async (id: string, favorite: boolean) => applyOutsideEdit(await api.setFavorite(world.id, id, favorite));

  const connectionsChanged = () => {
    setConnectionsRevision((n) => n + 1);
    setEditRevision((revision) => revision + 1);
    // Both endpoints count as edited. Keep a more recent local edit if one arrived meanwhile.
    void api.entries(world.id).then((list) => {
      const byId = new Map(list.map((entry) => [entry.id, entry]));
      setEntries((current) => current?.map((entry) => {
        const updated = byId.get(entry.id);
        return updated && updated.updatedAt > entry.updatedAt ? updated : entry;
      }) ?? current);
    }).catch(() => undefined);
  };

  /** A change without its own Undo (new Marker, Map image) keeps the Undo of an earlier change. */
  const atlasChanged = (notice: UndoNotice | null) => {
    if (notice) {
      setUndoError(null);
      setUndoNotice(notice);
    }
    connectionsChanged();
  };

  const editWithLock = async <T,>(entryId: string, change: () => Promise<T>): Promise<T> => {
    const hadLock = holdsLock(entryId);
    try {
      return await change();
    } finally {
      const current = history.current.current;
      if (remote && !hadLock && !(current?.kind === 'entry' && current.id === entryId)) {
        await api.releaseEntry(world.id, entryId).catch(() => undefined);
      }
    }
  };

  const saveCanonStatus = async (id: string, next: CanonStatus, expected: CanonStatus) => {
    await whenSaved(world.id, id);
    applyOutsideEdit(await editWithLock(id, () => api.setCanonStatus(world.id, id, next, expected)));
    setConnectionsRevision((n) => n + 1);
    timelineMemory.current.view = null;
  };

  /** Closing the window and other changes wait for this. */
  const runCanonStatusWrite = async (id: string, next: CanonStatus, expected: CanonStatus) => {
    const pending = saveCanonStatus(id, next, expected);
    canonWork.current = pending.catch(() => undefined);
    try { await pending; }
    finally { canonWork.current = null; }
  };

  const changeCanonStatus = async (entry: EntryDetail, next: CanonStatus) => {
    if (canonWork.current || undoBusy) return;
    setCanonBusy(true);
    try {
      await runCanonStatusWrite(entry.id, next, entry.canonStatus);
      setUndoError(null);
      setUndoNotice({ kind: 'canon-status', entryId: entry.id, previous: entry.canonStatus, current: next });
    } finally {
      setCanonBusy(false);
    }
  };

  const runMapWrite = async (write: () => Promise<void>) => {
    if (mapWork.current) return;
    setMapBusy(true);
    const pending = write();
    mapWork.current = pending;
    try { await pending; }
    finally { mapWork.current = null; setMapBusy(false); }
  };

  const saveMapImage = (placeId: string, file: File, expected: string | null) => runMapWrite(async () => {
    const image = await api.uploadImage(world.id, file);
    await editWithLock(placeId, () => api.setMap(world.id, placeId, image.id, expected));
    atlasChanged(null);
  });

  const removeMap = (map: MapDetail) => runMapWrite(async () => {
    const { placeId, placeName, image, totalMarkerCount } = map;
    const removed = await editWithLock(placeId, () => api.removeMap(world.id, placeId, {
      imageId: image.id, markerCount: totalMarkerCount,
    }));
    atlasChanged({ kind: 'map', map: removed, message: t('atlas.mapRemoved', { name: placeName }) });
  });

  const connectionRemoved = (relation: RelationInfo, name: string) => {
    connectionsChanged();
    setUndoError(null);
    setUndoNotice({ kind: 'relation', relation, name });
  };

  const applyFamilyRename = ({ changed }: FamilyRenameResult) => {
    const edits = new Map(changed.map((edit) => [edit.id, edit]));
    setEntries((list) => list?.map((e) => {
      const edit = edits.get(e.id);
      return edit ? { ...e, name: edit.name, updatedAt: edit.updatedAt } : e;
    }) ?? null);
    setOutsideEdit((current) => edits.get(selectedRef.current ?? '') ?? current);
    setConnectionsRevision((n) => n + 1);
    setEditRevision((n) => n + 1);
  };

  const restoreText = async (entryId: string, revisionId: number) => {
    // Back or a world switch during the request must not open the editor on stale text.
    setRestoringId(entryId);
    const pending = editWithLock(entryId, () => api.restoreRevision(world.id, entryId, revisionId));
    restoreWork.current = pending.then(() => undefined, () => undefined);
    try {
      const restored = await pending;
      upsert(restored.entry);
      setConnectionsRevision(n => n + 1);
      return restored;
    } finally {
      restoreWork.current = null;
      setRestoringId(undefined);
    }
  };

  const restoreWithUndo = async (entryId: string, revisionId: number) => {
    if (restoreWork.current || undoBusy) return;
    setUndoBusy(true);
    setUndoError(null);
    try {
      // Words still on their way would arrive after the restored text and replace it.
      if (!await saveEntryText(world.id, entryId)) {
        setLiveToast(t('editor.saveFailed'));
        return;
      }
      const { entry, previousRevisionId } = await restoreText(entryId, revisionId);
      if (entries?.find(e => e.id === entryId)?.updatedAt === entry.updatedAt) {
        setLiveToast(t('changes.identical'));
        return;
      }
      setUndoNotice({ kind: 'revision', entryId, previous: previousRevisionId, updatedAt: entry.updatedAt, message: t('changes.restored') });
    } finally {
      setUndoBusy(false);
    }
  };

  const refreshLinkSuggestions = (entryId: string) => {
    setConnectionsRevision((n) => n + 1);
    if (selectedRef.current === entryId) setLiveRevision((n) => n + 1);
  };

  const changeLinkSuggestion = async (entryId: string, change: () => Promise<UndoNotice | null>) => {
    if (linkSuggestionBusy || undoBusy || offline || readOnly) return;
    setLinkSuggestionBusy(true);
    try {
      const notice = await change();
      setUndoError(null);
      setUndoNotice(notice);
    } catch (error) {
      setLiveToast(errorText(codeOf(error)));
    } finally {
      refreshLinkSuggestions(entryId);
      setLinkSuggestionBusy(false);
    }
  };

  const linkSuggestionActions: LinkSuggestionActions = {
    busy: linkSuggestionBusy || undoBusy,
    onLink: ({ entry, text }) => void changeLinkSuggestion(entry.id, async () => {
      if (!selected || !await saveEntryText(world.id, entry.id)) {
        setLiveToast(t('editor.saveFailed'));
        return null;
      }
      const linked = await api.linkWord(world.id, entry.id, selected.id, text);
      upsert(linked.entry);
      return { kind: 'link', entryId: entry.id, undo: linked.undo, message: t('linkSuggestions.linked', { text, name: entry.name }) };
    }),
    onIgnore: ({ entry, names, text }) => void changeLinkSuggestion(entry.id, async () => {
      await api.ignoreLinkSuggestions(world.id, entry.id, names, true);
      return { kind: 'ignore', entryId: entry.id, names, message: t('linkSuggestions.ignored', { text, name: entry.name }) };
    }),
    onReset: () => selected && void changeLinkSuggestion(selected.id, async () => {
      await api.resetIgnoredLinkSuggestions(world.id, selected.id);
      return null;
    }),
  };

  const undo = async () => {
    if (!undoNotice || undoBusy || linkSuggestionBusy || trashBusy || canonWork.current || mapWork.current || (undoNotice.kind === 'image' && imageWork.current)) return;
    setUndoBusy(true);
    setUndoError(null);
    try {
      if (undoNotice.kind === 'revision') {
        await restoreText(undoNotice.entryId, undoNotice.previous);
      } else if (undoNotice.kind === 'ignore') {
        await api.ignoreLinkSuggestions(world.id, undoNotice.entryId, undoNotice.names, false);
        refreshLinkSuggestions(undoNotice.entryId);
      } else if (undoNotice.kind === 'link') {
        if (!await saveEntryText(world.id, undoNotice.entryId)) return setUndoError(t('editor.saveFailed'));
        upsert(await api.unlinkWord(world.id, undoNotice.entryId, undoNotice.undo));
        refreshLinkSuggestions(undoNotice.entryId);
      } else if (undoNotice.kind === 'marker') {
        const { placeId, marker, removed } = undoNotice;
        if (removed) await api.restoreMarker(world.id, placeId, marker);
        else await api.moveMarker(world.id, placeId, marker.id, { x: marker.x, y: marker.y });
        connectionsChanged();
      } else if (undoNotice.kind === 'map') {
        await runMapWrite(async () => {
          await editWithLock(undoNotice.map.placeId, () => api.restoreMap(world.id, undoNotice.map));
          connectionsChanged();
        });
      } else if (undoNotice.kind === 'family') {
        applyFamilyRename(await api.renameFamily(world.id, undoNotice.id, undoNotice.input, true));
      } else if (undoNotice.kind === 'entry') {
        const restored = await restoreFromTrash(undoNotice.entry.id);
        openEntry(restored.id, restored.typeId);
      } else if (undoNotice.kind === 'canon-status') {
        await runCanonStatusWrite(undoNotice.entryId, undoNotice.previous, undoNotice.current);
      } else if (undoNotice.kind === 'image') {
        applyOutsideEdit(await api.setEntryImage(world.id, undoNotice.entryId, undoNotice.imageId, null));
      } else {
        await api.restoreRelation(world.id, undoNotice.relation);
        connectionsChanged();
      }
      setUndoNotice((current) => current === undoNotice ? null : current);
    } catch (err) {
      setUndoError(errorText(codeOf(err)));
    } finally {
      setUndoBusy(false);
    }
  };

  const viewEntry = view && isAboutEntry(view) ? entries?.find((e) => e.id === view.id) : undefined;

  const changesEntry = view?.kind === 'changes' ? entryOrTrashed(view.id) : undefined;

  // The page shown right now, as the history sees it. Every change the author makes is a step;
  // Back/Forward move the history first, so the page they show is no new step.
  const place: Place = view && (view.kind === 'changes' ? changesEntry : viewEntry || !isAboutEntry(view)) ? view
    : selected ? { kind: 'entry', id: selected.id } : { kind: 'dashboard' };
  const placeKey = JSON.stringify(place);
  const selectedPlaceId = place.kind === 'entry' && selected && typeById.get(selected.typeId)?.baseType === 'place'
    ? selected.id : null;
  const [placeMap, setPlaceMap] = useState<{ worldId: string; id: string; hasMap: boolean }>();
  useEffect(() => {
    if (!selectedPlaceId) return;
    let active = true;
    void api.maps(world.id, selectedPlaceId).then(maps => {
      if (active) setPlaceMap({ worldId: world.id, id: selectedPlaceId, hasMap: maps.some(map => map.placeId === selectedPlaceId) });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [world.id, selectedPlaceId, connectionsRevision]);
  const dashboardOpen = place.kind === 'dashboard';
  useLayoutEffect(() => {
    if (!dashboardOpen) return;
    if (contentRef.current) contentRef.current.scrollTop = 0;
    setWriting(false);
  }, [dashboardOpen, contentRef]);

  /** Skip pages whose Entry is no longer available in that view. */
  const gone = useCallback(
    (p: Place) => {
      if (p.kind === 'changes') return !entryOrTrashed(p.id);
      if (p.kind === 'trashed-entry') return !!trash && !trash.some(e => e.id === p.id);
      return 'id' in p && !!p.id && !!entries && !entries.some(e => e.id === p.id);
    },
    [entries, trash, entryOrTrashed],
  );

  useLayoutEffect(() => {
    history.current.visit(JSON.parse(placeKey) as Place);
    setCanBack(history.current.canGoBack(gone));
    setCanForward(history.current.canGoForward(gone));
  }, [placeKey, gone]);

  const show = useCallback(
    (p: Place) => {
      setMenuOpen(false);
      setSwitcherOpen(null);
      setTrashActionError(null);
      searchBelowSettings.current = null;
      if (p.kind === 'entry') return openEntry(p.id);
      if (p.kind === 'dashboard') setSelectedId(null);
      setView(p.kind === 'dashboard' ? null : p);
      setWriting(false);
    },
    [openEntry],
  );

  const nav = useMemo(
    () => ({
      back: () => {
        const p = history.current.back(gone);
        if (p) show(p);
      },
      forward: () => {
        const p = history.current.forward(gone);
        if (p) show(p);
      },
    }),
    [gone, show],
  );
  const navRef = useRef(nav);
  navRef.current = nav;

  // Mouse side buttons: back (button 3) and forward (button 4), like in a browser.
  useEffect(() => {
    const side = (e: MouseEvent) => e.button === 3 || e.button === 4;
    const onDown = (e: MouseEvent) => {
      if (side(e)) e.preventDefault();
    };
    const onUp = (e: MouseEvent) => {
      if (!side(e)) return;
      e.preventDefault();
      // Not underneath an open dialog.
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.button === 3) navRef.current.back();
      else navRef.current.forward();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  // Right-click on an Entry anywhere (sidebar, Favorites, search hits, Quick Switcher, a Mention
  // in the text, recent edits) and on empty space. Text and Web Links have their own menus.
  const onContextMenu = (e: React.MouseEvent) => {
    if (trashConfirmation) return;
    const row = (e.target as Element).closest('[data-entry-id]');
    const id = row?.getAttribute('data-entry-id');
    if (id) return requestContextMenu(e, () => entryMenu(id));
    if (!isTextTarget(e.target))
      requestContextMenu(e, () => [
        { label: t('contextMenu.back'), disabled: !canBack, onSelect: nav.back },
        { label: t('contextMenu.forward'), disabled: !canForward, onSelect: nav.forward },
      ]);
  };

  const entryMenu = (id: string, actions: MenuEntry[] = []): MenuEntry[] => {
    // A Mention may point to an Entry in the Trash or one that is gone: nothing to do with it then.
    const entry = entries?.find((x) => x.id === id);
    const baseType = entry && typeById.get(entry.typeId)?.baseType;
    return [
      { label: t('contextMenu.open'), icon: 'enter', disabled: !entry, onSelect: () => openEntry(id) },
      ...actions,
      { label: t('contextMenu.showInNetwork'), icon: 'network', disabled: !entry, onSelect: () => openNetwork(id) },
      ...(baseType === 'character'
        ? [{ label: t('contextMenu.showFamilyTree'), icon: 'family-tree' as const, onSelect: () => openView({ kind: 'family-tree', id }) }]
        : []),
      ...(isStructureType(baseType) ? [{ label: t('contextMenu.showStructure'), icon: 'structure' as const, onSelect: () => openView({ kind: 'structure', id }) }] : []),
      { label: t('contextMenu.showOnTimeline'), icon: 'timeline', disabled: !entry, onSelect: () => openTimeline(id) },
      { label: t('atlas.showOnMap'), icon: 'place', disabled: !entry, onSelect: () => void showOnMap(id) },
      ...(!readOnly && entry ? [{
        label: t(entry.entryImageId ? 'images.replaceImage' : 'images.add'),
        icon: 'image' as const,
        disabled: !!imageOperation || undoBusy || offline,
        onSelect: () => chooseImage(entry),
      }] : []),
      ...(!world.moved ? [entry?.favorite
        ? { label: t('contextMenu.favoriteRemove'), icon: 'star-filled', disabled: offline, onSelect: () => void setFavorite(id, false) }
        : { label: t('contextMenu.favoriteAdd'), icon: 'star', disabled: !entry || offline, onSelect: () => void setFavorite(id, true) },
      ] as MenuEntry[] : []),
      ...(!readOnly ? ['separator',
      { label: t('contextMenu.trash'), icon: 'trash', disabled: !entry || offline, onSelect: () => void moveToTrash(id) }] as MenuEntry[] : []),
    ];
  };

  const panelOpen = layout.panelOpen && !writing;
  const entryShown = place.kind === 'entry';
  const changesBlocked = !changesEntry || !('updatedAt' in changesEntry) || !!otherHolder(changesEntry.id, connection)
    || readOnly || offline || closedSaveFailed;
  // A text Undo must never replace a new edit after the author returned to the editor.
  const staleRestore = undoNotice?.kind === 'revision' && (!changesEntry || !('updatedAt' in changesEntry)
    || changesEntry.id !== undoNotice.entryId || changesEntry.updatedAt !== undoNotice.updatedAt);
  const visibleUndo = reader || staleRestore || (undoNotice?.kind === 'canon-status' && !world.canonStatusEnabled) ? null : undoNotice;
  const conflictToast = typeof liveToast === 'object' && liveToast && entryOrTrashed(liveToast.entryId) ? liveToast : null;
  const inspectedTrashEntry = place.kind === 'trashed-entry' ? trash?.find((entry) => entry.id === place.id) : undefined;
  const trashActions = {
    readOnly,
    busy: trashBusy || undoBusy,
    onRestore: (id: string) => void restoreTrashEntry(id),
    onDelete: (entry: TrashedEntry, trigger: HTMLButtonElement) => askToDelete({ entry }, trigger),
  };

  /** "Create entry" in the editor: the dialog asks for the type; the author stays on the current Entry. */
  const createFromEditor = (name: string) =>
    new Promise<EntrySummary | null>((resolve) => {
      fromEditor.current = resolve;
      setNewEntryName(name);
      setNewEntryOpen(true);
    });

  const closeNewEntry = (created: EntryDetail | null) => {
    setNewEntryOpen(false);
    setNewEntryName(null);
    const resolve = fromEditor.current;
    fromEditor.current = null;
    if (created) upsert(created);
    if (resolve) resolve(created);
    else if (created) openEntry(created.id, created.typeId);
  };

  const retrySave = async () => {
    setRetryingSave(true);
    try {
      await saveAllEditors();
    } finally {
      setRetryingSave(false);
    }
  };

  const switchWorld = async () => {
    setSwitchingWorld(true);
    try {
      await finishWrites();
      if (remote && await saveAllEditors()) await releaseOwnLocks();
      await onSwitchWorld();
    } finally {
      setSwitchingWorld(false);
    }
  };

  const shell = (
    <div className={`shell world-shell${writing ? ' is-writing' : ''}`} onContextMenu={onContextMenu} inert={switchingWorld || !!trashConfirmation}>
      <input
        ref={imageInput}
        type="file"
        accept={IMAGE_MEDIA_TYPES.join(',')}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          const target = imageTarget.current;
          event.currentTarget.value = '';
          imageTarget.current = null;
          if (!file || !target) return;
          if (!entryShown || selectedId !== target.id) openEntry(target.id);
          setWriting(false);
          if (!layout.panelOpen) changeLayout({ panelOpen: true });
          changeImage(target, file);
        }}
      />
      {writing ? (
        <TitleBar>
          <Button variant="ghost" size="sm" icon="x" onClick={() => setWriting(false)}>
            {t('shell.exitWritingMode')}
          </Button>
        </TitleBar>
      ) : (
        <TitleBar
          worldControls={{
            navigation: <>
              <WorldMenu
                world={world}
                open={menuOpen}
                onToggle={() => setMenuOpen(!menuOpen)}
                onClose={() => setMenuOpen(false)}
                onSettings={() => {
                  searchBelowSettings.current = view?.kind === 'search' ? view : null;
                  setView({ kind: 'settings' });
                }}
                trashCount={trash?.length}
                onTrash={() => show({ kind: 'trash' })}
                onSwitchWorld={() => void switchWorld()}
                onDownload={remote && !reader && window.wb ? () => void downloads.start(world.id, world.name) : undefined}
                downloadBusy={downloads.busy(world.id)}
                onMembers={remote?.canManageMembers && !reader ? () => setMembersOpen(true) : undefined}
              />
              <Button variant="ghost" size="sm" iconOnly icon="panel-left"
                className={layout.sidebarOpen ? 'is-on' : undefined}
                aria-pressed={layout.sidebarOpen}
                onClick={() => changeLayout({ sidebarOpen: !layout.sidebarOpen })}>
                {t('shell.toggleSidebar')}
              </Button>
              <nav className="title-history" aria-label={t('titleBar.history')}>
                <Button variant="ghost" size="sm" iconOnly icon="up" className="title-back"
                  disabled={!canBack} onClick={nav.back}>{t('contextMenu.back')}</Button>
                <Button variant="ghost" size="sm" iconOnly icon="up" className="title-forward"
                  disabled={!canForward} onClick={nav.forward}>{t('contextMenu.forward')}</Button>
              </nav>
            </>,
            onSearch: entries ? () => setSwitcherOpen('search') : undefined,
          }}
        >
          {entryShown && (
            <Button variant="ghost" size="sm" icon="feather" className="title-writing"
              title={t('shell.writingMode')} aria-label={t('shell.writingMode')} onClick={() => setWriting(true)}>
              {t('shell.writingMode')}
            </Button>
          )}
          {!readOnly && <Button variant="secondary" size="sm" icon="plus" disabled={offline} onClick={() => setNewEntryOpen(true)}>
            {t('shell.newEntry')}
          </Button>}
          {entryShown && (
            <Button variant="ghost" size="sm" iconOnly icon="panel-right"
              className={layout.panelOpen ? 'is-on' : undefined}
              aria-pressed={layout.panelOpen}
              onClick={() => changeLayout({ panelOpen: !layout.panelOpen })}>
              {t('shell.togglePanel')}
            </Button>
          )}
        </TitleBar>
      )}

      {layout.sidebarOpen && !writing && entries && (
        <Sidebar
          world={world}
          authorName={authorName}
          types={typeById}
          entries={entries}
          // Only marked while its page is shown, not under the settings or the search page.
          selectedId={entryShown ? selectedId : null}
          expanded={expanded}
          placeTree={sidebarPlaces}
          canonStatuses={layout.sidebarCanonStatuses}
          onCanonStatuses={(sidebarCanonStatuses) => changeLayout({ sidebarCanonStatuses })}
          expandedPlaceTree={layout.expandedPlaceTree}
          onTogglePlaceBranch={togglePlaceBranch}
          onToggleSection={(id) =>
            setExpanded((s) => {
              const next = new Set(s);
              if (!next.delete(id)) next.add(id);
              return next;
            })
          }
          onOpenEntry={(id) => openEntry(id)}
          dashboardOpen={dashboardOpen}
          onDashboard={() => show({ kind: 'dashboard' })}
          atlasOpen={place.kind === 'atlas'}
          onAtlas={() => void openAtlas()}
          timelineOpen={place.kind === 'timeline'}
          onTimeline={() => openTimeline(null)}
          reader={reader}
          sync={live ? syncStatus(connection, !!notice?.drafts.length) : undefined}
        />
      )}

      <main className="shell-main">
        {notice ? <AccessNotice key={notice.drafts.length} change={notice} dismiss={() => setNotice(undefined)} /> :
          reader && <div className="server-moved text-ui" role="status">
            <p className="reading-hint">{t('access.read')} <span className="text-label">{t('access.detail')}</span></p>
          </div>}
        {world.moved && <div className="server-moved text-ui" role="status">
          <div>
            <p>{t(world.moved.pending ? 'server.pendingNotice' : 'server.movedNotice', { world: world.name, server: world.moved.address })}</p>
            <p className="text-caption">{t('server.readOnly')}</p>
          </div>
          {!world.moved.pending && <Button size="sm" onClick={() => void openMoved()}>{t('server.openServerWorld')}</Button>}
        </div>}
        {serverError && <p className="start-error text-ui" role="alert">{serverError}</p>}
        {closedSaveFailed && !offline && (
          <div className="editor-save-notice text-ui" role="alert">
            <span>{t('editor.saveFailed')}</span>
            <Button variant="ghost" size="sm" disabled={retryingSave} onClick={() => void retrySave()}>
              {t('editor.retry')}
            </Button>
          </div>
        )}
        <div className="shell-content wb-scroll" ref={contentRef}>
          {inspectedTrashEntry ? (
            <TrashedEntryPage
              key={inspectedTrashEntry.id}
              worldId={world.id}
              clipboardSourceId={world.clipboardSourceId ?? world.id}
              entry={inspectedTrashEntry}
              entries={entries ?? []}
              types={typeById}
              error={trashActionError}
              onOpenEntry={openEntry}
              {...trashActions}
            />
          ) : place.kind === 'trash' || place.kind === 'trashed-entry' ? (
            <TrashPage
              entries={trash}
              types={typeById}
              loadError={trashLoadError}
              actionError={trashActionError}
              onRetry={refreshTrash}
              onOpen={(id) => show({ kind: 'trashed-entry', id })}
              onEmpty={(trigger) => askToDelete({ count: trash?.length ?? 0 }, trigger)}
              {...trashActions}
            />
          ) : place.kind === 'settings' && entries ? (
            <SettingsPage reader={reader} connectionsRevision={connectionsRevision}
              world={world}
              catalog={catalog}
              entries={entries}
              appearance={appearance}
              onAppearance={changeAppearance}
              onWorld={(updated) => {
                if (updated.present.value !== world.present.value || updated.canonStatusEnabled !== world.canonStatusEnabled) {
                  timelineMemory.current.view = null;
                  setEditRevision((revision) => revision + 1);
                }
                onWorld(updated);
              }}
              onTypes={setCatalog}
              onClose={() => setView(searchBelowSettings.current)}
            />
          ) : place.kind === 'search' ? (
            <SearchPage worldId={world.id} query={place.query} revision={editRevision} types={typeById}
              onQuery={(query) => setView({ kind: 'search', query })} onOpen={(id) => openEntry(id)} />
          ) : place.kind === 'changes' && changesEntry ? (
            <ChangesPage reader={reader} key={placeKey} world={world} entry={changesEntry} types={typeById}
              initialRevisionId={place.revisionId} revision={editRevision + connectionsRevision}
              disabled={changesBlocked || undoBusy}
              onOpen={id => id === changesEntry.id && 'trashedAt' in changesEntry ? show({ kind: 'trashed-entry', id }) : openEntry(id)}
              onRestore={id => restoreWithUndo(changesEntry.id, id)} />
          ) : place.kind === 'network' ? (
            <NetworkPage
              key={place.id}
              worldId={world.id}
              rootId={place.id}
              types={typeById}
              memory={memoryOf(place.id)}
              revision={connectionsRevision}
              onOpenEntry={(id) => openEntry(id)}
            />
          ) : place.kind === 'atlas' && entries ? (
            <AtlasPage reader={reader} key={JSON.stringify([reader, place.id, place.highlight, atlasHighlightRevision])} world={world}
              placeId={place.id} highlight={place.highlight} tree={placeTree}
              entries={entries} types={typeById} revision={connectionsRevision} offline={offline || readOnly}
              mapDisabled={mapBusy || undoBusy} onOpen={openEntry} onMap={openMap} onMapSeen={mapSeen}
              onChange={atlasChanged} onSaveImage={saveMapImage} onRemoveMap={removeMap} />
          ) : place.kind === 'family-tree' && viewEntry ? (
            <FamilyTreePage
              key={viewEntry.id}
              world={world}
              root={viewEntry}
              revision={connectionsRevision}
              memory={diagramMemory.current}
              onOpenEntry={openEntry}
              onChooseCenter={() => setSwitcherOpen('family-tree')}
            />
          ) : place.kind === 'structure' && viewEntry ? (
            <StructurePage
              key={viewEntry.id}
              world={world}
              root={viewEntry}
              types={typeById}
              revision={connectionsRevision}
              memory={diagramMemory.current}
              onOpenEntry={openEntry}
              onChooseCenter={() => setSwitcherOpen('structure')}
              prepareNetwork={(id) => prepareStructureNetwork(world.id, id, networkMemory.current.get(id))}
              onOpenNetwork={openNetwork}
            />
          ) : place.kind === 'timeline' ? (
            <TimelinePage
              world={world}
              types={typeById}
              highlight={place.highlight}
              memory={timelineMemory.current}
              reloadKey={`${connectionsRevision}|${entries?.length ?? 0}`}
              onOpenEntry={(id) => openEntry(id)}
              onHighlight={openTimeline}
            />
          ) : place.kind === 'entry' && selected && restoringId !== selected.id ? (
            <EntryPage
              key={selected.id + readOnly}
              reader={reader}
              worldId={world.id}
              clipboardSourceId={world.clipboardSourceId ?? world.id}
              readOnly={readOnly}
              worldTime={world}
              entryId={selected.id}
              linkSuggestionActions={linkSuggestionActions}
              linkSuggestionStyle={!reader && appearance.linkSuggestions && !writing ? appearance.linkSuggestionStyle : null}
              entryMenu={entryMenu}
              type={typeById.get(selected.typeId)}
              catalog={catalog}
              entries={entries ?? []}
              types={typeById}
              panelOpen={panelOpen}
              imageActions={{
                uploading: imageOperation?.id === selected.id && imageOperation.uploading,
                disabled: readOnly || !!imageOperation || undoBusy,
                error: imageError?.id === selected.id ? imageError.text : undefined,
                choose: () => chooseImage(selected),
                upload: (file) => changeImage(selected, file),
                remove: () => changeImage(selected),
              }}
              connectionsRevision={connectionsRevision}
              onConnectionsChanged={connectionsChanged}
              onConnectionRemoved={connectionRemoved}
              onOpenEntry={(id) => openEntry(id)}
              onNetwork={() => openNetwork(selected.id)}
              mapAction={placeMap?.worldId === world.id && placeMap.id === selectedPlaceId
                ? { hasMap: placeMap.hasMap, open: () => openMap(selected.id) } : undefined}
              onShowOnMap={() => void showOnMap(selected.id)}
              onFamilyTree={() => openView({ kind: 'family-tree', id: selected.id })}
              onStructure={() => openView({ kind: 'structure', id: selected.id })}
              onTimeline={() => openTimeline(selected.id)}
              onChanges={revisionId => {
                if (revisionId) setRevisionNotice(null);
                openView({ kind: 'changes', id: selected.id, revisionId });
              }}
              onCreateEntry={createFromEditor}
              onChanged={upsert}
              onFamilyRename={setFamilyProposal}
              outsideEdit={outsideEdit?.id === selected.id ? outsideEdit : undefined}
              canonBusy={canonBusy || undoBusy}
              onCanonStatus={changeCanonStatus}
              onTypes={setCatalog}
              onTrash={(e) => void moveToTrash(e.id)}
              onMissing={() => setSelectedId(null)}
              liveRevision={liveRevision}
              revisionNotice={revisionNotice?.entryId === selected.id ? revisionNotice : null}
              onDismissRevision={() => setRevisionNotice(null)}
            />
          ) : (
            entries && dashboardOpen && <DashboardPage world={world} types={typeById} entries={entries} onOpen={openEntry} settings={dashboard} editRevision={editRevision} />
          )}
        </div>
      </main>

      {familyProposal && (
        <FamilyRenameDialog worldId={world.id} proposal={familyProposal} onClose={closeFamilyDialog}
          onSaved={(input, result) => {
            applyFamilyRename(result);
            const renamed = new Set(result.changed.map((edit) => edit.id));
            setUndoError(null);
            setUndoNotice({
              kind: 'family', id: familyProposal.id, message: familyRenameNotice(result),
              input: { ...input, relatives: input.relatives.filter((r) => renamed.has(r.id)) },
            });
            // Clicking away from the title may already have opened another Entry.
            if (remote && selectedRef.current !== familyProposal.id) {
              void api.releaseEntry(world.id, familyProposal.id).catch(() => undefined);
            }
            closeFamilyDialog();
          }}
        />
      )}

      {(visibleUndo || liveToast) && (
        <div className="toast-stack">
          {liveToast && (
            <div className="toast text-ui" role="status">
              <ToastMessage>{typeof liveToast === 'string' ? liveToast : liveToast.message}</ToastMessage>
              {conflictToast && <Button variant="ghost" size="sm" onClick={() => {
                openView({ kind: 'changes', id: conflictToast.entryId, revisionId: conflictToast.revisionId });
                setLiveToast(null);
              }}>{t('changes.view')}</Button>}
              <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => setLiveToast(null)}>
                {t('entry.dismiss')}
              </Button>
            </div>
          )}
          {visibleUndo && (
            <div className="toast undo-toast text-ui" role="status">
              <ToastMessage>
                {undoError ?? ('message' in visibleUndo ? visibleUndo.message : visibleUndo.kind === 'entry'
                  ? t('entry.trashed', { name: visibleUndo.entry.name })
                  : visibleUndo.kind === 'canon-status' ? t('canonStatus.changed', { status: t(`canonStatus.${visibleUndo.current}`) })
                  : visibleUndo.kind === 'relation' ? t('connections.removed', { name: visibleUndo.name }) : t('images.removed'))}
              </ToastMessage>
              <Button variant="ghost" size="sm" disabled={linkSuggestionBusy || undoBusy || canonBusy || trashBusy || mapBusy || (visibleUndo.kind === 'revision' && changesBlocked) || (visibleUndo.kind === 'image' && !!imageOperation)} onClick={() => void undo()}>
                {t('entry.undo')}
              </Button>
              <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => setUndoNotice(null)}>
                {t('entry.dismiss')}
              </Button>
            </div>
          )}
        </div>
      )}

      {switcherOpen && entries && (
        <QuickSwitcher
          key={switcherOpen}
          entries={switcherOpen === 'search' ? entries : entries.filter((entry) => {
            const baseType = typeById.get(entry.typeId)?.baseType;
            if (isDiscarded(canonLists, entry.canonStatus)) return false;
            return switcherOpen === 'structure' ? isStructureType(baseType) : baseType === 'character';
          })}
          types={typeById}
          label={switcherOpen === 'search' ? undefined : t('familyTree.centerOn')}
          onOpen={(id) => {
            setSwitcherOpen(null);
            if (switcherOpen === 'family-tree' || switcherOpen === 'structure') openView({ kind: switcherOpen, id });
            else openEntry(id);
          }}
          onSearchTexts={switcherOpen === 'search' ? (query) => openView({ kind: 'search', query }) : undefined}
          onClose={() => setSwitcherOpen(null)}
        />
      )}

      {membersOpen && remote && <MembersDialog world={{ id: world.id, name: world.name, ...remote }}
        onClose={() => setMembersOpen(false)} />}
      {newEntryOpen && !readOnly && !offline && (
        <NewEntryDialog
          worldId={world.id}
          types={types}
          initialName={newEntryName ?? undefined}
          // From the editor the new Entry is usually something else than the current one: no preselected type then.
          initialTypeId={newEntryName === null ? (selected?.typeId ?? types[0]?.id ?? 'character') : (types[0]?.id ?? 'character')}
          onClose={() => closeNewEntry(null)}
          onCreated={closeNewEntry}
        />
      )}

      {trashConfirmation && createPortal(
        <TrashDialog
          confirmation={trashConfirmation}
          busy={trashBusy}
          error={trashConfirmError}
          onClose={closeTrashConfirmation}
          onConfirm={() => void permanentlyDelete()}
        />,
        document.body,
      )}
    </div>
  );
  return <CanonStatusContext.Provider value={canonLists}>{shell}</CanonStatusContext.Provider>;
}

function ToastMessage({ children }: { children: string }) {
  const ref = useScrollingClass<HTMLSpanElement>();
  return <span ref={ref} className="wb-scroll wb-number">{children}</span>;
}
