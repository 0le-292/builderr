import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { AppUpdate, AppUpdateState, UpdateStatus } from '../../../shared/app-updates';
import { api } from '../api/client';
import { t } from '../i18n/i18n';
import { Button, Dialog, useScrollingClass } from '../ui/components';
import { SettingsRow } from '../ui/SettingsRow';

const UpdateContext = createContext<AppUpdateState | null>(null);

export function AppUpdateProvider({ children }: { children: ReactNode }) {
  const [updates, setUpdates] = useState<AppUpdateState | null>(null);
  const [success, setSuccess] = useState<AppUpdate | null>(null);
  const [dismissedReady, setDismissedReady] = useState<string>();
  const seenSuccess = useRef<string>(null);
  const closeSuccess = useCallback(() => setSuccess(null), []);

  useEffect(() => {
    if (!window.wb) return;
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const state = await api.appUpdates();
        if (!mounted) return;
        setUpdates((previous) => JSON.stringify(previous) === JSON.stringify(state) ? previous : state);
        if (state.success && seenSuccess.current !== state.success.version) {
          seenSuccess.current = state.success.version;
          setSuccess(state.success);
        }
        if (state.success) await api.acknowledgeUpdate();
      } catch {
        // Retry on the next refresh, including if acknowledging the success failed.
      } finally {
        if (mounted) timer = setTimeout(refresh, 750);
      }
    };
    void refresh();
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, []);

  const ready = readyVersion(updates);
  return (
    <UpdateContext.Provider value={updates}>
      {children}
      {ready && ready !== dismissedReady && !success && (
        <div className="toast update-toast text-ui">
          <span className="wb-number" role="status">{t('updates.readyVersion', { version: ready })}</span>
          <RestartButton />
          <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => setDismissedReady(ready)}>
            {t('updates.dismiss')}
          </Button>
        </div>
      )}
      {success && <UpdateSuccess update={success} onClose={closeSuccess} />}
    </UpdateContext.Provider>
  );
}

function readyVersion(updates: AppUpdateState | null): string | null {
  return updates?.status.kind === 'ready' ? updates.status.version : null;
}

function statusText(status: UpdateStatus): string {
  switch (status.kind) {
    case 'idle': return '';
    case 'checking': return t('updates.checking');
    case 'current': return t('updates.current');
    case 'available': return t('updates.available', { version: status.version });
    case 'downloading': return t('updates.downloading', { version: status.version, percent: status.percent });
    case 'download-failed': return t('updates.downloadFailed', { version: status.version });
    case 'ready': return t('updates.readyVersion', { version: status.version });
    case 'failed': {
      const time = new Intl.DateTimeFormat(t('app.locale'), { dateStyle: 'short', timeStyle: 'short' }).format(status.at);
      return t('updates.failed', { time });
    }
  }
}

function restart() {
  void window.wb?.restartToUpdate().catch(console.error);
}

function RestartButton({ startScreen = false }: { startScreen?: boolean }) {
  return (
    <Button size="sm" variant={startScreen ? 'secondary' : 'ghost'} onClick={restart}>
      {t(startScreen ? 'updates.restartToUpdate' : 'updates.restartNow')}
    </Button>
  );
}

function UpdateControls({ state, startScreen = false }: { state: AppUpdateState; startScreen?: boolean }) {
  const autoUpdateId = useId();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'updates.checkFailed' | 'updates.autoUpdateFailed' | null>(null);
  const [checkRequested, setCheckRequested] = useState(false);
  const action = async (run: () => Promise<void>, failureMessage: NonNullable<typeof failure>) => {
    setBusy(true);
    setFailure(null);
    try {
      await run();
    } catch {
      setFailure(failureMessage);
    } finally {
      setBusy(false);
    }
  };
  const { status } = state;
  const available = state.availability === 'enabled';
  const showStatus = !startScreen || (checkRequested && status.kind !== 'ready');
  const controls = available ? (
      <div className="update-actions">
        {status.kind === 'ready' ? <RestartButton startScreen={startScreen} /> : (
          <Button size="sm" variant={startScreen ? 'ghost' : undefined}
            disabled={busy || status.kind === 'checking' || status.kind === 'downloading'}
            onClick={() => {
              setCheckRequested(true);
              void action(api.checkForUpdates, 'updates.checkFailed');
            }}>
            {t('updates.check')}
          </Button>
        )}
        <span className="update-status text-caption wb-number" role="status">
          {failure ? t(failure) : showStatus ? statusText(status) : ''}
        </span>
      </div>
  ) : (
    <span className="text-caption">{t(state.availability === 'test-build' ? 'updates.testBuild' : 'updates.unavailable')}</span>
  );
  if (startScreen) return controls;
  return (
    <>
      <SettingsRow label={t('updates.versionLabel')}>
        <span className="text-ui wb-number">{state.version}</span>
        {controls}
      </SettingsRow>
      {available && (
        <SettingsRow label={t('updates.autoUpdate')} htmlFor={autoUpdateId}>
          <span className="check">
            <input id={autoUpdateId} type="checkbox" role="switch" className="update-switch"
              checked={state.autoUpdate} disabled={busy}
              onChange={(event) => void action(() => api.setAutoUpdate(event.target.checked), 'updates.autoUpdateFailed')} />
          </span>
        </SettingsRow>
      )}
    </>
  );
}

export function useCanCheckForUpdates(): boolean {
  return useContext(UpdateContext)?.availability === 'enabled';
}

export function AppUpdateSettings() {
  const state = useContext(UpdateContext);
  if (!state) return null;
  return (
    <section className="settings-section">
      <h2 className="text-section">{t('updates.title')}</h2>
      <UpdateControls state={state} />
    </section>
  );
}

export function StartScreenUpdates() {
  const state = useContext(UpdateContext);
  if (!state) return null;
  return (
    <footer className={state.status.kind === 'ready' ? 'start-updates is-ready text-caption' : 'start-updates text-caption'}>
      <span className="wb-number">{t('updates.version', { version: state.version })}</span>
      <UpdateControls state={state} startScreen />
    </footer>
  );
}

export function WorldMenuUpdate({ onClose }: { onClose: () => void }) {
  const ready = readyVersion(useContext(UpdateContext));
  return ready && (
    <>
      <div className="menu-sep" />
      <div className="world-menu-update">
        <div className="world-menu-update-copy">
          <span className="text-ui-strong">{t('updates.menuReady')}</span>
          <span className="text-caption wb-number">{t('updates.version', { version: ready })}</span>
        </div>
        <Button size="sm" onClick={() => { onClose(); restart(); }}>{t('updates.restartNow')}</Button>
      </div>
    </>
  );
}

function UpdateSuccess({ update, onClose }: { update: AppUpdate; onClose: () => void }) {
  const notesRef = useScrollingClass<HTMLDivElement>();
  // The GitHub feed contains rendered release notes. Extract text in an inert template.
  const template = document.createElement('template');
  template.innerHTML = update.notes;
  const items = [...template.content.querySelectorAll('li')].map((item) => item.textContent?.trim()).filter(Boolean);
  const text = template.content.textContent?.trim();
  return (
    <Dialog title={t('updates.success')} onClose={onClose} onSubmit={onClose}
      actions={<Button variant="primary" type="submit">{t('updates.close')}</Button>}>
      <p className="wb-number">{t('updates.installedVersion', { version: update.version })}</p>
      {(items.length > 0 || text) && (
        <div className="update-notes wb-scroll" ref={notesRef}>
          {items.length > 0
            ? <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
            : <p>{text}</p>}
        </div>
      )}
    </Dialog>
  );
}
