// Left sidebar of an open World: the Author's Favorites and
// all Entries grouped by Entry Type (design "Entry page", Design System "Sidebar").

import { memo, useId, useMemo, useRef, useState } from 'react';
import { CANON_STATUSES, type CanonStatus, type EntrySummary, type EntryTypeInfo, type PlaceTreeEntry, type WorldInfo } from '../../../shared/api';
import type { SyncStatus } from '../api/connection';
import { t, typeLabel } from '../i18n/i18n';
import { filterToStore, sidebarCanonStatuses } from '../../../shared/canon-lists';
import { CanonBadge, isDiscarded, ListCanonBadge, listCanonDescription, useCanonLists } from '../ui/CanonStatus';
import { Button, Icon, TypeIcon, useDismiss, useScrollingClass } from '../ui/components';

interface Props {
  world: WorldInfo;
  authorName: string;
  /** In sidebar order. */
  types: ReadonlyMap<string, EntryTypeInfo>;
  entries: EntrySummary[];
  canonStatuses: CanonStatus[] | null;
  onCanonStatuses: (statuses: CanonStatus[] | null) => void;
  selectedId: string | null;
  expanded: ReadonlySet<string>;
  placeTree: PlaceTreeEntry[];
  expandedPlaceTree: string[];
  onTogglePlaceBranch: (id: string) => void;
  onToggleSection: (typeId: string) => void;
  onOpenEntry: (id: string) => void;
  dashboardOpen: boolean;
  onDashboard: () => void;
  atlasOpen: boolean;
  onAtlas: () => void;
  /** The Timeline page is shown. */
  timelineOpen: boolean;
  onTimeline: () => void;
  /** Server World (M6.5): "Saved", "Saving…" or "No connection". */
  sync?: SyncStatus;
}

