// Left sidebar of an open World: the World menu, the Author's Favorites and
// all Entries grouped by Entry Type (design "Entry page", Design System "Sidebar").

import { useMemo, useRef } from 'react';
import type { EntrySummary, EntryTypeInfo, PlaceTreeEntry, WorldInfo } from '../../../shared/api';
import { t, typeLabel } from '../i18n/i18n';
import { Icon, Keys, TypeIcon, useDismiss, useScrollingClass } from '../ui/components';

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
  menuOpen: boolean;
  onToggleMenu: (open: boolean) => void;
  onToggleSection: (typeId: string) => void;
  onOpenEntry: (id: string) => void;
  onSettings: () => void;
  onSwitchWorld: () => void;
  /** Opens the Quick Switcher. */
  onSearch: () => void;
  /** The Timeline page is shown. */
  timelineOpen: boolean;
  onTimeline: () => void;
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
        <WorldMenu
          world={p.world}
          open={p.menuOpen}
          onToggle={() => p.onToggleMenu(!p.menuOpen)}
          onClose={() => p.onToggleMenu(false)}
          onSettings={p.onSettings}
          onSwitchWorld={p.onSwitchWorld}
        />
        <button type="button" className="wb-input wb-input-sm side-search text-ui" onClick={p.onSearch}>
          <span className="wb-input-icon">
            <Icon name="search" />
          </span>
          <span className="side-search-label">{t('search.open')}</span>
          <Keys keys={[t('search.keyCtrl'), t('search.keyK')]} />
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

      <div className="wb-sidebar-foot">
        <button type="button" className="wb-side-row" onClick={p.onSettings}>
          <span className="wb-side-icon">
            <Icon name="settings" />
          </span>
          <span className="wb-side-label">{t('shell.settings')}</span>
        </button>
        <span className="shell-author text-caption">{t('start.writingAs', { name: p.authorName })}</span>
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

interface WorldMenuProps {
  world: WorldInfo;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSettings: () => void;
  onSwitchWorld: () => void;
}

function WorldMenu({ world, open, onToggle, onClose, onSettings, onSwitchWorld }: WorldMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, onClose);

  const pick = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="wb-world text-ui-strong" aria-haspopup="menu" aria-expanded={open} onClick={onToggle}>
        <span className="wb-world-name">{world.name}</span>
        <Icon name="chevron-down" />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(onSettings)}>
            <Icon name="settings" />
            {t('worldMenu.settings')}
          </button>
          {window.wb && (
            <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(() => window.wb?.showFolder(world.path))}>
              <Icon name="world" />
              {t('worldMenu.showFolder')}
            </button>
          )}
          <div className="menu-sep" />
          <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(onSwitchWorld)}>
            <Icon name="chevron-right" />
            {t('worldMenu.switchWorld')}
          </button>
        </div>
      )}
    </div>
  );
}
