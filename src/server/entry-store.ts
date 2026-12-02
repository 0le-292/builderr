// Entries inside an open World: create, rename, Aliases, Trash and Favorites.
// Every change to an Entry remembers who made it and when ("last edited by").
// Favorites are personal and do not count as a change to the Entry.

import { randomUUID } from 'node:crypto';
import { BASE_TYPES, type BaseType, type CreateEntryInput, type EntryDetail, type EntrySummary, type EntryTypeInfo, type UpdateEntryInput } from '../shared/api';
import { checkAliases, checkEntryName } from '../shared/validation';
import type { WorldDb } from './db/world-db';
import { now, WorldError } from './world-store';

interface EntryRow {
  id: string;
  type_id: string;
  name: string;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  trashed_at: string | null;
  favorite: number;
}

const SELECT_ENTRY = `
  SELECT e.id, e.type_id, e.name, e.created_at, e.created_by, e.updated_at, e.updated_by, e.trashed_at,
         EXISTS (SELECT 1 FROM favorite f WHERE f.entry_id = e.id AND f.author = ?) AS favorite
  FROM entry e`;

export class EntryStore {
  constructor(
    private readonly db: WorldDb,
    /** The Author of this installation. Written into every change. */
    private readonly author: string,
  ) {}

  types(): EntryTypeInfo[] {
    const rows = this.db.prepare('SELECT id, base_type, name FROM entry_type ORDER BY position, id').all() as unknown as Array<{
      id: string;
      base_type: string;
      name: string | null;
    }>;
    return rows
      .filter((r) => (BASE_TYPES as readonly string[]).includes(r.base_type))
      .map((r) => ({ id: r.id, baseType: r.base_type as BaseType, name: r.name }));
  }

  /** All Entries that are not in the Trash. */
  list(): EntrySummary[] {
    const rows = this.db.prepare(`${SELECT_ENTRY} WHERE e.trashed_at IS NULL`).all(this.author) as unknown as EntryRow[];
    return rows.map(summary);
  }

  get(id: string): EntryDetail {
    const row = this.db.prepare(`${SELECT_ENTRY} WHERE e.id = ?`).get(this.author, id) as unknown as EntryRow | undefined;
    if (!row) throw new WorldError('entry_not_found');
    const aliases = this.db.prepare('SELECT name FROM entry_alias WHERE entry_id = ? ORDER BY position').all(id) as unknown as Array<{
      name: string;
    }>;
    return {
      ...summary(row),
      aliases: aliases.map((a) => a.name),
      createdAt: row.created_at,
      createdBy: row.created_by,
      updatedBy: row.updated_by,
      trashedAt: row.trashed_at,
    };
  }

  create(input: CreateEntryInput): EntryDetail {
    const name = input.name.trim();
    const problem = checkEntryName(name);
    if (problem) throw new WorldError(problem);
    if (!this.db.prepare('SELECT 1 FROM entry_type WHERE id = ?').get(input.typeId)) throw new WorldError('entry_type_unknown');
    const id = randomUUID();
    const t = now();
    this.db
      .prepare(
        `INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.typeId, name, t, this.author, t, this.author);
    return this.get(id);
  }

  update(id: string, patch: UpdateEntryInput): EntryDetail {
    const current = this.getActive(id);
    const name = patch.name !== undefined ? patch.name.trim() : current.name;
    const aliases = patch.aliases !== undefined ? patch.aliases.map((a) => a.trim()) : current.aliases;
    const problem = checkEntryName(name) ?? checkAliases(name, aliases);
    if (problem) throw new WorldError(problem);

    const nameChanged = name !== current.name;
    const aliasesChanged = aliases.length !== current.aliases.length || aliases.some((a, i) => a !== current.aliases[i]);
    // Saving without a real change must not claim the Entry as edited.
    if (!nameChanged && !aliasesChanged) return current;

    this.transaction(() => {
      this.db.prepare('UPDATE entry SET name = ?, updated_at = ?, updated_by = ? WHERE id = ?').run(name, now(), this.author, id);
      if (aliasesChanged) {
        this.db.prepare('DELETE FROM entry_alias WHERE entry_id = ?').run(id);
        const insert = this.db.prepare('INSERT INTO entry_alias (entry_id, position, name) VALUES (?, ?, ?)');
        aliases.forEach((a, i) => insert.run(id, i, a));
      }
    });
    return this.get(id);
  }

  /** Moves the Entry to the Trash. Nothing is deleted. */
  trash(id: string): EntryDetail {
    this.getActive(id);
    this.db.prepare('UPDATE entry SET trashed_at = ?, trashed_by = ? WHERE id = ?').run(now(), this.author, id);
    return this.get(id);
  }

  /** Takes the Entry out of the Trash, exactly as it was. */
  restore(id: string): EntryDetail {
    this.get(id);
    this.db.prepare('UPDATE entry SET trashed_at = NULL, trashed_by = NULL WHERE id = ?').run(id);
    return this.get(id);
  }

  setFavorite(id: string, favorite: boolean): EntryDetail {
    this.getActive(id);
    if (favorite) {
      this.db.prepare('INSERT OR IGNORE INTO favorite (author, entry_id, created_at) VALUES (?, ?, ?)').run(this.author, id, now());
    } else {
      this.db.prepare('DELETE FROM favorite WHERE author = ? AND entry_id = ?').run(this.author, id);
    }
    return this.get(id);
  }

  /** An Entry that is not in the Trash. Entries in the Trash cannot be changed. */
  private getActive(id: string): EntryDetail {
    const entry = this.get(id);
    if (entry.trashedAt) throw new WorldError('entry_not_found');
    return entry;
  }

  private transaction(work: () => void): void {
    this.db.exec('BEGIN');
    try {
      work();
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }
}

function summary(row: EntryRow): EntrySummary {
  return { id: row.id, typeId: row.type_id, name: row.name, updatedAt: row.updated_at, favorite: row.favorite === 1 };
}
