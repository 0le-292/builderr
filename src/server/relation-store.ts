// Relation Groups, Relation Types and Relations of an open World (M2.1, ADR 0005, ADR 0006).
// Every rule is checked here, never only in the interface. Changing a Relation counts as an
// edit of both Entries ("last edited by"). Relations to an Entry in the Trash stay stored
// but are not handed out; they come back when the Entry is restored.

import { randomUUID } from 'node:crypto';
import {
  BASE_TYPES,
  CERTAINTIES,
  LIMITS,
  PARENTAGES,
  type BaseType,
  type Certainty,
  type NewRelationInput,
  type NewRelationTypeInput,
  type Parentage,
  type RelationGroupInfo,
  type RelationInfo,
  type RelationRef,
  type RelationTypeInfo,
  type UpdateRelationInput,
  type UpdateRelationTypeInput,
  type WorldRelationTypes,
} from '../shared/api';
import { builtinName } from '../shared/builtin-names';
import { checkLabel, sameName } from '../shared/validation';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { now, WorldError } from './world-store';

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

interface RelationRow {
  id: string;
  type_id: string;
  source_id: string;
  target_id: string;
  certainty: string;
  role: string;
  parentage: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

const RELATION_COLUMNS = 'id, type_id, source_id, target_id, certainty, role, parentage, created_at, created_by, updated_at, updated_by';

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
    private readonly author: string,
  ) {}

  // --- Relations -------------------------------------------------------------------------------

  /** All Relations of an Entry, both directions, without those to an Entry in the Trash. */
  forEntry(entryId: string): RelationInfo[] {
    if (!this.db.prepare('SELECT 1 FROM entry WHERE id = ?').get(entryId)) throw new WorldError('entry_not_found');
    const rows = this.db
      .prepare(
        `SELECT ${RELATION_COLUMNS.split(', ').map((c) => `r.${c}`).join(', ')} FROM relation r
         JOIN entry s ON s.id = r.source_id JOIN entry t ON t.id = r.target_id
         WHERE (r.source_id = ? OR r.target_id = ?) AND s.trashed_at IS NULL AND t.trashed_at IS NULL
         ORDER BY r.created_at, r.id`,
      )
      .all(entryId, entryId) as unknown as RelationRow[];
    return rows.map(relationInfo);
  }

  create(input: NewRelationInput): RelationInfo {
    const t = now();
    return this.insert(input, { id: randomUUID(), createdAt: t, createdBy: this.author });
  }

  /** Changes Certainty, Role or Parentage. Type and Entries never change. */
  update(id: string, patch: UpdateRelationInput): RelationInfo {
    const current = this.activeRelation(id);
    const type = this.typeRow(current.typeId);
    const certainty = patch.certainty ?? current.certainty;
    const role = patch.role !== undefined ? this.checkRole(patch.role) : current.role;
    const parentage = patch.parentage !== undefined ? this.checkParentage(type, patch.parentage) : current.parentage;
    if (certainty === current.certainty && role === current.role && parentage === current.parentage) return current;
    transaction(this.db, () => {
      this.db
        .prepare('UPDATE relation SET certainty = ?, role = ?, parentage = ?, updated_at = ?, updated_by = ? WHERE id = ?')
        .run(certainty, role, parentage, now(), this.author, id);
      this.touch([current.sourceId, current.targetId]);
    });
    return this.relation(id);
  }

  /** Deletes a Relation. Answers with it as it was, so the interface can offer Undo. */
  delete(id: string): RelationInfo {
    const current = this.activeRelation(id);
    transaction(this.db, () => {
      this.db.prepare('DELETE FROM relation WHERE id = ?').run(id);
      this.touch([current.sourceId, current.targetId]);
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
      ...(old.parentage ? { parentage: old.parentage } : {}),
    };
    return this.insert(input, { id: old.id, createdAt: old.createdAt, createdBy: old.createdBy });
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
  private insert(input: NewRelationInput, origin: { id: string; createdAt: string; createdBy: string }): RelationInfo {
    const type = this.typeRow(input.typeId);
    const rules = rulesOf(type);
    const source = this.activeEntry(input.sourceId);
    const target = this.activeEntry(input.targetId);
    if (source.id === target.id) throw new WorldError('relation_self');
    if (!rules.sourceTypes.includes(source.baseType) || !rules.targetTypes.includes(target.baseType))
      throw new WorldError('relation_type_not_allowed');
    // Two-way: the smaller id is the source, so A-B and B-A are the same Relation.
    const [sourceId, targetId] = !rules.directed && target.id < source.id ? [target.id, source.id] : [source.id, target.id];
    const certainty = input.certainty ?? 'confirmed';
    const role = this.checkRole(input.role ?? '');
    const parentage = this.checkParentage(type, input.parentage);

    return transaction(this.db, () => {
      if (this.db.prepare('SELECT 1 FROM relation WHERE type_id = ? AND source_id = ? AND target_id = ?').get(type.id, sourceId, targetId))
        throw new WorldError('relation_duplicate');
      if (rules.singleTarget) {
        // Entries in the Trash count: their Relation comes back with them.
        const current = this.db
          .prepare(`SELECT ${RELATION_COLUMNS} FROM relation WHERE type_id = ? AND source_id = ?`)
          .get(type.id, sourceId) as unknown as RelationRow | undefined;
        if (current && !input.replace) throw new WorldError('relation_single_target', { existing: this.ref(current) });
        if (current) {
          this.db.prepare('DELETE FROM relation WHERE id = ?').run(current.id);
          this.touch([current.target_id]);
        }
      }
      if (rules.noCycles && this.reaches(type.id, targetId, sourceId)) throw new WorldError('relation_cycle');
      const t = now();
      this.db
        .prepare(`INSERT INTO relation (${RELATION_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(origin.id, type.id, sourceId, targetId, certainty, role, parentage, origin.createdAt, origin.createdBy, t, this.author);
      this.touch([sourceId, targetId]);
      return this.relation(origin.id);
    });
  }

  private relation(id: string): RelationInfo {
    const row = this.db.prepare(`SELECT ${RELATION_COLUMNS} FROM relation WHERE id = ?`).get(id) as unknown as RelationRow | undefined;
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
    const name = (id: string) => (this.db.prepare('SELECT name FROM entry WHERE id = ?').get(id) as { name: string }).name;
    return { id: r.id, typeId: r.type_id, sourceId: r.source_id, sourceName: name(r.source_id), targetId: r.target_id, targetName: name(r.target_id) };
  }

  private activeEntry(id: string): { id: string; name: string; baseType: BaseType } {
    const row = this.db
      .prepare('SELECT e.id, e.name, t.base_type FROM entry e JOIN entry_type t ON t.id = e.type_id WHERE e.id = ? AND e.trashed_at IS NULL')
      .get(id) as { id: string; name: string; base_type: BaseType } | undefined;
    if (!row) throw new WorldError('entry_not_found');
    return { id: row.id, name: row.name, baseType: row.base_type };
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

  /** Marks Entries as edited by this Author, now. */
  private touch(ids: string[]): void {
    const update = this.db.prepare('UPDATE entry SET updated_at = ?, updated_by = ? WHERE id = ?');
    const t = now();
    for (const id of new Set(ids)) update.run(t, this.author, id);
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

  private typeRow(id: string): TypeRow {
    const row = this.db.prepare('SELECT * FROM relation_type WHERE id = ?').get(id) as unknown as TypeRow | undefined;
    if (!row) throw new WorldError('relation_type_not_found');
    return row;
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

function typeInfo(r: TypeRow, relationCount: number, fieldCount: number): RelationTypeInfo {
  return {
    id: r.id,
    key: r.key,
    groupId: r.group_id,
    directed: r.directed === 1,
    forwardName: r.forward_name,
    backwardName: r.backward_name,
    sourceTypes: baseTypeList(JSON.parse(r.source_types) as string[]),
    targetTypes: baseTypeList(JSON.parse(r.target_types) as string[]),
    noCycles: r.no_cycles === 1,
    singleTarget: r.single_target === 1,
    hasParentage: r.has_parentage === 1,
    relationCount,
    fieldCount,
  };
}

function rulesOf(r: TypeRow): TypeRules {
  return {
    directed: r.directed === 1,
    sourceTypes: baseTypeList(JSON.parse(r.source_types) as string[]),
    targetTypes: baseTypeList(JSON.parse(r.target_types) as string[]),
    noCycles: r.no_cycles === 1,
    singleTarget: r.single_target === 1,
  };
}

function relationInfo(r: RelationRow): RelationInfo {
  return {
    id: r.id,
    typeId: r.type_id,
    sourceId: r.source_id,
    targetId: r.target_id,
    certainty: r.certainty as Certainty,
    role: r.role,
    parentage: r.parentage as Parentage | null,
    createdAt: r.created_at,
    createdBy: r.created_by,
    updatedAt: r.updated_at,
    updatedBy: r.updated_by,
  };
}

/** Base Types in their fixed order, each once. Unknown names are dropped. */
function baseTypeList(list: readonly string[]): BaseType[] {
  return BASE_TYPES.filter((b) => list.includes(b));
}
