// Entry Types, Templates and choice lists of an open World (ADR 0005). All of
// this is data in the World file; only the Base Types are fixed in code.
// When a Template Field is deleted, Entries keep their stored values as Extra Fields.
// A Reference Field's Relations return to Connections.

import { randomUUID } from 'node:crypto';
import {
  BASE_TYPES,
  LIMITS,
  type BaseType,
  type BuiltinList,
  type ChoiceListInfo,
  type ChoiceOption,
  type EntryTypeInfo,
  type EntryDetail,
  type ExtraReferenceField,
  type FieldDef,
  type FieldKind,
  type FieldValue,
  type NewFieldInput,
  type NewTypeInput,
  type RelationEnd,
  type UpdateFieldInput,
  type WorldTypes,
} from '../shared/api';
import { builtinName } from '../shared/builtin-names';
import type { LoggedField, LoggedFieldValue, StoredChangeDetails } from '../shared/changes';
import en from '../renderer/src/i18n/en.json';
import { checkLabel, checkUnit, relationOtherTypes, sameName } from '../shared/validation';
import { editEntry } from './change-log';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { relationTypeRules } from './relation-store';
import { nextPosition, reorder } from './positions';
import { WorldError } from './world-store';

export interface FieldRow {
  id: string;
  type_id: string | null;
  entry_id: string | null;
  key: string | null;
  name: string | null;
  kind: FieldKind;
  list_id: string | null;
  multiple: number;
  unit: string;
  relation_type_id: string | null;
  direction: RelationEnd | null;
  position: number;
}

export const FIELD_COLUMNS = 'id, type_id, entry_id, key, name, kind, list_id, multiple, unit, relation_type_id, direction, position';

/** A Field for the Change Log, with its name at that time. */
export function loggedField({ id, key, name, kind, unit }: FieldRow): LoggedField {
  return { id, key, name, kind, unit };
}

export function fieldDef(r: FieldRow): FieldDef {
  return {
    id: r.id,
    typeId: r.type_id,
    entryId: r.entry_id,
    key: r.key,
    name: r.name,
    kind: r.kind,
    listId: r.list_id,
    multiple: r.multiple === 1,
    unit: r.unit,
    relationTypeId: r.relation_type_id,
    direction: r.direction,
  };
}

/**
 * Two Fields count as "the same name" when their own names match, or when both
 * still carry the name that came with the World (same key).
 */
export function sameFieldName(a: Pick<FieldRow, 'key' | 'name'>, b: Pick<FieldRow, 'key' | 'name'>): boolean {
  if (a.name !== null && b.name !== null) return sameName(a.name, b.name);
  return a.name === null && b.name === null && a.key === b.key;
}

type FieldReference = Pick<FieldRow, 'relation_type_id' | 'direction'>;

function sameFieldReference(a: FieldReference, b: FieldReference): boolean {
  return a.relation_type_id !== null && a.relation_type_id === b.relation_type_id && a.direction === b.direction;
}

export function checkUniqueReference(field: FieldReference, existing: readonly FieldReference[]): void {
  if (existing.some((other) => sameFieldReference(field, other))) throw new WorldError('field_reference_duplicate');
}

interface TypeRow {
  id: string;
  base_type: BaseType;
  name: string | null;
  position: number;
}

export class TemplateStore {
  constructor(private readonly db: WorldDb) {}

  // --- Reading ------------------------------------------------------------------------

  all(): WorldTypes {
    return { types: this.types(), fields: this.templateFields(), lists: this.lists() };
  }

  types(): EntryTypeInfo[] {
    const rows = this.db.prepare('SELECT id, base_type, name, position FROM entry_type').all() as unknown as TypeRow[];
    const order = (r: TypeRow) => BASE_TYPES.indexOf(r.base_type);
    return rows
      .sort((a, b) => order(a) - order(b) || Number(a.name !== null) - Number(b.name !== null) || a.position - b.position)
      .map((r) => ({ id: r.id, baseType: r.base_type, name: r.name }));
  }

