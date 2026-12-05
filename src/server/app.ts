// The internal server (ADR 0001). The interface gets all data through these
// routes. It has no Electron code, so the same server can later run on a VPS
// (Server Mode); only the parts that use local folders will change there.

import { Hono, type Context } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BASE_TYPES,
  CREATABLE_FIELD_KINDS,
  LIMITS,
  type ApiErrorBody,
  type AppState,
  type BaseType,
  type CreateEntryInput,
  type CreateWorldInput,
  type ErrorCode,
  type CreatableFieldKind,
  type NewEntryFieldInput,
  type NewFieldInput,
  type RecentWorld,
  type UpdateEntryInput,
  type UpdateFieldInput,
  type UpdateWorldInput,
} from '../shared/api';
import { checkTextDoc } from '../shared/text';
import { checkAuthorName } from '../shared/validation';
import { AppSettingsStore } from './app-settings';
import { EntryStore } from './entry-store';
import { RelationStore } from './relation-store';
import { searchWorld } from './search';
import { TemplateStore } from './template-store';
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
      const notFound = [
        'world_not_open',
        'entry_not_found',
        'field_not_found',
        'option_not_found',
        'relation_not_found',
        'relation_type_not_found',
        'relation_group_not_found',
      ].includes(err.code);
      // Conflicts the interface answers with a question ("Replace?", "Delete 40 connections?") or a list.
      const conflict = ['world_folder_exists', 'relation_single_target', 'relation_type_in_use', 'relation_rule_violated'].includes(err.code);
      return c.json<ApiErrorBody>({ error: { ...err.details, code: err.code } }, notFound ? 404 : conflict ? 409 : 400);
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

  const templates = (c: Context) => new TemplateStore(worlds.db(c.req.param('id')!));
  /** Every change to types, Templates or lists answers with the complete new state. */
  const typesAfter = (c: Context, change: (t: TemplateStore) => void) => {
    const store = templates(c);
    change(store);
    return c.json(store.all());
  };

  app.get('/api/worlds/:id/types', (c) => c.json(templates(c).all()));
  app.get('/api/worlds/:id/entries', (c) => c.json(entries(c).list()));
  app.get('/api/worlds/:id/search', (c) => {
    const q = c.req.query('q') ?? '';
    if (q.length > LIMITS.nameMaxLength * 4) return fail(c, 'invalid_input');
    return c.json(searchWorld(worlds.db(c.req.param('id')), author(), q));
  });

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

  app.put('/api/worlds/:id/entries/:entryId/text', async (c) => {
    const body = await readJson(c);
    const text = checkTextDoc(body?.text);
    if (!text) return fail(c, 'invalid_input');
    return c.json(entries(c).setText(c.req.param('entryId'), text));
  });

  app.post('/api/worlds/:id/entries/:entryId/trash', (c) => c.json(entries(c).trash(c.req.param('entryId'))));
  app.post('/api/worlds/:id/entries/:entryId/restore', (c) => c.json(entries(c).restore(c.req.param('entryId'))));
  // Fields on the entry page
  app.put('/api/worlds/:id/entries/:entryId/fields/:fieldId', async (c) => {
    const body = await readJson(c);
    if (!body || !('value' in body)) return fail(c, 'invalid_input');
    return c.json(entries(c).setFieldValue(c.req.param('entryId'), c.req.param('fieldId'), body.value));
  });
  app.post('/api/worlds/:id/entries/:entryId/fields', async (c) => {
    const body = await readJson(c);
    const input = asNewField(body);
    if (!input || typeof body?.onAllOfType !== 'boolean') return fail(c, 'invalid_input');
    const full: NewEntryFieldInput = { ...input, onAllOfType: body.onAllOfType };
    return c.json(entries(c).addField(c.req.param('entryId'), full), 201);
  });
  app.patch('/api/worlds/:id/entries/:entryId/fields/:fieldId', async (c) => {
    const patch = asFieldPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return c.json(entries(c).updateExtraField(c.req.param('entryId'), c.req.param('fieldId'), patch));
  });
  app.delete('/api/worlds/:id/entries/:entryId/fields/:fieldId', (c) =>
    c.json(entries(c).deleteExtraField(c.req.param('entryId'), c.req.param('fieldId'))),
  );
  app.post('/api/worlds/:id/entries/:entryId/fields/:fieldId/promote', (c) =>
    c.json(entries(c).promoteExtraField(c.req.param('entryId'), c.req.param('fieldId'))),
  );

  app.put('/api/worlds/:id/entries/:entryId/favorite', (c) => c.json(entries(c).setFavorite(c.req.param('entryId'), true)));
  app.delete('/api/worlds/:id/entries/:entryId/favorite', (c) => c.json(entries(c).setFavorite(c.req.param('entryId'), false)));

  // --- Settings: own types, Templates, choice lists (M1.3) -----------------------------
  app.post('/api/worlds/:id/types', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string' || !(BASE_TYPES as readonly unknown[]).includes(body?.baseType)) return fail(c, 'invalid_input');
    const store = templates(c);
    store.createType({ name: body.name, baseType: body.baseType as BaseType });
    return c.json(store.all(), 201);
  });
  app.patch('/api/worlds/:id/types/:typeId', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string') return fail(c, 'invalid_input');
    return typesAfter(c, (t) => t.renameType(c.req.param('typeId'), body.name as string));
  });
  app.delete('/api/worlds/:id/types/:typeId', (c) => typesAfter(c, (t) => t.deleteType(c.req.param('typeId'))));

  app.post('/api/worlds/:id/types/:typeId/fields', async (c) => {
    const input = asNewField(await readJson(c));
    if (!input) return fail(c, 'invalid_input');
    const store = templates(c);
    store.addTemplateField(c.req.param('typeId'), input);
    return c.json(store.all(), 201);
  });
  app.put('/api/worlds/:id/types/:typeId/field-order', async (c) => {
    const ids = asIdList(await readJson(c));
    if (!ids) return fail(c, 'invalid_input');
    return typesAfter(c, (t) => t.reorderTemplate(c.req.param('typeId'), ids));
  });
  app.patch('/api/worlds/:id/fields/:fieldId', async (c) => {
    const patch = asFieldPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return typesAfter(c, (t) => {
      const field = t.field(c.req.param('fieldId'));
      if (!field.type_id) throw new WorldError('field_not_found');
      t.updateField(field.id, patch, t.template(field.type_id));
    });
  });
  app.delete('/api/worlds/:id/fields/:fieldId', (c) => typesAfter(c, (t) => t.deleteTemplateField(c.req.param('fieldId'))));

  app.post('/api/worlds/:id/lists/:listId/options', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string') return fail(c, 'invalid_input');
    const store = templates(c);
    store.addOption(c.req.param('listId'), body.name);
    return c.json(store.all(), 201);
  });
  app.patch('/api/worlds/:id/lists/:listId/options/:optionId', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string') return fail(c, 'invalid_input');
    return typesAfter(c, (t) => t.renameOption(c.req.param('listId'), c.req.param('optionId'), body.name as string));
  });
  app.delete('/api/worlds/:id/lists/:listId/options/:optionId', (c) =>
    typesAfter(c, (t) => t.deleteOption(c.req.param('listId'), c.req.param('optionId'))),
  );
  app.put('/api/worlds/:id/lists/:listId/order', async (c) => {
    const ids = asIdList(await readJson(c));
    if (!ids) return fail(c, 'invalid_input');
    return typesAfter(c, (t) => t.reorderOptions(c.req.param('listId'), ids));
  });

  // --- Relations (M2.1) -----------------------------------------------------------------
  const relations = (c: Context) => new RelationStore(worlds.db(c.req.param('id')!), author());

  app.get('/api/worlds/:id/relation-types', (c) => c.json(relations(c).all()));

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

