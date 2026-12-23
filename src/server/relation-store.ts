// Relation Groups, Relation Types and Relations of an open World (M2.1, ADR 0005, ADR 0006).
// Every rule is checked here, never only in the interface. Changing a Relation counts as an
// edit of both Entries ("last edited by"). Relations to an Entry in the Trash stay stored
// but are not handed out; they come back when the Entry is restored.

import { randomUUID } from 'node:crypto';
import {
  BASE_TYPES,
  LIMITS,
  type BaseType,
  type CanonStatus,
  type Certainty,
  type Connection,
  type ConnectionEntry,
  type EntryConnections,
  type NewRelationGroupInput,
  type NewRelationInput,
  type NewReferenceInput,
  type NewRelationTypeInput,
  type Parentage,
  type ReferenceConnections,
  type ReferenceFieldConflict,
  type RelationConnection,
  type RelationEnd,
  type RelationGroupInfo,
  type RelationInfo,
  type RelationRef,
  type RelationTypeInfo,
  type UpdateRelationInput,
  type UpdateRelationTypeInput,
  type WorldRelationTypes,
} from '../shared/api';
import { builtinName, connectionLabel } from '../shared/builtin-names';
import type { WorldDate } from '../shared/calendar';
import type { LoggedRelation } from '../shared/changes';
import { compareCurrentSingleTarget, compareRelationStarts, datedBoundaryValue, relationAppliesAtPresent, relationEndpoints, relationSide, relationSpansOverlap, relationStartsAfterPresent } from '../shared/relations';
import type { TimeSpan } from '../shared/time-span';
import { checkLabel, relationOtherTypes, sameName } from '../shared/validation';
import en from '../renderer/src/i18n/en.json';
import { TIME_SPAN_COLUMNS, optionalTimeSpanFromRow, timeSpanValues, type TimeSpanRow } from './db/time-span-columns';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { editEntry, now } from './change-log';
import { nextPosition, reorder } from './positions';
import { WorldError } from './world-store';

interface GroupRow {
  id: string;
  key: string | null;
  name: string | null;
  position: number;
}

interface TypeRow {
  id: string;
  key: string | null;
  group_id: string;
  position: number;
  directed: number;
  forward_name: string | null;
  backward_name: string | null;
  source_types: string;
  target_types: string;
  no_cycles: number;
  single_target: number;
  has_parentage: number;
}

interface RelationRow extends TimeSpanRow {
  id: string;
  type_id: string;
  source_id: string;
  target_id: string;
  certainty: Certainty;
  role: string;
  parentage: Parentage | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

interface AuthoredRelationRow extends RelationRow {
  creator_name: string;
  editor_name: string;
}

interface NamedRelationRow extends AuthoredRelationRow {
  source_name: string;
  target_name: string;
  source_canon_status: CanonStatus;
  target_canon_status: CanonStatus;
}

interface ReferenceBinding {
  id: string;
  relation_type_id: string;
  direction: RelationEnd;
}

const RELATION_COLUMNS = ['id', 'type_id', 'source_id', 'target_id', 'certainty', 'role', 'parentage',
  'created_at', 'created_by', 'updated_at', 'updated_by', ...TIME_SPAN_COLUMNS];

const RELATION_AUTHORS = `JOIN author_list creator ON creator.id = r.created_by
  JOIN author_list editor ON editor.id = r.updated_by`;

/** What the Change Log needs of a Relation. */
type RelationState = LoggedRelation & Pick<RelationInfo, 'id' | 'sourceId' | 'targetId'>;

/** A Relation Type as the rules need it. */
interface TypeRules {
  directed: boolean;
  sourceTypes: BaseType[];
  targetTypes: BaseType[];
  noCycles: boolean;
  singleTarget: boolean;
}

export class RelationStore {
  constructor(
    private readonly db: WorldDb,
    /** The Author of this installation. Written into every change. */
    private readonly authorId: string,
  ) {}

  // --- Relations -------------------------------------------------------------------------------

  /** All Relations of an Entry, both directions, without those to an Entry in the Trash. */
  forEntry(entryId: string): RelationInfo[] {
    if (!this.db.prepare('SELECT 1 FROM entry WHERE id = ?').get(entryId)) throw new WorldError('entry_not_found');
    return this.activeRows(entryId).map(relationInfo);
  }

  activeRelations(): RelationInfo[] {
    return this.activeRows().map(relationInfo);
  }

  private activeRows(entryId?: string): NamedRelationRow[] {
    return this.db
      .prepare(
        `SELECT r.*, creator.name AS creator_name, editor.name AS editor_name,
                s.name AS source_name, t.name AS target_name,
                s.canon_status AS source_canon_status, t.canon_status AS target_canon_status FROM relation r
         ${RELATION_AUTHORS}
         JOIN entry s ON s.id = r.source_id JOIN entry t ON t.id = r.target_id
         WHERE ${entryId === undefined ? '' : '(r.source_id = ? OR r.target_id = ?) AND'} s.trashed_at IS NULL AND t.trashed_at IS NULL
         ORDER BY r.created_at, r.id`,
      )
      .all(...(entryId === undefined ? [] : [entryId, entryId])) as unknown as NamedRelationRow[];
  }

