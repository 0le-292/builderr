// The window while a World is open: sidebar, top bar, the open Entry (or the
// World's home page, its settings or the search page), Writing Mode and the dialogs.
// Ctrl+K anywhere opens the Quick Switcher (in the editor only without selected text, see WebLink).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EntryDetail, EntrySummary, EntryTypeInfo, LayoutPrefs, WorldInfo, WorldTypes } from '../../../shared/api';
import { api } from '../api/client';
import { formatRelative, formatYear, t, typeLabel } from '../i18n/i18n';
import { Button, TypeIcon, useScrollingClass } from '../ui/components';
import { EntryPage } from './EntryPage';
import { NewEntryDialog } from './NewEntryDialog';
import { QuickSwitcher } from './QuickSwitcher';
import { SearchPage } from './SearchPage';
import { Sidebar } from './Sidebar';
import { SettingsPage } from './SettingsPage';

interface Props {
  world: WorldInfo;
  authorName: string;
  layout: LayoutPrefs;
  onWorld: (w: WorldInfo) => void;
  onSwitchWorld: () => void;
}

const TOAST_MS = 8000;

export function WorldShell({ world, authorName, layout: savedLayout, onWorld, onSwitchWorld }: Props) {
  const [catalog, setCatalog] = useState<WorldTypes>({ types: [], fields: [], lists: [] });
  const [entries, setEntries] = useState<EntrySummary[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [layout, setLayout] = useState(savedLayout);
  const [writing, setWriting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newEntryOpen, setNewEntryOpen] = useState(false);
  /** Set while the "New entry" dialog was opened from the editor's suggestion list. */
  const [newEntryName, setNewEntryName] = useState<string | null>(null);
  const fromEditor = useRef<((created: EntrySummary | null) => void) | null>(null);
  const [trashed, setTrashed] = useState<EntryDetail | null>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  /** The search page is open while this is set. */
  const [searchOpen, setSearchOpen] = useState(false);
  /** The words of the search page, kept when an Entry is opened from it. */
  const [searchQuery, setSearchQuery] = useState('');
  const contentRef = useScrollingClass<HTMLDivElement>();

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

  // Ctrl+K: the editor uses it first for links on selected text and then marks the key as handled.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      // Not on top of another dialog (new entry, "are you sure?"); a second Ctrl+K closes the switcher.
      if (document.querySelector('[aria-modal="true"]:not(.switcher)')) return;
      setMenuOpen(false);
      setSwitcherOpen((open) => !open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The "moved to trash" notice goes away by itself.
  useEffect(() => {
    if (!trashed) return;
    const timer = window.setTimeout(() => setTrashed(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [trashed]);

  const types = catalog.types;
  const typeById = useMemo(() => new Map(types.map((ty) => [ty.id, ty])), [types]);
  const selected = entries?.find((e) => e.id === selectedId) ?? null;

  const changeLayout = (patch: Partial<LayoutPrefs>) => {
    const next = { ...layout, ...patch };
    setLayout(next);
    void api.setLayout(next).catch(() => undefined);
  };

  const openEntry = useCallback(
    (id: string, typeId?: string) => {
      setSelectedId(id);
      setSettingsOpen(false);
      setSearchOpen(false);
      const ty = typeId ?? entries?.find((e) => e.id === id)?.typeId;
      if (ty) setExpanded((s) => (s.has(ty) ? s : new Set(s).add(ty)));
    },
    [entries],
  );

  const upsert = (e: EntryDetail) => {
    const summary: EntrySummary = { id: e.id, typeId: e.typeId, name: e.name, aliases: e.aliases, updatedAt: e.updatedAt, favorite: e.favorite };
    setEntries((list) => {
      const rest = (list ?? []).filter((x) => x.id !== e.id);
      return e.trashedAt ? rest : [...rest, summary];
    });
  };

  const moveToTrash = async (e: EntryDetail) => {
    const result = await api.trashEntry(world.id, e.id);
    upsert(result);
    setSelectedId(null);
    setWriting(false);
    setTrashed(result);
  };

  const undoTrash = async () => {
    if (!trashed) return;
    const restored = await api.restoreEntry(world.id, trashed.id);
    setTrashed(null);
    upsert(restored);
    openEntry(restored.id, restored.typeId);
  };

  const panelOpen = layout.panelOpen && !writing;
  const entryShown = selected && !settingsOpen && !searchOpen;

  const openSearch = (query: string) => {
    setSwitcherOpen(false);
    setSearchQuery(query);
    setSearchOpen(true);
    setSettingsOpen(false);
    setWriting(false);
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

  return (
    <div className={`shell${writing ? ' is-writing' : ''}`}>
      {layout.sidebarOpen && !writing && entries && (
        <Sidebar
          world={world}
          authorName={authorName}
          types={types}
          entries={entries}
          // Only marked while its page is shown, not under the settings or the search page.
          selectedId={entryShown ? selectedId : null}
          expanded={expanded}
          menuOpen={menuOpen}
          onToggleMenu={setMenuOpen}
          onToggleSection={(id) =>
            setExpanded((s) => {
              const next = new Set(s);
              if (!next.delete(id)) next.add(id);
              return next;
            })
          }
          onOpenEntry={(id) => openEntry(id)}
          onSettings={() => setSettingsOpen(true)}
          onSwitchWorld={onSwitchWorld}
          onSearch={() => setSwitcherOpen(true)}
        />
      )}

      <main className="shell-main">
        {writing ? (
          <div className="shell-bar shell-bar-writing">
            <Button variant="ghost" size="sm" icon="x" onClick={() => setWriting(false)}>
              {t('shell.exitWritingMode')}
            </Button>
          </div>
        ) : (
          <header className="shell-bar">
            <div className="shell-bar-group">
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                icon="panel-left"
                className={layout.sidebarOpen ? 'is-on' : undefined}
                aria-pressed={layout.sidebarOpen}
                onClick={() => changeLayout({ sidebarOpen: !layout.sidebarOpen })}
              >
                {t('shell.toggleSidebar')}
              </Button>
            </div>
            <div className="shell-bar-group">
              {entryShown && (
                <Button variant="ghost" size="sm" icon="feather" onClick={() => setWriting(true)}>
                  {t('shell.writingMode')}
                </Button>
              )}
              <Button variant="secondary" size="sm" icon="plus" onClick={() => setNewEntryOpen(true)}>
                {t('shell.newEntry')}
              </Button>
              {entryShown && (
                <Button
                  variant="ghost"
                  size="sm"
                  iconOnly
                  icon="panel-right"
                  className={layout.panelOpen ? 'is-on' : undefined}
                  aria-pressed={layout.panelOpen}
                  onClick={() => changeLayout({ panelOpen: !layout.panelOpen })}
                >
                  {t('shell.togglePanel')}
                </Button>
              )}
            </div>
          </header>
        )}

        <div className="shell-content wb-scroll" ref={contentRef}>
          {settingsOpen && entries ? (
            <SettingsPage
              world={world}
              catalog={catalog}
              entries={entries}
              onWorld={onWorld}
              onTypes={setCatalog}
              onClose={() => setSettingsOpen(false)}
            />
          ) : searchOpen ? (
            <SearchPage worldId={world.id} query={searchQuery} types={types} onQuery={setSearchQuery} onOpen={(id) => openEntry(id)} />
          ) : selected ? (
            <EntryPage
              key={selected.id}
              worldId={world.id}
              entryId={selected.id}
              type={typeById.get(selected.typeId)}
              catalog={catalog}
              entries={entries ?? []}
              types={typeById}
              panelOpen={panelOpen}
              onOpenEntry={(id) => openEntry(id)}
              onCreateEntry={createFromEditor}
              onChanged={upsert}
              onTypes={setCatalog}
              onTrash={(e) => void moveToTrash(e)}
              onMissing={() => setSelectedId(null)}
            />
          ) : (
            entries && <WorldHome world={world} types={typeById} entries={entries} onOpen={openEntry} onNew={() => setNewEntryOpen(true)} />
          )}
        </div>
      </main>

      {trashed && (
        <div className="toast text-ui" role="status">
          <span>{t('entry.trashed', { name: trashed.name })}</span>
          <Button variant="ghost" size="sm" onClick={() => void undoTrash()}>
            {t('entry.undo')}
          </Button>
          <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => setTrashed(null)}>
            {t('entry.dismiss')}
          </Button>
        </div>
      )}

      {switcherOpen && entries && (
        <QuickSwitcher
          entries={entries}
          types={typeById}
          onOpen={(id) => {
            setSwitcherOpen(false);
            openEntry(id);
          }}
          onSearchTexts={openSearch}
          onClose={() => setSwitcherOpen(false)}
        />
      )}

      {newEntryOpen && (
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

    </div>
  );
}

const RECENT_MAX = 8;

interface HomeProps {
  world: WorldInfo;
  types: Map<string, EntryTypeInfo>;
  entries: EntrySummary[];
  onOpen: (id: string) => void;
  onNew: () => void;
}

/** What the World shows while no Entry is open: its name, the Present and the latest edits. */
function WorldHome({ world, types, entries, onOpen, onNew }: HomeProps) {
  const recent = [...entries].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, RECENT_MAX);
  return (
    <div className="shell-page">
      <h1 className="shell-world-title text-entry-title">{world.name}</h1>
      <p className="shell-world-meta text-ui">{t('shell.present', { date: formatYear(world.presentYear, world.eraSuffix) })}</p>
      {recent.length === 0 ? (
        <div className="shell-empty">
          <p className="text-ui-strong">{t('shell.emptyTitle')}</p>
          <p className="text-ui">{t('shell.emptyBody')}</p>
          <div className="shell-empty-action">
            <Button variant="primary" icon="plus" onClick={onNew}>
              {t('shell.newEntry')}
            </Button>
          </div>
        </div>
      ) : (
        <section className="start-section">
          <h2 className="start-section-title text-section">{t('shell.recentTitle')}</h2>
          <ul className="start-list">
            {recent.map((e) => {
              const ty = types.get(e.typeId);
              return (
                <li key={e.id}>
                  <button type="button" className="start-world-open" onClick={() => onOpen(e.id)}>
                    {ty && <TypeIcon type={ty.baseType} />}
                    <span className="start-world-text">
                      <span className="start-world-name text-ui-strong">{e.name}</span>
                      <span className="start-world-path text-caption">
                        {t('shell.recentMeta', { type: ty ? typeLabel(ty) : '', when: formatRelative(e.updatedAt) })}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