  templateFields(): FieldDef[] {
    const rows = this.db
      .prepare(`SELECT ${FIELD_COLUMNS} FROM field WHERE type_id IS NOT NULL ORDER BY type_id, position`)
      .all() as unknown as FieldRow[];
    return rows.map(fieldDef);
  }

  lists(): ChoiceListInfo[] {
    const lists = this.db.prepare('SELECT id, builtin FROM choice_list ORDER BY id').all() as unknown as Array<{ id: string; builtin: BuiltinList | null }>;
    const options = this.db.prepare('SELECT id, list_id, key, name FROM choice_option ORDER BY list_id, position').all() as unknown as Array<{
      id: string;
      list_id: string;
      key: string | null;
      name: string | null;
    }>;
    return lists.map((l) => ({
      id: l.id,
      builtin: l.builtin,
      options: options.filter((o) => o.list_id === l.id).map((o) => ({ id: o.id, key: o.key, name: o.name })),
    }));
  }

  field(id: string): FieldRow {
    const row = this.db.prepare(`SELECT ${FIELD_COLUMNS} FROM field WHERE id = ?`).get(id) as unknown as FieldRow | undefined;
    if (!row) throw new WorldError('field_not_found');
    return row;
  }

  /** Template Fields of one type, in order. */
  template(typeId: string): FieldRow[] {
    return this.db.prepare(`SELECT ${FIELD_COLUMNS} FROM field WHERE type_id = ? ORDER BY position`).all(typeId) as unknown as FieldRow[];
  }

  /** Field bindings on Entries of this type, including those in the Trash. */
  extraReferenceFields(typeId: string): ExtraReferenceField[] {
    return this.db.prepare(
      `SELECT DISTINCT f.name, f.relation_type_id AS relationTypeId, f.direction
       FROM field f JOIN entry e ON e.id = f.entry_id WHERE e.type_id = ? AND f.kind = 'reference'`,
    ).all(typeId) as unknown as ExtraReferenceField[];
  }

  /** What each Entry has chosen from a built-in list, the start Field `fieldKey` first. Options in list order come along. */
  chosenFrom(builtin: BuiltinList, fieldKey: string): { options: ChoiceOption[]; chosen: Map<string, ChoiceOption[]> } {
    const list = this.lists().find((candidate) => candidate.builtin === builtin)!;
    const byId = new Map(list.options.map((option) => [option.id, option]));
    const rows = this.db.prepare(
      `SELECT v.entry_id, v.value FROM field f JOIN field_value v ON v.field_id = f.id
       WHERE f.list_id = ? ORDER BY (f.key = ?) DESC, (f.type_id IS NOT NULL) DESC, f.position, f.id`,
    ).all(list.id, fieldKey) as unknown as Array<{ entry_id: string; value: string }>;
    const chosen = new Map<string, ChoiceOption[]>();
    for (const row of rows) {
      const options = chosen.get(row.entry_id) ?? [];
      chosen.set(row.entry_id, options);
      for (const id of JSON.parse(row.value) as string[]) {
        const option = byId.get(id)!;
        if (!options.includes(option)) options.push(option);
      }
    }
    return { options: list.options, chosen };
  }

  /** The options of one list, in order. */
  options(listId: string): ChoiceOption[] {
    return this.db.prepare('SELECT id, key, name FROM choice_option WHERE list_id = ? ORDER BY position').all(listId) as unknown as ChoiceOption[];
  }

  /** A Field value for the Change Log: chosen options with their names, in list order. */
  loggedValue(field: FieldRow, value: FieldValue | null): LoggedFieldValue | null {
    if (!Array.isArray(value)) return value;
    return this.options(field.list_id!).filter((option) => value.includes(option.id));
  }

  optionIds(listId: string | null): Set<string> {
    return new Set(listId ? this.options(listId).map((option) => option.id) : []);
  }

  // --- Own Entry Types -------------------------------------------------------------------

