import { useRef } from 'react';
import type { WorldInfo } from '../../../shared/api';
import { t } from '../i18n/i18n';
import { Icon, MenuItem, useDismiss } from '../ui/components';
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
  downloadBusy?: boolean;
  onDownload?: () => void;
  onMembers?: () => void;
}

export function WorldMenu({ world, open, onToggle, onClose, onSettings, trashCount, onTrash, onSwitchWorld, onDownload, downloadBusy, onMembers }: WorldMenuProps) {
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
            {!world.moved && <MenuItem icon="settings" onSelect={pick(onSettings)}>
              {t('worldMenu.settings')}
            </MenuItem>}
            <MenuItem icon="trash" onSelect={pick(onTrash)}>
              {trashCount === undefined ? t('trash.title') : (
                <span className="wb-number">{t('trash.menu', { count: trashCount })}</span>
              )}
            </MenuItem>
            {window.wb && world.path && (
              <MenuItem icon="world" onSelect={pick(() => window.wb?.showFolder(world.path))}>
                {t('worldMenu.showFolder')}
              </MenuItem>
            )}
            {onDownload && <MenuItem icon="down" disabled={downloadBusy} onSelect={pick(onDownload)}>{t('server.download')}</MenuItem>}
            {onMembers && <MenuItem icon="organization" onSelect={pick(onMembers)}>{t('server.members')}</MenuItem>}
            <div className="menu-sep" role="separator" />
            <MenuItem icon="chevron-right" onSelect={pick(onSwitchWorld)}>
              {t('worldMenu.switchWorld')}
            </MenuItem>
          </div>
          <WorldMenuUpdate onClose={onClose} />
        </div>
      )}
    </div>
  );
}
