// Left sidebar of an open World: the Author's Favorites and
// all Entries grouped by Entry Type (design "Entry page", Design System "Sidebar").

import { useMemo } from 'react';
import type { EntrySummary, EntryTypeInfo, PlaceTreeEntry, WorldInfo } from '../../../shared/api';
import type { SyncStatus } from '../api/connection';
import { t, typeLabel } from '../i18n/i18n';
import { Icon, TypeIcon, useScrollingClass } from '../ui/components';

interface Props {
  world: WorldInfo;
  authorName: string;
  types: EntryTypeInfo[];
  entries: EntrySummary[];
  selectedId: string | null;
  expanded: ReadonlySet<string>;
  placeTree: PlaceTreeEntry[];
  expandedPlaceTree: string[];
  onTogglePlaceBranch: (id: string) => void;
  onToggleSection: (typeId: string) => void;
  onOpenEntry: (id: string) => void;
  dashboardOpen: boolean;
  onDashboard: () => void;
  /** The Timeline page is shown. */
  atlasOpen: boolean;
  onAtlas: () => void;
  timelineOpen: boolean;
  onTimeline: () => void;
  /** Server World (M6.5): "Saved", "Saving…" or "No connection". */
  sync?: SyncStatus;
}

export function Sidebar(p: Props) {
  const sectionsRef = useScrollingClass<HTMLDivElement>();
  const typeById = useMemo(() => new Map(p.types.map((ty) => [ty.id, ty])), [p.types]);
  const collator = useMemo(() => new Intl.Collator(t('app.locale'), { sensitivity: 'base', numeric: true }), []);
  const sorted = useMemo(() => [...p.entries].sort((a, b) => collator.compare(a.name, b.name)), [p.entries, collator]);
  const favorites = sorted.filter((e) => e.favorite);
  const expandedPlaces = useMemo(() => new Set(p.expandedPlaceTree), [p.expandedPlaceTree]);
  const placeChildren = useMemo(() => {
    const branches = new Map<string | null, PlaceTreeEntry[]>();
    for (const place of p.placeTree) {
      const siblings = branches.get(place.parentId) ?? [];
      siblings.push(place);
      branches.set(place.parentId, siblings);
    }
    return branches;
  }, [p.placeTree]);

  return (
    <nav className="wb-sidebar text-ui" aria-label={p.world.name}>
      <div className="wb-sidebar-top">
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
              const type = typeById.get(e.typeId);
              return (
                <button
                  type="button"
                  key={e.id}
                  className={`wb-side-row wb-side-fav${e.id === p.selectedId ? ' is-selected' : ''}`}
                  aria-current={e.id === p.selectedId ? 'page' : undefined}
                  data-entry-id={e.id}
                  onClick={() => p.onOpenEntry(e.id)}
                >
                  {type && <TypeIcon type={type.baseType} />}
                  <span className="wb-side-label">{e.name}</span>
                </button>
              );
            })}
          </div>
        )}

        {p.types.map((type) => {
          const isPlaceTree = type.id === 'place';
          const items = isPlaceTree ? [] : sorted.filter((e) => e.typeId === type.id);
          const count = isPlaceTree ? p.placeTree.length : items.length;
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
                  parentId={null}
                  depth={0}
                  expanded={expandedPlaces}
                  selectedId={p.selectedId}
                  onToggle={p.onTogglePlaceBranch}
                  onOpenEntry={p.onOpenEntry}
                />
              )}
              {open &&
                items.map((e) => (
                  <button
                    type="button"
                    key={e.id}
                    className={`wb-side-row wb-side-entry${e.id === p.selectedId ? ' is-selected' : ''}`}
                    aria-current={e.id === p.selectedId ? 'page' : undefined}
                    data-entry-id={e.id}
                    onClick={() => p.onOpenEntry(e.id)}
                  >
                    <span className="wb-side-label">{e.name}</span>
                  </button>
                ))}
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
}

interface PlaceBranchesProps {
  childrenByParent: ReadonlyMap<string | null, PlaceTreeEntry[]>;
  parentId: string | null;
  depth: number;
  expanded: ReadonlySet<string>;
  selectedId: string | null;
  onToggle: (id: string) => void;
  onOpenEntry: (id: string) => void;
}

function PlaceBranches(props: PlaceBranchesProps) {
  const { childrenByParent, parentId, depth, expanded, selectedId, onToggle, onOpenEntry } = props;
  return (
    <ul className="place-branches">
      {childrenByParent.get(parentId)?.map((place) => {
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
                  data-entry-id={place.id}
                  onClick={() => onOpenEntry(place.id)}
                >
                  <span className="wb-side-label">{place.name}</span>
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
