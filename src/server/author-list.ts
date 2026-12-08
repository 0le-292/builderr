import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';

// Prefix assigned by migration 12 to names awaiting an installation ID.
const LEGACY_AUTHOR_ID_PREFIX = 'legacy:';

export interface LocalAuthor {
  id: string;
  name: string;
  previousNames: readonly string[];
}

/** Attach an installation to a World, claiming its old name if the migration supplied one. */
export function registerLocalAuthor(db: WorldDb, author: LocalAuthor): void {
  transaction(db, () => {
    const byId = db.prepare('SELECT name FROM author_list WHERE id = ?').get(author.id) as { name: string } | undefined;
    if (byId) {
      if (byId.name === author.name) return;
      db.prepare('UPDATE author_list SET name = ? WHERE id = ?').run(author.name, author.id);
      return;
    }

    const findLegacy = db.prepare('SELECT id FROM author_list WHERE name = ? AND id LIKE ?');
    for (const name of [author.name, ...author.previousNames]) {
      const legacy = findLegacy.get(name, `${LEGACY_AUTHOR_ID_PREFIX}%`) as { id: string } | undefined;
      if (!legacy) continue;
      // Foreign keys cascade the assignment to Favorites, Revisions and all other references.
      db.prepare('UPDATE author_list SET id = ?, name = ? WHERE id = ?').run(author.id, author.name, legacy.id);
      return;
    }

    db.prepare('INSERT INTO author_list (id, name) VALUES (?, ?)').run(author.id, author.name);
  });
}