/** Remembered: opening an Entry, typing and saving draw the window several times, but rarely change the sidebar. */
export const Sidebar = memo(function Sidebar(p: Props) {
  const sectionsRef = useScrollingClass<HTMLDivElement>();
  const collator = useMemo(() => new Intl.Collator(t('app.locale'), { sensitivity: 'base', numeric: true }), []);
  const canonLists = useCanonLists();
  const discardedMode = canonLists?.discardedEntriesInLists ?? 'dimmed';
  const shownCanonStatuses = useMemo(() => sidebarCanonStatuses(p.canonStatuses, discardedMode), [p.canonStatuses, discardedMode]);
  const sorted = useMemo(() => p.entries.filter((entry) => !canonLists || shownCanonStatuses.includes(entry.canonStatus))
    .sort((a, b) => collator.compare(a.name, b.name)), [p.entries, collator, canonLists, shownCanonStatuses]);
  const visibleById = useMemo(() => new Map(sorted.map((entry) => [entry.id, entry])), [sorted]);
  const favorites = sorted.filter((e) => e.favorite);
  const expandedPlaces = useMemo(() => new Set(p.expandedPlaceTree), [p.expandedPlaceTree]);
  const placeChildren = useMemo(() => {
    const branches = new Map<string | null, PlaceTreeEntry[]>();
    const parentById = new Map(p.placeTree.map((place) => [place.id, place.parentId]));
    for (const place of p.placeTree) {
      if (!visibleById.has(place.id)) continue;
      let parentId = place.parentId;
      while (parentId && !visibleById.has(parentId)) parentId = parentById.get(parentId) ?? null;
      const siblings = branches.get(parentId) ?? [];
      siblings.push(place);
      branches.set(parentId, siblings);
    }
    return branches;
  }, [p.placeTree, visibleById]);

  return (
    <nav className="wb-sidebar text-ui" aria-label={p.world.name}>
      <div className="wb-sidebar-top">
        <div className="wb-world-pages">
          <button
            type="button"
            className={`wb-side-row${p.dashboardOpen ? ' is-selected' : ''}`}
            aria-current={p.dashboardOpen ? 'page' : undefined}
            onClick={p.onDashboard}
          >
            <span className="wb-side-icon"><Icon name="dashboard" /></span>
            <span className="wb-side-label">{t('dashboard.title')}</span>
          </button>
          <button
            type="button"
            className={`wb-side-row side-timeline${p.timelineOpen ? ' is-selected' : ''}`}
            aria-current={p.timelineOpen ? 'page' : undefined}
            onClick={p.onTimeline}
          >
            <span className="wb-side-icon">
              <Icon name="timeline" />
            </span>
            <span className="wb-side-label">{t('sidebar.timeline')}</span>
          </button>
          <button type="button" className={`wb-side-row${p.atlasOpen ? ' is-selected' : ''}`}
            aria-current={p.atlasOpen ? 'page' : undefined} onClick={p.onAtlas}>
            <span className="wb-side-icon"><Icon name="map" /></span>
            <span className="wb-side-label">{t('atlas.title')}</span>
          </button>
        </div>
        {canonLists && <CanonFilter shown={shownCanonStatuses} explicit={p.canonStatuses !== null}
          onChange={(selection) => p.onCanonStatuses(selection && filterToStore(selection, discardedMode))} />}
      </div>

      <div className="wb-sidebar-sections wb-scroll" ref={sectionsRef}>
        {favorites.length > 0 && (
          <div className="wb-side-section wb-side-favorites" aria-label={t('sidebar.favorites')}>
            <div className="wb-side-row wb-side-fav-head">
              <span className="wb-side-icon">
                <Icon name="star" />
              </span>
              <span className="wb-side-label text-label">{t('sidebar.favorites')}</span>
            </div>
            {favorites.map((e) => {
              const type = p.types.get(e.typeId);
              return (
                <button
                  type="button"
                  key={e.id}
                  className={`wb-side-row wb-side-fav${e.id === p.selectedId ? ' is-selected' : ''}`}
                  data-discarded={isDiscarded(canonLists, e.canonStatus) || undefined}
                  aria-current={e.id === p.selectedId ? 'page' : undefined}
                  aria-label={e.name}
                  aria-description={listCanonDescription(e.canonStatus, canonLists)}
                  data-entry-id={e.id}
                  onClick={() => p.onOpenEntry(e.id)}
                >
                  {type && <TypeIcon type={type.baseType} />}
                  <SidebarEntryName entry={e} />
                </button>
              );
            })}
          </div>
        )}

        {[...p.types.values()].map((type) => {
          const isPlaceTree = type.id === 'place';
          const items = isPlaceTree ? [] : sorted.filter((e) => e.typeId === type.id);
          const count = isPlaceTree ? p.placeTree.filter((entry) => visibleById.has(entry.id)).length : items.length;
          const open = isPlaceTree ? expandedPlaces.has(type.id) : p.expanded.has(type.id);
          return (
            <div className="wb-side-section" key={type.id} data-entry-type={type.id}>
              <button
                type="button"
                className={`wb-side-row wb-side-head${count === 0 ? ' is-empty' : ''}`}
                aria-expanded={open}
                onClick={() => isPlaceTree ? p.onTogglePlaceBranch(type.id) : p.onToggleSection(type.id)}
              >
                <TypeIcon type={type.baseType} />
                <span className="wb-side-label">{typeLabel(type, 'many')}</span>
                <span className="wb-side-count text-caption">{count}</span>
              </button>
              {open && isPlaceTree && count > 0 && (
                <PlaceBranches
                  childrenByParent={placeChildren}
                  entriesById={visibleById}
                  parentId={null}
                  depth={0}
                  expanded={expandedPlaces}
                  selectedId={p.selectedId}
                  onToggle={p.onTogglePlaceBranch}
                  onOpenEntry={p.onOpenEntry}
                />
              )}
              {open &&
                items.map((e) => <EntryRow key={e.id} entry={e} selected={e.id === p.selectedId} onOpen={p.onOpenEntry} />)}
              {open && count === 0 && (
                <div className="wb-side-row wb-side-entry side-empty text-caption">{t('sidebar.noEntries', { type: typeLabel(type, 'few') })}</div>
              )}
            </div>
          );
        })}
      </div>

      <div className={`wb-sidebar-foot${p.sync ? ' has-sync' : ''}`}>
        <span className="shell-author text-caption">{t('start.writingAs', { name: p.authorName })}</span>
        {p.sync && <div role="status" className="sync-status">
          <div className={`sync-line text-caption is-${p.sync}`}>
            <span className="sync-dot" aria-hidden />
            {t(`live.${p.sync}`)}
          </div>
          {p.sync === 'offline' && <p className="sync-hint text-caption">{t('live.offlineHint')}</p>}
        </div>}
      </div>
    </nav>
  );
});

/** One Entry in a section. Remembered, so a changed list draws only the Entries that changed. */
const EntryRow = memo(function EntryRow({ entry, selected, onOpen }: { entry: EntrySummary; selected: boolean; onOpen: (id: string) => void }) {
  const canonLists = useCanonLists();
  return (
    <button
      type="button"
      className={`wb-side-row wb-side-entry${selected ? ' is-selected' : ''}`}
      data-discarded={isDiscarded(canonLists, entry.canonStatus) || undefined}
      aria-current={selected ? 'page' : undefined}
      aria-label={entry.name}
      aria-description={listCanonDescription(entry.canonStatus, canonLists)}
      data-entry-id={entry.id}
      onClick={() => onOpen(entry.id)}
    >
      <SidebarEntryName entry={entry} />
    </button>
  );
});

