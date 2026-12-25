import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { accentColors, type AppearancePreferences } from '../../shared/accent-colors';
import type { AppState, WorldInfo } from '../../shared/api';
import type { DashboardPreferences } from '../../shared/dashboard';
import { api, ApiError, codeOf } from './api/client';
import { saveBeforeClose, useCloseQuestion } from './api/before-close';
import { saveAllEditors } from './editor/saver';
import { errorText, t } from './i18n/i18n';
import { Button, Dialog } from './ui/components';
import { WelcomeScreen } from './screens/AuthorScreens';
import { AppUpdateProvider } from './screens/AppUpdates';
import { AccessNotice, type AccessChange } from './screens/AccessNotice';
import { StartScreen } from './screens/StartScreen';
import { TitleBar } from './screens/TitleBar';
import { WorldDownloadProvider } from './screens/WorldDownloads';
import { WorldShell } from './screens/WorldShell';

saveBeforeClose(saveAllEditors);

type Phase = { kind: 'loading' } | { kind: 'failed' } | { kind: 'ready'; state: AppState };

function StartWindow({ children }: { children: ReactNode }) {
  return <div className="start-window"><TitleBar />{children}</div>;
}

function applyAppearance({ theme, accent, coloredTypeIcons, underlineEntryNames, dashboardSectionFrames }: AppearancePreferences) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.toggleAttribute('data-muted-type-icons', !coloredTypeIcons);
  root.toggleAttribute('data-hover-entry-underlines', !underlineEntryNames);
  root.toggleAttribute('data-frameless-dashboard', !dashboardSectionFrames);
  for (const [name, value] of Object.entries(accentColors(theme, accent).variables)) {
    root.style.setProperty(name, value);
  }
}

export function App() {
  return <AppUpdateProvider><WorldDownloadProvider><AppContent /><CloseQuestionDialog /></WorldDownloadProvider></AppUpdateProvider>;
}

/** "Your latest changes are not saved" when the window is closed (design "m6-sync-close"). */
function CloseQuestionDialog() {
  const question = useCloseQuestion();
  // After the dialog focused its first button: Enter must not close by accident.
  useEffect(() => {
    if (question) document.querySelector<HTMLButtonElement>('.close-question-keep')?.focus();
  }, [question]);
  if (!question) return null;
  return (
    <Dialog
      title={t('closeWindow.notSaved')}
      onClose={() => question.answer(false)}
      onSubmit={() => question.answer(false)}
      actions={<>
        <Button variant="danger" onClick={() => question.answer(true)}>{t('closeWindow.closeAnyway')}</Button>
        <Button className="close-question-keep" variant="primary" type="submit">{t('closeWindow.keepOpen')}</Button>
      </>}
    >
      <p className="close-question">{question.body}</p>
    </Dialog>
  );
}