  /** A new own type on a Base Type. Its Template starts as a copy of the Base Type's Template. */
  createType(input: NewTypeInput): void {
    const name = input.name.trim();
    const problem = checkLabel(name);
    if (problem) throw new WorldError(problem);
    this.checkTypeName(name, null);
    const id = randomUUID();
    transaction(this.db, () => {
      const pos = nextPosition(this.db, 'SELECT MAX(position) AS m FROM entry_type');
      this.db.prepare('INSERT INTO entry_type (id, base_type, name, position) VALUES (?, ?, ?, ?)').run(id, input.baseType, name, pos);
      // The built-in type of a Base Type has the Base Type as its id.
      const clonedLists = new Map<string, string>();
      for (const f of this.template(input.baseType)) {
        let listId = f.list_id;
        if (listId && !this.isBuiltinList(listId)) {
          if (!clonedLists.has(listId)) clonedLists.set(listId, this.cloneList(listId));
          listId = clonedLists.get(listId)!;
        }
        this.insertField({ ...f, id: randomUUID(), type_id: id, entry_id: null, list_id: listId });
      }
    });
  }

  renameType(id: string, name: string): void {
    const row = this.ownType(id);
    const trimmed = name.trim();
    const problem = checkLabel(trimmed);
    if (problem) throw new WorldError(problem);
    if (trimmed === row.name) return;
    this.checkTypeName(trimmed, id);
    this.db.prepare('UPDATE entry_type SET name = ? WHERE id = ?').run(trimmed, id);
  }

  /** Only types without Entries (also none in the Trash) can be deleted. */
  deleteType(id: string): void {
    this.ownType(id);
    if (this.db.prepare('SELECT 1 FROM entry WHERE type_id = ? LIMIT 1').get(id)) throw new WorldError('type_in_use');
    transaction(this.db, () => {
      const lists = this.template(id).map((f) => f.list_id);
      this.db.prepare('DELETE FROM field WHERE type_id = ?').run(id);
      this.db.prepare('DELETE FROM entry_type WHERE id = ?').run(id);
      for (const l of lists) this.dropListIfUnused(l);
    });
  }

  // --- Template Fields -------------------------------------------------------------------

  /**
   * Adds a Field to a Template. Extra Fields with the same name and kind on Entries
   * of that type join it: their values move into the new Template Field.
   */
  addTemplateField(typeId: string, input: NewFieldInput): void {
    transaction(this.db, () => {
      const draft = this.checkNewField(typeId, input);
      const fields = this.template(typeId);
      checkUniqueReference(draft, fields);
      if (fields.some((f) => sameFieldName(f, draft))) throw new WorldError('field_name_duplicate');
      if (fields.length >= LIMITS.fieldsMax) throw new WorldError('too_many_fields');
      const listId = draft.kind === 'choice' ? this.createList(input.options ?? []) : null;
      this.insertIntoTemplate(typeId, { ...draft, list_id: listId });
    });
  }

  /**
   * "Show on all <type>": an Extra Field becomes part of its Entry's Template. Extra
   * Fields with the same name and kind on other Entries of that type join it.
   */
  promoteExtraField(typeId: string, extra: FieldRow): void {
    transaction(this.db, () => {
      const fields = this.template(typeId);
      checkUniqueReference(extra, fields);
      if (fields.some((f) => sameFieldName(f, extra))) throw new WorldError('field_name_duplicate');
      this.insertIntoTemplate(typeId, extra);
    });
  }

  /** Puts a Field at the end of a Template and lets matching Extra Fields join it. */
  private insertIntoTemplate(typeId: string, field: Omit<FieldRow, 'id' | 'type_id' | 'entry_id' | 'position'>): void {
    const id = randomUUID();
    const position = nextPosition(this.db, 'SELECT MAX(position) AS m FROM field WHERE type_id = ?', typeId);
    this.insertField({ ...field, id, type_id: typeId, entry_id: null, position });
    this.mergeExtras(typeId, id);
  }

