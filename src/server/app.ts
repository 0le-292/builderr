// The internal server (ADR 0001). The interface gets all data through these
// routes. It has no Electron code, so the same server can later run on a VPS
// (Server Mode); only the parts that use local folders will change there.

import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppState, CreateWorldInput, RecentWorld } from '../shared/api';
import { checkAuthorName } from '../shared/validation';
import { AppSettingsStore, placeTreeExpansion } from './app-settings';
import type { AppUpdates } from './app-updates';
import { localWritingAuthor } from './author-list';
import { asUpdateInput, fail, onError, readJson } from './http';
import { WorldStore } from './world-store';
import { viewStores, worldContentRoutes } from './world-routes';

export interface ServerOptions {
  /** Folder for this installation's settings. */
  appDataDir: string;
  /** Suggested parent folder for new Worlds. */
  defaultWorldsDir: string;
  /** Secret every request must carry. Keeps other programs and websites on this PC out. */
  token: string;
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
  const app = new Hono();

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
    }));
    return {
      authorName: s.authorName,
      theme: s.theme,
      recentWorlds,
      lastWorldPath: s.lastWorldPath,
      defaultWorldsDir: options.defaultWorldsDir,
      layout: s.layout,
    };
  };

  app.get('/api/app', (c) => c.json(appState()));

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
    const body = await readJson(c);
    if (typeof body?.sidebarOpen !== 'boolean' || typeof body?.panelOpen !== 'boolean') return fail(c, 'invalid_input');
    const expandedPlaceTree = body.expandedPlaceTree === undefined
      ? settings.get().layout.expandedPlaceTree
      : placeTreeExpansion(body.expandedPlaceTree);
    if (!expandedPlaceTree) return fail(c, 'invalid_input');
    settings.setLayout({ sidebarOpen: body.sidebarOpen, panelOpen: body.panelOpen, expandedPlaceTree });
    return c.json(appState());
  });

  app.delete('/api/app/recent', async (c) => {
    const body = await readJson(c);
    if (typeof body?.path !== 'string') return fail(c, 'invalid_input');
    settings.forget(body.path);
    return c.json(appState());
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
    return c.json(world, 201);
  });

  app.post('/api/worlds/open', async (c) => {
    const body = await readJson(c);
    if (typeof body?.path !== 'string' || !body.path) return fail(c, 'invalid_input');
    const world = worlds.openFolder(body.path, author());
    settings.rememberOpened(world.path, world.name);
    return c.json(world);
  });

  app.get('/api/worlds/:id', (c) => c.json(worlds.info(c.req.param('id'))));

  app.patch('/api/worlds/:id', async (c) => {
    const body = await readJson(c);
    const patch = asUpdateInput(body);
    if (!patch) return fail(c, 'invalid_input');
    const world = worlds.update(c.req.param('id'), patch, author().id);
    settings.renameRecent(world.path, world.name);
    return c.json(world);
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

  return { app, worlds, settings, updates };
}

function asCreateInput(b: Record<string, unknown> | null): CreateWorldInput | null {
  if (!b) return null;
  const { parentDir, name, eraSuffix, present } = b;
  if (typeof parentDir !== 'string' || typeof name !== 'string' || typeof eraSuffix !== 'string' || typeof present !== 'string') return null;
  return { parentDir, name, eraSuffix, present };
}
