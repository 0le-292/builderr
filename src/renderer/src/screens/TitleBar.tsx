import { useEffect, useState, type ReactNode } from 'react';
import { shortcutText, t } from '../i18n/i18n';
import { Button, Icon, Keys } from '../ui/components';

interface Props {
  worldControls?: { navigation: ReactNode; onSearch?: () => void };
  children?: ReactNode;
}

export function TitleBar({ worldControls, children }: Props) {
  const desktop = window.wb;
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!desktop) return;
    let active = true;
    let receivedChange = false;
    const unsubscribe = desktop.onWindowMaximized((value) => {
      receivedChange = true;
      setMaximized(value);
    });
    void desktop.isWindowMaximized().then((value) => {
      if (active && !receivedChange) setMaximized(value);
    }).catch(console.error);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [desktop]);

  if (!desktop && !worldControls && !children) return null;

  return (
    <header className={worldControls ? 'title-bar' : 'title-bar title-bar-simple'} aria-label={t('titleBar.label')}>
      {worldControls && <div className="title-bar-leading">{worldControls.navigation}</div>}
      {worldControls && (
        <button type="button" className="wb-input wb-input-sm title-search text-ui" onClick={worldControls.onSearch}
          aria-label={t('search.open')} aria-keyshortcuts="Control+k Meta+k" disabled={!worldControls.onSearch}>
          <span className="wb-input-icon"><Icon name="search" /></span>
          <span className="title-search-label">{t('search.open')}</span>
          <Keys keys={[shortcutText('search.keyCtrl'), t('search.keyK')]} />
        </button>
      )}
      <div className="title-bar-actions">
        {children}
        {desktop && (
          <div className="window-controls" role="group" aria-label={t('titleBar.windowControls')}>
            <Button variant="ghost" size="sm" iconOnly className="window-minimize"
              onClick={() => void desktop.windowAction('minimize').catch(console.error)}>
              {t('titleBar.minimize')}
            </Button>
            <Button variant="ghost" size="sm" iconOnly className={maximized ? 'window-restore' : 'window-maximize'}
              onClick={() => void desktop.windowAction('toggle-maximized').catch(console.error)}>
              {t(maximized ? 'titleBar.restore' : 'titleBar.maximize')}
            </Button>
            <Button variant="ghost" size="sm" iconOnly icon="x"
              onClick={() => void desktop.windowAction('close').catch(console.error)}>
              {t('titleBar.close')}
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
