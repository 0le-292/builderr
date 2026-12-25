// The live connection to the server while a Server World is open (M6.5). The server tells
// through it what others changed and who holds which Edit Lock. A ping every 30 seconds is the
// program's sign of life; after 2 minutes without one the server ends its Edit Locks.

import type { ApiErrorBody } from '../../../shared/api';
import { LIVE_HEARTBEAT_MS, LIVE_PING_MS, type LiveEvent, type LockHolder } from '../../../shared/server-api';
import { hasUnsavedText, retryAllEditors, subscribeToSavers } from '../editor/saver';
import { api, base } from './client';
import { connectionState, liveEndReason, onConnectionLost, resetConnection, updateConnection } from './connection';

export type AccessEvent = Extract<LiveEvent, { type: 'hello' | 'access' | 'ended' }>;
export type ChangedEvent = Extract<LiveEvent, { type: 'changed' }>;
export type LockEvent = Extract<LiveEvent, { type: 'lock' }>;

/** Try again this long after the connection broke. */
const RECONNECT_MS = 3000;
/** No heartbeat for this long: the connection is dead even if it still looks open. */
const SILENCE_MS = LIVE_HEARTBEAT_MS * 2 + 5000;
/** Changes of others arrive in bursts (one save per second while typing): reload at most this often. */
export const LIVE_RELOAD_MS = 1000;

const changeListeners = new Set<(event: ChangedEvent) => void>();
const lockListeners = new Set<(event: LockEvent) => void>();
const reconnectListeners = new Set<() => void>();

export function onLiveChange(listener: (event: ChangedEvent) => void): () => void {
  changeListeners.add(listener);
  return () => void changeListeners.delete(listener);
}

export function onLockChange(listener: (event: LockEvent) => void): () => void {
  lockListeners.add(listener);
  return () => void lockListeners.delete(listener);
}

/** After the connection came back: changes of others may have been missed. */
export function onReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener);
  return () => void reconnectListeners.delete(listener);
}

/** Opens the live connection for a Server World. Returns the function that ends it. */
export function startLive(worldId: string, serverAddress: string,
  onAccess: (event: AccessEvent) => void): () => void {
  resetConnection(worldId, serverAddress.replace(/^https?:\/\//, ''));
  let stopped = false;
  let greeted = false;
  let abort: AbortController | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let silence: ReturnType<typeof setTimeout> | undefined;

  const lost = () => {
    if (stopped) return;
    updateConnection({ online: false, whosHere: [] });
    abort?.abort();
    clearTimeout(silence);
    clearTimeout(retry);
    retry = setTimeout(() => void connect(), RECONNECT_MS);
  };

  const handle = (event: LiveEvent) => {
    if (stopped) return;
    if (event.type === 'ended') {
      stopped = true;
      onAccess(event);
      return;
    }
    if (event.type === 'hello' || event.type === 'access') onAccess(event);
    if (event.type === 'hello') {
      updateConnection({
        online: true, clientId: event.clientId, accountId: event.accountId, whosHere: event.whosHere,
        locks: new Map(Object.entries(event.locks)),
      });
      if (greeted) for (const listener of reconnectListeners) listener();
      greeted = true;
      if (event.access === 'write') retryAllEditors();
    } else if (event.type === 'whos_here') {
      updateConnection({ whosHere: event.whosHere });
    } else if (event.type === 'lock') {
      const locks = new Map(connectionState().locks);
      if (event.holder) locks.set(event.entryId, event.holder);
      else locks.delete(event.entryId);
      updateConnection({ locks });
      for (const listener of lockListeners) listener(event);
    } else if (event.type === 'changed') {
      for (const listener of changeListeners) listener(event);
    }
  };

  const connect = async () => {
    if (stopped) return;
    const controller = new AbortController();
    abort = controller;
    const watch = () => {
      clearTimeout(silence);
      silence = setTimeout(lost, SILENCE_MS);
    };
    try {
      watch();
      const response = await fetch(`${base}/api/worlds/${worldId}/live`, { signal: controller.signal });
      if (!response.ok && response.headers.get('content-type')?.startsWith('application/json')) {
        const data: ApiErrorBody | null = await response.json().catch(() => null);
        if (controller.signal.aborted) return;
        const reason = liveEndReason(data?.error?.code);
        if (reason) return handle({ type: 'ended', reason });
        throw new Error('no live connection');
      }
      if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('text/event-stream')) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error('no live connection');
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        watch();
        buffer += value;
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? '';
        for (const part of parts) {
          const data = /^data: (.*)$/m.exec(part)?.[1];
          if (data) handle(JSON.parse(data) as LiveEvent);
        }
      }
      throw new Error('live connection ended');
    } catch {
      if (abort === controller) lost();
    }
  };

  onConnectionLost(lost);
  const ping = setInterval(() => {
    if (connectionState().online) void api.ping(worldId).catch(() => undefined);
  }, LIVE_PING_MS);
  const stopWatchingText = subscribeToSavers(() => {
    const unsavedText = hasUnsavedText();
    if (unsavedText !== connectionState().unsavedText) updateConnection({ unsavedText });
  });
  void connect();

  return () => {
    stopped = true;
    abort?.abort();
    clearTimeout(retry);
    clearTimeout(silence);
    clearInterval(ping);
    stopWatchingText();
    onConnectionLost(null);
    resetConnection(null);
  };
}

/** Ends this program's Edit Locks, e.g. before the window closes. Text must be saved first. */
export async function releaseOwnLocks(): Promise<void> {
  const { worldId, clientId, locks, online } = connectionState();
  if (!worldId || !clientId || !online) return;
  const own = [...locks].filter(([, holder]) => holder.clientId === clientId).map(([entryId]) => entryId);
  await Promise.all(own.map((entryId) => api.releaseEntry(worldId, entryId).catch(() => undefined)));
}

/** Right after a Take Over: the lock is ours before the server's message arrives. */
export function assumeLock(entryId: string, writerName: string): void {
  const { accountId, clientId, locks } = connectionState();
  if (!clientId || !accountId) return;
  const holder: LockHolder = { clientId, accountId, writerName };
  updateConnection({ locks: new Map(locks).set(entryId, holder) });
}

