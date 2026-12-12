import { randomUUID } from 'node:crypto';
import { mkdir, open, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import type { ImageFile, ImageMediaType } from '../shared/api';
import { UUID_PATTERN } from '../shared/server-api';
import { supportedSchemaVersion, WORLD_FILE_NAME, WorldNewerThanAppError, type WorldDb } from './db/world-db';
import { now } from './change-log';
import { WorldError, type WorldStore } from './world-store';

const mediaTypes = new Map<string, ImageMediaType>([
  ['png', 'image/png'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
]);

export function requireImageFile(db: WorldDb, id: string): ImageMediaType {
  const file = UUID_PATTERN.test(id)
    ? db.prepare('SELECT media_type FROM image_file WHERE id = ?').get(id) as { media_type: ImageMediaType } | undefined
    : undefined;
  if (!file) throw new WorldError('image_not_found');
  return file.media_type;
}

export async function saveImageFile(
  worlds: WorldStore, worldId: string, authorId: string, originalName: string, bytes: Buffer,
): Promise<ImageFile> {
  const db = worlds.db(worldId);
  const dir = join(worlds.info(worldId).path, 'images');
  const previewDir = join(dir, 'preview');
  const image = sharp(bytes, { failOn: 'warning' });
  let mediaType: ImageMediaType;
  let width: number;
  let height: number;
  let preview: Buffer;
  try {
    const meta = await image.metadata();
    const type = mediaTypes.get(meta.format);
    if (!type) throw new WorldError('image_invalid');
    mediaType = type;
    ({ width, height } = meta.autoOrient);
    // Keep a single lightweight frame for the page. The viewer serves the untouched original.
    preview = await image.autoOrient()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp()
      .toBuffer();
  } catch {
    throw new WorldError('image_invalid');
  }

  const id = randomUUID();
  const originalPath = join(dir, id);
  const previewPath = join(previewDir, id);
  const createdAt = now();
  await mkdir(previewDir, { recursive: true });
  try {
    await writeFile(originalPath, bytes, { flag: 'wx' });
    await writeFile(previewPath, preview, { flag: 'wx' });
    // The World may have closed (or another copy may have opened) during processing.
    if (worlds.db(worldId) !== db) throw new WorldError('world_not_open');
    worlds.requireWritable(worldId);
    const { name: createdBy } = db.prepare('SELECT name FROM author_list WHERE id = ?').get(authorId) as { name: string };
    db.prepare(`
      INSERT INTO image_file (id, filename, original_name, media_type, size, width, height, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, id, originalName, mediaType, bytes.length, width, height, authorId, createdAt);
    return { id, originalName, mediaType, size: bytes.length, width, height, createdBy, createdAt };
  } catch (error) {
    await Promise.allSettled([rm(originalPath, { force: true }), rm(previewPath, { force: true })]);
    throw error;
  }
}

export async function readImageFile(worlds: WorldStore, worldId: string, id: string, preview: boolean) {
  const mediaType = requireImageFile(worlds.db(worldId), id);
  return streamImageFile(worlds.info(worldId).path, id, mediaType, preview);
}

/** Reads the selected clipboard source even after its World was closed or forgotten. */
export async function readClipboardImageFile(path: string, worldId: string, id: string) {
  let mediaType: ImageMediaType;
  try {
    const db = new DatabaseSync(join(path, WORLD_FILE_NAME), { readOnly: true });
    try {
      supportedSchemaVersion(db);
      const world = db.prepare('SELECT id FROM world WHERE singleton = 1').get();
      if (world?.id !== worldId) throw new WorldError('image_not_found');
      mediaType = requireImageFile(db, id);
    } finally {
      db.close();
    }
  } catch (error) {
    if (error instanceof WorldNewerThanAppError) throw new WorldError('world_newer_than_app');
    if (error instanceof WorldError) throw error;
    // The local folder may have been moved or replaced since it was opened.
    throw new WorldError('image_not_found');
  }
  return streamImageFile(path, id, mediaType, false);
}

async function streamImageFile(path: string, id: string, mediaType: ImageMediaType, preview: boolean) {
  const dir = join(path, 'images');
  const filename = preview ? join(dir, 'preview', id) : join(dir, id);
  const file = await open(filename, 'r').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new WorldError('image_not_found');
    throw error;
  });
  const stream = file.createReadStream();
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      'content-type': preview ? 'image/webp' : mediaType,
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
