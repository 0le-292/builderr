import { useRef } from 'react';
import type { WorldInfo } from '../../../shared/api';
import { t } from '../i18n/i18n';
import { Icon, useDismiss } from '../ui/components';
import { WorldMenuUpdate } from './AppUpdates';

interface WorldMenuProps {
  world: WorldInfo;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSettings: () => void;
  trashCount: number | undefined;
  onTrash: () => void;
  onSwitchWorld: () => void;
}

export function WorldMenu({ world, open, onToggle, onClose, onSettings, trashCount, onTrash, onSwitchWorld }: WorldMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, onClose);

  const pick = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <div className="menu-anchor" ref={ref}>
      <button type="button" className="wb-world text-ui-strong" title={world.name} aria-haspopup="menu" aria-expanded={open} onClick={onToggle}>
        <span className="wb-world-name">{world.name}</span>
        <Icon name="chevron-down" />
      </button>
      {open && (
        <div className="menu">
          <div role="menu" aria-label={world.name}>
            <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(onSettings)}>
              <Icon name="settings" />
              {t('worldMenu.settings')}
            </button>
            <button type="button" role="menuitem" className="menu-item text-ui" onClick={pick(onTrash)}>
              <Icon name="trash" />
              {trashCount === undefined ? t('trash.title') : t('trash.menu', { count: trashCount })}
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
          <WorldMenuUpdate onClose={onClose} />
        </div>
      )}
    </div>
  );
}
