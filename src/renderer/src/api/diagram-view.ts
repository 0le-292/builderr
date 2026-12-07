import { useEffect, useRef, useState } from 'react';
import { saveBeforeClose } from './before-close';
import { codeOf } from './client';
import { errorText } from '../i18n/i18n';

const pendingSaves = new Map<string, Promise<void>>();
saveBeforeClose(async () => { await Promise.all(pendingSaves.values()); });

export function useDiagramView<View, Data extends { view: View }>(
  kind: string, worldId: string, entryId: string, revision: number,
  read: (world: string, id: string) => Promise<Data>,
  write: (world: string, id: string, view: View) => Promise<Data>,
) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const request = useRef(0);
  const key = `${kind}/${worldId}/${entryId}`;

  useEffect(() => {
    const current = ++request.current;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        await pendingSaves.get(key)?.catch(() => undefined);
        const result = await read(worldId, entryId);
        if (request.current === current) setData(result);
      } catch (err) {
        if (request.current === current) setError(errorText(codeOf(err)));
      } finally {
        if (request.current === current) setLoading(false);
      }
    };
    void load();
    return () => { request.current++; };
  }, [worldId, entryId, key, revision, attempt, read]);

  const change = (patch: Partial<View>) => {
    if (!data || pendingSaves.has(key) || loading) return;
    const current = ++request.current;
    setLoading(true);
    setError(null);
    const save = write(worldId, entryId, { ...data.view, ...patch }).then((result) => {
      if (request.current === current) setData(result);
    });
    pendingSaves.set(key, save);
    void save.catch((err) => {
      if (request.current === current) setError(errorText(codeOf(err)));
    }).finally(() => {
      pendingSaves.delete(key);
      if (request.current === current) setLoading(false);
    });
  };

  return { data, error, loading, change, retry: () => setAttempt((n) => n + 1) };
}
