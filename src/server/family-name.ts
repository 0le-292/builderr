import type { ConnectionEntry } from '../shared/api';
import { connectionLabel } from '../shared/builtin-names';
import { changesFamilyName, familyName, type FamilyMember, type FamilyRename, type FamilyRenameResult } from '../shared/family-name';
import { fold } from '../shared/find-entries';
import type { LockHolder } from '../shared/server-api';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { EntryStore } from './entry-store';
import type { LiveHub } from './standalone/live';
import { WorldError } from './world-store';

interface FamilyRelation {
  source_id: string;
  target_id: string;
  key: string | null;
  directed: number;
  forward_name: string | null;
  backward_name: string | null;
}

/** Walk from the Character outwards. Each label points back towards the root. */
export function familyMembers(db: WorldDb, id: string): FamilyMember[] {
  const rows = db.prepare(`
    SELECT e.id, e.name FROM entry e JOIN entry_type t ON t.id = e.type_id
    WHERE e.trashed_at IS NULL AND t.base_type = 'character'
  `).all() as unknown as ConnectionEntry[];
  const characters = new Map(rows.map((entry) => [entry.id, entry.name]));
  const surname = familyName(characters.get(id) ?? '');
  if (!surname) return [];

  const relations = db.prepare(`
    SELECT r.source_id, r.target_id, t.key, t.directed, t.forward_name, t.backward_name
    FROM relation r JOIN relation_type t ON t.id = r.type_id
    JOIN relation_group g ON g.id = t.group_id
    WHERE g.key = 'family' ORDER BY r.created_at, r.id
  `).all() as unknown as FamilyRelation[];
  const links = new Map<string, FamilyRelation[]>();
  for (const row of relations) {
    for (const end of [row.source_id, row.target_id]) {
      if (!links.has(end)) links.set(end, []);
      links.get(end)!.push(row);
    }
  }

  const result: FamilyMember[] = [];
  const seen = new Set([id]);
  const queue = [id];
  for (const current of queue) {
    for (const row of links.get(current) ?? []) {
      const next = row.source_id === current ? row.target_id : row.source_id;
      const name = characters.get(next);
      if (!name || seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
      const last = familyName(name);
      if (!last || fold(last) !== fold(surname)) continue;
      const side = row.directed && next === row.target_id ? 'backward' : 'forward';
      const relation = row[`${side}_name`] ?? connectionLabel(row.key, null, side).toLowerCase();
      result.push({ id: next, name, relation, via: characters.get(current)! });
    }
  }
  return result;
}

export interface FamilySession {
  hub: LiveHub;
  holder: LockHolder;
  worldId: string;
}

export function renameFamily(
  db: WorldDb, authorId: string, id: string, input: FamilyRename, undo: boolean, session?: FamilySession,
): FamilyRenameResult {
  const { from, to, relatives } = input;
  if (!changesFamilyName('character', from, to) || new Set(relatives.map((r) => r.id)).size !== relatives.length) {
    throw new WorldError('invalid_input');
  }
  const store = new EntryStore(db, authorId);
  const temporary: string[] = [];
  const claim = (entryId: string) => {
    if (!session) return;
    const { hub, worldId, holder } = session;
    const existing = hub.holder(worldId, entryId);
    const other = hub.claim(worldId, entryId, holder);
    if (other) {
      if (entryId === id || undo) throw new WorldError('entry_locked', { writerName: other.writerName });
      return other;
    }
    // Undo may be invoked after navigating away from the original page.
    if (!existing && (entryId !== id || undo)) temporary.push(entryId);
  };

  const result: FamilyRenameResult = { changed: [], skipped: [] };
  const save = (entryId: string, newName: string) => {
    const { name, updatedAt, updatedBy } = store.update(entryId, { name: newName });
    result.changed.push({ id: entryId, name, updatedAt, updatedBy });
  };
  try {
    transaction(db, () => {
      const root = db.prepare(`SELECT e.name FROM entry e JOIN entry_type t ON t.id = e.type_id
        WHERE e.id = ? AND e.trashed_at IS NULL AND t.base_type = 'character'`).get(id);
      if (root?.name !== (undo ? to : from)) throw new WorldError('family_changed');
      // Recheck the selection against the current graph, never trust the preview alone.
      const members = new Map(familyMembers(db, id).map((member) => [member.id, member.name]));
      claim(id);
      save(id, undo ? from : to);
      const replacement = familyName(to)!;
      for (const relative of relatives) {
        const last = familyName(relative.name);
        if (!last || fold(last) !== fold(familyName(from)!)) throw new WorldError('invalid_input');
        const renamed = relative.name.slice(0, -last.length) + replacement;
        if (members.get(relative.id) !== (undo ? renamed : relative.name)) throw new WorldError('family_changed');
        const other = claim(relative.id);
        if (other) result.skipped.push({ name: relative.name, writerName: other.writerName });
        else save(relative.id, undo ? relative.name : renamed);
      }
    });
  } finally {
    if (session) for (const key of temporary) session.hub.release(session.worldId, key, session.holder);
  }
  // The normal route middleware announces the root.
  if (session) for (const relative of result.changed.slice(1)) {
    session.hub.changed(session.worldId, ['entry'], relative.id, session.holder.clientId);
  }
  return result;
}
