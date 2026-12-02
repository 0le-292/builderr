// The internal server (ADR 0001). The interface gets all data through these
// routes. It has no Electron code, so the same server can later run on a VPS
// (Server Mode); only the parts that use local folders will change there.

import { Hono, type Context } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ApiErrorBody, AppState, CreateEntryInput, CreateWorldInput, ErrorCode, RecentWorld, UpdateEntryInput, UpdateWorldInput } from '../shared/api';
import { checkAuthorName } from '../shared/validation';
import { AppSettingsStore } from './app-settings';
import { EntryStore } from './entry-store';
import { WorldError, WorldStore } from './world-store';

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
}

export function createApp(options: ServerOptions) {
  const settings = new AppSettingsStore(options.appDataDir);
  const worlds = new WorldStore();
  const app = new Hono();

  const fail = (c: Context, code: ErrorCode, status: 400 | 401 | 404 | 409 | 500 = 400) =>
    c.json<ApiErrorBody>({ error: { code } }, status);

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

  app.onError((err, c) => {
    if (err instanceof WorldError) {
      const notFound = err.code === 'world_not_open' || err.code === 'entry_not_found';
      const status = notFound ? 404 : err.code === 'world_folder_exists' ? 409 : 400;
      return fail(c, err.code, status);
    }
    console.error(err);
    return fail(c, 'internal', 500);
  });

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

  app.put('/api/app/author', async (c) => {
    const body = await readJson(c);
    const name = typeof body?.name === 'string' ? body.name : '';
    const problem = checkAuthorName(name);
    if (problem) return fail(c, problem);
    settings.setAuthorName(name);
    return c.json(appState());
  });

  app.put('/api/app/layout', async (c) => {
    const body = await readJson(c);
    if (typeof body?.sidebarOpen !== 'boolean' || typeof body?.panelOpen !== 'boolean') return fail(c, 'invalid_input');
    settings.setLayout({ sidebarOpen: body.sidebarOpen, panelOpen: body.panelOpen });
    return c.json(appState());
  });

  app.delete('/api/app/recent', async (c) => {
    const body = await readJson(c);
    if (typeof body?.path !== 'string') return fail(c, 'invalid_input');
    settings.forget(body.path);
    return c.json(appState());
  });

  // --- Worlds --------------------------------------------------------------------
  const author = () => settings.get().authorName ?? '';

  app.post('/api/worlds', async (c) => {
    const body = await readJson(c);
    const input = asCreateInput(body);
    if (!input) return fail(c, 'invalid_input');
    // The suggested folder (Documents/Worldbuilding) is created on first use.
    if (resolve(input.parentDir) === resolve(options.defaultWorldsDir)) mkdirSync(options.defaultWorldsDir, { recursive: true });
    const world = worlds.create(input, author());
    settings.rememberOpened(world.path, world.name);
    return c.json(world, 201);
  });

  app.post('/api/worlds/open', async (c) => {
    const body = await readJson(c);
    if (typeof body?.path !== 'string' || !body.path) return fail(c, 'invalid_input');
    const world = worlds.openFolder(body.path);
    settings.rememberOpened(world.path, world.name);
    return c.json(world);
  });

  app.get('/api/worlds/:id', (c) => c.json(worlds.info(c.req.param('id'))));

  app.patch('/api/worlds/:id', async (c) => {
    const body = await readJson(c);
    const patch = asUpdateInput(body);
    if (!patch) return fail(c, 'invalid_input');
    const world = worlds.update(c.req.param('id'), patch);
    settings.renameRecent(world.path, world.name);
    return c.json(world);
  });

  /** The author leaves the World on purpose (back to the start screen). */
  app.post('/api/worlds/:id/close', (c) => {
    worlds.close(c.req.param('id'));
    settings.clearLastWorld();
    return c.body(null, 204);
  });

  // --- Entries ---------------------------------------------------------------------
  const entries = (c: Context) => new EntryStore(worlds.db(c.req.param('id')!), author());

  app.get('/api/worlds/:id/types', (c) => c.json(entries(c).types()));
  app.get('/api/worlds/:id/entries', (c) => c.json(entries(c).list()));

  app.post('/api/worlds/:id/entries', async (c) => {
    const body = await readJson(c);
    if (typeof body?.typeId !== 'string' || typeof body?.name !== 'string') return fail(c, 'invalid_input');
    const input: CreateEntryInput = { typeId: body.typeId, name: body.name };
    return c.json(entries(c).create(input), 201);
  });

  app.get('/api/worlds/:id/entries/:entryId', (c) => c.json(entries(c).get(c.req.param('entryId'))));

  app.patch('/api/worlds/:id/entries/:entryId', async (c) => {
    const patch = asEntryPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return c.json(entries(c).update(c.req.param('entryId'), patch));
  });

  app.post('/api/worlds/:id/entries/:entryId/trash', (c) => c.json(entries(c).trash(c.req.param('entryId'))));
  app.post('/api/worlds/:id/entries/:entryId/restore', (c) => c.json(entries(c).restore(c.req.param('entryId'))));
  app.put('/api/worlds/:id/entries/:entryId/favorite', (c) => c.json(entries(c).setFavorite(c.req.param('entryId'), true)));
  app.delete('/api/worlds/:id/entries/:entryId/favorite', (c) => c.json(entries(c).setFavorite(c.req.param('entryId'), false)));

  // --- Interface -------------------------------------------------------------------
  if (options.rendererDir) {
    const root = options.rendererDir;
    app.use('/*', serveStatic({ root }));
    app.get('*', serveStatic({ root, path: 'index.html' }));
  }

  return { app, worlds, settings };
}

async function readJson(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await c.req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function asCreateInput(b: Record<string, unknown> | null): CreateWorldInput | null {
  if (!b) return null;
  const { parentDir, name, eraSuffix, presentYear } = b;
  if (typeof parentDir !== 'string' || typeof name !== 'string') return null;
  if (typeof eraSuffix !== 'string' || typeof presentYear !== 'number') return null;
  return { parentDir, name, eraSuffix, presentYear };
}

function asUpdateInput(b: Record<string, unknown> | null): UpdateWorldInput | null {
  if (!b) return null;
  const patch: UpdateWorldInput = {};
  if (b.name !== undefined) {
    if (typeof b.name !== 'string') return null;
    patch.name = b.name;
  }
  if (b.eraSuffix !== undefined) {
    if (typeof b.eraSuffix !== 'string') return null;
    patch.eraSuffix = b.eraSuffix;
  }
  if (b.presentYear !== undefined) {
    if (typeof b.presentYear !== 'number') return null;
    patch.presentYear = b.presentYear;
  }
  return patch;
}

function asEntryPatch(b: Record<string, unknown> | null): UpdateEntryInput | null {
  if (!b) return null;
  const patch: UpdateEntryInput = {};
  if (b.name !== undefined) {
    if (typeof b.name !== 'string') return null;
    patch.name = b.name;
  }
  if (b.aliases !== undefined) {
    if (!Array.isArray(b.aliases) || !b.aliases.every((a) => typeof a === 'string')) return null;
    patch.aliases = b.aliases as string[];
  }
  return patch;
}
