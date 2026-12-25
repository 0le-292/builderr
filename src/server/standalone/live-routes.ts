// Server routes for working at the same time (M6.5). The World routes themselves stay as in
// the app; these wrap them with Edit Locks and tell other programs what changed.

import { Hono, type Context, type MiddlewareHandler } from 'hono';
import type { ErrorCode } from '../../shared/api';
import { checkTextDoc } from '../../shared/text';
import { CLIENT_HEADER, UUID_PATTERN, type Account, type LiveScope, type LockHolder } from '../../shared/server-api';
import { EntryStore } from '../entry-store';
import { fail, readJson } from '../http';
import type { WorldStore } from '../world-store';
import { liveStream, sameHolder, type LiveHub } from './live';

type Env = { Variables: { account: Account; token: string } };

/** The program sending the request. Old or foreign callers without an id count as one program per Account. */
export function holderOf(c: Context<Env>): LockHolder {
  const account = c.get('account');
  const header = c.req.header(CLIENT_HEADER) ?? '';
  return { clientId: UUID_PATTERN.test(header) ? header : `account:${account.id}`, accountId: account.id, writerName: account.writerName };
}

export const isReading = (c: Context) => c.req.method === 'GET' || c.req.method === 'HEAD';

/** The part of the path after `/api/worlds/<id>`. */
export const suffixOf = (c: Context) => c.req.path.slice(`/api/worlds/${c.req.param('id')}`.length);

/**
 * Changes that take the Edit Lock: name, Aliases, time, Entry Image, Canon Status, Fields, Restore of a Revision
 * and the Map of a Place (its image, not its Markers: spec M10). Text has its own route.
 */
const LOCKING = /^\/entries\/([^/]+)(?:\/(?:image|time-span|canon-status|map(?:\/restore)?|revisions\/[^/]+\/restore|fields(?:\/[^/]+(?:\/promote)?)?))?$/;

/** Linking a place in another text (M11) and its Undo: refused like the changes above, but the author is on another page, so no Edit Lock stays. */
const LOCKING_BRIEFLY = /^\/entries\/([^/]+)\/(?:link|unlink)$/;

/** Changes nobody else needs to hear about: own views, Favorites, image files, members, the lock routes. */
const QUIET = /^\/(?:entries\/[^/]+\/(?:network-view|family-tree|structure|structure-network|favorite|lock|take-over)|images|members(?:\/.*)?|live(?:\/.*)?|download)$/;

