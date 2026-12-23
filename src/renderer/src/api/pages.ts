// Data that is loaded again when something changed, and lists that come in pages: Dashboard and Changes.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Page } from '../../../shared/paging';
import { errorText } from '../i18n/i18n';
import { codeOf } from './client';
import { LIVE_RELOAD_MS } from './live';

/** Loads again with every new revision, and keeps showing the last data meanwhile. */
export function useLoaded<T>(load: (revision: number, previous?: T) => Promise<T>, revision: number) {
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

type LoadedPages<T> = Page<T> & { revision: number; pages: number; attempt: number };

/** A list that comes in pages (shared/paging.ts), kept open as far as the author asked for it. */
export function usePages<T>(
  load: (after?: string) => Promise<Page<T>>,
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
  const { data, error, settledLoad } = useLoaded(loadPages, revision);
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
