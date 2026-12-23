// Everything that reads and writes inside an open World. The internal server and the
// standalone one (M6.2) share these routes; they differ in who may call them and who is writing.

import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { resolve } from 'node:path';
import {
  BASE_TYPES,
  CANON_STATUSES,
  CERTAINTIES,
  FIELD_KINDS,
  PARENTAGES,
  LIMITS,
  IMAGE_MAX_BYTES,
  type BaseType,
  type Certainty,
  type CreateEntryInput,
  type FieldKind,
  type NewEntryFieldInput,
  type NewFieldInput,
  type NewRelationInput,
  type NewRelationTypeInput,
  type Parentage,
  type RelationInfo,
  type UpdateEntryInput,
  type UpdateFieldInput,
  type UpdateRelationInput,
  type UpdateRelationTypeInput,
  FAMILY_TREE_DEFAULT_VIEW,
  STRUCTURE_DEFAULT_VIEW,
  STRUCTURE_RELATION_GROUPS,
  type FamilyTreeView,
  type StructureView,
} from '../shared/api';
import { CALENDAR_MONTHS, DASHBOARD_DEFAULTS } from '../shared/dashboard';
import { isMarkerPosition, type RemovedMap, type StoredMarker } from '../shared/maps';
import { linkNameForm, type LinkUndo } from '../shared/link-suggestions';
import { checkTextDoc, type TextNode } from '../shared/text';
import { readTimeSpan, type TimeSpan } from '../shared/time-span';
import { queryWorld } from './ai-queries';
import { changeSettings } from './change-log';
import { entryChanges, entryRevision } from './changes';
import { activityCalendar, activityDateFormat, dashboardCounts, dashboardCursor, needsWork, notCanonYet, recentlyEdited } from './dashboard';
import type { WorldDb } from './db/world-db';
import { EntryStore } from './entry-store';
import { EntryViewStore } from './entry-views';
import { familyMembers, renameFamily, type FamilySession } from './family-name';
import { asFamilyTreeView, familyTree } from './family-tree';
import { fail, readJson } from './http';
import { linkSuggestion, notLinked, unlink } from './link-suggestions';
import { ensureMapVersion, readImageFile, saveImageFile, type ImageVariant } from './image-files';
import { MapStore } from './map-store';
import { neighborhood } from './network';
import { asNetworkView, NetworkViewStore } from './network-views';
import { placeOverview, atlasPlaceTree, placeTree } from './places';
import { RelationStore } from './relation-store';
import { searchWorld } from './search';
import { asStructureView, requireStructureEntry, structure, structureDetails } from './structure';
import { TemplateStore } from './template-store';
import { timeline } from './timeline';
import { WorldError, type WorldStore } from './world-store';

export interface ViewStores {
  network: NetworkViewStore;
  familyTree: EntryViewStore<FamilyTreeView>;
  structure: EntryViewStore<StructureView>;
}

/** The remembered views of the Network, Family Tree and Structure, below one folder. */
export function viewStores(dir: string): ViewStores {
  return {
    network: new NetworkViewStore(resolve(dir, 'network-views')),
    familyTree: new EntryViewStore(resolve(dir, 'family-tree-views'), asFamilyTreeView),
    structure: new EntryViewStore(resolve(dir, 'structure-views'), asStructureView),
  };
}

export interface WorldContentOptions {
  /** The World of a request must already be open here. */
  worlds: WorldStore;
  /** Who is writing. Must be in the World's Author List before a change. */
  authorId: (c: Context) => string;
  views: (c: Context) => ViewStores;
  familySession?: (c: Context) => FamilySession;
}

