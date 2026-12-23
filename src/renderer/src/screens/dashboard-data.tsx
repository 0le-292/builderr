import { useEffect, useState } from 'react';
import { connectionState, subscribeToConnection } from '../api/connection';
import { LIVE_RELOAD_MS, onLiveChange } from '../api/live';
import { t } from '../i18n/i18n';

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
    const stopChanges = onLiveChange(() => schedule());
    return () => {
      clearTimeout(timer);
      stopConnection();
      stopChanges();
    };
  }, [worldId, remote]);
  return live;
}

export function DashboardStatus({ pending, error }: { pending: boolean; error?: string }) {
  if (error) return <p className="dashboard-error" role="alert">{error}</p>;
  return pending ? <p className="dashboard-muted" role="status">{t('app.loading')}</p> : null;
}
