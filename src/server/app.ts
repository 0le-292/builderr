// The internal server (ADR 0001). The interface gets all data through these
// routes. It has no Electron code, so the same server can later run on a VPS
// (Server Mode); only the parts that use local folders will change there.

import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { serveStatic } from '@hono/node-server/serve-static';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  BASE_TYPES,
  CERTAINTIES,
  FIELD_KINDS,
  PARENTAGES,
  LIMITS,
  IMAGE_MAX_BYTES,
  type ApiErrorBody,
  type AppState,
  type BaseType,
  type Certainty,
  type CreateEntryInput,
  type CreateWorldInput,
  type ErrorCode,
  type FieldKind,
  type NewEntryFieldInput,
  type NewFieldInput,
  type NewRelationInput,
  type NewRelationTypeInput,
  type Parentage,
  type RelationInfo,
  type RecentWorld,
  type UpdateEntryInput,
  type UpdateFieldInput,
  type UpdateRelationInput,
  type UpdateRelationTypeInput,
  type UpdateWorldInput,
  FAMILY_TREE_DEFAULT_VIEW,
  STRUCTURE_DEFAULT_VIEW,
  STRUCTURE_RELATION_GROUPS,
} from '../shared/api';
import { checkTextDoc } from '../shared/text';
import { readTimeSpan, type TimeSpan } from '../shared/time-span';
import { checkAuthorName } from '../shared/validation';
import { AppSettingsStore, placeTreeExpansion } from './app-settings';
import type { AppUpdates } from './app-updates';
import { changeSettings } from './change-log';
import type { WorldDb } from './db/world-db';
import { EntryStore } from './entry-store';
import { EntryViewStore } from './entry-views';
import { asFamilyTreeView, familyTree } from './family-tree';
import { readImageFile, saveImageFile } from './image-files';
import { neighborhood } from './network';
import { asNetworkView, NetworkViewStore } from './network-views';
import { placeOverview, placeTree } from './places';
import { RelationStore } from './relation-store';
import { searchWorld } from './search';
import { asStructureView, requireStructureEntry, structure, structureDetails } from './structure';
import { TemplateStore } from './template-store';
import { timeline } from './timeline';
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
  appUpdates?: (settings: AppSettingsStore) => AppUpdates;
}