function asNewField(b: Record<string, unknown> | null): NewFieldInput | null {
  if (!b || typeof b.name !== 'string' || !(CREATABLE_FIELD_KINDS as readonly unknown[]).includes(b.kind)) return null;
  const input: NewFieldInput = { name: b.name, kind: b.kind as CreatableFieldKind };
  if (b.multiple !== undefined) {
    if (typeof b.multiple !== 'boolean') return null;
    input.multiple = b.multiple;
  }
  if (b.unit !== undefined) {
    if (typeof b.unit !== 'string') return null;
    input.unit = b.unit;
  }
  if (b.options !== undefined) {
    if (!Array.isArray(b.options) || !b.options.every((o) => typeof o === 'string')) return null;
    input.options = b.options as string[];
  }
  return input;
}

function asFieldPatch(b: Record<string, unknown> | null): UpdateFieldInput | null {
  if (!b) return null;
  const patch: UpdateFieldInput = {};
  if (b.name !== undefined) {
    if (typeof b.name !== 'string') return null;
    patch.name = b.name;
  }
  if (b.unit !== undefined) {
    if (typeof b.unit !== 'string') return null;
    patch.unit = b.unit;
  }
  return patch;
}

function asIdList(b: Record<string, unknown> | null): string[] | null {
  const ids = b?.ids;
  return Array.isArray(ids) && ids.every((x) => typeof x === 'string') ? (ids as string[]) : null;
}
