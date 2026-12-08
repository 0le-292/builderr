import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';

// Prefix assigned by migration 12 to names awaiting an installation ID.
const LEGACY_AUTHOR_ID_PREFIX = 'legacy:';

export interface LocalAuthor {
  id: string;
  name: string;
  previousNames: readonly string[];
}

/** Who is writing, and how they get into a World's Author List. */
export interface WritingAuthor {
  id: string;
  register: (db: WorldDb) => void;
}

/** The author of this installation, writing in a Local World. */
export function localWritingAuthor(author: LocalAuthor): WritingAuthor {
  return { id: author.id, register: (db) => registerLocalAuthor(db, author) };
}

/**
 * An Account writing in a Server World. Its id is the author's id (ADR 0008). It never takes
 * over a name from before Accounts: those are assigned when the World is uploaded.
 */
export function accountWritingAuthor(account: { id: string; writerName: string }): WritingAuthor {
  return {
    id: account.id,
    register: (db) => {
      db.prepare(`INSERT INTO author_list (id, name) VALUES (?, ?)
                  ON CONFLICT (id) DO UPDATE SET name = excluded.name WHERE name <> excluded.name`)
        .run(account.id, account.writerName);
    },
  };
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