export function createApp(options: ServerOptions) {
  const settings = new AppSettingsStore(options.appDataDir);
  const updates = options.appUpdates?.(settings);
  const networkViews = new NetworkViewStore(resolve(options.appDataDir, 'network-views'));
  const familyTreeViews = new EntryViewStore(resolve(options.appDataDir, 'family-tree-views'), asFamilyTreeView);
  const structureViews = new EntryViewStore(resolve(options.appDataDir, 'structure-views'), asStructureView);
  const worlds = new WorldStore(() => settings.author());
  const app = new Hono();

  const fail = (c: Context, code: ErrorCode, status: 400 | 401 | 404 | 409 | 413 | 500 = 400) =>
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
        'image_not_found',
        'field_not_found',
        'option_not_found',
        'relation_not_found',
        'relation_type_not_found',
        'relation_group_not_found',
      ].includes(err.code);
      // Conflicts the interface answers with a question ("Replace?", "Delete 40 connections?") or a list.
      const conflict = ['entry_image_changed', 'world_folder_exists', 'relation_single_target', 'relation_overlap', 'relation_type_in_use', 'relation_rule_violated', 'field_name_conflict'].includes(err.code);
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
    worlds.refreshAuthor();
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
  const author = () => settings.author().id;

  app.post('/api/worlds', async (c) => {
    const body = await readJson(c);
    const input = asCreateInput(body);
    if (!input) return fail(c, 'invalid_input');
    // The suggested folder (Documents/Builderr) is created on first use.
    if (resolve(input.parentDir) === resolve(options.defaultWorldsDir)) mkdirSync(options.defaultWorldsDir, { recursive: true });
    const world = worlds.create(input);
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
  const changeWorldSettings = <T>(c: Context, change: (db: WorldDb, authorId: string) => T): T => {
    const db = worlds.db(c.req.param('id')!);
    const authorId = author();
    return changeSettings(db, authorId, () => change(db, authorId));
  };

  /** Every change to types, Templates or lists answers with the complete new state. */
  const typesAfter = (c: Context, change: (t: TemplateStore) => unknown, status: 200 | 201 = 200) =>
    changeWorldSettings(c, (db) => {
      const store = new TemplateStore(db);
      change(store);
      return c.json(store.all(), status);
    });

  app.get('/api/worlds/:id/types', (c) => c.json(templates(c).all()));
  app.get('/api/worlds/:id/types/:typeId/extra-reference-fields', (c) =>
    c.json(templates(c).extraReferenceFields(c.req.param('typeId'))),
  );
  app.get('/api/worlds/:id/entries', (c) => c.json(entries(c).list()));
  app.get('/api/worlds/:id/place-tree', (c) => {
    const id = c.req.param('id');
    return c.json(placeTree(worlds.db(id), worlds.info(id).present));
  });
  app.get('/api/worlds/:id/entries/:entryId/place-overview', (c) => {
    const { id, entryId } = c.req.param();
    return c.json(placeOverview(worlds.db(id), worlds.info(id).present, entryId));
  });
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

  app.post('/api/worlds/:id/images', bodyLimit({
    maxSize: IMAGE_MAX_BYTES,
    onError: (c) => fail(c, 'image_too_large', 413),
  }), async (c) => {
    const id = c.req.param('id');
    worlds.db(id);
    const originalName = c.req.query('name');
    if (!originalName || originalName.length > 255) return fail(c, 'invalid_input');
    const bytes = Buffer.from(await c.req.arrayBuffer());
    if (bytes.length > IMAGE_MAX_BYTES) return fail(c, 'image_too_large', 413);
    return c.json(await saveImageFile(worlds, id, author(), originalName, bytes), 201);
  });
  app.get('/api/worlds/:id/images/:imageId', (c) =>
    readImageFile(worlds, c.req.param('id'), c.req.param('imageId'), c.req.query('preview') === '1'),
  );
  app.put('/api/worlds/:id/entries/:entryId/image', async (c) => {
    const body = await readJson(c);
    const imageId = body?.imageId;
    const expected = body?.expected;
    if ((imageId !== null && typeof imageId !== 'string')
      || (expected !== undefined && expected !== null && typeof expected !== 'string')) return fail(c, 'invalid_input');
    return c.json(entries(c).setImage(c.req.param('entryId'), imageId, expected));
  });

  app.get('/api/worlds/:id/entries/:entryId', (c) => c.json(entries(c).get(c.req.param('entryId'))));

  app.patch('/api/worlds/:id/entries/:entryId', async (c) => {
    const patch = asEntryPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return c.json(entries(c).update(c.req.param('entryId'), patch));
  });

  app.put('/api/worlds/:id/entries/:entryId/time-span', async (c) => {
    const body = await readJson(c);
    return c.json(entries(c).setTimeSpan(c.req.param('entryId'), body ?? {}));
  });
  app.delete('/api/worlds/:id/entries/:entryId/time-span', (c) =>
    c.json(entries(c).setTimeSpan(c.req.param('entryId'), null)),
  );

  app.put('/api/worlds/:id/entries/:entryId/text', async (c) => {
    const body = await readJson(c);
    const text = checkTextDoc(body?.text);
    if (!text) return fail(c, 'invalid_input');
    return c.json(entries(c).setText(c.req.param('entryId'), text));
  });

  app.post('/api/worlds/:id/entries/:entryId/trash', (c) => c.json(entries(c).trash(c.req.param('entryId'))));
  app.get('/api/worlds/:id/trash', (c) => c.json(entries(c).listTrash()));
  app.delete('/api/worlds/:id/trash', (c) => c.json({ deleted: entries(c).emptyTrash() }));
  app.delete('/api/worlds/:id/trash/:entryId', (c) => {
    entries(c).deleteForever(c.req.param('entryId'));
    return c.json({ deleted: 1 });
  });
  app.get('/api/worlds/:id/trash/count', (c) => c.json({ count: entries(c).trashCount() }));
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
  app.post('/api/worlds/:id/entries/:entryId/fields/:fieldId/references', async (c) => {
    const body = await readJson(c);
    if (typeof body?.otherEntryId !== 'string' || (body.replace !== undefined && typeof body.replace !== 'boolean')) {
      return fail(c, 'invalid_input');
    }
    return c.json(relations(c).addReference(c.req.param('entryId'), c.req.param('fieldId'), {
      otherEntryId: body.otherEntryId,
      replace: body.replace,
      timeSpan: optionalRelationTimeSpan(body.timeSpan),
    }), 201);
  });
  app.post('/api/worlds/:id/entries/:entryId/fields/:fieldId/promote', (c) =>
    c.json(entries(c).promoteExtraField(c.req.param('entryId'), c.req.param('fieldId'))),
  );

  app.put('/api/worlds/:id/entries/:entryId/favorite', (c) => c.json(entries(c).setFavorite(c.req.param('entryId'), true)));
  app.delete('/api/worlds/:id/entries/:entryId/favorite', (c) => c.json(entries(c).setFavorite(c.req.param('entryId'), false)));

  // --- Settings: own types, Templates, choice lists (M1.3) -----------------------------
  app.post('/api/worlds/:id/types', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string' || !(BASE_TYPES as readonly unknown[]).includes(body?.baseType)) return fail(c, 'invalid_input');
    const { name, baseType } = body;
    return typesAfter(c, (t) => t.createType({ name, baseType: baseType as BaseType }), 201);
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
    return typesAfter(c, (t) => t.addTemplateField(c.req.param('typeId'), input), 201);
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
    const { name } = body;
    return typesAfter(c, (t) => t.addOption(c.req.param('listId'), name), 201);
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

  /** Every change to Relation Types or Groups answers with the complete new state. */
  const relationTypesAfter = (c: Context, change: (r: RelationStore) => void, status: 200 | 201 = 200) =>
    changeWorldSettings(c, (db, authorId) => {
      const store = new RelationStore(db, authorId);
      change(store);
      return c.json(store.all(), status);
    });

  app.get('/api/worlds/:id/relation-types', (c) => c.json(relations(c).all()));
  app.post('/api/worlds/:id/relation-groups', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string') return fail(c, 'invalid_input');
    return relationTypesAfter(c, (r) => r.createGroup({ name: body.name as string }), 201);
  });
  app.put('/api/worlds/:id/relation-groups/order', async (c) => {
    const ids = asIdList(await readJson(c));
    if (!ids) return fail(c, 'invalid_input');
    return relationTypesAfter(c, (r) => r.reorderGroups(ids));
  });
  app.patch('/api/worlds/:id/relation-groups/:groupId', async (c) => {
    const body = await readJson(c);
    if (typeof body?.name !== 'string') return fail(c, 'invalid_input');
    return relationTypesAfter(c, (r) => r.renameGroup(c.req.param('groupId'), body.name as string));
  });
  app.delete('/api/worlds/:id/relation-groups/:groupId', (c) => relationTypesAfter(c, (r) => r.deleteGroup(c.req.param('groupId'))));
  app.put('/api/worlds/:id/relation-groups/:groupId/order', async (c) => {
    const ids = asIdList(await readJson(c));
    if (!ids) return fail(c, 'invalid_input');
    return relationTypesAfter(c, (r) => r.reorderTypes(c.req.param('groupId'), ids));
  });
  app.post('/api/worlds/:id/relation-types', async (c) => {
    const input = asNewRelationType(await readJson(c));
    if (!input) return fail(c, 'invalid_input');
    return relationTypesAfter(c, (r) => r.createType(input), 201);
  });
  app.patch('/api/worlds/:id/relation-types/:typeId', async (c) => {
    const patch = asRelationTypePatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return relationTypesAfter(c, (r) => r.updateType(c.req.param('typeId'), patch));
  });
  /** `?force=1` after the author confirmed that the type's Relations are deleted with it. */
  app.delete('/api/worlds/:id/relation-types/:typeId', (c) =>
    relationTypesAfter(c, (r) => r.deleteType(c.req.param('typeId'), c.req.query('force') === '1')),
  );

  app.get('/api/worlds/:id/entries/:entryId/relations', (c) => c.json(relations(c).forEntry(c.req.param('entryId'))));
  app.get('/api/worlds/:id/entries/:entryId/connections', (c) => {
    const present = worlds.info(c.req.param('id')).present;
    return c.json(relations(c).connections(c.req.param('entryId'), present));
  });
  /** The Timeline (M3.2). `?highlight=<entryId>` adds what to mark for that Entry. */
  app.get('/api/worlds/:id/timeline', (c) => {
    const id = c.req.param('id');
    return c.json(timeline(worlds.db(id), worlds.info(id).present, c.req.query('highlight') ?? null));
  });
  /** The Network around an Entry (M2.4). `?mentions=1` adds Mentions in both directions. */
  app.get('/api/worlds/:id/entries/:entryId/network', (c) => {
    const id = c.req.param('id');
    return c.json(neighborhood(worlds.db(id), worlds.info(id).present, c.req.param('entryId'), c.req.query('mentions') === '1'));
  });
  /** How the author left the Network of an Entry (Issue #53), kept per installation. Null: never opened. */
  app.get('/api/worlds/:id/entries/:entryId/network-view', (c) => {
    worlds.db(c.req.param('id'));
    return c.json(networkViews.get(c.req.param('id'), c.req.param('entryId')));
  });
  app.put('/api/worlds/:id/entries/:entryId/network-view', async (c) => {
    worlds.db(c.req.param('id'));
    const view = asNetworkView(await readJson(c));
    if (!view) return fail(c, 'invalid_input');
    networkViews.set(c.req.param('id'), c.req.param('entryId'), view);
    return c.body(null, 204);
  });
  app.get('/api/worlds/:id/entries/:entryId/family-tree', (c) => {
    const { id, entryId } = c.req.param();
    const view = familyTreeViews.get(id, entryId) ?? FAMILY_TREE_DEFAULT_VIEW;
    return c.json(familyTree(worlds.db(id), worlds.info(id).present, entryId, view));
  });
  app.put('/api/worlds/:id/entries/:entryId/family-tree', async (c) => {
    const { id, entryId } = c.req.param();
    const view = asFamilyTreeView(await readJson(c));
    if (!view) return fail(c, 'invalid_input');
    const tree = familyTree(worlds.db(id), worlds.info(id).present, entryId, view);
    familyTreeViews.set(id, entryId, view);
    return c.json(tree);
  });
  app.get('/api/worlds/:id/entries/:entryId/structure', (c) => {
    const { id, entryId } = c.req.param();
    const view = structureViews.get(id, entryId) ?? STRUCTURE_DEFAULT_VIEW;
    return c.json(structure(worlds.db(id), worlds.info(id).present, entryId, view));
  });
  app.put('/api/worlds/:id/entries/:entryId/structure', async (c) => {
    const { id, entryId } = c.req.param();
    const view = asStructureView(await readJson(c));
    if (!view) return fail(c, 'invalid_input');
    const data = structure(worlds.db(id), worlds.info(id).present, entryId, view);
    structureViews.set(id, entryId, view);
    return c.json(data);
  });
  app.get('/api/worlds/:id/entries/:entryId/structure-details', (c) => {
    const { id, entryId } = c.req.param();
    return c.json(structureDetails(worlds.db(id), worlds.info(id).present, entryId, c.req.query('hideUncertain') === '1'));
  });
  app.post('/api/worlds/:id/entries/:entryId/structure-network', (c) => {
    const { id, entryId } = c.req.param();
    const db = worlds.db(id);
    requireStructureEntry(db, entryId);
    const group = db.prepare('SELECT id FROM relation_group WHERE key = ?');
    const groupIds = STRUCTURE_RELATION_GROUPS.flatMap((key) => {
      const row = group.get(key) as { id: string } | undefined;
      return row ? [row.id] : [];
    });
    const saved = networkViews.get(id, entryId);
    networkViews.set(id, entryId, {
      unfolded: saved?.unfolded ?? [entryId],
      positions: saved?.positions ?? {},
      filter: { groupIds, hideUncertain: saved?.filter.hideUncertain ?? false, mentions: false },
    });
    return c.body(null, 204);
  });
  app.post('/api/worlds/:id/relations', async (c) => {
    const input = asNewRelation(await readJson(c));
    if (!input) return fail(c, 'invalid_input');
    return c.json(relations(c).create(input), 201);
  });
  app.post('/api/worlds/:id/relations/restore', async (c) => {
    const old = asRelationInfo((await readJson(c))?.relation);
    if (!old) return fail(c, 'invalid_input');
    return c.json(relations(c).restore(old), 201);
  });
  app.patch('/api/worlds/:id/relations/:relationId', async (c) => {
    const patch = asRelationPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return c.json(relations(c).update(c.req.param('relationId'), patch));
  });
  app.delete('/api/worlds/:id/relations/:relationId', (c) => c.json(relations(c).delete(c.req.param('relationId'))));

  // --- Interface -------------------------------------------------------------------
  if (options.rendererDir) {
    const root = options.rendererDir;
    app.use('/*', serveStatic({ root }));
    app.get('*', serveStatic({ root, path: 'index.html' }));
  }

  return { app, worlds, settings, updates };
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
  const { parentDir, name, eraSuffix, present } = b;
  if (typeof parentDir !== 'string' || typeof name !== 'string' || typeof eraSuffix !== 'string' || typeof present !== 'string') return null;
  return { parentDir, name, eraSuffix, present };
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
  if (b.present !== undefined) {
    if (typeof b.present !== 'string') return null;
    patch.present = b.present;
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
  if (!b || typeof b.name !== 'string' || !(FIELD_KINDS as readonly unknown[]).includes(b.kind)) return null;
  const input: NewFieldInput = { name: b.name, kind: b.kind as FieldKind };
  if (input.kind === 'reference') {
    if (typeof b.relationTypeId !== 'string' || (b.direction !== 'source' && b.direction !== 'target')) return null;
    input.relationTypeId = b.relationTypeId;
    input.direction = b.direction;
  }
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

function asNewRelation(b: Record<string, unknown> | null): NewRelationInput | null {
  if (!b || typeof b.typeId !== 'string' || typeof b.sourceId !== 'string' || typeof b.targetId !== 'string') return null;
  const details = asRelationPatch(b);
  if (!details) return null;
  return { typeId: b.typeId, sourceId: b.sourceId, targetId: b.targetId, ...details };
}

function asBaseTypes(v: unknown): BaseType[] | null {
  return Array.isArray(v) && v.every((x) => (BASE_TYPES as readonly unknown[]).includes(x)) ? (v as BaseType[]) : null;
}

function asNewRelationType(b: Record<string, unknown> | null): NewRelationTypeInput | null {
  if (!b || typeof b.groupId !== 'string' || typeof b.directed !== 'boolean' || typeof b.forwardName !== 'string') return null;
  const rest = asRelationTypePatch(b);
  const sourceTypes = asBaseTypes(b.sourceTypes);
  const targetTypes = asBaseTypes(b.targetTypes);
  if (!rest || !sourceTypes || !targetTypes) return null;
  return { ...rest, groupId: b.groupId, directed: b.directed, forwardName: b.forwardName, sourceTypes, targetTypes };
}

function asRelationTypePatch(b: Record<string, unknown> | null): UpdateRelationTypeInput | null {
  if (!b) return null;
  const patch: UpdateRelationTypeInput = {};
  for (const k of ['groupId', 'forwardName', 'backwardName'] as const) {
    if (b[k] === undefined) continue;
    if (typeof b[k] !== 'string') return null;
    patch[k] = b[k];
  }
  for (const k of ['directed', 'noCycles', 'singleTarget'] as const) {
    if (b[k] === undefined) continue;
    if (typeof b[k] !== 'boolean') return null;
    patch[k] = b[k];
  }
  for (const k of ['sourceTypes', 'targetTypes'] as const) {
    if (b[k] === undefined) continue;
    const list = asBaseTypes(b[k]);
    if (!list) return null;
    patch[k] = list;
  }
  return patch;
}

/** A Relation as the server handed it out before, sent back for Undo. */
function asRelationInfo(b: unknown): RelationInfo | null {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const r = b as Record<string, unknown>;
  const texts = ['id', 'typeId', 'sourceId', 'targetId', 'role', 'createdAt', 'createdBy', 'createdById', 'updatedAt', 'updatedBy'];
  if (!texts.every((k) => typeof r[k] === 'string')) return null;
  if (!(CERTAINTIES as readonly unknown[]).includes(r.certainty)) return null;
  if (r.parentage !== null && !(PARENTAGES as readonly unknown[]).includes(r.parentage)) return null;
  return { ...r, timeSpan: optionalRelationTimeSpan(r.timeSpan) ?? null } as RelationInfo;
}

function optionalRelationTimeSpan(input: unknown): TimeSpan | null | undefined {
  if (input === undefined || input === null) return input;
  const parsed = readTimeSpan(input, false);
  if ('error' in parsed) throw new WorldError(parsed.error);
  return parsed.value;
}

/** Details that can be set when creating or editing a Relation. */
function asRelationPatch(b: Record<string, unknown> | null): UpdateRelationInput | null {
  if (!b) return null;
  const patch: UpdateRelationInput = {};
  if (b.certainty !== undefined) {
    if (!(CERTAINTIES as readonly unknown[]).includes(b.certainty)) return null;
    patch.certainty = b.certainty as Certainty;
  }
  if (b.role !== undefined) {
    if (typeof b.role !== 'string') return null;
    patch.role = b.role;
  }
  if (b.parentage !== undefined) {
    if (!(PARENTAGES as readonly unknown[]).includes(b.parentage)) return null;
    patch.parentage = b.parentage as Parentage;
  }
  if (b.replace !== undefined) {
    if (typeof b.replace !== 'boolean') return null;
    patch.replace = b.replace;
  }
  if (b.timeSpan !== undefined) patch.timeSpan = optionalRelationTimeSpan(b.timeSpan);
  return patch;
}

function asIdList(b: Record<string, unknown> | null): string[] | null {
  const ids = b?.ids;
  return Array.isArray(ids) && ids.every((x) => typeof x === 'string') ? (ids as string[]) : null;
}
