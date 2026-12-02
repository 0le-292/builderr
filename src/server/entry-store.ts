// Entries inside an open World: create, rename, Aliases, Fields, Trash and Favorites.
// Every change to an Entry remembers who made it and when ("last edited by").
// Favorites are personal and do not count as a change to the Entry.

import { randomUUID } from 'node:crypto';
import {
  LIMITS,
  type CreateEntryInput,
  type EntryDetail,
  type EntrySummary,
  type EntryWithTypes,
  type FieldValue,
  type NewEntryFieldInput,
  type UpdateEntryInput,
  type UpdateFieldInput,
} from '../shared/api';
import { checkAliases, checkEntryName, normalizeFieldValue } from '../shared/validation';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { FIELD_COLUMNS, fieldDef, sameFieldName, TemplateStore, type FieldRow } from './template-store';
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
  private readonly templates: TemplateStore;

  constructor(
    private readonly db: WorldDb,
    /** The Author of this installation. Written into every change. */
    private readonly author: string,
  ) {
    this.templates = new TemplateStore(db);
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
    const values = this.db.prepare('SELECT field_id, value FROM field_value WHERE entry_id = ?').all(id) as unknown as Array<{
      field_id: string;
      value: string;
    }>;
    return {
      ...summary(row),
      aliases: aliases.map((a) => a.name),
      createdAt: row.created_at,
      createdBy: row.created_by,
      updatedBy: row.updated_by,
      trashedAt: row.trashed_at,
      extraFields: this.extraFields(id).map(fieldDef),
      values: Object.fromEntries(values.map((v) => [v.field_id, JSON.parse(v.value) as FieldValue])),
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

    transaction(this.db, () => {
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

  // --- Fields (M1.3) ---------------------------------------------------------------------

  /** Fills, changes or empties (value null) a Template Field or Extra Field of the Entry. */
  setFieldValue(id: string, fieldId: string, value: unknown): EntryDetail {
    const entry = this.getActive(id);
    const field = this.fieldOf(entry, fieldId);
    const result = normalizeFieldValue(fieldDef(field), value, this.templates.optionIds(field.list_id));
    if ('error' in result) throw new WorldError(result.error);
    const before = entry.values[fieldId];
    if (JSON.stringify(before ?? null) === JSON.stringify(result.value)) return entry;
    transaction(this.db, () => {
      if (result.value === null) this.db.prepare('DELETE FROM field_value WHERE entry_id = ? AND field_id = ?').run(id, fieldId);
      else
        this.db
          .prepare('INSERT INTO field_value (entry_id, field_id, value) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value')
          .run(id, fieldId, JSON.stringify(result.value));
      this.touch(id);
    });
    return this.get(id);
  }

  /** The "+" on the entry page: an Extra Field, or with "show on all" a new Template Field. */
  addField(id: string, input: NewEntryFieldInput): EntryWithTypes {
    const entry = this.getActive(id);
    if (input.onAllOfType) {
      this.templates.addTemplateField(entry.typeId, input);
      return { entry: this.get(id), types: this.templates.all() };
    }
    const draft = this.templates.checkNewField(input);
    if (this.visibleFields(entry).some((f) => sameFieldName(f, draft))) throw new WorldError('field_name_duplicate');
    if (entry.extraFields.length >= LIMITS.fieldsMax) throw new WorldError('too_many_fields');
    transaction(this.db, () => {
      const listId = draft.kind === 'choice' ? this.templates.createList(input.options ?? []) : null;
      const position = entry.extraFields.length === 0 ? 0 : Math.max(...this.extraFields(id).map((f) => f.position)) + 1;
      this.templates.insertField({ ...draft, id: randomUUID(), type_id: null, entry_id: id, list_id: listId, position });
      this.touch(id);
    });
    return { entry: this.get(id), types: this.templates.all() };
  }

  /** Renames an Extra Field or changes its unit. Template Fields are changed in the settings. */
  updateExtraField(id: string, fieldId: string, patch: UpdateFieldInput): EntryDetail {
    const entry = this.getActive(id);
    const field = this.extraFieldOf(entry, fieldId);
    this.templates.updateField(field.id, patch, this.visibleFields(entry));
    const after = this.templates.field(fieldId);
    if (after.name !== field.name || after.unit !== field.unit) this.touch(id);
    return this.get(id);
  }

  /** Deletes an Extra Field together with its value. */
  deleteExtraField(id: string, fieldId: string): EntryDetail {
    const entry = this.getActive(id);
    const field = this.extraFieldOf(entry, fieldId);
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM field WHERE id = ?').run(field.id);
      if (field.list_id) this.templates.dropListIfUnused(field.list_id);
      this.touch(id);
    });
    return this.get(id);
  }

  /** "Show on all <type>" for an existing Extra Field. */
  promoteExtraField(id: string, fieldId: string): EntryWithTypes {
    const entry = this.getActive(id);
    this.extraFieldOf(entry, fieldId);
    this.templates.promoteExtraField(fieldId);
    return { entry: this.get(id), types: this.templates.all() };
  }

  /** An Entry that is not in the Trash. Entries in the Trash cannot be changed. */
  private getActive(id: string): EntryDetail {
    const entry = this.get(id);
    if (entry.trashedAt) throw new WorldError('entry_not_found');
    return entry;
  }

  private extraFields(id: string): FieldRow[] {
    return this.db.prepare(`SELECT ${FIELD_COLUMNS} FROM field WHERE entry_id = ? ORDER BY position`).all(id) as unknown as FieldRow[];
  }

  /** Template Fields of the Entry's type and its Extra Fields. */
  private visibleFields(entry: EntryDetail): FieldRow[] {
    return [...this.templates.template(entry.typeId), ...this.extraFields(entry.id)];
  }

  private fieldOf(entry: EntryDetail, fieldId: string): FieldRow {
    const field = this.visibleFields(entry).find((f) => f.id === fieldId);
    if (!field) throw new WorldError('field_not_found');
    return field;
  }

  private extraFieldOf(entry: EntryDetail, fieldId: string): FieldRow {
    const field = this.extraFields(entry.id).find((f) => f.id === fieldId);
    if (!field) throw new WorldError('field_not_found');
    return field;
  }

  private touch(id: string): void {
    this.db.prepare('UPDATE entry SET updated_at = ?, updated_by = ? WHERE id = ?').run(now(), this.author, id);
  }
}

function summary(row: EntryRow): EntrySummary {
  return { id: row.id, typeId: row.type_id, name: row.name, updatedAt: row.updated_at, favorite: row.favorite === 1 };
}
