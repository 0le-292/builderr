import { useEffect, useRef, useState } from 'react';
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

export function useDashboardData<T>(load: () => Promise<T>, revision: number) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    let active = true;
    void load().then((result) => {
      if (!active) return;
      setData(result);
      setError(undefined);
    }, (failure) => {
      if (active) setError(errorText(codeOf(failure)));
    });
    return () => { active = false; };
  }, [load, revision]);
  return { data, error };
}

export function useDashboardPages<T>(
  load: (after?: string) => Promise<DashboardPage<T>>,
  revision: number,
) {
  const [data, setData] = useState<DashboardPage<T>>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();
  const loadedPages = useRef(1);
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current;
    setBusy(true);
    setError(undefined);
    // Rebuild cursors after live changes and keep the number of pages already opened.
    const refresh = async () => {
      const first = await load();
      let nextCursor = first.nextCursor;
      const rows = [...first.rows];
      for (let page = 1; page < loadedPages.current && nextCursor && request.current === id; page++) {
        const next = await load(nextCursor);
        rows.push(...next.rows);
        nextCursor = next.nextCursor;
      }
      return { rows, nextCursor };
    };
    void refresh().then((result) => {
      if (request.current === id) setData(result);
    }, (failure) => {
      if (request.current === id) setError(errorText(codeOf(failure)));
    }).finally(() => {
      if (request.current === id) setBusy(false);
    });
    return () => { request.current++; };
  }, [load, revision]);

  const showMore = async () => {
    if (busy || !data?.nextCursor) return;
    const id = ++request.current;
    setBusy(true);
    setError(undefined);
    try {
      const next = await load(data.nextCursor);
      if (request.current !== id) return;
      loadedPages.current++;
      setData({ rows: [...data.rows, ...next.rows], nextCursor: next.nextCursor });
    } catch (failure) {
      if (request.current === id) setError(errorText(codeOf(failure)));
    } finally {
      if (request.current === id) setBusy(false);
    }
  };

  return { data, error, busy, showMore };
}

export function DashboardStatus({ pending, error }: { pending: boolean; error?: string }) {
  if (error) return <p className="dashboard-error" role="alert">{error}</p>;
  return pending ? <p className="dashboard-muted" role="status">{t('app.loading')}</p> : null;
}
