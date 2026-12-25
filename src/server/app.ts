// The internal server (ADR 0001). The interface gets all data through these
// routes. It has no Electron code, so the same server can later run on a VPS
// (Server Mode); only the parts that use local folders will change there.

import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { createHmac, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppState, CreateWorldInput, RecentWorld, WorldInfo } from '../shared/api';
import { APPEARANCE_TOGGLES, DISCARDED_LIST_MODES, LINK_SUGGESTION_STYLES, storedAccent, type AppearancePreferences } from '../shared/accent-colors';
import { THEMES } from '../shared/design.generated';
import { UUID_PATTERN, type DeletedWorld, type ServerWorld } from '../shared/server-api';
import { checkAuthorName } from '../shared/validation';
import { AiAccess } from './ai-access';
import { AppSettingsStore, asLayout, dashboardPreferences, validAiAccess } from './app-settings';
import type { AppUpdates } from './app-updates';
import { localWritingAuthor } from './author-list';
import { asUpdateInput, fail, onError, readJson } from './http';
import { readClipboardImageFile } from './image-files';
import { ConnectedServers, remoteWorldKey, type SessionProtection } from './connected-servers';
import { LocalTransfer } from './local-transfer';
import { parseAssignments } from './transfer-files';
import { movedLocationAt } from './world-move';
import { WorldStore } from './world-store';
import { viewStores, worldContentRoutes } from './world-routes';

export interface ServerOptions {
  /** Folder for this installation's settings. */
  appDataDir: string;
  /** Suggested parent folder for new Worlds. */
  defaultWorldsDir: string;
  /** Secret every request must carry. Keeps other programs and websites on this PC out. */
  token: string;
  testBuild?: boolean;
  sessionProtection?: SessionProtection;
  /** Built interface to serve at "/". Not set in development and tests. */
  rendererDir?: string;
  /** Extra origin allowed to call the API (the Vite dev server during development). */
  devOrigin?: string;
  appUpdates?: (settings: AppSettingsStore) => AppUpdates;
}