  /** The entry page shows a Relation in a matching Reference Field or in Connections. */
  connections(entryId: string, present: WorldDate): EntryConnections {
    const current = this.db.prepare(`SELECT e.trashed_at, e.updated_at, a.name AS updated_by, t.base_type
      FROM entry e JOIN entry_type t ON t.id = e.type_id JOIN author_list a ON a.id = e.updated_by WHERE e.id = ?`).get(entryId) as
      { trashed_at: string | null; updated_at: string; updated_by: string; base_type: BaseType } | undefined;
    if (!current) throw new WorldError('entry_not_found');
    const result: EntryConnections = { references: {}, groups: [], mentionedIn: [], updatedAt: current.updated_at, updatedBy: current.updated_by };
    if (current.trashed_at !== null) return result;

    const groups = this.groupRows();
    const types = this.typeRows();
    const byId = new Map(types.map((type) => [type.id, type]));
    const references = new Map<string, string[]>();
    const valuesByField = new Map<string, { values: RelationConnection[]; singleTarget: boolean }>();
    for (const field of this.referenceFields(entryId)) {
      const key = `${field.relation_type_id}:${field.direction}`;
      const fields = references.get(key) ?? [];
      valuesByField.set(field.id, {
        values: [],
        singleTarget: field.direction === 'source' && byId.get(field.relation_type_id)?.single_target === 1,
      });
      fields.push(field.id);
      references.set(key, fields);
    }
    const parentType = types.find((type) => type.key === 'parent-of');
    const siblings = parentType && current.base_type === 'character' ? this.siblingsOf(entryId, parentType.id) : [];
    const siblingIds = new Set(siblings.map((sibling) => sibling.id));
    const sectionsByGroup = new Map<string, Map<string, Connection[]>>();
    const add = (groupId: string, label: string, connection: Connection) => {
      const sections = sectionsByGroup.get(groupId) ?? new Map<string, Connection[]>();
      sectionsByGroup.set(groupId, sections);
      const connections = sections.get(label) ?? [];
      sections.set(label, connections);
      connections.push(connection);
    };

    for (const row of this.activeRows(entryId)) {
      const type = byId.get(row.type_id)!;
      const isSource = row.source_id === entryId;
      const entry = isSource
        ? { id: row.target_id, name: row.target_name, canonStatus: row.target_canon_status }
        : { id: row.source_id, name: row.source_name, canonStatus: row.source_canon_status };
      const connection: RelationConnection = { kind: 'relation', entry, relation: relationInfo(row) };
      const end = isSource || !type.directed ? 'source' : 'target';
      const fields = references.get(`${type.id}:${end}`);
      if (fields) {
        for (const field of fields) valuesByField.get(field)!.values.push(connection);
        if (type.key === 'sibling-of') siblingIds.delete(entry.id);
        continue;
      }
      if (type.key === 'sibling-of' && siblingIds.has(entry.id)) continue;
      const side = relationSide(end);
      const label = connectionLabel(type.key, type[`${side}_name`], side);
      add(type.group_id, label, connection);
    }

    if (parentType) {
      const familyId = groups.find((group) => group.key === 'family')?.id ?? parentType.group_id;
      const siblingType = types.find((type) => type.key === 'sibling-of');
      const label = connectionLabel('sibling-of', siblingType?.forward_name ?? null, 'forward');
      for (const { id, name, canonStatus, half } of siblings) {
        if (siblingIds.has(id)) add(familyId, label, { kind: 'sibling', entry: { id, name, canonStatus }, half });
      }
    }

    const order = new Intl.Collator(en.app.locale);
    const byName = (a: ConnectionEntry, b: ConnectionEntry) => order.compare(a.name, b.name) || a.id.localeCompare(b.id);
    const byEntryAndStart = (a: Connection, b: Connection) => byName(a.entry, b.entry)
      || (a.kind === 'relation' && b.kind === 'relation' ? byStart(a, b) : 0);
    for (const [fieldId, { values, singleTarget }] of valuesByField) {
      result.references[fieldId] = referenceConnections(values.sort(byEntryAndStart), present, singleTarget);
    }
    for (const group of groups) {
      const sections = sectionsByGroup.get(group.id);
      if (!sections) continue;
      result.groups.push({
        id: group.id,
        label: group.name ?? builtinName('relation-group', group.key) ?? '',
        sections: [...sections]
          .sort(([a], [b]) => order.compare(a, b))
          .map(([label, connections]) => ({ label, connections: connections.sort(byEntryAndStart) })),
      });
    }
    result.mentionedIn = (this.db.prepare(
      `SELECT e.id, e.name, e.canon_status AS canonStatus FROM mention m JOIN entry e ON e.id = m.entry_id
       WHERE m.target_id = ? AND e.trashed_at IS NULL`,
    ).all(entryId) as unknown as ConnectionEntry[]).sort(byName);
    return result;
  }

