import { randomUUID } from 'node:crypto';
import { WorldError } from './world-store';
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

export function listAuthors(db: WorldDb): { id: string; name: string }[] {
  return db.prepare('SELECT id, name FROM author_list ORDER BY name, id').all() as { id: string; name: string }[];
}

/** Merge collisions in Favorites, then move every foreign key before removing a merged author. */
export function assignAuthors(
  db: WorldDb, assignments: ReadonlyMap<string, { id: string; writerName: string }>, keepAsName: readonly string[],
): void {
  transaction(db, () => {
    for (const id of keepAsName) {
      // A downloaded World can already contain Account IDs. Keeping one as a name must
      // detach its existing contributions from that Account, including any future renames.
      db.prepare('UPDATE author_list SET id = ? WHERE id = ?').run(`name:${randomUUID()}`, id);
    }
    const temporary = new Map<string, { id: string; writerName: string }>();
    for (const [source, target] of assignments) {
      if (source === target.id) continue;
      const id = `transfer:${randomUUID()}`;
      if (db.prepare('UPDATE author_list SET id = ? WHERE id = ?').run(id, source).changes !== 1) {
        throw new WorldError('transfer_invalid');
      }
      temporary.set(id, target);
    }
    for (const [source, target] of temporary) {
      accountWritingAuthor(target).register(db);
      db.prepare(`INSERT INTO favorite (author, entry_id, created_at)
        SELECT ?, entry_id, created_at FROM favorite WHERE author = ?
        ON CONFLICT (author, entry_id) DO UPDATE SET created_at = min(favorite.created_at, excluded.created_at)`).run(target.id, source);
      db.prepare('DELETE FROM favorite WHERE author = ?').run(source);
      for (const [table, columns] of Object.entries({
        world: ['created_by'], entry: ['created_by', 'updated_by', 'trashed_by'],
        entry_revision: ['author'], relation: ['created_by', 'updated_by'],
        image_file: ['created_by'], change_log: ['author_id'],
        map: ['created_by', 'updated_by'], marker: ['created_by', 'updated_by'],
      })) {
        for (const column of columns) db.prepare(`UPDATE ${table} SET ${column} = ? WHERE ${column} = ?`).run(target.id, source);
      }
      db.prepare('DELETE FROM author_list WHERE id = ?').run(source);
    }
    for (const target of assignments.values()) accountWritingAuthor(target).register(db);
  });
}