export function createApp(options: ServerOptions) {
  const settings = new AppSettingsStore(options.appDataDir);
  const updates = options.appUpdates?.(settings);
  const views = viewStores(options.appDataDir);
  const worlds = new WorldStore();
  const author = () => localWritingAuthor(settings.author());
  const servers = new ConnectedServers(settings, options.testBuild === true, options.sessionProtection);
  const transfer = new LocalTransfer(worlds, servers);
  const app = new Hono();
  const clipboardSalt = randomBytes(32);
  const localClipboardSources = new Map<string, { id: string; path: string }>();
  const withClipboardSource = (world: WorldInfo): WorldInfo => {
    // Two copies of a World can have the same database ID. Keep their folders distinct
    // without sharing local paths through the system clipboard or relying on My worlds.
    const clipboardSourceId = createHmac('sha256', clipboardSalt).update(world.id).update('\0').update(world.path).digest('hex');
    localClipboardSources.set(clipboardSourceId, { id: world.id, path: world.path });
    return { ...world, clipboardSourceId };
  };

  // --- Access: only the app itself may talk to this server ---------------------
  app.use('*', async (c, next) => {
    if (options.devOrigin && c.req.header('origin') === options.devOrigin) {
      c.header('Access-Control-Allow-Origin', options.devOrigin);
      c.header('Access-Control-Allow-Headers', 'authorization, content-type');
      c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
      if (c.req.method === 'OPTIONS') return c.body(null, 204);
    }
    // Blocks "DNS rebinding": a website pretending to be 127.0.0.1.
    const host = c.req.header('host') ?? '';
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return fail(c, 'unauthorized', 401);
    if (c.req.header('authorization') !== `Bearer ${options.token}`) return fail(c, 'unauthorized', 401);
    await next();
  });

  app.onError(onError);

  // --- Installation ------------------------------------------------------------
  const appState = (): AppState => {
    const s = settings.get();
    const recentWorlds: RecentWorld[] = s.recentWorlds.map((w) => ({
      ...w,
      available: WorldStore.looksLikeWorld(w.path),
      moved: movedLocationAt(w.path),
    }));
    return {
      authorName: s.authorName,
      ...settings.appearance(),
      recentWorlds,
      lastWorldPath: s.lastWorldPath,
      defaultWorldsDir: options.defaultWorldsDir,
      layout: s.layout,
      dashboard: s.dashboard,
    };
  };

  const ai = new AiAccess(settings, async (id, params) => {
    const response = await app.request(`/api/worlds/${id}/ai-access?${params}`, {
      headers: { host: '127.0.0.1', authorization: `Bearer ${options.token}` },
    });
    if (!response.ok) throw new Error('World unavailable');
    const result = await response.json() as { text?: unknown; isError?: boolean };
    if (typeof result.text !== 'string') throw new Error('Invalid query response');
    return { text: result.text, isError: result.isError };
  }, options.sessionProtection);

  app.get('/api/app/ai-access', (c) => c.json(ai.state()));
  app.put('/api/app/ai-access', async (c) => {
    const body = await readJson(c);
    if (!body || !validAiAccess(body)) return fail(c, 'invalid_input');
    const { enabled, port, otherDevices } = body;
    try {
      await ai.configure({ enabled, port, otherDevices }, body.rotate === true);
      return c.json(ai.state());
    } catch {
      return fail(c, 'internal', 500);
    }
  });

  app.get('/api/app', (c) => c.json(appState()));

  app.patch('/api/app/appearance', async (c) => {
    const body = await readJson(c);
    if (!body) return fail(c, 'invalid_input');
    const patch: Partial<AppearancePreferences> = {};
    if ('theme' in body) {
      const theme = THEMES.find((theme) => theme === body.theme);
      if (!theme) return fail(c, 'invalid_input');
      patch.theme = theme;
    }
    if ('accent' in body) patch.accent = storedAccent(body.accent);
    if ('discardedEntriesInLists' in body) {
      const mode = DISCARDED_LIST_MODES.find((value) => value === body.discardedEntriesInLists);
      if (!mode) return fail(c, 'invalid_input');
      patch.discardedEntriesInLists = mode;
    }
    if ('linkSuggestionStyle' in body) {
      const style = LINK_SUGGESTION_STYLES.find((value) => value === body.linkSuggestionStyle);
      if (!style) return fail(c, 'invalid_input');
      patch.linkSuggestionStyle = style;
    }
    for (const key of APPEARANCE_TOGGLES) {
      if (!(key in body)) continue;
      const value = body[key];
      if (typeof value !== 'boolean') return fail(c, 'invalid_input');
      patch[key] = value;
    }
    if (Object.keys(patch).length === 0) return fail(c, 'invalid_input');
    return c.json(settings.setAppearance(patch));
  });

  if (updates) {
    app.get('/api/app/updates', (c) => c.json(updates.state()));
    app.post('/api/app/updates/check', (c) => {
      void updates.check();
      return c.body(null, 204);
    });
    app.put('/api/app/updates/auto', async (c) => {
      const body = await readJson(c);
      if (typeof body?.enabled !== 'boolean') return fail(c, 'invalid_input');
      updates.setAutoUpdate(body.enabled);
      return c.body(null, 204);
    });
    app.delete('/api/app/updates/success', (c) => {
      updates.acknowledgeSuccess();
      return c.body(null, 204);
    });
  }

  app.put('/api/app/author', async (c) => {
    const body = await readJson(c);
    const name = typeof body?.name === 'string' ? body.name : '';
    const problem = checkAuthorName(name);
    if (problem) return fail(c, problem);
    settings.setAuthorName(name);
    worlds.registerInOpenWorlds(author());
    return c.json(appState());
  });

  app.put('/api/app/layout', async (c) => {
    const layout = asLayout(await readJson(c));
    if (!layout) return fail(c, 'invalid_input');
    settings.setLayout(layout);
    return c.json(appState());
  });

  app.put('/api/app/dashboard', async (c) => {
    const body = await readJson(c);
    if (!body) return fail(c, 'invalid_input');
    settings.setDashboard(dashboardPreferences(body));
    return c.json(appState());
  });

  app.delete('/api/app/recent', async (c) => {
    const body = await readJson(c);
    if (typeof body?.path !== 'string') return fail(c, 'invalid_input');
    settings.forget(body.path);
    return c.json(appState());
  });

  app.get('/api/servers', (c) => c.json(servers.list()));
  app.get('/api/servers/:server', async (c) => c.json(await servers.refresh(c.req.param('server'))));
  app.post('/api/servers/probe', async (c) => {
    const b = await readJson(c);
    return typeof b?.address === 'string' ? c.json(await servers.probe(b.address)) : fail(c, 'invalid_input');
  });
  app.post('/api/servers', async (c) => {
    const b = await readJson(c);
    if (typeof b?.address !== 'string' || typeof b.email !== 'string' || typeof b.password !== 'string'
      || (b.writerName !== undefined && typeof b.writerName !== 'string')) return fail(c, 'invalid_input');
    return c.json(await servers.connect(b.address, { email: b.email, password: b.password, writerName: b.writerName }), 201);
  });
  app.patch('/api/servers/:server', async (c) => {
    const b = await readJson(c);
    return typeof b?.writerName === 'string'
      ? c.json(await servers.rename(c.req.param('server'), b.writerName)) : fail(c, 'invalid_input');
  });
  app.delete('/api/servers/:server', async (c) => {
    await servers.signOut(c.req.param('server'));
    return c.body(null, 204);
  });
  app.post('/api/servers/:server/password', async (c) => {
    const b = await readJson(c);
    return typeof b?.currentPassword === 'string' && typeof b.newPassword === 'string'
      ? c.json(await servers.changePassword(c.req.param('server'), { currentPassword: b.currentPassword, newPassword: b.newPassword }))
      : fail(c, 'invalid_input');
  });
  app.on(['GET', 'POST', 'PATCH'], '/api/servers/:server/settings/*', async (c) => {
    const suffix = c.req.path.slice(`/api/servers/${c.req.param('server')}/settings`.length);
    const body = c.req.method === 'GET' ? undefined : await readJson(c) ?? undefined;
    const answer = await servers.serverSettings(c.req.param('server'), c.req.method, suffix, body);
    return answer === undefined ? c.body(null, 204) : c.json(answer);
  });
  app.get('/api/servers/:server/accounts', async (c) => {
    const { server, token } = servers.session(c.req.param('server'));
    const query = new URLSearchParams({ q: c.req.query('q') ?? '' });
    if (c.req.query('for') === 'upload') query.set('for', 'upload');
    return c.json(await servers.json(server.address, `/api/accounts?${query}`, 'GET', undefined, token));
  });
  app.get('/api/servers/:server/deleted-worlds', async (c) => {
    const { server, token } = servers.session(c.req.param('server'));
    return c.json(await servers.json<DeletedWorld[]>(server.address, '/api/deleted-worlds', 'GET', undefined, token));
  });
  app.post('/api/servers/:server/deleted-worlds/:id/restore', async (c) => {
    const { server, token } = servers.session(c.req.param('server'));
    const id = c.req.param('id');
    if (!UUID_PATTERN.test(id)) return fail(c, 'world_not_found', 404);
    return c.json(await servers.json<ServerWorld>(server.address, `/api/deleted-worlds/${id}/restore`, 'POST', undefined, token));
  });
  app.post('/api/servers/:server/worlds', async (c) => {
    const b = await readJson(c);
    const input = asCreateInput(b && { ...b, parentDir: '' });
    return input ? c.json(await servers.create(c.req.param('server'), input), 201) : fail(c, 'invalid_input');
  });
  app.get('/api/local-transfer/moved/:id', (c) => {
    const remote = remoteWorldKey(c.req.param('id'));
    if (!remote) return fail(c, 'invalid_input');
    const { server } = servers.session(remote.serverId);
    return c.json(settings.hasMovedWorld(server.address, remote.worldId));
  });
  app.post('/api/local-transfer/authors', async (c) => {
    const b = await readJson(c);
    return typeof b?.path === 'string' && b.path
      ? c.json(transfer.authors(b.path, settings.author())) : fail(c, 'invalid_input');
  });
  app.post('/api/local-transfer/cancel', async (c) => {
    const b = await readJson(c);
    return typeof b?.path === 'string' && b.path
      ? c.json(await transfer.cancel(b.path, settings.author())) : fail(c, 'invalid_input');
  });
  app.post('/api/local-transfer/upload', async (c) => {
    const b = await readJson(c);
    const assignments = parseAssignments(b?.assignments);
    return typeof b?.path === 'string' && b.path && typeof b.serverId === 'string' && assignments
      ? transfer.upload(c, b.path, b.serverId, assignments, settings.author()) : fail(c, 'invalid_input');
  });

  app.get('/api/clipboard/worlds/:id/images/:imageId', async (c) => {
    const { id, imageId } = c.req.param();
    if (!UUID_PATTERN.test(imageId)) return fail(c, 'image_not_found', 404);
    const remote = remoteWorldKey(id);
    if (remote) return servers.proxyWorld(c, remote.serverId, remote.worldId, `/images/${imageId}`);
    const source = localClipboardSources.get(id);
    return source ? readClipboardImageFile(source.path, source.id, imageId) : fail(c, 'image_not_found', 404);
  });

  app.use('/api/worlds/:id/*', async (c, next) => {
    const match = /^\/api\/worlds\/([^/]+)(.*)$/.exec(c.req.path);
    if (!match) return next();
    const [, id, suffix] = match as unknown as [string, string, string];
    const remote = remoteWorldKey(id);
    if (remote) return servers.proxyWorld(c, remote.serverId, remote.worldId, suffix);
    const change = !['GET', 'HEAD'].includes(c.req.method);
    const localView = /^\/entries\/[^/]+\/(network-view|family-tree|structure|structure-network)$/.test(suffix);
    if (worlds.isOpen(id) && change) {
      if (transfer.locked(id)) return fail(c, 'transfer_conflict', 409);
      if (suffix !== '/close' && !localView) worlds.requireWritable(id);
    }
    return next();
  });

  // --- Worlds --------------------------------------------------------------------
  app.post('/api/worlds', async (c) => {
    const body = await readJson(c);
    const input = asCreateInput(body);
    if (!input) return fail(c, 'invalid_input');
    // The suggested folder (Documents/Builderr) is created on first use.
    if (resolve(input.parentDir) === resolve(options.defaultWorldsDir)) mkdirSync(options.defaultWorldsDir, { recursive: true });
    const world = worlds.create(input, author());
    settings.rememberOpened(world.path, world.name);
    return c.json(withClipboardSource(world), 201);
  });

  app.post('/api/worlds/open', async (c) => {
    const body = await readJson(c);
    if (typeof body?.path !== 'string' || !body.path) return fail(c, 'invalid_input');
    const world = worlds.openFolder(body.path, author());
    settings.rememberOpened(world.path, world.name);
    return c.json(withClipboardSource(world));
  });

  app.get('/api/worlds/:id', (c) => c.json(withClipboardSource(worlds.info(c.req.param('id')))));

  app.patch('/api/worlds/:id', async (c) => {
    const body = await readJson(c);
    const patch = asUpdateInput(body);
    if (!patch) return fail(c, 'invalid_input');
    const world = worlds.update(c.req.param('id'), patch, author().id);
    settings.renameRecent(world.path, world.name);
    return c.json(withClipboardSource(world));
  });

  /** The author leaves the World on purpose (back to the start screen). */
  app.post('/api/worlds/:id/close', (c) => {
    worlds.close(c.req.param('id'));
    settings.clearLastWorld();
    return c.body(null, 204);
  });

  app.route('/', worldContentRoutes({ worlds, authorId: () => author().id, views: () => views }));

  // --- Interface -------------------------------------------------------------------
  if (options.rendererDir) {
    const root = options.rendererDir;
    app.use('/*', serveStatic({ root }));
    app.get('*', serveStatic({ root, path: 'index.html' }));
  }

  return { app, worlds, settings, updates, ai };
}

function asCreateInput(b: Record<string, unknown> | null): CreateWorldInput | null {
  if (!b) return null;
  const { parentDir, name, eraSuffix, present } = b;
  if (typeof parentDir !== 'string' || typeof name !== 'string' || typeof eraSuffix !== 'string' || typeof present !== 'string') return null;
  return { parentDir, name, eraSuffix, present };
}
