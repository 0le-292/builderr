// The standalone server (Server Mode, ADR 0001): the same World routes as inside the app,
// plus Accounts and rights. It keeps everything in one data folder and has no Electron code.

import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { WorldInfo } from '../../shared/api';
import {
  INTERFACE_VERSION, UUID_PATTERN, WORLD_ACCESS,
  type Account, type ManagedAccountPatch, type ServerInfo, type ServerSettings, type WorldAccess,
} from '../../shared/server-api';
import { accountWritingAuthor } from '../author-list';
import { asUpdateInput, fail, onError, readJson } from '../http';
import { viewStores, worldContentRoutes } from '../world-routes';
import { WorldError, WorldStore } from '../world-store';
import { Accounts } from './accounts';
import { Backups, defaultBackupOptions } from './backup';
import { LiveHub } from './live';
import { holderOf, isReading, liveRoutes, suffixOf } from './live-routes';
import { openServerDb, SERVER_DB_FILE_NAME } from './db';
import { transferRoutes } from './transfers';
import { DAY_MS, ServerWorlds, WORLDS_DIR_NAME } from './worlds';

export interface ServerAppOptions {
  /** Server database and Worlds live here. */
  dataDir: string;
  testServer?: boolean;
  /** Clock and sweep interval of the Edit Locks; tests replace them. */
  live?: LiveHub;
  /** Shared with the schedule. */
  backups?: Backups;
}

/**
 * With "Can read", everything but reading is refused, so a route added later is closed by itself.
 * Only the Author's own Favorites, own views and the sign of life stay open.
 */
const OPEN_TO_READERS = new RegExp(`^(?:${[
  '(?:PUT|DELETE) /entries/[^/]+/favorite',
  'PUT /entries/[^/]+/(?:network-view|family-tree|structure)',
  'POST /entries/[^/]+/structure-network',
  'POST /live/ping',
].join('|')})$`);

/** All an Account can do between a password reset and setting its own password. */
const OPEN_BEFORE_PASSWORD_CHANGE = new Set(['GET /api/account', 'POST /api/account/password', 'DELETE /api/sessions/current']);

type Env = { Variables: { account: Account; token: string } };

