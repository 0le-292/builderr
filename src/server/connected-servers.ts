import { randomUUID } from 'node:crypto';
import type { Context } from 'hono';
import type { ApiErrorBody, CreateWorldInput, WorldInfo } from '../shared/api';
import {
  CLIENT_HEADER, INTERFACE_VERSION, UUID_PATTERN, type Account, type ConnectedServer,
  type ServerInfo, type ServerListing, type ServerWorld, type SignInResult,
} from '../shared/server-api';
import type { AppSettingsStore, StoredServer } from './app-settings';
import { WorldError } from './world-store';

export interface SessionProtection {
  encrypt: (token: string) => string | null;
  decrypt: (encrypted: string) => string | null;
}

/** The live connection of an open Server World (M6.5) stays open as long as the World is. */
const LIVE_STREAM = /^\/api\/worlds\/[^/]+\/live$/;

/** Large bodies: images (up to 100 MB each), the World ZIP and the server's last step of an upload. */
const LARGE_TRANSFER = /^\/api\/(?:worlds\/[^/]+\/(?:images(?:\/[^/]+)?|download)|uploads\/[^/]+\/finish)$/;

export function serverAddress(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new WorldError('server_address_invalid');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password
    || url.pathname !== '/' || url.search || url.hash) throw new WorldError('server_address_invalid');
  return url.origin;
}

export function checkServer(info: Pick<ServerInfo, 'interfaceVersion' | 'testServer'>, testBuild: boolean): void {
  if (!Number.isSafeInteger(info.interfaceVersion) || info.interfaceVersion < 0 || typeof info.testServer !== 'boolean') {
    throw new WorldError('server_unreachable');
  }
  if (info.testServer !== testBuild) throw new WorldError('test_server_mismatch');
  if (info.interfaceVersion < INTERFACE_VERSION) throw new WorldError('server_needs_update');
  if (info.interfaceVersion > INTERFACE_VERSION) throw new WorldError('app_needs_update');
}

export class ConnectedServers {
  private readonly liveTokens = new Map<string, string>();
  private readonly connecting = new Set<string>();
  /** This running program, for Edit Locks on the servers (M6.5). */
  readonly clientId = randomUUID();

  constructor(
    private readonly settings: AppSettingsStore,
    private readonly testBuild: boolean,
    private readonly protection?: SessionProtection,
  ) {}

  async probe(input: string): Promise<{ address: string; registrationOpen: boolean }> {
    const address = serverAddress(input);
    const info = await this.json<ServerInfo>(address, '/api/version');
    checkServer(info, this.testBuild);
    return { address, registrationOpen: info.registrationOpen };
  }

  async connect(input: string, credentials: { email: string; password: string; writerName?: string }): Promise<ConnectedServer> {
    const address = serverAddress(input);
    if (this.connecting.has(address)) {
      throw new WorldError('server_already_connected');
    }
    this.connecting.add(address);
    try {
      const saved = this.settings.get().servers.find((entry) => entry.address === address);
      await this.probe(address);
      const previousToken = saved && this.tokenFor(saved);
      if (previousToken) {
        const account = await this.json<Account>(address, '/api/account', 'GET', undefined, previousToken).catch((error) => {
          if (error instanceof WorldError && error.code === 'unauthorized') return null;
          throw error;
        });
        if (account) throw new WorldError('server_already_connected');
      }
      const { token, account } = await this.json<SignInResult>(
        address, credentials.writerName === undefined ? '/api/sessions' : '/api/accounts', 'POST', credentials,
      );
      const current = this.settings.get().servers.find((entry) => entry.address === address);
      if (current?.id !== saved?.id) throw new WorldError('server_unreachable');
      const server = { id: current?.id ?? randomUUID(), address, account };
      const protectedToken = this.protection?.encrypt(token) ?? null;
      const cachedWorlds = current?.account.id === account.id ? current.cachedWorlds : undefined;
      this.settings.saveServer({ ...server, protectedToken, cachedWorlds });
      this.liveTokens.set(server.id, token);
      return server;
    } finally {
      this.connecting.delete(address);
    }
  }

  session(id: string): { server: ConnectedServer; token: string } {
    const saved = this.settings.get().servers.find((server) => server.id === id);
    if (!saved) throw new WorldError('server_unreachable');
    const { address, account } = saved;
    const token = this.tokenFor(saved);
    if (!token) throw new WorldError('unauthorized');
    return { server: { id, address, account }, token };
  }

