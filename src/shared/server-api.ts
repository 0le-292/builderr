// Data exchanged with the standalone server (Server Mode, M6.2). The rest of what a
// World answers is the same as with the internal server (shared/api.ts).

/**
 * Raised only when an app and a server of different versions can no longer work
 * together. The app compares it when connecting ("Server needs update" / "Please update Builderr").
 */
export const INTERFACE_VERSION = 10;

/** Answered without signing in. */
export interface ServerInfo {
  interfaceVersion: number;
  /** A Test Server accepts only Test Builds (the app checks this). */
  testServer: boolean;
}

/** What others see of an Account. The email is only used to sign in. */
export interface AccountRef {
  id: string;
  writerName: string;
}

/** The signed-in Account. */
export interface Account extends AccountRef {
  email: string;
  isServerAdmin: boolean;
}

export interface SignInResult {
  /** The long-lived key the app sends as `Authorization: Bearer <token>`. */
  token: string;
  account: Account;
}

/** A Server World in the list of worlds. */
export interface ServerWorld {
  id: string;
  name: string;
  owner: AccountRef;
  /** True for the Owner and the Server Admin. */
  canManageMembers: boolean;
}

export interface WorldMembers {
  owner: AccountRef;
  /** Without the Owner. */
  members: AccountRef[];
}

export interface ConnectedServer {
  id: string;
  address: string;
  account: Account;
}

export interface ServerListing extends ConnectedServer {
  worlds: ServerWorld[];
  remembered: boolean;
  checking?: true;
  problem?: import('./api').ErrorCode;
}

export interface RemoteWorldLocation {
  serverId: string;
  address: string;
  writerName: string;
  canManageMembers: boolean;
}

export interface MovedWorldLocation {
  address: string;
  worldId: string;
  pending?: boolean;
}

export interface AuthorAssignment {
  authorId: string;
  accountId: string | null;
}

export const TRANSFER_CHUNK_BYTES = 2 * 1024 * 1024;
export const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

// --- Working at the same time (M6.5) ------------------------------------------------

/** Sent by the app with every request to a Server World: one id per running program. */
export const CLIENT_HEADER = 'x-builderr-client';

/** Without a sign of life (ping, request or reconnect) for this long, the program's Edit Locks end. */
export const LOCK_TIMEOUT_MS = 2 * 60_000;
/** How often the app sends a sign of life while a Server World is open. */
export const LIVE_PING_MS = 30_000;
/** How often the server writes into the live connection, so a dead one is noticed. */
export const LIVE_HEARTBEAT_MS = 15_000;

/** Who holds an Edit Lock: one program of one Account. */
export interface LockHolder {
  clientId: string;
  accountId: string;
  writerName: string;
}

/** What changed, so a program reloads only that. */
export type LiveScope = 'entry' | 'types' | 'relations' | 'trash' | 'world' | 'maps';

export type LockReason = 'claimed' | 'released' | 'taken_over' | 'expired' | 'trashed';

/** Messages on the live connection, sent as `data: <JSON>`. */
export type LiveEvent =
  /** First message: this program, the connected Accounts and all current Edit Locks. */
  | { type: 'hello'; clientId: string; accountId: string; whosHere: AccountRef[]; locks: Record<string, LockHolder> }
  /** The connected Accounts changed. Join with Edit Locks by accountId. */
  | { type: 'whos_here'; whosHere: AccountRef[] }
  /** Another program changed something. */
  | { type: 'changed'; scopes: LiveScope[]; entryId: string | null }
  /** An Edit Lock began, moved or ended. `previous` is the holder before, `by` who moved the Entry to the Trash. */
  | { type: 'lock'; entryId: string; holder: LockHolder | null; previous: LockHolder | null; reason: LockReason; by?: string };
