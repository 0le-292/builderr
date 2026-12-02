// The window while a World is open. M1.1 shows the frame; entries follow in M1.2.

import { useEffect, useRef, useState } from 'react';
import type { WorldInfo } from '../../../shared/api';
import { formatYear, t } from '../i18n/i18n';
import { Button, Icon, useScrollingClass } from '../ui/components';
import { WorldSettingsDialog } from './WorldSettingsDialog';

interface Props {
  world: WorldInfo;
  authorName: string;
  onWorld: (w: WorldInfo) => void;
  onSwitchWorld: () => void;
}

export function WorldShell({ world, authorName, onWorld, onSwitchWorld }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const contentRef = useScrollingClass<HTMLDivElement>();
  const sectionsRef = useScrollingClass<HTMLDivElement>();

  useEffect(() => {
    document.title = t('app.windowTitleWorld', { world: world.name });
    return () => {
      document.title = t('app.name');
    };
  }, [world.name]);

  return (
    <div className="shell">
      {sidebarOpen && (
        <nav className="wb-sidebar text-ui" aria-label={world.name}>
          <div className="wb-sidebar-top">
            <WorldMenu
              world={world}
              open={menuOpen}
              onToggle={() => setMenuOpen((o) => !o)}
              onClose={() => setMenuOpen(false)}
              onSettings={() => setSettingsOpen(true)}
              onSwitchWorld={onSwitchWorld}
            />
          </div>
          <div className="wb-sidebar-sections wb-scroll" ref={sectionsRef} />
          <div className="wb-sidebar-foot">
            <span className="shell-author text-caption">{t('start.writingAs', { name: authorName })}</span>
          </div>
        </nav>
      )}

      <main className="shell-main">
        <div className="shell-topbar">
          <Button variant="ghost" size="sm" iconOnly icon="panel-left" onClick={() => setSidebarOpen((o) => !o)}>
            {t('shell.toggleSidebar')}
          </Button>
        </div>
        <div className="shell-content wb-scroll" ref={contentRef}>
          <div className="shell-page">
            <h1 className="shell-world-title text-entry-title">{world.name}</h1>
            <p className="shell-world-meta text-ui">{t('shell.present', { date: formatYear(world.presentYear, world.eraSuffix) })}</p>
            <div className="shell-empty">
              <p className="text-ui-strong">{t('shell.emptyTitle')}</p>
              <p className="text-ui">{t('shell.emptyBody')}</p>
            </div>
          </div>
        </div>
      </main>

      {settingsOpen && (
        <WorldSettingsDialog
          world={world}
          onClose={() => setSettingsOpen(false)}
          onSaved={(w) => {
            setSettingsOpen(false);
            onWorld(w);
          }}
        />
      )}
    </div>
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
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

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