  private tokenFor({ id, protectedToken }: StoredServer) {
    return this.liveTokens.get(id) ?? (protectedToken && this.protection?.decrypt(protectedToken));
  }

  sessionAt(address: string): { server: ConnectedServer; token: string } {
    const saved = this.settings.get().servers.find((server) => server.address === address);
    if (!saved) throw new WorldError('server_unreachable');
    return this.session(saved.id);
  }

  list(): ServerListing[] {
    return this.settings.get().servers.map((saved) => ({ ...this.cachedListing(saved), checking: true }));
  }

  private cachedListing({ id, address, account, cachedWorlds, protectedToken }: StoredServer): ServerListing {
    return { id, address, account, worlds: cachedWorlds ?? [], remembered: !!protectedToken };
  }

  async refresh(id: string): Promise<ServerListing> {
    const saved = this.settings.get().servers.find((entry) => entry.id === id);
    if (!saved) throw new WorldError('server_unreachable');
    const token = this.tokenFor(saved);
    if (!token) return { ...this.cachedListing(saved), problem: 'unauthorized' };
    try {
      await this.probe(saved.address);
      const [account, worlds] = await Promise.all([
        this.json<Account>(saved.address, '/api/account', 'GET', undefined, token),
        this.json<ServerWorld[]>(saved.address, '/api/worlds', 'GET', undefined, token),
      ]);
      const current = this.settings.get().servers.find((entry) => entry.id === id);
      // A response under the old sign-in must never restore its worlds after re-signing in.
      if (!current || this.tokenFor(current) !== token) throw new WorldError('unauthorized');
      if (JSON.stringify([current.account, current.cachedWorlds]) !== JSON.stringify([account, worlds])) {
        this.settings.saveServer({ ...current, account, cachedWorlds: worlds });
      }
      return { ...this.cachedListing(current), account, worlds };
    } catch (error) {
      const current = this.settings.get().servers.find((entry) => entry.id === id);
      if (!current) throw new WorldError('server_unreachable');
      const problem = error instanceof WorldError ? error.code : 'server_unreachable';
      return { ...this.cachedListing(current), problem };
    }
  }

  /** Always removes the server from this installation, also if the server cannot be told. */
  async signOut(id: string): Promise<void> {
    const saved = this.settings.get().servers.find((entry) => entry.id === id);
    if (!saved) return;
    const token = this.tokenFor(saved);
    this.settings.forgetServer(id);
    this.liveTokens.delete(id);
    if (!token) return;
    try {
      await this.json(saved.address, '/api/sessions/current', 'DELETE', undefined, token);
    } catch (error) {
      if (!(error instanceof WorldError)) throw error;
    }
  }

  rename(id: string, writerName: string): Promise<Account> {
    return this.changeAccount(id, 'PATCH', '/api/account', { writerName });
  }

  changePassword(id: string, input: { currentPassword: string; newPassword: string }): Promise<Account> {
    return this.changeAccount(id, 'POST', '/api/account/password', input);
  }

  /** A request to the Server Settings, passed on as it is. */
  async serverSettings(id: string, method: string, suffix: string, body?: unknown): Promise<unknown> {
    const { server, token } = this.session(id);
    const path = `/api/server-settings${suffix}`;
    if (new URL(server.address + path).pathname !== path) throw new WorldError('invalid_input');
    return this.json(server.address, path, method, body, token);
  }

  /** Changes the own Account on the server and remembers the answer. */
  private async changeAccount(id: string, method: string, path: string, input: unknown): Promise<Account> {
    const { server, token } = this.session(id);
    const account = await this.json<Account>(server.address, path, method, input, token);
    const saved = this.settings.get().servers.find((entry) => entry.id === id);
    if (saved && this.tokenFor(saved) === token) this.settings.saveServer({ ...saved, account });
    return account;
  }

  async open(id: string, worldId: string): Promise<WorldInfo> {
    const { server, token } = this.session(id);
    await this.probe(server.address);
    const [account, listing, world] = await Promise.all([
      this.json<Account>(server.address, '/api/account', 'GET', undefined, token),
      this.json<ServerWorld[]>(server.address, '/api/worlds', 'GET', undefined, token),
      this.json<WorldInfo>(server.address, `/api/worlds/${worldId}`, 'GET', undefined, token),
    ]);
    const row = listing.find((entry) => entry.id === worldId);
    if (!row) throw new WorldError('world_not_found');
    return {
      ...world,
      id: `${id}~${worldId}`,
      path: '',
      remote: {
        serverId: id, address: server.address, writerName: account.writerName,
        canManageMembers: row.canManageMembers, access: row.access,
      },
    };
  }

