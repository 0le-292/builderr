import { lstatSync } from 'node:fs';
import { join } from 'node:path';
import type { WorldDb } from './db/world-db';
import { WORLD_FILE_NAME } from './db/world-db';
import { UUID_PATTERN, type AuthorAssignment } from '../shared/server-api';
import { WorldError } from './world-store';

export function validTransferFile(name: string): boolean {
  if (name === WORLD_FILE_NAME) return true;
  const match = /^images\/(?:(?:preview|map)\/)?([^/]+)$/.exec(name);
  return !!match && UUID_PATTERN.test(match[1]!);
}

/** The DB snapshot determines which immutable image files belong to the copy. */
export function transferFiles(db: WorldDb, folder: string, database = join(folder, WORLD_FILE_NAME)) {
  const files: { name: string; path: string; expectedSize?: number }[] = [{ name: WORLD_FILE_NAME, path: database }];
  const images = db.prepare('SELECT id, filename, size FROM image_file ORDER BY id').all() as
    { id: string; filename: string; size: number }[];
  for (const { id, filename, size } of images) {
    if (!UUID_PATTERN.test(id) || filename !== id) throw new WorldError('transfer_invalid');
    for (const dir of ['images', 'images/preview']) {
      const name = `${dir}/${id}`;
      files.push({ name, path: join(folder, name), expectedSize: dir === 'images' ? size : undefined });
    }
    // Only for images used as a Map (M10). A missing one is made again on first use.
    const mapVersion = `images/map/${id}`;
    if (lstatSync(join(folder, mapVersion), { throwIfNoEntry: false })?.isFile()) {
      files.push({ name: mapVersion, path: join(folder, mapVersion) });
    }
  }
  return files.map((file) => {
    const stat = lstatSync(file.path, { throwIfNoEntry: false });
    if (!stat?.isFile() || (file.expectedSize !== undefined && stat.size !== file.expectedSize)) throw new WorldError('transfer_invalid');
    return { ...file, size: stat.size };
  });
}

export function parseAssignments(value: unknown): AuthorAssignment[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const result: AuthorAssignment[] = [];
  for (const entry of value) {
    const { authorId, accountId } = entry ?? {};
    if (typeof authorId !== 'string' || seen.has(authorId)
      || (accountId !== null && (typeof accountId !== 'string' || !UUID_PATTERN.test(accountId)))) return null;
    seen.add(authorId);
    result.push({ authorId, accountId });
  }
  return result;
}