function scopesOf(method: string, suffix: string): { scopes: LiveScope[]; entryId: string | null } | null {
  if (method === 'GET' || method === 'HEAD' || QUIET.test(suffix)) return null;
  if (suffix === '') return { scopes: ['world'], entryId: null };
  const entry = /^\/entries\/([^/]+)/.exec(suffix)?.[1] ?? null;
  if (/^\/entries\/[^/]+\/(?:trash|restore)$/.test(suffix) || suffix.startsWith('/trash')) {
    // Maps of Places and Markers of Entries in the Trash disappear and come back with them.
    return { scopes: ['trash', 'entry', 'relations', 'maps'], entryId: entry };
  }
  // The Map's image also changes the Place's page ("Map", "+ Add map"). Markers only the Atlas.
  if (/^\/entries\/[^/]+\/map(?:\/restore)?$/.test(suffix)) return { scopes: ['maps', 'entry'], entryId: entry };
  const mapPlace = /^\/maps\/([^/]+)\/markers/.exec(suffix)?.[1];
  if (mapPlace) return { scopes: ['maps'], entryId: mapPlace };
  if (/^\/(?:relations|relation-types|relation-groups)/.test(suffix) || /\/references$/.test(suffix)) {
    return { scopes: ['relations'], entryId: entry };
  }
  // Every Entry that had the option loses it.
  if (method === 'DELETE' && /^\/lists\/[^/]+\/options\//.test(suffix)) return { scopes: ['types', 'entry'], entryId: null };
  if (/^\/(?:types|fields|lists)/.test(suffix)) return { scopes: ['types'], entryId: null };
  // A new Field "on all of this type" or a promoted one also changes the Template.
  if (/\/fields(?:\/[^/]+\/promote)?$/.test(suffix) && method === 'POST') return { scopes: ['entry', 'types'], entryId: entry };
  return { scopes: ['entry'], entryId: entry };
}

/** `requireStillAllowed`: for a handler that waited for the body. Throws if the Account may no longer do this. */
export function liveRoutes(live: LiveHub, worlds: WorldStore, requireStillAllowed: (c: Context<Env>) => void) {
  const app = new Hono<Env>();

  /** Every request is a sign of life; changes take Edit Locks and are told to the others. */
  const watch: MiddlewareHandler<Env> = async (c, next) => {
    const holder = holderOf(c);
    const worldId = c.req.param('id')!;
    const suffix = suffixOf(c);
    if (suffix !== '/ai-access') live.touch(worldId, holder);
    const briefly = LOCKING_BRIEFLY.exec(suffix);
    const locking = !isReading(c) && (briefly ?? LOCKING.exec(suffix));
    if (locking) {
      const entryId = locking[1]!;
      const before = live.holder(worldId, entryId);
      const other = live.claim(worldId, entryId, holder);
      if (other) return c.json({ error: { code: 'entry_locked', writerName: other.writerName } }, 409);
      await next();
      if (briefly && !before) live.release(worldId, entryId, holder);
    } else await next();
    const change = c.res.status < 400 ? scopesOf(c.req.method, suffix) : null;
    if (!change) return;
    if (c.req.method === 'POST' && /^\/entries\/[^/]+\/trash$/.test(suffix) && change.entryId) {
      live.trashed(worldId, change.entryId, holder);
    }
    live.changed(worldId, change.scopes, change.entryId, holder.clientId);
  };
  // Also matches /api/worlds/:id itself (World settings).
  app.use('/api/worlds/:id/*', watch);

  app.get('/api/worlds/:id/live', (c) => liveStream(live, c.req.param('id'), holderOf(c), c.get('token'), c.req.raw.signal));
  app.post('/api/worlds/:id/live/ping', (c) => c.body(null, 204));

  /** The first change in the editor takes the Edit Lock right away, before the text is saved. */
  app.put('/api/worlds/:id/entries/:entryId/lock', (c) => {
    const { id, entryId } = c.req.param();
    new EntryStore(worlds.db(id), c.get('account').id).get(entryId);
    const other = live.claim(id, entryId, holderOf(c));
    return other ? c.json({ error: { code: 'entry_locked', writerName: other.writerName } }, 409) : c.body(null, 204);
  });
  app.delete('/api/worlds/:id/entries/:entryId/lock', (c) => {
    live.release(c.req.param('id'), c.req.param('entryId'), holderOf(c));
    return c.body(null, 204);
  });
  /** Take Over: everything that reached the server is saved already; text still on its way becomes a Revision. */
  app.post('/api/worlds/:id/entries/:entryId/take-over', (c) => {
    const { id, entryId } = c.req.param();
    const entry = new EntryStore(worlds.db(id), c.get('account').id).get(entryId);
    if (entry.trashedAt) return fail(c, 'entry_not_found', 404);
    live.takeOver(id, entryId, holderOf(c));
    return c.json(entry);
  });

  /**
   * Text never overwrites what someone else wrote (spec M6, "Text ohne Verbindung"). It is kept
   * as a Revision instead when someone else holds the Edit Lock, or when another Author changed
   * the Entry after `base`, the last state this program saw.
   */
  app.put('/api/worlds/:id/entries/:entryId/text', async (c) => {
    const { id, entryId } = c.req.param();
    const body = await readJson(c);
    const text = checkTextDoc(body?.text);
    const base = typeof body?.base === 'string' ? body.base : null;
    if (!text) return fail(c, 'invalid_input');
    requireStillAllowed(c);
    const holder = holderOf(c);
    const store = new EntryStore(worlds.db(id), holder.accountId);
    /** Refuses the text, but keeps it as a Revision. */
    const rescued = (error: { code: ErrorCode; writerName?: string }) => {
      const revisionId = store.saveRevision(entryId, text);
      return c.json({ error: { ...error, savedAsRevision: true, revisionId } }, 409);
    };
    // Someone moved the Entry to the Trash while this was on its way.
    if (store.get(entryId).trashedAt) {
      return rescued({ code: 'entry_trashed' });
    }
    const current = live.holder(id, entryId);
    // Also checked while holding the lock: it may have been taken after `base` was seen.
    const conflict = current && !sameHolder(current, holder)
      ? { code: 'entry_locked' as const, writerName: current.writerName }
      : base !== null && store.changedByOthersSince(entryId, base);
    if (conflict) {
      const details = typeof conflict === 'string' ? { code: 'entry_changed_offline' as const, writerName: conflict } : conflict;
      return rescued(details);
    }
    const saved = store.setText(entryId, text);
    live.claim(id, entryId, holder);
    return c.json(saved);
  });

  return app;
}