  /** Active Characters who share a Parent. Compare all their active Parents, including non-biological ones. */
  private siblingsOf(entryId: string, typeId: string): Array<ConnectionEntry & { half: boolean }> {
    const rows = this.db.prepare(
      `WITH parents AS (
         SELECT DISTINCT r.source_id FROM relation r JOIN entry p ON p.id = r.source_id
         WHERE r.type_id = $typeId AND r.target_id = $entryId AND p.trashed_at IS NULL
       ), shared AS (
         SELECT r.target_id, count(DISTINCT r.source_id) AS common_parents FROM parents p
         JOIN relation r ON r.source_id = p.source_id
         WHERE r.type_id = $typeId AND r.target_id <> $entryId GROUP BY r.target_id
       )
       SELECT e.id, e.name, e.canon_status AS canonStatus, common_parents < (SELECT count(*) FROM parents)
         OR common_parents < (
           SELECT count(DISTINCT r.source_id) FROM relation r JOIN entry p ON p.id = r.source_id
           WHERE r.type_id = $typeId AND r.target_id = e.id AND p.trashed_at IS NULL
         ) AS half
       FROM shared JOIN entry e ON e.id = shared.target_id
       JOIN entry_type t ON t.id = e.type_id
       WHERE e.trashed_at IS NULL AND t.base_type = 'character'`,
    ).all({ typeId, entryId }) as unknown as Array<ConnectionEntry & { half: number }>;
    return rows.map(({ half, ...entry }) => ({ ...entry, half: half === 1 }));
  }

  create(input: NewRelationInput): RelationInfo {
    const t = now();
    return this.insert(input, { id: randomUUID(), createdAt: t, createdById: this.authorId });
  }

  addReference(entryId: string, fieldId: string, { otherEntryId, timeSpan, replace }: NewReferenceInput): RelationInfo {
    const field = this.referenceFields(entryId).find((candidate) => candidate.id === fieldId);
    if (!field) throw new WorldError('field_not_found');
    return this.create({ typeId: field.relation_type_id, ...relationEndpoints(entryId, otherEntryId, field.direction), timeSpan, replace });
  }

  private referenceFields(entryId: string): ReferenceBinding[] {
    return this.db.prepare(
      `SELECT f.id, f.relation_type_id, f.direction FROM field f JOIN entry e ON e.id = ?
       WHERE f.kind = 'reference' AND (f.type_id = e.type_id OR f.entry_id = e.id)`,
    ).all(entryId) as unknown as ReferenceBinding[];
  }

  /** Changes the details or Time Span. Type and Entries never change. */
  update(id: string, patch: UpdateRelationInput): RelationInfo {
    return transaction(this.db, () => {
      const current = this.activeRelation(id);
      const type = this.typeRow(current.typeId);
      const certainty = patch.certainty ?? current.certainty;
      const role = patch.role !== undefined ? this.checkRole(patch.role) : current.role;
      const parentage = patch.parentage !== undefined ? this.checkParentage(type, patch.parentage) : current.parentage;
      const timeSpan = patch.timeSpan === undefined ? current.timeSpan : patch.timeSpan;
      const values = timeSpanValues(timeSpan);
      const spanChanged = !timeSpanValues(current.timeSpan).every((value, i) => value === values[i]);
      if (!spanChanged && certainty === current.certainty && role === current.role && parentage === current.parentage) return current;
      if (spanChanged) this.resolveOverlaps(type, current.sourceId, current.targetId, timeSpan, patch.replace, id);
      this.db
        .prepare(`UPDATE relation SET certainty = ?, role = ?, parentage = ?, updated_at = ?, updated_by = ?,
          ${TIME_SPAN_COLUMNS.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`)
        .run(certainty, role, parentage, now(), this.authorId, ...values, id);
      const changed = this.relation(id);
      this.logRelation(type, current, changed);
      return changed;
    });
  }