function AppContent() {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [world, setWorld] = useState<WorldInfo | null>(null);
  const openWorldId = phase.kind === 'ready' && phase.state.authorName ? world?.id ?? null : null;
  useLayoutEffect(() => {
    window.wb?.reportOpenWorld(openWorldId);
  }, [openWorldId]);
  // A notice belongs to the open session. Keep its drafts on My worlds until explicitly dismissed.
  const [notice, setNotice] = useState<AccessChange>();
  const [earlier, setEarlier] = useState<AccessChange[]>([]);
  const pending = !!notice?.drafts.length || earlier.length > 0;
  useLayoutEffect(() => saveBeforeClose(async () => !pending), [pending]);
  const updateWorld = useCallback((updated: WorldInfo) => {
    // A refresh already in flight must not reopen a world after access was lost.
    setWorld(current => current?.id === updated.id ? updated : current);
  }, []);
  const [startError, setStartError] = useState<string | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const dashboardWrite = useRef(Promise.resolve());
  const savedDashboard = useRef<DashboardPreferences | null>(null);
  const appearanceWrites = useRef(Promise.resolve());

  useEffect(() => saveBeforeClose(() => Promise.all([appearanceWrites.current, dashboardWrite.current])), []);

  useLayoutEffect(() => {
    if (phase.kind === 'ready') applyAppearance(phase.state);
  }, [phase]);

  const saveAppearance = (patch: Partial<AppearancePreferences>) => {
    // Keep rapid selections in order, even while the system picker is open.
    const write = appearanceWrites.current.catch(() => undefined).then(async () => {
      const saved = await api.setAppearance(patch);
      setPhase((current) => current.kind === 'ready'
        ? { kind: 'ready', state: { ...current.state, ...saved } }
        : current);
    });
    appearanceWrites.current = write;
    return write;
  };

  useEffect(() => {
    (async () => {
      let state: AppState;
      try {
        state = await api.appState();
      } catch {
        return setPhase({ kind: 'failed' });
      }
      applyAppearance(state);
      // Open the World that was open last time, like Obsidian does with a vault.
      const last = state.lastWorldPath && state.recentWorlds.find((w) => w.path === state.lastWorldPath && w.available);
      if (state.authorName && last) {
        try {
          setWorld(await api.openWorld(last.path));
        } catch (err) {
          setStartError(errorText(codeOf(err)));
          state = await api.appState();
        }
      }
      setPhase({ kind: 'ready', state });
    })();
  }, []);

  if (phase.kind === 'loading') return <StartWindow><div className="center-screen" aria-label={t('app.loading')} /></StartWindow>;
  if (phase.kind === 'failed')
    return (
      <StartWindow>
        <main className="center-screen">
          <p className="start-error text-ui">{t('app.serverUnreachable')}</p>
        </main>
      </StartWindow>
    );

  const { state } = phase;
  const setState = (s: AppState) => {
    savedDashboard.current = s.dashboard;
    setPhase({ kind: 'ready', state: s });
  };
  const updateDashboard = (dashboard: DashboardPreferences) => {
    setPhase((current) => current.kind === 'ready'
      ? { kind: 'ready', state: { ...current.state, dashboard } }
      : current);
  };
  const changeDashboard = (next: DashboardPreferences) => {
    const previous = (savedDashboard.current ??= state.dashboard);
    setDashboardError(null);
    updateDashboard(next);
    // Keep rapid changes in order and roll back only the latest failed change.
    const write = dashboardWrite.current.then(async () => {
      try {
        savedDashboard.current = (await api.setDashboard(next)).dashboard;
      } catch (error) {
        if (dashboardWrite.current !== write) return;
        updateDashboard(savedDashboard.current ?? previous);
        setDashboardError(errorText(codeOf(error)));
      }
    });
    dashboardWrite.current = write;
  };

  if (!state.authorName) return <StartWindow><WelcomeScreen onDone={setState} /></StartWindow>;

  if (world)
    return (
      <WorldShell
        // A new World window for every World, so its history (Back/Forward) starts new.
        key={world.id}
        world={world}
        authorName={world.remote?.writerName ?? state.authorName}
        layout={state.layout}
        appearance={state}
        onAppearance={saveAppearance}
        dashboard={{ preferences: state.dashboard, onChange: changeDashboard, error: dashboardError }}
        onWorld={updateWorld}
        notice={notice}
        setNotice={setNotice}
        onAccessLost={() => {
          setWorld(null);
          void api.closeWorld(world.id).catch(() => undefined);
        }}
        onOpenMoved={async () => {
          if (!world.moved) return;
          const server = (await api.servers()).find((entry) => entry.address === world.moved?.address);
          if (!server) throw new ApiError('server_unreachable');
          const target = await api.openServerWorld(server.id, world.moved.worldId);
          await api.closeWorld(world.id);
          setWorld(target);
        }}
        onSwitchWorld={async () => {
          // Text still being saved must reach the World before it closes (#52). If a save
          // fails, stay and let the author try saving again.
          if (!(await saveAllEditors())) return;
          await dashboardWrite.current;
          await api.closeWorld(world.id).catch(() => undefined);
          await appearanceWrites.current.catch(() => undefined);
          setWorld(null);
          setStartError(null);
          setState(await api.appState());
        }}
      />
    );

  return (
    <StartWindow>
      <StartScreen
        state={state}
        notice={<>
          {notice && <AccessNotice change={notice} dismiss={() => setNotice(undefined)} />}
          {earlier.map(change => <AccessNotice key={change.session}
            change={change} dismiss={() => setEarlier(list => list.filter(item => item !== change))} />)}
        </>}
        initialError={startError}
        onState={setState}
        onOpened={(w) => {
          if (notice?.drafts.length) setEarlier(list => [notice, ...list]);
          setNotice(undefined);
          setStartError(null);
          setWorld(w);
        }}
      />
    </StartWindow>
  );
}
