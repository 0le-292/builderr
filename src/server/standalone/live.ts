// Working at the same time on a Server World (M6.5): Edit Locks and the live connection
// that tells every open program what others changed. Lives only in memory (spec M6):
// a restart of the server ends all Edit Locks.

import {
  LIVE_HEARTBEAT_MS, LOCK_TIMEOUT_MS,
  type AccountRef, type LiveEvent, type LiveScope, type LockHolder, type LockReason,
} from '../../shared/server-api';

type Send = (event: LiveEvent) => void;

interface Listener {
  worldId: string;
  holder: LockHolder;
  send: Send;
  stop: () => void;
}

export const sameHolder = (a: LockHolder, b: LockHolder) => a.clientId === b.clientId && a.accountId === b.accountId;

export class LiveHub {
  /** Last sign of life per program and World. */
  private readonly lastSeen = new Map<string, number>();
  /** Edit Locks per World: Entry id → holder. */
  private readonly locks = new Map<string, Map<string, LockHolder>>();
  private readonly listeners = new Set<Listener>();
  private readonly sweeper: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly now: () => number = Date.now, sweepEveryMs: number | null = 10_000) {
    if (sweepEveryMs !== null) {
      this.sweeper = setInterval(() => this.sweep(), sweepEveryMs);
      this.sweeper.unref();
    }
  }

  /** A request, ping or (re)connect of this program. */
  touch(worldId: string, holder: LockHolder): void {
    this.lastSeen.set(key(worldId, holder), this.now());
  }

  accountRenamed({ id, writerName }: AccountRef): void {
    const affectedWorlds = new Set<string>();
    for (const listener of this.listeners) {
      if (listener.holder.accountId !== id || listener.holder.writerName === writerName) continue;
      listener.holder = { ...listener.holder, writerName };
      affectedWorlds.add(listener.worldId);
    }
    for (const worldId of affectedWorlds) this.broadcastWhosHere(worldId);
  }

  /** The live connection of one program to one World. Returns the function that ends it. */
  subscribe(worldId: string, holder: LockHolder, send: Send, stop: () => void): () => void {
    this.touch(worldId, holder);
    const arrived = !this.hasAccount(worldId, holder.accountId);
    for (const previous of this.listeners) {
      if (previous.worldId !== worldId || !sameHolder(previous.holder, holder)) continue;
      this.listeners.delete(previous);
      previous.stop();
    }
    const listener: Listener = { worldId, holder, send, stop };
    this.listeners.add(listener);
    send({
      type: 'hello', clientId: holder.clientId, accountId: holder.accountId,
      whosHere: this.whosHere(worldId), locks: Object.fromEntries(this.worldLocks(worldId)),
    });
    if (arrived) this.broadcastWhosHere(worldId, listener);
    return () => {
      if (this.listeners.delete(listener) && !this.hasAccount(worldId, holder.accountId)) this.broadcastWhosHere(worldId);
    };
  }

  holder(worldId: string, entryId: string): LockHolder | null {
    return this.locks.get(worldId)?.get(entryId) ?? null;
  }

  /** Takes the Edit Lock if it is free or already this program's. Returns the other holder if not. */
  claim(worldId: string, entryId: string, holder: LockHolder): LockHolder | null {
    const current = this.holder(worldId, entryId);
    if (current && !sameHolder(current, holder)) return current;
    // A new name (renamed Account) still counts as the same holder.
    if (!current || current.writerName !== holder.writerName) this.set(worldId, entryId, holder, 'claimed');
    return null;
  }

  /** Ends the Edit Lock if this program holds it (page left, World closed). */
  release(worldId: string, entryId: string, holder: LockHolder): void {
    const current = this.holder(worldId, entryId);
    if (current && sameHolder(current, holder)) this.set(worldId, entryId, null, 'released');
  }

  /** Take Over: the Edit Lock moves to `holder`, whoever had it. */
  takeOver(worldId: string, entryId: string, holder: LockHolder): void {
    const current = this.holder(worldId, entryId);
    if (current && sameHolder(current, holder)) return;
    this.set(worldId, entryId, holder, current ? 'taken_over' : 'claimed');
  }

  /** The Entry went into the Trash: whoever wrote in it loses the Edit Lock. */
  trashed(worldId: string, entryId: string, by: LockHolder): void {
    if (this.holder(worldId, entryId)) this.set(worldId, entryId, null, 'trashed', by.writerName);
  }

  /** Tells every other program on the World what changed. */
  changed(worldId: string, scopes: LiveScope[], entryId: string | null, from: string | null): void {
    this.broadcast(worldId, { type: 'changed', scopes, entryId }, (listener) => listener.holder.clientId === from);
  }

  /** Closes silent connections and ends their Edit Locks after LOCK_TIMEOUT_MS. */
  sweep(): void {
    const limit = this.now() - LOCK_TIMEOUT_MS;
    const expired = (worldId: string, holder: LockHolder) => (this.lastSeen.get(key(worldId, holder)) ?? -Infinity) <= limit;
    const expiredListeners: Listener[] = [];
    for (const listener of this.listeners) {
      if (!expired(listener.worldId, listener.holder)) continue;
      this.listeners.delete(listener);
      listener.stop();
      expiredListeners.push(listener);
    }
    for (const [worldId, locks] of this.locks) {
      for (const [entryId, holder] of locks) {
        if (expired(worldId, holder)) this.set(worldId, entryId, null, 'expired');
      }
    }
    const affectedWorlds = new Set<string>();
    for (const { worldId, holder } of expiredListeners) {
      if (!this.hasAccount(worldId, holder.accountId)) affectedWorlds.add(worldId);
    }
    for (const worldId of affectedWorlds) this.broadcastWhosHere(worldId);
    for (const [program, seen] of this.lastSeen) if (seen <= limit) this.lastSeen.delete(program);
  }

  close(): void {
    clearInterval(this.sweeper);
    const listeners = [...this.listeners];
    this.listeners.clear();
    for (const listener of listeners) listener.stop();
  }

  private whosHere(worldId: string): AccountRef[] {
    const accounts = new Map<string, AccountRef>();
    for (const listener of this.listeners) {
      if (listener.worldId !== worldId) continue;
      const { accountId, writerName } = listener.holder;
      accounts.set(accountId, { id: accountId, writerName });
    }
    return [...accounts.values()];
  }

  private hasAccount(worldId: string, accountId: string): boolean {
    for (const listener of this.listeners) {
      if (listener.worldId === worldId && listener.holder.accountId === accountId) return true;
    }
    return false;
  }

  private broadcastWhosHere(worldId: string, except?: Listener): void {
    this.broadcast(worldId, { type: 'whos_here', whosHere: this.whosHere(worldId) }, (listener) => listener === except);
  }

  private worldLocks(worldId: string): Map<string, LockHolder> {
    let locks = this.locks.get(worldId);
    if (!locks) {
      locks = new Map();
      this.locks.set(worldId, locks);
    }
    return locks;
  }

  private set(worldId: string, entryId: string, holder: LockHolder | null, reason: LockReason, by?: string): void {
    const locks = this.worldLocks(worldId);
    const previous = locks.get(entryId) ?? null;
    if (holder) locks.set(entryId, holder);
    else locks.delete(entryId);
    this.broadcast(worldId, { type: 'lock', entryId, holder, previous, reason, ...(by === undefined ? {} : { by }) });
  }

  private broadcast(worldId: string, event: LiveEvent, skip?: (listener: Listener) => boolean): void {
    for (const listener of this.listeners) {
      if (listener.worldId !== worldId || skip?.(listener)) continue;
      try {
        listener.send(event);
      } catch {
        // A connection that broke while sending goes away with its own cleanup.
      }
    }
  }
}

const key = (worldId: string, holder: LockHolder) => `${worldId}/${holder.accountId}/${holder.clientId}`;

/** The live connection as an event stream, with a heartbeat so a dead connection is noticed. */
export function liveStream(
  hub: LiveHub, worldId: string, holder: LockHolder, signal: AbortSignal, heartbeatMs = LIVE_HEARTBEAT_MS,
): Response {
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const write = (text: string) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      const unsubscribe = hub.subscribe(worldId, holder, (event) => write(`data: ${JSON.stringify(event)}\n\n`), () => stop());
      // Without it, a connection whose network is gone would look open for many minutes.
      const heartbeat = setInterval(() => write(': ping\n\n'), heartbeatMs);
      stop = () => {
        if (!open) return;
        open = false;
        clearInterval(heartbeat);
        unsubscribe();
        signal.removeEventListener('abort', stop);
        try {
          controller.close();
        } catch {
          // Already closed by the reader.
        }
      };
      signal.addEventListener('abort', stop);
      if (signal.aborted) stop();
    },
    cancel() {
      stop();
    },
  });
  return new Response(body, {
    headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}