  /** Deletes a Relation. Answers with it as it was, so the interface can offer Undo. */
  delete(id: string): RelationInfo {
    const current = this.activeRelation(id);
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM relation WHERE id = ?').run(id);
      this.logRelation(this.typeRow(current.typeId), current, null);
    });
    return current;
  }

  /** Undo of delete: stores a deleted Relation again, with its id and creation. All rules are checked again. */
  restore(old: RelationInfo): RelationInfo {
    if (this.db.prepare('SELECT 1 FROM relation WHERE id = ?').get(old.id)) throw new WorldError('relation_duplicate');
    const input: NewRelationInput = {
      typeId: old.typeId,
      sourceId: old.sourceId,
      targetId: old.targetId,
      certainty: old.certainty,
      role: old.role,
      timeSpan: old.timeSpan,
      ...(old.parentage ? { parentage: old.parentage } : {}),
    };
    if (!this.db.prepare('SELECT 1 FROM author_list WHERE id = ?').get(old.createdById)) throw new WorldError('invalid_input');
    return this.insert(input, { id: old.id, createdAt: old.createdAt, createdById: old.createdById });
  }

  /** A Relation whose Entries are both out of the Trash. Others are not handed out, so they cannot be changed either. */
  private activeRelation(id: string): RelationInfo {
    const row = this.db
      .prepare(
        `SELECT r.id FROM relation r JOIN entry s ON s.id = r.source_id JOIN entry t ON t.id = r.target_id
         WHERE r.id = ? AND s.trashed_at IS NULL AND t.trashed_at IS NULL`,
      )
      .get(id);
    if (!row) throw new WorldError('relation_not_found');
    return this.relation(id);
  }

  /** Checks every rule and stores the Relation. Shared by creating and Undo. */
  private insert(input: NewRelationInput, origin: { id: string; createdAt: string; createdById: string }): RelationInfo {
    return transaction(this.db, () => {
      const type = this.typeRow(input.typeId);
      const rules = rulesOf(type);
      const sourceType = this.activeBaseType(input.sourceId);
      const targetType = this.activeBaseType(input.targetId);
      if (input.sourceId === input.targetId) throw new WorldError('relation_self');
      if (!rules.sourceTypes.includes(sourceType) || !rules.targetTypes.includes(targetType))
        throw new WorldError('relation_type_not_allowed');
      // Two-way: the smaller id is the source, so A-B and B-A are the same Relation.
      const [sourceId, targetId] = !rules.directed && input.targetId < input.sourceId
        ? [input.targetId, input.sourceId] : [input.sourceId, input.targetId];
      const certainty = input.certainty ?? 'confirmed';
      const role = this.checkRole(input.role ?? '');
      const parentage = this.checkParentage(type, input.parentage);
      const timeSpan = input.timeSpan ?? null;

      this.resolveOverlaps(type, sourceId, targetId, timeSpan, input.replace);
      if (rules.noCycles && this.reaches(type.id, targetId, sourceId)) throw new WorldError('relation_cycle');
      const t = now();
      this.db
        .prepare(`INSERT INTO relation (${RELATION_COLUMNS.join(', ')}) VALUES (${RELATION_COLUMNS.map(() => '?').join(', ')})`)
        .run(origin.id, type.id, sourceId, targetId, certainty, role, parentage, origin.createdAt, origin.createdById, t, this.authorId, ...timeSpanValues(timeSpan));
      const created = this.relation(origin.id);
      this.logRelation(type, null, created);
      return created;
    });
  }

  /** Checks the pair and single-target rules inside the same transaction as the write. With `replace`, deletes what is in the way. */
  private resolveOverlaps(type: TypeRow, sourceId: string, targetId: string, timeSpan: TimeSpan | null, replace?: boolean, exceptId?: string): void {
    // Relations in the Trash count because they come back on restore.
    const rows = this.db.prepare('SELECT * FROM relation WHERE type_id = ? AND source_id = ? ORDER BY created_at, id')
      .all(type.id, sourceId) as unknown as RelationRow[];
    const conflicts = rows.filter((row) => row.id !== exceptId
      && (type.single_target || row.target_id === targetId) && relationSpansOverlap(timeSpan, optionalTimeSpanFromRow(row)));
    const samePair = conflicts.find((row) => row.target_id === targetId);
    if (samePair) {
      if (!timeSpan && samePair.start_kind === null) throw new WorldError('relation_duplicate');
      throw new WorldError('relation_overlap', { existing: this.ref(samePair) });
    }
    if (conflicts.length > 0 && !replace) {
      const refs = conflicts.map((row) => this.ref(row));
      throw new WorldError('relation_single_target', { existing: refs[0], ...(refs.length > 1 ? { conflicts: refs } : {}) });
    }
    this.removeRows(type, conflicts);
  }

  private removeRows(type: TypeRow, rows: readonly RelationRow[], gone?: ReadonlySet<string>): void {
    const remove = this.db.prepare('DELETE FROM relation WHERE id = ?');
    for (const row of rows) {
      remove.run(row.id);
      this.logRelation(type, relationState(row), null, gone);
    }
  }

  /** Delete Forever of these Entries, before they go: deletes their Relations, so the Entries that stay know about it. */
  deleteWithEntries(ids: ReadonlySet<string>): void {
    const rows = this.db.prepare(`
      WITH gone AS (SELECT value AS id FROM json_each(?))
      SELECT * FROM relation WHERE source_id IN (SELECT id FROM gone) OR target_id IN (SELECT id FROM gone) ORDER BY created_at, id
    `).all(JSON.stringify([...ids])) as unknown as RelationRow[];
    for (const row of rows) this.removeRows(this.typeRow(row.type_id), [row], ids);
  }

  private relation(id: string): RelationInfo {
    const row = this.db.prepare(`
      SELECT r.*, creator.name AS creator_name, editor.name AS editor_name
      FROM relation r ${RELATION_AUTHORS} WHERE r.id = ?
    `).get(id) as unknown as AuthoredRelationRow | undefined;
    if (!row) throw new WorldError('relation_not_found');
    return relationInfo(row);
  }

  /** Can `to` be reached from `from` along Relations of this type (source to target)? Entries in the Trash count. */
  private reaches(typeId: string, from: string, to: string): boolean {
    const row = this.db
      .prepare(
        `WITH RECURSIVE reach(id) AS (
           SELECT ? UNION SELECT r.target_id FROM relation r JOIN reach ON r.source_id = reach.id WHERE r.type_id = ?
         ) SELECT 1 AS found FROM reach WHERE id = ? LIMIT 1`,
      )
      .get(from, typeId, to);
    return row !== undefined;
  }

  /** A Relation with the names of both Entries, for messages. */
  private ref(r: Pick<RelationRow, 'id' | 'type_id' | 'source_id' | 'target_id'>): RelationRef {
    return {
      id: r.id, typeId: r.type_id, sourceId: r.source_id, sourceName: this.entryName(r.source_id), targetId: r.target_id, targetName: this.entryName(r.target_id),
    };
  }

  private entryName(id: string): string {
    return (this.db.prepare('SELECT name FROM entry WHERE id = ?').get(id) as { name: string }).name;
  }

  private activeBaseType(id: string): BaseType {
    const row = this.db
      .prepare('SELECT t.base_type FROM entry e JOIN entry_type t ON t.id = e.type_id WHERE e.id = ? AND e.trashed_at IS NULL')
      .get(id) as { base_type: BaseType } | undefined;
    if (!row) throw new WorldError('entry_not_found');
    return row.base_type;
  }

  private checkRole(role: string): string {
    const trimmed = role.trim();
    if (trimmed.length > LIMITS.roleMaxLength) throw new WorldError('role_too_long');
    return trimmed;
  }

  /** The Parentage to store: only types with hasParentage carry one, biological unless told otherwise. */
  private checkParentage(type: TypeRow, parentage: Parentage | undefined): Parentage | null {
    if (type.has_parentage === 0) {
      if (parentage !== undefined) throw new WorldError('invalid_input');
      return null;
    }
    return parentage ?? 'biological';
  }

  /**
   * Counts as an edit of both Entries. Each gets a row in the Change Log that reads from its side.
   * `before` null: added. `after` null: deleted. Entries in `gone` are about to be deleted themselves and get none.
   */
  private logRelation(type: TypeRow, before: RelationState, after: null, gone?: ReadonlySet<string>): void;
  private logRelation(type: TypeRow, before: RelationState | null, after: RelationState): void;
  private logRelation(type: TypeRow, before: RelationState | null, after: RelationState | null, gone?: ReadonlySet<string>): void {
    const { id, sourceId, targetId } = (after ?? before)!;
    const t = now();
    for (const [entryId, otherId, end] of [[sourceId, targetId, 'source'], [targetId, sourceId, 'target']] as const) {
      if (gone?.has(entryId)) continue;
      const side = type.directed ? relationSide(end) : 'forward';
      editEntry(this.db, this.authorId, entryId, [{
        type: 'relation',
        relationId: id,
        relationType: { id: type.id, key: type.key, name: type[`${side}_name`], side },
        entry: { id: otherId, name: this.entryName(otherId) },
        old: before && loggedRelation(before),
        new: after && loggedRelation(after),
      }], t);
    }
  }

  // --- Relation Types and Groups -------------------------------------------------------------

  all(): WorldRelationTypes {
    const groups = this.groupRows();
    const order = new Map(groups.map((g, i) => [g.id, i]));
    const relationCounts = this.counts('SELECT type_id AS id, count(*) AS n FROM relation GROUP BY type_id');
    const fieldCounts = this.counts('SELECT relation_type_id AS id, count(*) AS n FROM field WHERE relation_type_id IS NOT NULL GROUP BY relation_type_id');
    const types = this.typeRows()
      .sort((a, b) => order.get(a.group_id)! - order.get(b.group_id)! || a.position - b.position)
      .map((r) => typeInfo(r, relationCounts.get(r.id) ?? 0, fieldCounts.get(r.id) ?? 0));
    return { groups: groups.map((g) => ({ id: g.id, key: g.key, name: g.name }) satisfies RelationGroupInfo), types };
  }

  createGroup(input: NewRelationGroupInput): void {
    const name = this.checkGroupName(input.name, null);
    const position = nextPosition(this.db, 'SELECT MAX(position) AS m FROM relation_group');
    this.db.prepare('INSERT INTO relation_group (id, key, name, position) VALUES (?, NULL, ?, ?)').run(randomUUID(), name, position);
  }

  renameGroup(id: string, name: string): void {
    const group = this.groupRow(id);
    const trimmed = this.checkGroupName(name, id);
    // A start group named like it came keeps taking its name from the language file.
    const stored = trimmed === builtinName('relation-group', group.key) ? null : trimmed;
    if (stored !== group.name) this.db.prepare('UPDATE relation_group SET name = ? WHERE id = ?').run(stored, id);
  }

  /** Only empty groups can be deleted. */
  deleteGroup(id: string): void {
    this.groupRow(id);
    if (this.db.prepare('SELECT 1 FROM relation_type WHERE group_id = ? LIMIT 1').get(id)) throw new WorldError('relation_group_not_empty');
    this.db.prepare('DELETE FROM relation_group WHERE id = ?').run(id);
  }

  /** New order of all groups. `ids` must name every group exactly once. */
  reorderGroups(ids: string[]): void {
    reorder(this.db, 'relation_group', this.groupRows().map((g) => g.id), ids);
  }

  /** New order of the types in one group. `ids` must name every type of the group exactly once. */
  reorderTypes(groupId: string, ids: string[]): void {
    this.groupRow(groupId);
    const current = this.db.prepare('SELECT id FROM relation_type WHERE group_id = ?').all(groupId) as unknown as Array<{ id: string }>;
    reorder(this.db, 'relation_type', current.map((r) => r.id), ids);
  }

  createType(input: NewRelationTypeInput): void {
    this.groupRow(input.groupId);
    const next = this.checkTypeState(null, {
      key: null,
      directed: input.directed,
      forwardName: input.forwardName,
      backwardName: input.backwardName ?? null,
      sourceTypes: input.sourceTypes,
      targetTypes: input.targetTypes,
      noCycles: input.noCycles ?? false,
      singleTarget: input.singleTarget ?? false,
    });
    const position = nextPosition(this.db, 'SELECT MAX(position) AS m FROM relation_type WHERE group_id = ?', input.groupId);
    this.db
      .prepare(
        `INSERT INTO relation_type (id, key, group_id, position, directed, forward_name, backward_name,
                                    source_types, target_types, no_cycles, single_target, has_parentage)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      )
      .run(
        randomUUID(),
        input.groupId,
        position,
        Number(next.directed),
        next.forwardName,
        next.backwardName,
        JSON.stringify(next.sourceTypes),
        JSON.stringify(next.targetTypes),
        Number(next.noCycles),
        Number(next.singleTarget),
      );
  }

  /**
   * Changes a Relation Type. Labels and group always. One-way/two-way only while nothing uses
   * the type. The answer lists the Relations and Reference Fields that a rule change would break.
   */
  updateType(id: string, patch: UpdateRelationTypeInput): void {
    const row = this.typeRow(id);
    const current = rulesOf(row);
    const directed = patch.directed ?? current.directed;
    if (directed !== current.directed) {
      const used = this.db.prepare('SELECT 1 FROM relation WHERE type_id = ? UNION ALL SELECT 1 FROM field WHERE relation_type_id = ? LIMIT 1').get(id, id);
      if (used) throw new WorldError('relation_direction_locked');
    }
    const label = (given: string | undefined, stored: string | null, kind: 'relation-forward' | 'relation-backward') =>
      given ?? stored ?? builtinName(kind, row.key);
    const next = this.checkTypeState(id, {
      key: row.key,
      directed,
      forwardName: label(patch.forwardName, row.forward_name, 'relation-forward') ?? '',
      backwardName: directed ? label(patch.backwardName, row.backward_name, 'relation-backward') : null,
      sourceTypes: patch.sourceTypes ?? current.sourceTypes,
      targetTypes: patch.targetTypes ?? current.targetTypes,
      noCycles: patch.noCycles ?? current.noCycles,
      singleTarget: patch.singleTarget ?? current.singleTarget,
    });
    let groupId = row.group_id;
    let position = row.position;
    if (patch.groupId !== undefined && patch.groupId !== row.group_id) {
      this.groupRow(patch.groupId);
      groupId = patch.groupId;
      position = nextPosition(this.db, 'SELECT MAX(position) AS m FROM relation_type WHERE group_id = ?', groupId);
    }
    const conflicts = this.violations(id, next);
    const narrowed = current.sourceTypes.some((type) => !next.sourceTypes.includes(type))
      || current.targetTypes.some((type) => !next.targetTypes.includes(type));
    const fieldConflicts = narrowed ? this.referenceViolations(id, current, next) : [];
    if (conflicts.length > 0 || fieldConflicts.length > 0) {
      throw new WorldError('relation_rule_violated', {
        conflicts,
        ...(fieldConflicts.length ? { fieldConflicts } : {}),
      });
    }
    // Labels of start types named like they came keep coming from the language file.
    const stored = (name: string | null, kind: 'relation-forward' | 'relation-backward') =>
      name !== null && name === builtinName(kind, row.key) ? null : name;
    const columns = ['group_id', 'position', 'directed', 'forward_name', 'backward_name',
      'source_types', 'target_types', 'no_cycles', 'single_target'] as const;
    const values = [groupId, position, Number(next.directed), stored(next.forwardName, 'relation-forward'),
      stored(next.backwardName, 'relation-backward'), JSON.stringify(next.sourceTypes), JSON.stringify(next.targetTypes),
      Number(next.noCycles), Number(next.singleTarget)];
    if (columns.every((column, i) => row[column] === values[i])) return;
    this.db.prepare(`UPDATE relation_type SET ${columns.map((column) => `${column} = ?`).join(', ')} WHERE id = ?`)
      .run(...values, id);
  }

  /**
   * Deletes a Relation Type. While a Reference Field is built on it, that is refused. When
   * Relations use it, the answer first tells how many; with `force` they are deleted too.
   */
  deleteType(id: string, force: boolean): void {
    const type = this.typeRow(id);
    if (this.db.prepare('SELECT 1 FROM field WHERE relation_type_id = ? LIMIT 1').get(id)) throw new WorldError('relation_type_has_field');
    const rows = this.db.prepare('SELECT * FROM relation WHERE type_id = ? ORDER BY created_at, id').all(id) as unknown as RelationRow[];
    if (rows.length > 0 && !force) throw new WorldError('relation_type_in_use', { count: rows.length });
    transaction(this.db, () => {
      this.removeRows(type, rows);
      this.db.prepare('DELETE FROM relation_type WHERE id = ?').run(id);
    });
  }

  /** Checks labels and allowed types of a type and brings them into their stored form. */
  private checkTypeState(
    id: string | null,
    state: { key: string | null; directed: boolean; forwardName: string; backwardName: string | null } & Omit<TypeRules, 'directed'>,
  ): TypeRules & { forwardName: string; backwardName: string | null } {
    const forwardName = state.forwardName.trim();
    const backwardName = state.directed ? (state.backwardName ?? '').trim() : null;
    for (const label of [forwardName, backwardName]) {
      if (label === null) continue;
      const problem = checkLabel(label);
      if (problem) throw new WorldError(problem);
    }
    if (backwardName !== null && sameName(forwardName, backwardName)) throw new WorldError('relation_label_duplicate');
    const taken = this.labels(id);
    if ([forwardName, backwardName].some((l) => l !== null && taken.some((x) => sameName(x, l)))) throw new WorldError('relation_label_duplicate');

    const sourceTypes = baseTypeList(state.sourceTypes);
    // Two-way: both sides allow the same types, and there is no direction for the two rules.
    const targetTypes = state.directed ? baseTypeList(state.targetTypes) : sourceTypes;
    if (sourceTypes.length === 0 || targetTypes.length === 0) throw new WorldError('relation_types_required');
    return {
      directed: state.directed,
      forwardName,
      backwardName,
      sourceTypes,
      targetTypes,
      noCycles: state.directed && state.noCycles,
      singleTarget: state.directed && state.singleTarget,
    };
  }

  /** Every label of every Relation Type except `exceptId`, as the authors see them. */
  private labels(exceptId: string | null): string[] {
    return this.typeRows()
      .filter((r) => r.id !== exceptId)
      .flatMap((r) => [r.forward_name ?? builtinName('relation-forward', r.key), r.backward_name ?? (r.directed ? builtinName('relation-backward', r.key) : null)])
      .filter((l): l is string => l !== null);
  }

  /** Relations of a type that would break the given rules. Entries in the Trash count. */
  private violations(typeId: string, rules: TypeRules): RelationRef[] {
    const rows = this.db
      .prepare(
        `SELECT r.*, st.base_type AS source_base, tt.base_type AS target_base
         FROM relation r
         JOIN entry s ON s.id = r.source_id JOIN entry_type st ON st.id = s.type_id
         JOIN entry t ON t.id = r.target_id JOIN entry_type tt ON tt.id = t.type_id
         WHERE r.type_id = ? ORDER BY r.created_at, r.id`,
      )
      .all(typeId) as unknown as Array<RelationRow & { source_base: BaseType; target_base: BaseType }>;
    const overlaps = new Set<string>();
    if (rules.singleTarget) {
      const bySource = new Map<string, Array<{ id: string; span: TimeSpan | null }>>();
      for (const row of rows) {
        const prior = bySource.get(row.source_id) ?? [];
        const span = optionalTimeSpanFromRow(row);
        for (const other of prior) {
          if (!relationSpansOverlap(span, other.span)) continue;
          overlaps.add(row.id);
          overlaps.add(other.id);
        }
        prior.push({ id: row.id, span });
        bySource.set(row.source_id, prior);
      }
    }
    const broken = rows.filter(
      (r) =>
        !rules.sourceTypes.includes(r.source_base) ||
        !rules.targetTypes.includes(r.target_base) ||
        overlaps.has(r.id) ||
        // Part of a circle: its source can be reached again from its target.
        (rules.noCycles && this.reaches(typeId, r.target_id, r.source_id)),
    );
    return broken.map((r) => this.ref(r));
  }

  private referenceViolations(typeId: string, current: TypeRules, next: TypeRules): ReferenceFieldConflict[] {
    const rows = this.db.prepare(
      `SELECT f.id, f.key, f.name, f.direction, t.id AS type_id, t.base_type, t.name AS type_name
       FROM field f
       LEFT JOIN entry e ON e.id = f.entry_id
       JOIN entry_type t ON t.id = coalesce(f.type_id, e.type_id)
       WHERE f.relation_type_id = ? ORDER BY t.position, f.position, f.id`,
    ).all(typeId) as unknown as Array<{
      id: string;
      key: string | null;
      name: string | null;
      direction: RelationEnd;
      type_id: string;
      base_type: BaseType;
      type_name: string | null;
    }>;
    return rows
      .filter((f) => relationOtherTypes(current, f.base_type, f.direction) && !relationOtherTypes(next, f.base_type, f.direction))
      .map((f) => ({ id: f.id, key: f.key, name: f.name, entryType: { id: f.type_id, baseType: f.base_type, name: f.type_name } }));
  }

  private groupRow(id: string): GroupRow {
    const row = this.db.prepare('SELECT id, key, name, position FROM relation_group WHERE id = ?').get(id) as unknown as GroupRow | undefined;
    if (!row) throw new WorldError('relation_group_not_found');
    return row;
  }

  private checkGroupName(name: string, exceptId: string | null): string {
    const trimmed = name.trim();
    const problem = checkLabel(trimmed);
    if (problem) throw new WorldError(problem);
    const others = this.groupRows().filter((g) => g.id !== exceptId);
    if (others.some((g) => sameName(g.name ?? builtinName('relation-group', g.key) ?? '', trimmed))) throw new WorldError('relation_group_name_duplicate');
    return trimmed;
  }

  private typeRow(id: string): TypeRow {
    return relationTypeRow(this.db, id);
  }

  private groupRows(): GroupRow[] {
    return this.db.prepare('SELECT id, key, name, position FROM relation_group ORDER BY position').all() as unknown as GroupRow[];
  }

  private typeRows(): TypeRow[] {
    return this.db.prepare('SELECT * FROM relation_type').all() as unknown as TypeRow[];
  }

  private counts(sql: string): Map<string, number> {
    const rows = this.db.prepare(sql).all() as unknown as Array<{ id: string; n: number }>;
    return new Map(rows.map((r) => [r.id, r.n]));
  }
}

function relationTypeRow(db: WorldDb, id: string): TypeRow {
  const row = db.prepare('SELECT * FROM relation_type WHERE id = ?').get(id) as unknown as TypeRow | undefined;
  if (!row) throw new WorldError('relation_type_not_found');
  return row;
}

export function relationTypeRules(db: WorldDb, id: string): TypeRules {
  return rulesOf(relationTypeRow(db, id));
}

function typeInfo(r: TypeRow, relationCount: number, fieldCount: number): RelationTypeInfo {
  return {
    id: r.id,
    key: r.key,
    groupId: r.group_id,
    forwardName: r.forward_name,
    backwardName: r.backward_name,
    ...rulesOf(r),
    hasParentage: r.has_parentage === 1,
    relationCount,
    fieldCount,
  };
}

function rulesOf(r: TypeRow): TypeRules {
  return {
    directed: r.directed === 1,
    // Stored in their fixed order (checkTypeState).
    sourceTypes: JSON.parse(r.source_types) as BaseType[],
    targetTypes: JSON.parse(r.target_types) as BaseType[],
    noCycles: r.no_cycles === 1,
    singleTarget: r.single_target === 1,
  };
}

function relationState(r: RelationRow): RelationState {
  return {
    id: r.id,
    sourceId: r.source_id,
    targetId: r.target_id,
    certainty: r.certainty,
    role: r.role,
    parentage: r.parentage,
    timeSpan: optionalTimeSpanFromRow(r),
  };
}

function relationInfo(r: AuthoredRelationRow): RelationInfo {
  return {
    ...relationState(r),
    typeId: r.type_id,
    createdAt: r.created_at,
    createdBy: r.creator_name,
    createdById: r.created_by,
    updatedAt: r.updated_at,
    updatedBy: r.editor_name,
  };
}

/** Only the values, without the rest of the Relation. */
function loggedRelation({ certainty, role, parentage, timeSpan }: LoggedRelation): LoggedRelation {
  return { certainty, role, parentage, timeSpan };
}

function byStart(a: RelationConnection, b: RelationConnection): number {
  return compareRelationStarts(a.relation.timeSpan, b.relation.timeSpan);
}

function referenceConnections(values: RelationConnection[], present: WorldDate, singleTarget: boolean): ReferenceConnections {
  const current: RelationConnection[] = [];
  const earlier: RelationConnection[] = [];
  const future: RelationConnection[] = [];
  for (const value of values) {
    const { timeSpan } = value.relation;
    if (relationAppliesAtPresent(timeSpan, present)) current.push(value);
    else if (relationStartsAfterPresent(timeSpan, present)) future.push(value);
    else earlier.push(value);
  }
  if (singleTarget && current.length > 1) {
    current.sort((a, b) => compareCurrentSingleTarget(a.relation, b.relation));
    earlier.push(...current.splice(1));
  }
  const lastKnown = (value: RelationConnection) => {
    const span = value.relation.timeSpan;
    return datedBoundaryValue(span?.end) ?? datedBoundaryValue(span?.start) ?? -Infinity;
  };
  earlier.sort((a, b) => lastKnown(a) === lastKnown(b) ? byStart(b, a) : lastKnown(b) - lastKnown(a));
  if (current.length === 0 && earlier.length > 0) current.push(earlier.shift()!);
  return { current, others: [...earlier, ...future.sort(byStart)] };
}

/** Base Types in their fixed order, each once. */
function baseTypeList(list: readonly BaseType[]): BaseType[] {
  return BASE_TYPES.filter((b) => list.includes(b));
}