export function createServerApp(options: ServerAppOptions) {
  mkdirSync(options.dataDir, { recursive: true });
  const db = openServerDb(join(options.dataDir, SERVER_DB_FILE_NAME));
  const accounts = new Accounts(db);
  const worlds = new WorldStore();
  const serverWorlds = new ServerWorlds(db, accounts, worlds, join(options.dataDir, WORLDS_DIR_NAME));
  const live = options.live ?? new LiveHub();
  const backups = options.backups ?? new Backups(defaultBackupOptions(options.dataDir));
  const app = new Hono<Env>();
  // The server opens Worlds by itself. One that is closed under a request was deleted meanwhile.
  app.onError((error, c) => onError(
    error instanceof WorldError && error.code === 'world_not_open' ? new WorldError('world_not_found') : error, c,
  ));

  live.watchStanding((worldId, accountId, token) => {
    const account = accounts.managed(accountId);
    if (account.deactivatedAt) return 'account_deactivated';
    if (account.mustChangePassword || (token !== undefined && !accounts.bySession(token))) return 'signed_out';
    return serverWorlds.standing(worldId, account);
  });

  const testServer = options.testServer === true;
  app.get('/api/version', (c) => c.json<ServerInfo>({
    interfaceVersion: INTERFACE_VERSION, testServer, registrationOpen: accounts.registrationOpen(),
  }));

  app.use('/api/*', async (c, next) => {
    const build = c.req.header('x-builderr-test');
    const version = c.req.header('x-builderr-interface');
    if (build !== undefined && build !== String(testServer)) return fail(c, 'test_server_mismatch', 403);
    if (version !== undefined && version !== String(INTERFACE_VERSION)) {
      return fail(c, Number(version) < INTERFACE_VERSION ? 'app_needs_update' : 'server_needs_update', 409);
    }
    await next();
  });

  // Registering and signing in are open to anyone who can reach the server, so their bodies stay small.
  const small = bodyLimit({ maxSize: 16 * 1024, onError: (c) => fail(c, 'invalid_input', 413) });
  app.post('/api/accounts', small, async (c) => {
    const input = await readStrings(c, ['writerName', 'email', 'password']);
    return input ? c.json(await accounts.register(input), 201) : fail(c, 'invalid_input');
  });

  app.post('/api/sessions', small, async (c) => {
    const input = await readStrings(c, ['email', 'password']);
    return input ? c.json(await accounts.signIn(input), 201) : fail(c, 'invalid_input');
  });

  // --- Everything below needs a sign-in ------------------------------------------
  // The three checks look everything up again on each call. A body can take as long as its sender
  // likes, and rights may change meanwhile: whoever waits for one asks again before changing anything.
  const requireAccount = (c: Context<Env>): Account => {
    const account = accounts.bySession(c.get('token'));
    if (!account) throw new WorldError('unauthorized');
    if (account.mustChangePassword && !OPEN_BEFORE_PASSWORD_CHANGE.has(`${c.req.method} ${c.req.path}`)) {
      throw new WorldError('password_change_required');
    }
    c.set('account', account);
    return account;
  };
  const requireServerAdmin = (c: Context<Env>): void => {
    if (!requireAccount(c).isServerAdmin) throw new WorldError('forbidden');
  };
  const requireWorldAccess = (c: Context<Env>): { account: Account; access: WorldAccess } => {
    const account = requireAccount(c);
    const access = serverWorlds.openFor(c.req.param('id')!, account);
    const suffix = suffixOf(c);
    if (access === 'read' && (isReading(c) ? suffix === '/download' : !OPEN_TO_READERS.test(`${c.req.method} ${suffix}`))) {
      throw new WorldError('forbidden');
    }
    return { account, access };
  };

  app.use('/api/*', async (c, next) => {
    c.set('token', /^Bearer (.+)$/.exec(c.req.header('authorization') ?? '')?.[1] ?? '');
    requireAccount(c);
    await next();
  });

  app.get('/api/account', (c) => c.json(c.get('account')));
  app.delete('/api/sessions/current', (c) => {
    accounts.signOut(c.get('token'));
    live.recheck();
    return c.body(null, 204);
  });

  app.patch('/api/account', async (c) => {
    const input = await readStrings(c, ['writerName']);
    if (!input) return fail(c, 'invalid_input');
    const account = accounts.rename(requireAccount(c), input.writerName);
    serverWorlds.refreshWriterNames();
    live.accountRenamed(account);
    return c.json(account);
  });
  app.post('/api/account/password', small, async (c) => {
    const input = await readStrings(c, ['currentPassword', 'newPassword']);
    if (!input) return fail(c, 'invalid_input');
    const account = await accounts.changePassword(c.get('token'), input);
    live.recheck();
    return c.json(account);
  });
  app.get('/api/accounts', (c) => c.json(c.req.query('for') === 'upload' ? accounts.all() : accounts.search(c.req.query('q') ?? '')));

  // --- Server Settings, for Server Admins ------------------------------------------
  app.use('/api/server-settings/*', async (c, next) => {
    requireServerAdmin(c);
    await next();
  });
  const settings = (): ServerSettings => ({ registrationOpen: accounts.registrationOpen() });
  app.get('/api/server-settings', (c) => c.json(settings()));
  app.patch('/api/server-settings', async (c) => {
    const body = await readJson(c);
    if (typeof body?.registrationOpen !== 'boolean') return fail(c, 'invalid_input');
    requireServerAdmin(c);
    accounts.setRegistrationOpen(body.registrationOpen);
    return c.json(settings());
  });
  app.get('/api/server-settings/accounts', (c) => c.json(accounts.allManaged()));
  app.patch('/api/server-settings/accounts/:accountId', async (c) => {
    const patch = asAccountPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    requireServerAdmin(c);
    const id = c.req.param('accountId');
    if (patch.deactivated) serverWorlds.requireOwnsNone(id);
    const account = accounts.update(id, patch);
    live.recheck();
    return c.json(account);
  });
  /** The new password is only ever in this answer. */
  app.post('/api/server-settings/accounts/:accountId/reset-password', async (c) => {
    const password = await accounts.resetPassword(c.req.param('accountId'));
    live.recheck();
    return c.json({ password });
  });

  app.get('/api/server-settings/worlds', async (c) => c.json(await serverWorlds.managed()));
  app.get('/api/server-settings/backups', async (c) => c.json(await backups.state()));
  /** Answers at once, since a backup may take minutes. The state tells when it is done. */
  app.post('/api/server-settings/backups', async (c) => {
    if (!backups.start({ manual: true })) return fail(c, 'backup_running', 409);
    return c.json(await backups.state(), 202);
  });

  // --- Worlds --------------------------------------------------------------------
  /** Where a World lies on the server is nobody's business. */
  const withoutPath = (world: WorldInfo): WorldInfo => ({ ...world, path: '' });

  app.get('/api/worlds', (c) => c.json(serverWorlds.list(c.get('account'))));
  app.post('/api/worlds', async (c) => {
    const input = await readStrings(c, ['name', 'eraSuffix', 'present']);
    if (!input) return fail(c, 'invalid_input');
    return c.json(withoutPath(serverWorlds.create(requireAccount(c), input)), 201);
  });

  // Deleting and handing over change only the server database. They stand before the routes that
  // open the World file, so both work for a damaged one too.
  // Both confirmation dialogs need the Owner and Members from the same server database.
  app.get('/api/worlds/:id/members', (c) => c.json(serverWorlds.members(c.req.param('id'), c.get('account'))));
  app.delete('/api/worlds/:id', async (c) => {
    const id = c.req.param('id');
    serverWorlds.requireManager(id, c.get('account'));
    const input = await readStrings(c, ['name']);
    if (!input) return fail(c, 'invalid_input');
    // In this order: new requests are refused, the open programs hear why, only then the file closes.
    serverWorlds.delete(id, requireAccount(c), input.name);
    live.recheck();
    worlds.close(id);
    return c.body(null, 204);
  });
  app.put('/api/worlds/:id/owner', async (c) => {
    const id = c.req.param('id');
    serverWorlds.requireManager(id, c.get('account'));
    const input = await readStrings(c, ['accountId']);
    if (!input) return fail(c, 'invalid_input');
    const world = serverWorlds.setOwner(id, requireAccount(c), input.accountId);
    live.recheck();
    // Open programs ask again who may manage the World.
    live.changed(id, ['world'], null, null);
    return c.json(world);
  });
  app.get('/api/deleted-worlds', async (c) => c.json(await serverWorlds.deletedOf(c.get('account'))));
  app.post('/api/deleted-worlds/:id/restore', (c) => c.json(serverWorlds.restore(c.req.param('id'), c.get('account'))));

  // Every other request about one World passes here first (this also matches /api/worlds/:id itself).
  app.use('/api/worlds/:id/*', async (c, next) => {
    const { account, access } = requireWorldAccess(c);
    // A change is stored under the Account's id, which the World's Author List has to know.
    // From someone who only reads, that is just a Favorite.
    if (!isReading(c) && (access === 'write' || suffixOf(c).endsWith('/favorite'))) {
      accountWritingAuthor(account).register(worlds.db(c.req.param('id')));
    }
    await next();
  });
  // Edit Locks and the live connection (M6.5) wrap every World route below.
  app.route('/', liveRoutes(live, worlds, requireWorldAccess));

  app.get('/api/worlds/:id', (c) => c.json(withoutPath(worlds.info(c.req.param('id')))));
  app.patch('/api/worlds/:id', async (c) => {
    const patch = asUpdateInput(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    const { account } = requireWorldAccess(c);
    if (patch.allowAiAccess !== undefined) serverWorlds.requireManager(c.req.param('id'), account);
    return c.json(withoutPath(worlds.update(c.req.param('id'), patch, account.id)));
  });

  app.put('/api/worlds/:id/members/:accountId', async (c) => {
    // Without a body: just add. Anything not understood is refused, never taken as "Can edit".
    const body = await c.req.text() ? await readJson(c) : {};
    const access = WORLD_ACCESS.find((value) => value === body?.access);
    if (!body || (body.access !== undefined && !access)) return fail(c, 'invalid_input');
    const members = serverWorlds.setMember(c.req.param('id'), requireWorldAccess(c).account, c.req.param('accountId'), access);
    live.recheck();
    return c.json(members);
  });
  app.delete('/api/worlds/:id/members/:accountId', (c) => {
    const members = serverWorlds.removeMember(c.req.param('id'), c.get('account'), c.req.param('accountId'));
    live.recheck();
    return c.json(members);
  });

  const transfers = transferRoutes(join(options.dataDir, 'transfers'), accounts, worlds, serverWorlds);
  app.route('/', transfers.app);

  const accountOf = (c: Context) => c.get('account') as Account;
  app.route('/', worldContentRoutes({
    worlds,
    // Asked for right before every change, so also after its body arrived.
    authorId: (c) => requireWorldAccess(c).account.id,
    familySession: (c) => ({ hub: live, holder: holderOf(c), worldId: c.req.param('id')! }),
    views: (c) => {
      const installation = c.req.header('x-builderr-installation') ?? '';
      return viewStores(join(options.dataDir, 'views', accountOf(c).id,
        UUID_PATTERN.test(installation) ? installation : 'default'));
    },
  }));

  serverWorlds.removeExpired();
  const removal = setInterval(() => {
    // Never while a backup is copying the same folders.
    void backups.idle().then(() => { if (db.isOpen) serverWorlds.removeExpired(); })
      .catch((error) => console.error('Could not remove Deleted Worlds', error));
  }, DAY_MS).unref();

  return {
    app,
    worlds,
    live,
    close: () => {
      clearInterval(removal);
      transfers.close();
      live.close();
      worlds.closeAll();
      if (db.isOpen) db.close();
    },
  };
}

function asAccountPatch(body: Record<string, unknown> | null): ManagedAccountPatch | null {
  if (!body) return null;
  const patch: ManagedAccountPatch = {};
  for (const key of ['isServerAdmin', 'canCreateWorlds', 'deactivated'] as const) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== 'boolean') return null;
    patch[key] = value;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

/** The body's values for `keys`, if every one of them is text. */
async function readStrings<K extends string>(c: Context, keys: readonly K[]): Promise<Record<K, string> | null> {
  const body = await readJson(c);
  if (!body || !keys.every((k) => typeof body[k] === 'string')) return null;
  return Object.fromEntries(keys.map((k) => [k, body[k]])) as Record<K, string>;
}