export function worldContentRoutes({ worlds, authorId, views, familySession }: WorldContentOptions) {
  const app = new Hono();

  // --- Entries ---------------------------------------------------------------------
  const entries = (c: Context) => new EntryStore(worlds.db(c.req.param('id')!), authorId(c));

  const templates = (c: Context) => new TemplateStore(worlds.db(c.req.param('id')!));
  const changeWorldSettings = <T>(c: Context, change: (db: WorldDb, authorId: string) => T): T => {
    const db = worlds.db(c.req.param('id')!);
    const id = authorId(c);
    return changeSettings(db, id, () => change(db, id));
  };

  /** Every change to types, Templates or lists answers with the complete new state. */
  const typesAfter = (c: Context, change: (t: TemplateStore) => unknown, status: 200 | 201 = 200) =>
    changeWorldSettings(c, (db) => {
      const store = new TemplateStore(db);
      change(store);
      return c.json(store.all(), status);
    });

  app.get('/api/worlds/:id/ai-access', (c) => {
    const id = c.req.param('id');
    return c.json(queryWorld(worlds.db(id), worlds.info(id), authorId(c), c.req.query()));
  });

  app.get('/api/worlds/:id/types', (c) => c.json(templates(c).all()));
  app.get('/api/worlds/:id/types/:typeId/extra-reference-fields', (c) =>
    c.json(templates(c).extraReferenceFields(c.req.param('typeId'))),
  );
  app.get('/api/worlds/:id/entries', (c) => c.json(entries(c).list()));
  app.get('/api/worlds/:id/place-tree', (c) => {
    const id = c.req.param('id');
    const db = worlds.db(id);
    const present = worlds.info(id).present;
    return c.json(c.req.query('includeDiscarded') === '1' ? placeTree(db, present, { includeDiscarded: true }) : atlasPlaceTree(db, present));
  });
  app.get('/api/worlds/:id/entries/:entryId/place-overview', (c) => {
    const { id, entryId } = c.req.param();
    return c.json(placeOverview(worlds.db(id), worlds.info(id).present, entryId));
  });
  app.get('/api/worlds/:id/search', (c) => {
    const q = c.req.query('q') ?? '';
    if (q.length > LIMITS.nameMaxLength * 4) return fail(c, 'invalid_input');
    return c.json(searchWorld(worlds.db(c.req.param('id')), authorId(c), q, undefined, { hideDiscarded: c.req.query('hideDiscarded') === '1' }));
  });

  const dashboardPath = '/api/worlds/:id/dashboard';
  /** Where the next page starts. Undefined: from the beginning. Null: not a valid cursor. */
  const pageAfter = (c: Context) => {
    const raw = c.req.query('after');
    return raw === undefined ? undefined : dashboardCursor(raw);
  };
  app.get(`${dashboardPath}/recently-edited`, (c) => {
    const after = pageAfter(c);
    if (after === null || (after && (!/^\d+$/.test(after.id) || !Number.isSafeInteger(Number(after.id))))) return fail(c, 'invalid_input');
    return c.json(recentlyEdited(worlds.db(c.req.param('id')), after));
  });
  app.get(`${dashboardPath}/activity-calendar`, (c) => {
    const monthsQuery = c.req.query('months') ?? String(DASHBOARD_DEFAULTS.calendarMonths);
    const months = CALENDAR_MONTHS.find((value) => String(value) === monthsQuery);
    if (!months) return fail(c, 'invalid_input');
    let localDate: ReturnType<typeof activityDateFormat>;
    try {
      localDate = activityDateFormat(c.req.query('timeZone') ?? 'UTC');
    } catch (error) {
      if (error instanceof RangeError) return fail(c, 'invalid_input');
      throw error;
    }
    return c.json(activityCalendar(worlds.db(c.req.param('id')), months, localDate));
  });
  app.get(`${dashboardPath}/counts`, (c) => c.json(dashboardCounts(worlds.db(c.req.param('id')))));
  app.get(`${dashboardPath}/needs-work`, (c) => {
    const after = pageAfter(c);
    if (after === null) return fail(c, 'invalid_input');
    return c.json(needsWork(worlds.db(c.req.param('id')), after));
  });
  app.get(`${dashboardPath}/not-canon-yet`, (c) => {
    const after = pageAfter(c);
    if (after === null) return fail(c, 'invalid_input');
    return c.json(notCanonYet(worlds.db(c.req.param('id')), after));
  });

  app.post('/api/worlds/:id/entries', async (c) => {
    const body = await readJson(c);
    if (typeof body?.typeId !== 'string' || typeof body.name !== 'string') return fail(c, 'invalid_input');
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
    return c.json(await saveImageFile(worlds, id, authorId(c), originalName, bytes), 201);
  });
  /** `?preview=1`: up to 1600 px. `?map=1`: the Map Version, up to 8192 px, made on first use if missing. */
  app.get('/api/worlds/:id/images/:imageId', (c) => {
    const variant: ImageVariant = c.req.query('map') === '1' ? 'map' : c.req.query('preview') === '1' ? 'preview' : 'original';
    return readImageFile(worlds, c.req.param('id'), c.req.param('imageId'), variant);
  });
  app.put('/api/worlds/:id/entries/:entryId/image', async (c) => {
    const body = await readJson(c);
    const imageId = body?.imageId;
    const expected = body?.expected;
    if ((imageId !== null && typeof imageId !== 'string')
      || (expected !== undefined && expected !== null && typeof expected !== 'string')) return fail(c, 'invalid_input');
    return c.json(entries(c).setImage(c.req.param('entryId'), imageId, expected));
  });

  app.get('/api/worlds/:id/entries/:entryId', (c) => c.json(entries(c).get(c.req.param('entryId'))));

  // --- Changes (M11) -----------------------------------------------------------------
  /** `?after=<nextCursor>` continues below the page before. */
  app.get('/api/worlds/:id/entries/:entryId/changes', (c) => {
    const after = pageAfter(c);
    if (after === null) return fail(c, 'invalid_input');
    return c.json(entryChanges(worlds.db(c.req.param('id')), c.req.param('entryId'), after));
  });

  const revisionPath = '/api/worlds/:id/entries/:entryId/revisions/:revisionId';
  const revisionId = (c: Context) => {
    const id = Number(c.req.param('revisionId'));
    if (!Number.isSafeInteger(id)) throw new WorldError('revision_not_found');
    return id;
  };
  app.get(revisionPath, (c) => c.json(entryRevision(worlds.db(c.req.param('id')), c.req.param('entryId'), revisionId(c))));
  app.post(`${revisionPath}/restore`, (c) => c.json(entries(c).restoreRevision(c.req.param('entryId'), revisionId(c))));

  // --- Link Suggestions (M11) ----------------------------------------------------------
  /** Texts that name this Entry without a Mention. */
  app.get('/api/worlds/:id/entries/:entryId/not-linked', (c) => c.json(notLinked(worlds.db(c.req.param('id')), authorId(c), c.req.param('entryId'))));
  /** Links the first place in the text of `entryId` where `text` can mean `targetId`. */
  app.post('/api/worlds/:id/entries/:entryId/link', async (c) => {
    const body = await readJson(c);
    if (typeof body?.targetId !== 'string' || typeof body.text !== 'string' || !body.text) return fail(c, 'invalid_input');
    return c.json(linkSuggestion(worlds.db(c.req.param('id')), authorId(c), c.req.param('entryId'), body.targetId, body.text));
  });
  app.post('/api/worlds/:id/entries/:entryId/unlink', async (c) => {
    const undo = asLinkUndo(await readJson(c));
    if (!undo) return fail(c, 'invalid_input');
    return c.json(unlink(worlds.db(c.req.param('id')), authorId(c), c.req.param('entryId'), undo));
  });
  const ignoredPath = '/api/worlds/:id/entries/:entryId/ignored-link-suggestions';
  app.put(ignoredPath, async (c) => {
    const body = await readJson(c);
    const names: unknown = body?.names;
    if (!Array.isArray(names) || names.length === 0 || names.length > LIMITS.aliasesMax || !names.every(isLinkName)
      || typeof body?.ignored !== 'boolean') return fail(c, 'invalid_input');
    return c.json(entries(c).ignoreLinkSuggestions(c.req.param('entryId'), names, body.ignored));
  });
  app.delete(ignoredPath, (c) => c.json(entries(c).resetIgnoredLinkSuggestions(c.req.param('entryId'))));

  const familyPath = '/api/worlds/:id/entries/:entryId/family-name';
  app.get(familyPath, (c) => c.json(familyMembers(worlds.db(c.req.param('id')), c.req.param('entryId'))));
  app.post(familyPath, async (c) => {
    const body = await readJson(c);
    if (typeof body?.from !== 'string' || typeof body.to !== 'string' || !Array.isArray(body.relatives)
      || !body.relatives.every((r) => typeof r?.id === 'string' && typeof r.name === 'string' && r.name.trim() === r.name)
      || (body.undo !== undefined && typeof body.undo !== 'boolean')) return fail(c, 'invalid_input');
    const input = { from: body.from, to: body.to.trim(), relatives: body.relatives };
    return c.json(renameFamily(worlds.db(c.req.param('id')), authorId(c), c.req.param('entryId'), input, body.undo === true, familySession?.(c)));
  });

  app.patch('/api/worlds/:id/entries/:entryId', async (c) => {
    const patch = asEntryPatch(await readJson(c));
    if (!patch) return fail(c, 'invalid_input');
    return c.json(entries(c).update(c.req.param('entryId'), patch));
  });

  app.put('/api/worlds/:id/entries/:entryId/canon-status', async (c) => {
    const body = await readJson(c);
    const canonStatus = CANON_STATUSES.find((value) => value === body?.canonStatus);
    const expected = CANON_STATUSES.find((value) => value === body?.expected);
    if (!canonStatus || (body?.expected !== undefined && !expected)) return fail(c, 'invalid_input');
    return c.json(entries(c).setCanonStatus(c.req.param('entryId'), canonStatus, expected));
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
    if (typeof body?.name !== 'string' || !(BASE_TYPES as readonly unknown[]).includes(body.baseType)) return fail(c, 'invalid_input');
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

  // --- Maps and Markers (M10.1, ADR 0009) ------------------------------------------------
  const maps = (c: Context) => new MapStore(worlds.db(c.req.param('id')!), authorId(c));

  /** `?keep=<placeId>` also lists the Map of that Place when it is Discarded: its own page shows it (M12). */
  app.get('/api/worlds/:id/maps', (c) => c.json(maps(c).list(c.req.query('keep'))));
  app.get('/api/worlds/:id/maps/:placeId', (c) => c.json(maps(c).get(c.req.param('placeId'))));
  /** "+ Add map" and "Replace image". The Map Version is ready before the Map points to the image. */
  app.put('/api/worlds/:id/entries/:entryId/map', async (c) => {
    const body = await readJson(c);
    const imageId = body?.imageId;
    const expected = body?.expected;
    if (typeof imageId !== 'string' || (expected !== undefined && expected !== null && typeof expected !== 'string')) {
      return fail(c, 'invalid_input');
    }
    const { id, entryId } = c.req.param();
    maps(c).requirePlace(entryId);
    await ensureMapVersion(worlds, id, imageId);
    return c.json(maps(c).set(entryId, imageId, expected));
  });
  app.delete('/api/worlds/:id/entries/:entryId/map', (c) => {
    const { imageId, markerCount } = c.req.query();
    const placeId = c.req.param('entryId');
    if (imageId === undefined && markerCount === undefined) return c.json(maps(c).remove(placeId));
    const count = Number(markerCount);
    if (!imageId || !markerCount || !Number.isSafeInteger(count) || count < 0) return fail(c, 'invalid_input');
    return c.json(maps(c).remove(placeId, { imageId, markerCount: count }));
  });
  app.post('/api/worlds/:id/entries/:entryId/map/restore', async (c) => {
    const removed = asRemovedMap((await readJson(c))?.map);
    if (!removed || removed.placeId !== c.req.param('entryId')) return fail(c, 'invalid_input');
    return c.json(maps(c).restore(removed), 201);
  });
  app.get('/api/worlds/:id/entries/:entryId/markers', (c) => c.json(maps(c).forEntry(c.req.param('entryId'))));
  const markersPath = '/api/worlds/:id/maps/:placeId/markers';
  app.post(markersPath, async (c) => {
    const body = await readJson(c);
    if (!isMarkerPosition(body) || typeof body.entryId !== 'string') return fail(c, 'invalid_input');
    return c.json(maps(c).addMarker(c.req.param('placeId'), { entryId: body.entryId, x: body.x, y: body.y }), 201);
  });
  app.post(`${markersPath}/restore`, async (c) => {
    const marker = asStoredMarker((await readJson(c))?.marker);
    if (!marker) return fail(c, 'invalid_input');
    return c.json(maps(c).restoreMarker(c.req.param('placeId'), marker), 201);
  });
  app.patch(`${markersPath}/:markerId`, async (c) => {
    const body = await readJson(c);
    if (!isMarkerPosition(body)) return fail(c, 'invalid_input');
    return c.json(maps(c).moveMarker(c.req.param('placeId'), c.req.param('markerId'), { x: body.x, y: body.y }));
  });
  app.delete(`${markersPath}/:markerId`, (c) => c.json(maps(c).removeMarker(c.req.param('placeId'), c.req.param('markerId'))));

  // --- Relations (M2.1) -----------------------------------------------------------------
  const relations = (c: Context) => new RelationStore(worlds.db(c.req.param('id')!), authorId(c));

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
  /** The Network around an Entry (M2.4). `?mentions=1` adds Mentions in both directions, `?root=<entryId>` names the Entry it is unfolded in. */
  app.get('/api/worlds/:id/entries/:entryId/network', (c) => {
    const id = c.req.param('id');
    return c.json(neighborhood(worlds.db(id), worlds.info(id).present, c.req.param('entryId'), c.req.query('mentions') === '1', c.req.query('root')));
  });
  /** How the author left the Network of an Entry (Issue #53), kept per installation. Null: never opened. */
  app.get('/api/worlds/:id/entries/:entryId/network-view', (c) => {
    worlds.db(c.req.param('id'));
    return c.json(views(c).network.get(c.req.param('id'), c.req.param('entryId')));
  });
  app.put('/api/worlds/:id/entries/:entryId/network-view', async (c) => {
    worlds.db(c.req.param('id'));
    const view = asNetworkView(await readJson(c));
    if (!view) return fail(c, 'invalid_input');
    views(c).network.set(c.req.param('id'), c.req.param('entryId'), view);
    return c.body(null, 204);
  });
  app.get('/api/worlds/:id/entries/:entryId/family-tree', (c) => {
    const { id, entryId } = c.req.param();
    const view = views(c).familyTree.get(id, entryId) ?? FAMILY_TREE_DEFAULT_VIEW;
    return c.json(familyTree(worlds.db(id), worlds.info(id).present, entryId, view));
  });
  app.put('/api/worlds/:id/entries/:entryId/family-tree', async (c) => {
    const { id, entryId } = c.req.param();
    const view = asFamilyTreeView(await readJson(c));
    if (!view) return fail(c, 'invalid_input');
    const tree = familyTree(worlds.db(id), worlds.info(id).present, entryId, view);
    views(c).familyTree.set(id, entryId, view);
    return c.json(tree);
  });
  app.get('/api/worlds/:id/entries/:entryId/structure', (c) => {
    const { id, entryId } = c.req.param();
    const view = views(c).structure.get(id, entryId) ?? STRUCTURE_DEFAULT_VIEW;
    return c.json(structure(worlds.db(id), worlds.info(id).present, entryId, view));
  });
  app.put('/api/worlds/:id/entries/:entryId/structure', async (c) => {
    const { id, entryId } = c.req.param();
    const view = asStructureView(await readJson(c));
    if (!view) return fail(c, 'invalid_input');
    const data = structure(worlds.db(id), worlds.info(id).present, entryId, view);
    views(c).structure.set(id, entryId, view);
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
    const saved = views(c).network.get(id, entryId);
    views(c).network.set(id, entryId, {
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

  return app;
}

function isLinkName(value: unknown): value is string {
  return typeof value === 'string' && value.length <= LIMITS.nameMaxLength && linkNameForm(value) !== '';
}

/** What linking answered, sent back for Undo: the replaced word can only be text. */
function asLinkUndo(b: Record<string, unknown> | null): LinkUndo | null {
  if (typeof b?.targetId !== 'string' || !Number.isSafeInteger(b.from) || (b.from as number) < 0) return null;
  if (!Array.isArray(b.replaced) || b.replaced.length === 0 || !checkTextDoc({ type: 'doc', content: b.replaced })) return null;
  const replaced = b.replaced as TextNode[];
  if (!replaced.every((node) => node.type === 'text' && node.text)) return null;
  return { targetId: b.targetId, from: b.from as number, replaced };
}

/** A Marker as the server handed it out before, sent back for Undo. */
function asStoredMarker(b: unknown): StoredMarker | null {
  if (!isMarkerPosition(b)) return null;
  const m = b as unknown as Record<string, unknown>;
  const texts = ['id', 'entryId', 'createdById', 'createdAt', 'updatedById', 'updatedAt'];
  if (!texts.every((k) => typeof m[k] === 'string')) return null;
  const { id, entryId, x, y, createdById, createdAt, updatedById, updatedAt } = m as unknown as StoredMarker;
  return { id, entryId, x, y, createdById, createdAt, updatedById, updatedAt };
}

/** What "Remove map" answered, sent back for Undo. */
function asRemovedMap(b: unknown): RemovedMap | null {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const r = b as Record<string, unknown>;
  if (!['placeId', 'imageId', 'createdById', 'createdAt'].every((k) => typeof r[k] === 'string') || !Array.isArray(r.markers)) return null;
  const markers = r.markers.map(asStoredMarker);
  if (markers.some((m) => m === null)) return null;
  const { placeId, imageId, createdById, createdAt } = r as unknown as RemovedMap;
  return { placeId, imageId, createdById, createdAt, markers: markers as StoredMarker[] };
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
    patch.aliases = b.aliases;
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
    input.options = b.options;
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
  return Array.isArray(ids) && ids.every((x) => typeof x === 'string') ? ids : null;
}
