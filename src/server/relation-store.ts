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

/** Base Types in their fixed order, each once. Unknown names are dropped. */
function baseTypeList(list: readonly string[]): BaseType[] {
  return BASE_TYPES.filter((b) => list.includes(b));
}
