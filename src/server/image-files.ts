import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import sharp, { type Sharp } from 'sharp';
import type { ImageFile, ImageMediaType } from '../shared/api';
import { MAP_VERSION_MAX_PX } from '../shared/maps';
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

/** Longest side of the preview the pages show. */
const PREVIEW_MAX_PX = 1600;

/** A single upright WebP frame, at most `maxPx` on the longest side and never enlarged. */
const webpVersion = (image: Sharp, maxPx: number) =>
  image.autoOrient().resize(maxPx, maxPx, { fit: 'inside', withoutEnlargement: true }).webp().toBuffer();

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
    preview = await webpVersion(image, PREVIEW_MAX_PX);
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

/** The untouched original, the page preview (1600 px) or the Map Version (8192 px). All but the original are WebP. */
export type ImageVariant = 'original' | 'preview' | 'map';

export async function readImageFile(worlds: WorldStore, worldId: string, id: string, variant: ImageVariant) {
  const db = worlds.db(worldId);
  const mediaType = requireImageFile(db, id);
  if (variant === 'map') {
    // Only images used as a Map have one. Reading never renders 8192 px versions of other images.
    if (!db.prepare('SELECT 1 FROM map WHERE image_id = ?').get(id)) throw new WorldError('image_not_found');
    await ensureMapVersion(worlds, worldId, id);
  }
  return streamImageFile(worlds.info(worldId).path, id, mediaType, variant);
}

/** One creation per file at a time, even when two requests ask for it together. */
const creatingMapVersions = new Map<string, Promise<void>>();

/**
 * Makes the Map Version of an Image File unless it exists: WebP, at most MAP_VERSION_MAX_PX on the
 * longest side, never enlarged, original unchanged. Also repairs copies made without it (spec M10).
 */
export async function ensureMapVersion(worlds: WorldStore, worldId: string, id: string): Promise<void> {
  requireImageFile(worlds.db(worldId), id);
  const images = join(worlds.info(worldId).path, 'images');
  const target = join(images, 'map', id);
  if (await stat(target).then((s) => s.isFile(), () => false)) return;
  let pending = creatingMapVersions.get(target);
  if (!pending) {
    pending = createMapVersion(join(images, id), target).finally(() => creatingMapVersions.delete(target));
    creatingMapVersions.set(target, pending);
  }
  await pending;
}

async function createMapVersion(original: string, target: string): Promise<void> {
  const bytes = await readFile(original).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new WorldError('image_not_found');
    throw error;
  });
  let version: Buffer;
  try {
    version = await webpVersion(sharp(bytes, { failOn: 'warning' }), MAP_VERSION_MAX_PX);
  } catch {
    throw new WorldError('image_invalid');
  }
  // Written next to its final name and renamed, so a copy or a reader never sees half a file.
  const temp = join(dirname(target), `.${randomUUID()}.tmp`);
  await mkdir(dirname(target), { recursive: true });
  try {
    await writeFile(temp, version, { flag: 'wx' });
    await rename(temp, target);
  } finally {
    await rm(temp, { force: true });
  }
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
  return streamImageFile(path, id, mediaType, 'original');
}

async function streamImageFile(path: string, id: string, mediaType: ImageMediaType, variant: ImageVariant) {
  const dir = join(path, 'images');
  const filename = variant === 'original' ? join(dir, id) : join(dir, variant, id);
  const file = await open(filename, 'r').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') throw new WorldError('image_not_found');
    throw error;
  });
  const stream = file.createReadStream();
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      'content-type': variant === 'original' ? mediaType : 'image/webp',
      'cache-control': 'private, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