interface PlaceBranchesProps {
  childrenByParent: ReadonlyMap<string | null, PlaceTreeEntry[]>;
  entriesById: ReadonlyMap<string, EntrySummary>;
  parentId: string | null;
  depth: number;
  expanded: ReadonlySet<string>;
  selectedId: string | null;
  onToggle: (id: string) => void;
  onOpenEntry: (id: string) => void;
}

function PlaceBranches(props: PlaceBranchesProps) {
  const { childrenByParent, entriesById, parentId, depth, expanded, selectedId, onToggle, onOpenEntry } = props;
  const canonLists = useCanonLists();
  return (
    <ul className="place-branches">
      {childrenByParent.get(parentId)?.map((place) => {
        const entry = entriesById.get(place.id);
        const hasChildren = childrenByParent.has(place.id);
        const open = expanded.has(place.id);
        const selected = place.id === selectedId;
        return (
          <li key={place.id} className="place-branch">
            <div style={{ paddingInlineStart: `calc(var(--space-2) + ${depth} * var(--space-3))` }}>
              <div className={`place-branch-row${selected ? ' is-selected' : ''}`}>
                {hasChildren && (
                  <button
                    type="button"
                    className="wb-side-row place-branch-toggle"
                    aria-label={t(open ? 'sidebar.collapsePlace' : 'sidebar.expandPlace', { name: place.name })}
                    aria-expanded={open}
                    onClick={() => onToggle(place.id)}
                  >
                    <Icon name={open ? 'chevron-down' : 'chevron-right'} />
                  </button>
                )}
                <button
                  type="button"
                  className="wb-side-row wb-side-entry place-branch-entry"
                  aria-current={selected ? 'page' : undefined}
                  aria-label={place.name}
                  aria-description={listCanonDescription(entry?.canonStatus, canonLists)}
                  data-entry-id={place.id}
                  data-discarded={isDiscarded(canonLists, entry?.canonStatus) || undefined}
                  onClick={() => onOpenEntry(place.id)}
                >
                  {entry && <SidebarEntryName entry={entry} />}
                </button>
              </div>
            </div>
            {hasChildren && open && <PlaceBranches {...props} parentId={place.id} depth={depth + 1} />}
          </li>
        );
      })}
    </ul>
  );
}

function SidebarEntryName({ entry }: { entry: EntrySummary }) {
  const canonLists = useCanonLists();
  return <span className="wb-side-label canon-side-name">
    <span className="side-entry-name">{entry.name}</span>
    <ListCanonBadge status={entry.canonStatus} lists={canonLists} />
  </span>;
}

function CanonFilter({ shown, explicit, onChange }: {
  shown: readonly CanonStatus[];
  explicit: boolean;
  onChange: (selection: CanonStatus[] | null) => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useDismiss(root, open, (event) => {
    setOpen(false);
    if (event.type === 'keydown') trigger.current?.focus();
  });
  const label = shown.length === CANON_STATUSES.length ? t('canonStatus.all')
    : shown.length === 0 ? t('canonStatus.none')
    : shown.map((status) => t(`canonStatus.${status}`)).join(t('app.listSeparator'));
  return <div className="canon-filter" ref={root}>
    <button type="button" ref={trigger} className="wb-side-row" aria-expanded={open} aria-controls={open ? id : undefined}
      aria-label={t('canonStatus.filter')} aria-description={label} onClick={() => setOpen(!open)}>
      <span className="wb-side-icon"><Icon name="filter" /></span>
      <span>{t('canonStatus.label')}</span>
      <span className="canon-filter-summary text-label" title={label}>
        {shown.length === CANON_STATUSES.length - 1 ? t('canonStatus.selectedCount', { count: shown.length, total: CANON_STATUSES.length }) : label}
      </span>
      <Icon name="chevron-down" />
    </button>
    {open && <div className="menu canon-options canon-filter-options" id={id} role="group" aria-label={t('canonStatus.label')}>
      <span className="canon-options-label text-label" aria-hidden>{t('canonStatus.label')}</span>
      {CANON_STATUSES.map((status) => (
        <label key={status} className="menu-item">
          <input type="checkbox" checked={shown.includes(status)}
            onChange={(event) => onChange(CANON_STATUSES.filter((value) =>
              value === status ? event.currentTarget.checked : shown.includes(value)))} />
          <CanonBadge status={status} />
        </label>
      ))}
      {explicit && <Button variant="ghost" size="sm" onClick={() => {
        onChange(null);
        setOpen(false);
        trigger.current?.focus();
      }}>{t('canonStatus.resetFilter')}</Button>}
    </div>}
  </div>;
}
