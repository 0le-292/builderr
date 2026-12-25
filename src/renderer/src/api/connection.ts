// What the interface knows about the connection to the server of the open Server World (M6.5):
// online or not, the Edit Locks, and whether changes are on their way. Without React, so the
// API client, the live connection and the screens can share it.

import { useSyncExternalStore } from 'react';
import type { ErrorCode } from '../../../shared/api';
import type { AccountRef, LiveEndReason, LockHolder } from '../../../shared/server-api';

// A disconnect can hide the final 'ended' event. Retry only transient failures.
// The server deliberately reports both missing and inaccessible worlds as world_not_found.
export function liveEndReason(code?: ErrorCode): LiveEndReason | undefined {
  switch (code) {
    case 'unauthorized':
    case 'password_change_required':
      return 'signed_out';
    case 'account_deactivated':
      return 'account_deactivated';
    case 'world_not_found':
    case 'forbidden':
      return 'access_removed';
  }
}

export type SyncStatus = 'unsaved' | 'saved' | 'saving' | 'offline';

export interface ConnectionState {
  /** Id of the open Server World, or null in a Local World. */
  worldId: string | null;
  /** How the server is named in messages (its address without "http://"). */
  serverName: string;
  online: boolean;
  /** This program, as the server knows it. Null until the first live message. */
  clientId: string | null;
  accountId: string | null;
  whosHere: readonly AccountRef[];
  locks: ReadonlyMap<string, LockHolder>;
  /** Changes sent and not yet answered, plus editor text not yet sent. */
  writing: number;
  unsavedText: boolean;
}

const EMPTY: ConnectionState = { worldId: null, serverName: '', online: true, clientId: null, accountId: null, whosHere: [], locks: new Map(), writing: 0, unsavedText: false };
let state = EMPTY;
const listeners = new Set<() => void>();

export function connectionState(): ConnectionState {
  return state;
}

export function subscribeToConnection(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function updateConnection(patch: Partial<ConnectionState>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

export function resetConnection(worldId: string | null, serverName = ''): void {
  state = { ...EMPTY, worldId, serverName };
  for (const listener of listeners) listener();
}

export function syncStatus(s: ConnectionState = state, hasDrafts = false): SyncStatus {
  if (!s.online) return 'offline';
  if (hasDrafts) return 'unsaved';
  return s.writing > 0 || s.unsavedText ? 'saving' : 'saved';
}

/** True for paths of the open Server World. */
export function isLiveWorldPath(path: string): boolean {
  if (state.worldId === null) return false;
  const prefix = `/api/worlds/${state.worldId}`;
  return path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`);
}

/** Who else holds the Edit Lock of this Entry, if anyone. */
export function otherHolder(entryId: string, s: ConnectionState = state): LockHolder | null {
  const holder = s.locks.get(entryId);
  return holder && holder.clientId !== s.clientId ? holder : null;
}

export function holdsLock(entryId: string, s: ConnectionState = state): boolean {
  const holder = s.locks.get(entryId);
  return !!holder && holder.clientId === s.clientId;
}

let lostHandler: (() => void) | null = null;

/** The live connection decides what happens when a request finds the server gone. */
export function onConnectionLost(handler: (() => void) | null): void {
  lostHandler = handler;
}

export function connectionLost(): void {
  if (state.worldId === null) return;
  if (state.online) updateConnection({ online: false });
  lostHandler?.();
}

export function useConnection(): ConnectionState {
  return useSyncExternalStore(subscribeToConnection, connectionState);
}
