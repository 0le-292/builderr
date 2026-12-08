// Data exchanged with the standalone server (Server Mode, M6.2). The rest of what a
// World answers is the same as with the internal server (shared/api.ts).

/**
 * Raised only when an app and a server of different versions can no longer work
 * together. The app compares it when connecting ("Server needs update" / "Please update Builderr").
 */
export const INTERFACE_VERSION = 2;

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
