import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { TRANSFER_CHUNK_BYTES, UUID_PATTERN, type Account } from '../../shared/server-api';
import { assignAuthors, listAuthors } from '../author-list';
import { openWorldDb, WORLD_FILE_NAME } from '../db/world-db';
import { fail, readJson } from '../http';
import { parseAssignments, transferFiles, validTransferFile } from '../transfer-files';
import { movedLocation } from '../world-move';
import { WorldError, type WorldStore } from '../world-store';
import type { Accounts } from './accounts';
import type { ServerWorlds } from './worlds';
import { fitsZip, worldZip } from './world-zip';

const BYTE_LIMIT = 4 * 1024 ** 3 - 1;
const DAY_MS = 24 * 60 * 60 * 1000;

function hasRecentFile(path: string, cutoff: number): boolean {
  const stat = lstatSync(path);
  return stat.isDirectory()
    ? readdirSync(path).some((name) => hasRecentFile(join(path, name), cutoff))
    : stat.mtimeMs > cutoff;
}

export function transferRoutes(
  staging: string, accounts: Accounts, worlds: WorldStore, serverWorlds: ServerWorlds,
) {
  const app = new Hono<{ Variables: { account: Account } }>();
  const finalizing = new Set<string>();
  mkdirSync(staging, { recursive: true });
  for (const entry of readdirSync(staging, { withFileTypes: true })) {
    if (entry.isDirectory() && /^\.(import|download)-/.test(entry.name)) {
      rmSync(join(staging, entry.name), { recursive: true, force: true });
    }
  }

  const sweepUploads = () => {
    const cutoff = Date.now() - 7 * DAY_MS;
    // Keep the walk and deletion synchronous so a chunk cannot arrive between them.
    for (const account of readdirSync(staging, { withFileTypes: true })) {
      if (!account.isDirectory() || !UUID_PATTERN.test(account.name)) continue;
      const folder = join(staging, account.name);
      for (const world of readdirSync(folder, { withFileTypes: true })) {
        if (!world.isDirectory() || !UUID_PATTERN.test(world.name)) continue;
        const stage = join(folder, world.name);
        if (!finalizing.has(stage) && !hasRecentFile(stage, cutoff)) {
          rmSync(stage, { recursive: true, force: true });
        }
      }
    }
  };
  sweepUploads();
  const sweepTimer = setInterval(() => {
    try {
      sweepUploads();
    } catch (error) {
      console.error('Could not clean up expired World uploads', error);
    }
  }, DAY_MS).unref();

  // Refused with the first chunk. An upload that already arrived still answers as before.
  app.use('/api/uploads/:id/*', async (c, next) => {
    const account = c.get('account');
    if (c.req.method !== 'GET' && !serverWorlds.wasUploaded(c.req.param('id'), account)) serverWorlds.requireCreator(account.id);
    await next();
  });

  app.get('/api/uploads/:id', (c) => {
    const id = c.req.param('id');
    if (!UUID_PATTERN.test(id)) return fail(c, 'transfer_invalid');
    return c.json({ published: serverWorlds.wasUploaded(id, c.get('account')) });
  });

  app.put('/api/uploads/:id/chunk', bodyLimit({
    maxSize: TRANSFER_CHUNK_BYTES, onError: (c) => fail(c, 'transfer_invalid', 413),
  }), async (c) => {
    const id = c.req.param('id');
    const file = c.req.query('file') ?? '';
    const rawOffset = c.req.query('offset') ?? '';
    const offset = Number(rawOffset);
    if (!UUID_PATTERN.test(id) || !validTransferFile(file) || !/^\d+$/.test(rawOffset) || offset > BYTE_LIMIT) {
      return fail(c, 'transfer_invalid');
    }
    const bytes = Buffer.from(await c.req.arrayBuffer());
    if (!bytes.length || offset + bytes.length > BYTE_LIMIT) {
      return fail(c, 'transfer_invalid');
    }
    const account = c.get('account');
    if (serverWorlds.wasUploaded(id, account)) return c.body(null, 204);
    const stage = join(staging, account.id, id);
    if (finalizing.has(stage)) return fail(c, 'transfer_conflict', 409);
    const target = join(stage, file);
    if (offset === 0) {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    } else {
      if (statSync(target, { throwIfNoEntry: false })?.size !== offset) return fail(c, 'transfer_conflict', 409);
      appendFileSync(target, bytes);
    }
    return c.body(null, 204);
  });

  app.post('/api/uploads/:id/finish', bodyLimit({
    maxSize: 1024 * 1024, onError: (c) => fail(c, 'transfer_invalid', 413),
  }), async (c) => {
    const id = c.req.param('id');
    const body = await readJson(c);
    const assignments = parseAssignments(body?.assignments);
    if (!UUID_PATTERN.test(id) || !assignments) return fail(c, 'transfer_invalid');
    const account = c.get('account');
    if (serverWorlds.wasUploaded(id, account)) return c.json({ id });
    const stage = join(staging, account.id, id);
    if (!existsSync(join(stage, WORLD_FILE_NAME)) || finalizing.has(stage)) return fail(c, 'transfer_conflict', 409);

    const candidate = mkdtempSync(join(staging, '.import-'));
    finalizing.add(stage);
    try {
      await cp(stage, candidate, { recursive: true });
      let db: DatabaseSync;
      try {
        db = openWorldDb(join(candidate, WORLD_FILE_NAME), { create: false });
      } catch {
        return fail(c, 'transfer_invalid');
      }
      try {
        if (movedLocation(db) || !db.prepare('SELECT 1 FROM world WHERE singleton = 1').get()
          || db.prepare('PRAGMA foreign_key_check').get()
          || (db.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check !== 'ok') {
          return fail(c, 'transfer_invalid');
        }
        const authors = new Set(listAuthors(db).map((author) => author.id));
        if (assignments.length !== authors.size || assignments.some(({ authorId }) => !authors.has(authorId))) {
          return fail(c, 'transfer_invalid');
        }
        transferFiles(db, candidate);
        const accountIds = new Set(accounts.all().map(({ id: accountId }) => accountId));
        assignAuthors(db, new Map(assignments.flatMap(({ authorId, accountId }) =>
          accountId ? [[authorId, accounts.ref(accountId)]] : [],
        )), assignments.filter(({ authorId, accountId }) => !accountId && accountIds.has(authorId))
          .map(({ authorId }) => authorId));
        db.prepare('UPDATE world SET id = ? WHERE singleton = 1').run(id);
      } finally {
        db.close();
      }
      serverWorlds.publishUpload(id, account, candidate);
      rmSync(stage, { recursive: true, force: true });
      return c.json({ id }, 201);
    } finally {
      finalizing.delete(stage);
      rmSync(candidate, { recursive: true, force: true });
    }
  });

  app.get('/api/worlds/:id/download', (c) => {
    const id = c.req.param('id');
    const snapshot = mkdtempSync(join(staging, '.download-'));
    const clean = () => rmSync(snapshot, { recursive: true, force: true });
    try {
      // SQLite snapshots the metadata while image filenames are immutable.
      const database = join(snapshot, WORLD_FILE_NAME);
      worlds.db(id).prepare('VACUUM INTO ?').run(database);
      const db = new DatabaseSync(database, { readOnly: true });
      let files: ReturnType<typeof transferFiles>;
      try {
        files = transferFiles(db, worlds.info(id).path, database);
      } finally {
        db.close();
      }
      if (!fitsZip(files)) throw new WorldError('transfer_invalid');
      const stream = Readable.from(worldZip(files));
      stream.once('close', clean);
      return new Response(Readable.toWeb(stream) as ReadableStream, {
        headers: { 'content-type': 'application/zip', 'cache-control': 'no-store' },
      });
    } catch (error) {
      clean();
      throw error;
    }
  });

  return { app, close: () => clearInterval(sweepTimer) };
}
