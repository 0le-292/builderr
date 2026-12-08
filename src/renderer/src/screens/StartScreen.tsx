import { useState } from 'react';
import type { AppState, WorldInfo } from '../../../shared/api';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Icon, useScrollingClass } from '../ui/components';
import { StartScreenUpdates } from './AppUpdates';
import { AuthorDialog } from './AuthorScreens';
import { CreateWorldDialog } from './CreateWorldDialog';

interface Props {
  state: AppState;
  /** An error from opening the last World automatically. */
  initialError: string | null;
  onState: (s: AppState) => void;
  onOpened: (w: WorldInfo) => void;
}

export function StartScreen({ state, initialError, onState, onOpened }: Props) {
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const scrollRef = useScrollingClass<HTMLElement>();

  const open = async (path: string) => {
    setError(null);
    try {
      onOpened(await api.openWorld(path));
    } catch (err) {
      setError(errorText(codeOf(err)));
      onState(await api.appState());
    }
  };

  const openFolder = async () => {
    const path = await window.wb?.pickFolder(t('start.openWorldPickerTitle'), state.defaultWorldsDir);
    if (path) await open(path);
  };

  const forget = async (path: string) => onState(await api.forgetRecent(path));

  return (
    <div className="start">
      <main className="start-content wb-scroll" ref={scrollRef}>
        <div className="start-col">
          <header className="start-head">
            <div className="start-brand">
              <Icon name="world" size={20} />
              <h1 className="text-title">{t('app.name')}</h1>
            </div>
            <div className="start-author text-ui">
              <span>{t('start.writingAs', { name: state.authorName ?? '' })}</span>
              <Button variant="ghost" size="sm" onClick={() => setRenaming(true)}>
                {t('start.changeName')}
              </Button>
            </div>
          </header>

          <div className="start-actions">
            <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
              {t('start.createWorld')}
            </Button>
            {window.wb && <Button onClick={openFolder}>{t('start.openWorld')}</Button>}
          </div>

          {error && (
            <p className="start-error text-ui" role="alert">
              {error}
            </p>
          )}

          <section className="start-section">
            <h2 className="start-section-title text-section">{t('start.recentTitle')}</h2>
            {state.recentWorlds.length === 0 ? (
              <div className="start-empty">
                <p className="text-ui-strong">{t('start.emptyTitle')}</p>
                <p className="text-ui">{t('start.emptyBody')}</p>
              </div>
            ) : (
              <ul className="start-list">
                {state.recentWorlds.map((w) => (
                  <li key={w.path} className={w.available ? 'start-world' : 'start-world is-missing'}>
                    {w.available ? (
                      <button
                        type="button"
                        className="start-world-open"
                        onClick={() => open(w.path)}
                        aria-label={t('start.openRecent', { name: w.name })}
                      >
                        <span className="start-world-icon">
                          <Icon name="world" />
                        </span>
                        <span className="start-world-text">
                          <span className="start-world-name text-ui-strong">{w.name}</span>
                          <span className="start-world-path text-caption">{w.path}</span>
                        </span>
                      </button>
                    ) : (
                      <div className="start-world-open">
                        <span className="start-world-icon">
                          <Icon name="world" />
                        </span>
                        <span className="start-world-text">
                          <span className="start-world-name text-ui-strong">{w.name}</span>
                          <span className="start-world-path text-caption">
                            {t('start.folderMissing')} · {w.path}
                          </span>
                        </span>
                        <Button variant="ghost" size="sm" onClick={() => forget(w.path)}>
                          {t('start.removeFromList')}
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
      <StartScreenUpdates />

      {creating && (
        <CreateWorldDialog defaultParentDir={state.defaultWorldsDir} onClose={() => setCreating(false)} onCreated={onOpened} />
      )}
      {renaming && (
        <AuthorDialog
          current={state.authorName ?? ''}
          onClose={() => setRenaming(false)}
          onSaved={(s) => {
            setRenaming(false);
            onState(s);
          }}
        />
      )}
    </div>
  );
}