  async create(id: string, input: Omit<CreateWorldInput, 'parentDir'>): Promise<WorldInfo> {
    const { server, token } = this.session(id);
    await this.probe(server.address);
    const world = await this.json<WorldInfo>(server.address, '/api/worlds', 'POST', input, token);
    return this.open(id, world.id);
  }

  async proxyWorld(c: Context, serverId: string, worldId: string, suffix: string): Promise<Response> {
    const method = c.req.method;
    if (suffix === '/close' && method === 'POST') return c.body(null, 204);
    if (!suffix && method === 'GET') return c.json(await this.open(serverId, worldId));
    const { server, token } = this.session(serverId);
    const prefix = `/api/worlds/${worldId}`;
    const path = prefix + suffix;
    if (new URL(server.address + path).pathname !== path) throw new WorldError('invalid_input');
    const query = new URL(c.req.url).search;
    const headers = new Headers();
    const type = c.req.header('content-type');
    if (type) headers.set('content-type', type);
    headers.set('x-builderr-installation', this.settings.author().id);
    headers.set(CLIENT_HEADER, this.clientId);
    const body = method === 'GET' || method === 'HEAD' ? undefined : c.req.raw.body ?? undefined;
    const response = await this.request(server.address, path + query,
      { method, headers, body, signal: c.req.raw.signal, ...(body ? { duplex: 'half' } : {}) }, token);
    if (!suffix && method === 'PATCH' && response.ok) {
      await response.body?.cancel();
      return c.json(await this.open(serverId, worldId));
    }

    // Only serve expected media from the app's origin. Never relay arbitrary server headers.
    const media = response.headers.get('content-type')?.split(';')[0];
    const validImage = /^\/images\/[0-9a-f-]+$/.test(suffix)
      && ['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(media ?? '');
    const validZip = suffix === '/download' && media === 'application/zip';
    const validLive = suffix === '/live' && method === 'GET' && media === 'text/event-stream';
    const responseHeaders = new Headers({ 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
    if (media === 'application/json' || validImage || validZip || validLive) responseHeaders.set('content-type', media!);
    else if (response.body) {
      await response.body.cancel();
      throw new WorldError('server_unreachable');
    }
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  }

  async json<T>(
    address: string, path: string, method = 'GET', body?: unknown, token?: string,
  ): Promise<T> {
    const response = await this.request(address, path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }, token);
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const { code = 'server_unreachable', ...details } = (data as Partial<ApiErrorBody> | null)?.error ?? {};
      throw new WorldError(code, details);
    }
    if (data === null) throw new WorldError('server_unreachable');
    return data as T;
  }

  async request(address: string, path: string, init: RequestInit, token?: string): Promise<Response> {
    // Normalize neither credentials nor API paths across redirects.
    const url = new URL(address + path);
    if (url.origin !== address || !url.pathname.startsWith('/api/')) throw new WorldError('invalid_input');
    const headers = new Headers(init.headers);
    if (token) headers.set('authorization', `Bearer ${token}`);
    if (url.pathname !== '/api/version') {
      headers.set('x-builderr-test', String(this.testBuild));
      headers.set('x-builderr-interface', String(INTERFACE_VERSION));
    }
    const live = LIVE_STREAM.test(url.pathname);
    const timeout = live ? null : AbortSignal.timeout(LARGE_TRANSFER.test(url.pathname) ? 30 * 60_000 : 25_000);
    const signal = !timeout ? init.signal ?? undefined : init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    try {
      const response = await fetch(url, { ...init, headers, signal, redirect: 'manual' });
      if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        throw new WorldError('server_unreachable');
      }
      return response;
    } catch {
      throw new WorldError('server_unreachable');
    }
  }
}

export function remoteWorldKey(key: string) {
  const [serverId, worldId, extra] = key.split('~');
  return !extra && UUID_PATTERN.test(serverId ?? '') && UUID_PATTERN.test(worldId ?? '')
    ? { serverId: serverId!, worldId: worldId! } : null;
}
