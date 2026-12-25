// Data exchanged with the standalone server (Server Mode, M6.2). The rest of what a
// World answers is the same as with the internal server (shared/api.ts).

/**
 * Raised only when an app and a server of different versions can no longer work
 * together. The app compares it when connecting ("Server needs update" / "Please update Builderr").
 */
export const INTERFACE_VERSION = 11;

/** Answered without signing in. */
export interface ServerInfo {
  interfaceVersion: number;
  /** A Test Server accepts only Test Builds (the app checks this). */
  testServer: boolean;
  /** False: only signing in is possible, no new Accounts. */
  registrationOpen: boolean;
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
  /** Creating and uploading. Always true for a Server Admin. */
  canCreateWorlds: boolean;
  /** After a reset: until then the server answers everything else with password_change_required. */
  mustChangePassword: boolean;
}

/** An Account as Server Admins see it in the Server Settings. */
export interface ManagedAccount extends Account {
  /** The setting itself. A Server Admin may create Worlds even while it is off. */
  canCreateWorlds: boolean;
  /** Set for a Deactivated Account. */
  deactivatedAt: string | null;
}

/** What a Server Admin can change about an Account. */
export interface ManagedAccountPatch {
  isServerAdmin?: boolean;
  canCreateWorlds?: boolean;
  deactivated?: boolean;
}

export interface ServerSettings {
  registrationOpen: boolean;
}

/** A finished backup in the backup folder. */
export interface ServerBackup {
  id: string;
  /** When it was started. */
  createdAt: string;
  /** Made with "Back up now", not by the schedule or before an update. */
  manual: boolean;
  /** Bytes. */
  size: number;
}

export interface ServerBackups {
  running: boolean;
  lastSuccess: string | null;
  /** The last backup failed if this is later than `lastSuccess`. */
  lastFailure: string | null;
  /** Newest first. */
  backups: ServerBackup[];
}

/** World Access: 'write' is "Can edit", 'read' is "Can read". */
export const WORLD_ACCESS = ['write', 'read'] as const;
export type WorldAccess = (typeof WORLD_ACCESS)[number];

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
  /** True for the Owner and a Server Admin. */
  canManageMembers: boolean;
  /** What the signed-in Account may do; always 'write' for the Owner and a Server Admin. */
  access: WorldAccess;
}

/** How long a Deleted World can be restored. */
export const DELETED_WORLD_DAYS = 30;

/** A World as Server Admins see it in the Server Settings. */
export interface ManagedWorld {
  id: string;
  /** The id if the World file cannot be read. */
  name: string;
  owner: AccountRef;
  /** Bytes of the whole folder, with images. */
  size: number;
  /** Null if the World file cannot be read. */
  lastEditedAt: string | null;
}

/** A Deleted World, for whoever can restore it: its Owner and Server Admins. */
export interface DeletedWorld extends Omit<ManagedWorld, 'lastEditedAt'> {
  deletedAt: string;
  /** Days begun until the server removes it for good. 0: with its next daily run. */
  daysLeft: number;
}

export interface ManagedWorlds {
  worlds: ManagedWorld[];
  deleted: DeletedWorld[];
}

export interface WorldMember extends AccountRef {
  access: WorldAccess;
  deactivated: boolean;
}

export interface WorldMembers {
  owner: AccountRef;
  /** Without the Owner. */
  members: WorldMember[];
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
  access: WorldAccess;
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

/** Why the server ends a live connection for good. Trying again is pointless. */
export type LiveEndReason = 'access_removed' | 'world_deleted' | 'account_deactivated' | 'signed_out';

/** Messages on the live connection, sent as `data: <JSON>`. */
export type LiveEvent =
  /** First message: this program, what it may do, the connected Accounts and all current Edit Locks. */
  | { type: 'hello'; clientId: string; accountId: string; access: WorldAccess; whosHere: AccountRef[]; locks: Record<string, LockHolder> }
  /** The World Access of this program's Account changed. With 'read', its Edit Locks have ended. */
  | { type: 'access'; access: WorldAccess }
  /** Last message: the Account can no longer use this World. */
  | { type: 'ended'; reason: LiveEndReason }
  /** The connected Accounts changed. Join with Edit Locks by accountId. */
  | { type: 'whos_here'; whosHere: AccountRef[] }
  /** Another program changed something. */
  | { type: 'changed'; scopes: LiveScope[]; entryId: string | null }
  /** An Edit Lock began, moved or ended. `previous` is the holder before, `by` who moved the Entry to the Trash. */
  | { type: 'lock'; entryId: string; holder: LockHolder | null; previous: LockHolder | null; reason: LockReason; by?: string };
