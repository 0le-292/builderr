import { recordChange } from './change-log';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';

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
      recordChange(db, author.id, 'settings');
      return;
    }

    const findLegacy = db.prepare("SELECT id FROM author_list WHERE name = ? AND id LIKE 'legacy:%'");
    for (const name of [...author.previousNames, author.name]) {
      const legacy = findLegacy.get(name) as { id: string } | undefined;
      if (!legacy) continue;
      // Foreign keys cascade the assignment to Favorites, Revisions and all other references.
      db.prepare('UPDATE author_list SET id = ?, name = ? WHERE id = ?').run(author.id, author.name, legacy.id);
      if (name !== author.name) recordChange(db, author.id, 'settings');
      return;
    }

    db.prepare('INSERT INTO author_list (id, name) VALUES (?, ?)').run(author.id, author.name);
  });
}
