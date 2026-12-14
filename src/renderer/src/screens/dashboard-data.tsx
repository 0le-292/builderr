import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardPage } from '../../../shared/dashboard';
import { codeOf } from '../api/client';
import { connectionState, subscribeToConnection } from '../api/connection';
import { onLiveChange } from '../api/live';
import { errorText, t } from '../i18n/i18n';

const LIVE_RELOAD_MS = 1000;

export function useDashboardLive(worldId: string, remote: boolean) {
  const [live, setLive] = useState(() => ({ connection: connectionState(), revision: 0 }));
  useEffect(() => {
    if (!remote) return;
    let previous = connectionState();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        setLive(({ revision }) => ({ connection: connectionState(), revision: revision + 1 }));
      }, LIVE_RELOAD_MS);
    };
    const stopConnection = subscribeToConnection(() => {
      const current = connectionState();
      if (current.worldId === worldId && (
        current.whosHere !== previous.whosHere || current.locks !== previous.locks ||
        current.online !== previous.online || current.accountId !== previous.accountId
      )) schedule();
      previous = current;
    });
    const stopChanges = onLiveChange((event) => {
      // World settings alone do not contribute to any Dashboard section.
      if (event.scopes.some((scope) => scope !== 'world')) schedule();
    });
    return () => {
      clearTimeout(timer);
      stopConnection();
      stopChanges();
    };
  }, [worldId, remote]);
  return live;
}

export function useDashboardData<T>(load: (revision: number, previous?: T) => Promise<T>, revision: number) {
  const [result, setResult] = useState<{ data?: T; error?: string; settledLoad?: typeof load }>({});
  const started = useRef<{
    load: typeof load;
    revision: number;
    previousResult: typeof result;
    startedAt: number;
  }>(undefined);

  useEffect(() => () => { started.current = undefined; }, []);
  useEffect(() => {
    const lastRequest = started.current;
    // Finish the running request before using the latest revision. Even a slow response
    // must reach the screen when changes keep arriving.
    if (lastRequest && (lastRequest.previousResult === result ||
      (lastRequest.load === load && lastRequest.revision === revision))) return;
    const run = () => {
      const request = { load, revision, previousResult: result, startedAt: performance.now() };
      started.current = request;
      void load(revision, result.data).then((data) => {
        if (started.current === request) setResult({ data, settledLoad: load });
      }, (failure) => {
        if (started.current === request) {
          setResult({ data: result.data, error: errorText(codeOf(failure)), settledLoad: load });
        }
      });
    };
    // A queued refresh can start late. Keep the next live refresh a second from
    // that actual start, even if its change notification arrived sooner.
    if (lastRequest?.load === load) {
      const delay = lastRequest.startedAt + LIVE_RELOAD_MS - performance.now();
      if (delay > 0) {
        const timer = setTimeout(run, Math.ceil(delay));
        return () => clearTimeout(timer);
      }
    }
    run();
  }, [load, revision, result]);
  return result;
}

type LoadedPages<T> = DashboardPage<T> & { revision: number; pages: number; attempt: number };

export function useDashboardPages<T>(
  load: (after?: string) => Promise<DashboardPage<T>>,
  revision: number,
) {
  const [{ pages, attempt }, setRequested] = useState({ pages: 1, attempt: 0 });
  const loadPages = useCallback(async (
    revision: number, previous?: LoadedPages<T>,
  ): Promise<LoadedPages<T>> => {
    if (previous?.revision === revision && previous.pages + 1 === pages && previous.nextCursor) {
      const next = await load(previous.nextCursor);
      return { rows: [...previous.rows, ...next.rows], nextCursor: next.nextCursor, revision, pages, attempt };
    }

    // Rebuild cursors against the current list, keeping the requested depth through live changes.
    const first = await load();
    let nextCursor = first.nextCursor;
    const rows = [...first.rows];
    for (let page = 1; page < pages && nextCursor; page++) {
      const next = await load(nextCursor);
      rows.push(...next.rows);
      nextCursor = next.nextCursor;
    }
    return { rows, nextCursor, revision, pages, attempt };
  }, [load, pages, attempt]);
  const { data, error, settledLoad } = useDashboardData(loadPages, revision);
  const busy = data?.attempt !== attempt && settledLoad !== loadPages;

  const showMore = () => {
    if (busy || !data?.nextCursor) return;
    setRequested((current) => ({
      pages: data.attempt === current.attempt ? current.pages + 1 : current.pages,
      attempt: current.attempt + 1,
    }));
  };

  return { data, error, busy, showMore };
}

export function DashboardStatus({ pending, error }: { pending: boolean; error?: string }) {
  if (error) return <p className="dashboard-error" role="alert">{error}</p>;
  return pending ? <p className="dashboard-muted" role="status">{t('app.loading')}</p> : null;
}
