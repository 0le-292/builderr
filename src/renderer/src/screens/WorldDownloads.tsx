import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';

type Download = { name: string; phase: 'choosing' | 'downloading' | 'saved' | 'failed' };

const DownloadContext = createContext<{
  start: (id: string, name: string) => Promise<void>;
  busy: (id: string) => boolean;
}>({ start: async () => {}, busy: () => false });

export function useWorldDownloads() {
  return useContext(DownloadContext);
}

export function WorldDownloadProvider({ children }: { children: ReactNode }) {
  const active = useRef(new Set<string>());
  const [downloads, setDownloads] = useState<Record<string, Download>>({});

  const update = (id: string, download?: Download) => setDownloads((current) => {
    const next = { ...current };
    if (download) next[id] = download;
    else delete next[id];
    return next;
  });

  const start = async (id: string, name: string) => {
    const desktop = window.wb;
    if (!desktop || active.current.has(id)) return;
    active.current.add(id);
    update(id, { name, phase: 'choosing' });
    const unsubscribe = desktop.onWorldZipStarted((started) => {
      if (started === id) update(id, { name, phase: 'downloading' });
    });
    try {
      const result = await desktop.saveWorldZip(id, name);
      update(id, result === false ? undefined : { name, phase: result === true ? 'saved' : 'failed' });
    } catch {
      update(id, { name, phase: 'failed' });
    } finally {
      unsubscribe();
      active.current.delete(id);
    }
  };

  return <DownloadContext.Provider value={{
    start,
    busy: (id) => downloads[id]?.phase === 'choosing' || downloads[id]?.phase === 'downloading',
  }}>
    {children}
    <div className="download-notices">
      {Object.entries(downloads).map(([id, { name, phase }]) => phase !== 'choosing' &&
        <div key={id} className="download-notice text-ui" role={phase === 'failed' ? 'alert' : 'status'}>
          <span>{t(phase === 'downloading' ? 'server.downloading' : phase === 'saved' ? 'server.downloadSaved'
            : 'server.downloadFailed', { world: name })}</span>
          {phase !== 'downloading' && <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => update(id)}>
            {t('entry.dismiss')}
          </Button>}
        </div>)}
    </div>
  </DownloadContext.Provider>;
}