  /** Renames a Field or changes its unit. Kind and options stay as they are. */
  updateField(id: string, patch: UpdateFieldInput, siblings: FieldRow[]): void {
    const row = this.field(id);
    let name = row.name;
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      const problem = checkLabel(trimmed);
      if (problem) throw new WorldError(problem);
      name = trimmed;
      if (siblings.some((f) => f.id !== id && sameFieldName(f, { key: row.key, name }))) throw new WorldError('field_name_duplicate');
    }
    let unit = row.unit;
    if (patch.unit !== undefined) {
      const problem = checkUnit(patch.unit);
      if (problem) throw new WorldError(problem);
      unit = row.kind === 'number' ? patch.unit.trim() : '';
    }
    if (name !== row.name || unit !== row.unit) {
      this.db.prepare('UPDATE field SET name = ?, unit = ? WHERE id = ?').run(name, unit, id);
    }
  }

  /** Removes a Field from its Template. Stored values become Extra Fields; Relations stay as they are. */
  deleteTemplateField(id: string): void {
    const row = this.field(id);
    if (!row.type_id) throw new WorldError('field_not_found');
    if (row.kind === 'reference') {
      this.db.prepare('DELETE FROM field WHERE id = ?').run(id);
      return;
    }
    transaction(this.db, () => {
      const values = this.db.prepare('SELECT entry_id, value FROM field_value WHERE field_id = ?').all(id) as unknown as Array<{
        entry_id: string;
        value: string;
      }>;
      const insertValue = this.db.prepare('INSERT INTO field_value (entry_id, field_id, value) VALUES (?, ?, ?)');
      for (const v of values) {
        const extraId = randomUUID();
        const pos = nextPosition(this.db, 'SELECT MAX(position) AS m FROM field WHERE entry_id = ?', v.entry_id);
        this.insertField({ ...row, id: extraId, type_id: null, entry_id: v.entry_id, position: pos });
        insertValue.run(v.entry_id, extraId, v.value);
      }
      this.db.prepare('DELETE FROM field WHERE id = ?').run(id);
      this.dropListIfUnused(row.list_id);
    });
  }

  /** New order of a Template. `ids` must name every Field of the Template exactly once. */
  reorderTemplate(typeId: string, ids: string[]): void {
    const current = this.template(typeId).map((f) => f.id);
    reorder(this.db, 'field', current, ids);
  }

  // --- Choice lists ------------------------------------------------------------------------

  addOption(listId: string, name: string): void {
    this.list(listId);
    const trimmed = this.checkOptionName(listId, name, null);
    if (this.optionIds(listId).size >= LIMITS.optionsMax) throw new WorldError('too_many_options');
    const id = randomUUID();
    const pos = nextPosition(this.db, 'SELECT MAX(position) AS m FROM choice_option WHERE list_id = ?', listId);
    this.db.prepare('INSERT INTO choice_option (id, list_id, key, name, position) VALUES (?, ?, NULL, ?, ?)').run(id, listId, trimmed, pos);
  }

  renameOption(listId: string, optionId: string, name: string): void {
    this.option(listId, optionId);
    const trimmed = this.checkOptionName(listId, name, optionId);
    this.db.prepare('UPDATE choice_option SET name = ? WHERE id = ? AND name IS NOT ?').run(trimmed, optionId, trimmed);
  }

  /** Deletes an option. Entries that had it chosen lose it, which counts as an edit of each. */
  deleteOption(listId: string, optionId: string, authorId: string): void {
    this.option(listId, optionId);
    transaction(this.db, () => {
      const rows = this.db
        .prepare('SELECT v.entry_id, v.field_id, v.value FROM field_value v JOIN field f ON f.id = v.field_id WHERE f.list_id = ?')
        .all(listId) as unknown as Array<{ entry_id: string; field_id: string; value: string }>;
      for (const r of rows) {
        const before = JSON.parse(r.value) as string[];
        if (!before.includes(optionId)) continue;
        const ids = before.filter((x) => x !== optionId);
        if (ids.length === 0) this.db.prepare('DELETE FROM field_value WHERE entry_id = ? AND field_id = ?').run(r.entry_id, r.field_id);
        else this.db.prepare('UPDATE field_value SET value = ? WHERE entry_id = ? AND field_id = ?').run(JSON.stringify(ids), r.entry_id, r.field_id);
        const field = this.field(r.field_id);
        editEntry(this.db, authorId, r.entry_id, [{
          type: 'field_value', field: loggedField(field),
          old: this.loggedValue(field, before), new: ids.length === 0 ? null : this.loggedValue(field, ids), indirect: true,
        }]);
      }
      this.db.prepare('DELETE FROM choice_option WHERE id = ?').run(optionId);
    });
  }

  reorderOptions(listId: string, ids: string[]): void {
    this.list(listId);
    reorder(this.db, 'choice_option', [...this.optionIds(listId)], ids);
  }

  // --- Used by the entry page ----------------------------------------------------------------

  /** Checks a new Field definition against the Entry Type it belongs to. */
  checkNewField(typeId: string, input: NewFieldInput): Pick<FieldRow, 'key' | 'name' | 'kind' | 'multiple' | 'unit' | 'relation_type_id' | 'direction'> {
    const entryType = this.db.prepare('SELECT base_type FROM entry_type WHERE id = ?').get(typeId) as { base_type: BaseType } | undefined;
    if (!entryType) throw new WorldError('entry_type_unknown');
    const name = input.name.trim();
    const problem = checkLabel(name) ?? checkUnit(input.unit ?? '');
    if (problem) throw new WorldError(problem);
    if (input.kind === 'reference') {
      const { relationTypeId, direction } = input;
      if (!relationTypeId || (direction !== 'source' && direction !== 'target')) throw new WorldError('invalid_input');
      const rules = relationTypeRules(this.db, relationTypeId);
      if (!relationOtherTypes(rules, entryType.base_type, direction)) throw new WorldError('relation_type_not_allowed');
      return { key: null, name, kind: input.kind, multiple: 0, unit: '', relation_type_id: relationTypeId, direction };
    }
    for (const o of input.options ?? []) {
      const p = checkLabel(o);
      if (p) throw new WorldError(p === 'name_required' ? 'option_required' : p);
    }
    const options = (input.options ?? []).map((o) => o.trim());
    if (options.some((o, i) => options.slice(0, i).some((x) => sameName(o, x)))) throw new WorldError('option_duplicate');
    if (options.length > LIMITS.optionsMax) throw new WorldError('too_many_options');
    return {
      key: null,
      name,
      kind: input.kind,
      multiple: input.kind === 'choice' && input.multiple ? 1 : 0,
      unit: input.kind === 'number' ? (input.unit ?? '').trim() : '',
      relation_type_id: null,
      direction: null,
    };
  }

  createList(options: string[]): string {
    const id = randomUUID();
    this.db.prepare('INSERT INTO choice_list (id, builtin) VALUES (?, NULL)').run(id);
    const insert = this.db.prepare('INSERT INTO choice_option (id, list_id, key, name, position) VALUES (?, ?, NULL, ?, ?)');
    options.forEach((o, i) => insert.run(randomUUID(), id, o.trim(), i));
    return id;
  }

  insertField(f: FieldRow): void {
    this.db
      .prepare(`INSERT INTO field (${FIELD_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(f.id, f.type_id, f.entry_id, f.key, f.name, f.kind, f.list_id, f.multiple, f.unit, f.relation_type_id, f.direction, f.position);
  }

  /** Deletes a choice list nothing refers to anymore. Shared lists always stay. */
  dropListIfUnused(listId: string | null): void {
    this.db.prepare(`DELETE FROM choice_list WHERE id = ? AND builtin IS NULL
      AND NOT EXISTS (SELECT 1 FROM field WHERE list_id = choice_list.id)`).run(listId);
  }

  // --- Inside --------------------------------------------------------------------------------

  /**
   * Moves values of matching Extra Fields on Entries of `typeId` into Template Field `fieldId`.
   * An Extra Field with the same name that cannot join (other kind, or a chosen option the
   * Template Field's list does not have) refuses the whole change: otherwise its Entry would
   * end up with two Fields of the same name (#52). Entries in the Trash do not refuse, because
   * the author cannot change them there; their Extra Field stays as it is.
   */
  private mergeExtras(typeId: string, fieldId: string): void {
    const target = this.field(fieldId);
    const extras = this.db
      .prepare(
        `SELECT ${FIELD_COLUMNS.split(', ').map((c) => `f.${c}`).join(', ')}, e.trashed_at IS NOT NULL AS trashed
         FROM field f JOIN entry e ON e.id = f.entry_id WHERE e.type_id = ?`,
      )
      .all(typeId) as unknown as Array<FieldRow & { trashed: number }>;
    const joining: Array<{ extra: FieldRow; options?: Map<string, string> }> = [];
    const conflicts: string[] = [];
    for (const extra of extras) {
      const named = sameFieldName(extra, target);
      const options = named ? this.extraOptionsForTemplate(extra, target) : null;
      if (options === null) {
        if (sameFieldReference(extra, target)) throw new WorldError('field_reference_duplicate');
        if (named && !extra.trashed) conflicts.push(extra.entry_id!);
      } else {
        joining.push({ extra, options });
      }
    }
    if (conflicts.length > 0) throw new WorldError('field_name_conflict', { entries: this.entryNames(conflicts) });

    for (const { extra, options } of joining) this.moveExtraIntoTemplate(extra, target.id, options);
  }

  /** Reconcile an Entry's Extra Fields with the current Template, inside the restore transaction. Returns the ones that got another name. */
  reconcileRestoredFields(entry: EntryDetail, extras: FieldRow[]): StoredChangeDetails[] {
    const renamed: StoredChangeDetails[] = [];
    const template = this.template(entry.typeId);
    const label = (field: FieldRow) => field.name ?? builtinName('field', field.key) ?? '';
    const names = new Map([...template, ...extras].map((field) => [field.id, label(field)]));
    const occupiedValues = new Set(Object.keys(entry.values));
    for (const extra of extras) {
      const name = names.get(extra.id)!;
      const target = template.find((field) => sameName(names.get(field.id)!, name));
      if (!target) continue;

      const options = this.extraOptionsForTemplate(extra, target);
      const hasValue = occupiedValues.has(extra.id);
      if (options !== null && !(hasValue && occupiedValues.has(target.id))) {
        this.moveExtraIntoTemplate(extra, target.id, options);
        if (hasValue) occupiedValues.add(target.id);
        continue;
      }

      let restoredName: string;
      let number = 1;
      do {
        const suffix = en.fieldMenu.restoredSuffix.replace('{number}', number === 1 ? '' : ` ${number}`);
        restoredName = name.slice(0, LIMITS.labelMaxLength - suffix.length).trimEnd() + suffix;
        number++;
      } while ([...names.values()].some((taken) => sameName(taken, restoredName)));
      this.db.prepare('UPDATE field SET name = ? WHERE id = ?').run(restoredName, extra.id);
      names.set(extra.id, restoredName);
      renamed.push({ type: 'field_changed', old: loggedField(extra), new: loggedField({ ...extra, name: restoredName }), indirect: true });
    }
    return renamed;
  }

  /** Null if incompatible, undefined if no choice option IDs need to change. */
  private extraOptionsForTemplate(extra: FieldRow, target: FieldRow): Map<string, string> | null | undefined {
    if (extra.kind !== target.kind || extra.multiple !== target.multiple
      || extra.relation_type_id !== target.relation_type_id || extra.direction !== target.direction) return null;
    if (extra.list_id !== target.list_id) return this.matchChosenOptions(extra, target.list_id!);
  }

  private moveExtraIntoTemplate(extra: FieldRow, fieldId: string, options?: Map<string, string>): void {
    const values = this.db.prepare('SELECT entry_id, value FROM field_value WHERE field_id = ?')
      .all(extra.id) as unknown as Array<{ entry_id: string; value: string }>;
    const move = this.db.prepare('UPDATE field_value SET field_id = ?, value = ? WHERE field_id = ? AND entry_id = ?');
    for (const stored of values) {
      const value = options ? JSON.stringify((JSON.parse(stored.value) as string[]).map((id) => options.get(id)!)) : stored.value;
      move.run(fieldId, value, extra.id, stored.entry_id);
    }
    this.db.prepare('DELETE FROM field WHERE id = ?').run(extra.id);
    this.dropListIfUnused(extra.list_id);
  }

  /**
   * For a choice Extra Field with its own list: the matching option of `listId` for every
   * chosen option, matched by name. Null when one of them has no match.
   */
  private matchChosenOptions(extra: FieldRow, listId: string): Map<string, string> | null {
    const label = (o: { key: string | null; name: string | null }) => o.name ?? builtinName('option', o.key) ?? '';
    const own = new Map(this.options(extra.list_id!).map((o) => [o.id, label(o)]));
    const theirs = this.options(listId);
    const chosen = (this.db.prepare('SELECT value FROM field_value WHERE field_id = ?').all(extra.id) as unknown as Array<{ value: string }>)
      .flatMap((v) => JSON.parse(v.value) as string[]);
    const result = new Map<string, string>();
    for (const id of chosen) {
      const match = theirs.find((o) => sameName(label(o), own.get(id) ?? ''));
      if (!match) return null;
      result.set(id, match.id);
    }
    return result;
  }

  /** Names of these Entries, for a message that lists them. */
  private entryNames(ids: string[]): string[] {
    const name = this.db.prepare('SELECT name FROM entry WHERE id = ?');
    return ids.map((id) => (name.get(id) as { name: string }).name).sort((a, b) => a.localeCompare(b));
  }

  private ownType(id: string): TypeRow {
    const row = this.db.prepare('SELECT id, base_type, name, position FROM entry_type WHERE id = ?').get(id) as unknown as TypeRow | undefined;
    if (!row) throw new WorldError('entry_type_unknown');
    if (row.name === null) throw new WorldError('type_not_own');
    return row;
  }

  private checkTypeName(name: string, exceptId: string | null): void {
    const others = this.db.prepare('SELECT id, name FROM entry_type WHERE name IS NOT NULL').all() as unknown as Array<{ id: string; name: string }>;
    if (others.some((o) => o.id !== exceptId && sameName(o.name, name))) throw new WorldError('type_name_duplicate');
  }

  private list(id: string): void {
    if (!this.db.prepare('SELECT 1 FROM choice_list WHERE id = ?').get(id)) throw new WorldError('field_not_found');
  }

  private option(listId: string, optionId: string): void {
    if (!this.db.prepare('SELECT 1 FROM choice_option WHERE id = ? AND list_id = ?').get(optionId, listId)) throw new WorldError('option_not_found');
  }

  private checkOptionName(listId: string, name: string, exceptId: string | null): string {
    const trimmed = name.trim();
    const problem = checkLabel(trimmed);
    if (problem) throw new WorldError(problem === 'name_required' ? 'option_required' : problem);
    const rows = this.db.prepare('SELECT id, name FROM choice_option WHERE list_id = ? AND name IS NOT NULL').all(listId) as unknown as Array<{
      id: string;
      name: string;
    }>;
    if (rows.some((r) => r.id !== exceptId && sameName(r.name, trimmed))) throw new WorldError('option_duplicate');
    return trimmed;
  }

  private isBuiltinList(id: string): boolean {
    return this.db.prepare('SELECT 1 FROM choice_list WHERE id = ? AND builtin IS NOT NULL').get(id) !== undefined;
  }

  private cloneList(listId: string): string {
    const id = randomUUID();
    this.db.prepare('INSERT INTO choice_list (id, builtin) VALUES (?, NULL)').run(id);
    this.db
      .prepare(
        `INSERT INTO choice_option (id, list_id, key, name, position)
         SELECT ? || '.' || position, ?, key, name, position FROM choice_option WHERE list_id = ?`,
      )
      .run(id, id, listId);
    return id;
  }
}
