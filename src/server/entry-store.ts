// Entries inside an open World: create, rename, Aliases, Fields, Trash and Favorites.
// Every change to an Entry remembers who made it and when ("last edited by").
// Favorites are personal and do not count as a change to the Entry.
// The text (M1.4) is saved as editor JSON; every save also keeps a Revision.

import { randomUUID } from 'node:crypto';
import {
  LIMITS,
  type BaseType,
  type CanonStatus,
  type CreateEntryInput,
  type EntryDetail,
  type EntrySummary,
  type EntryWithTypes,
  type FieldValue,
  type MentionedEntry,
  type TrashedEntry,
  type NewEntryFieldInput,
  type UpdateEntryInput,
  type UpdateFieldInput,
} from '../shared/api';
import type { LoggedField, LoggedFieldValue, RestoredText } from '../shared/changes';
import { linkNameForm } from '../shared/link-suggestions';
import { EMPTY_TEXT, inlineImageIds, mentionIds, plainText, withDeletedNames, withoutNamesAsMentionText, type TextDoc } from '../shared/text';
import { entryTimeRules, readTimeSpan, type TimeSpan } from '../shared/time-span';
import { checkAliases, checkEntryName, normalizeFieldValue } from '../shared/validation';
import { TIME_SPAN_COLUMNS, timeSpanFromRow, timeSpanValues, type TimeSpanRow } from './db/time-span-columns';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { FIELD_COLUMNS, checkUniqueReference, fieldDef, sameFieldName, TemplateStore, type FieldRow } from './template-store';
import { requireImageFile } from './image-files';
import { editEntry, editEntryValue, now, recordChange, type LoggedChange } from './change-log';
import { canonStatusEnabled } from './canon-status';
import { nextPosition } from './positions';
import { WorldError } from './world-store';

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
  canon_status: CanonStatus;
  entry_image_id: string | null;
}

const SELECT_ENTRY = `
  SELECT e.id, e.type_id, e.name, e.created_at, creator.name AS created_by, e.updated_at, editor.name AS updated_by, e.trashed_at, e.entry_image_id, e.canon_status,
         EXISTS (SELECT 1 FROM favorite f WHERE f.entry_id = e.id AND f.author = ?) AS favorite
  FROM entry e
  JOIN author_list creator ON creator.id = e.created_by
  JOIN author_list editor ON editor.id = e.updated_by`;

/**
 * Saves of the same Author within this time after the last one belong to the same
 * writing session and update its Revision instead of adding a new one. Autosave
 * saves about once a second while typing; one Revision per save would be thousands.
 */
export const REVISION_SESSION_MS = 10 * 60 * 1000;

export class EntryStore {
  private readonly templates: TemplateStore;

  constructor(
    private readonly db: WorldDb,
    /** The Author of this installation. Written into every change. */
    private readonly authorId: string,
  ) {
    this.templates = new TemplateStore(db);
  }

  /** All Entries that are not in the Trash. */
  list(): EntrySummary[] {
    const rows = this.db.prepare(`${SELECT_ENTRY} WHERE e.trashed_at IS NULL`).all(this.authorId) as unknown as EntryRow[];
    const aliases = new Map<string, string[]>();
    const all = this.db.prepare('SELECT entry_id, name FROM entry_alias ORDER BY entry_id, position').all() as unknown as Array<{
      entry_id: string;
      name: string;
    }>;
    for (const a of all) aliases.set(a.entry_id, [...(aliases.get(a.entry_id) ?? []), a.name]);
    return rows.map((r) => summary(r, aliases.get(r.id) ?? []));
  }

  get(id: string): EntryDetail {
    const row = this.db.prepare(`${SELECT_ENTRY} WHERE e.id = ?`).get(this.authorId, id) as unknown as EntryRow | undefined;
    if (!row) throw new WorldError('entry_not_found');
    const aliases = this.db.prepare('SELECT name FROM entry_alias WHERE entry_id = ? ORDER BY position').all(id) as unknown as Array<{
      name: string;
    }>;
    const values = this.db.prepare('SELECT field_id, value FROM field_value WHERE entry_id = ?').all(id) as unknown as Array<{
      field_id: string;
      value: string;
    }>;
    const text = this.db.prepare('SELECT doc FROM entry_text WHERE entry_id = ?').get(id) as { doc: string } | undefined;
    const time = this.db.prepare('SELECT * FROM entry_time_span WHERE entry_id = ?').get(id) as TimeSpanRow | undefined;
    return {
      ...summary(row, aliases.map((a) => a.name)),
      createdAt: row.created_at,
      createdBy: row.created_by,
      updatedBy: row.updated_by,
      trashedAt: row.trashed_at,
      entryImageId: row.entry_image_id,
      extraFields: this.extraFields(id).map(fieldDef),
      values: Object.fromEntries(values.map((v) => [v.field_id, JSON.parse(v.value) as FieldValue])),
      text: text ? (JSON.parse(text.doc) as TextDoc) : null,
      mentioned: mentionedEntries(this.db, (this.db.prepare('SELECT target_id FROM mention WHERE entry_id = ?').all(id) as Array<{ target_id: string }>)
        .map((mention) => mention.target_id)),
      timeSpan: time ? timeSpanFromRow(time) : null,
      ignoredLinkSuggestions: (this.db.prepare('SELECT name FROM ignored_link_suggestion WHERE entry_id = ? ORDER BY name').all(id) as Array<{ name: string }>)
        .map((ignored) => ignored.name),
    };
  }

  setImage(id: string, imageId: string | null, expected?: string | null): EntryDetail {
    const row = this.db.prepare('SELECT entry_image_id FROM entry WHERE id = ? AND trashed_at IS NULL')
      .get(id) as { entry_image_id: string | null } | undefined;
    if (!row) throw new WorldError('entry_not_found');
    if (expected !== undefined && expected !== row.entry_image_id) throw new WorldError('entry_image_changed');
    if (imageId !== null) requireImageFile(this.db, imageId);
    if (row.entry_image_id !== imageId) {
      transaction(this.db, () => {
        this.db.prepare('UPDATE entry SET entry_image_id = ? WHERE id = ?').run(imageId, id);
        editEntry(this.db, this.authorId, id, ['image']);
      });
    }
    return this.get(id);
  }

  create(input: CreateEntryInput): EntryDetail {
    const name = input.name.trim();
    const problem = checkEntryName(name);
    if (problem) throw new WorldError(problem);
    if (!this.db.prepare('SELECT 1 FROM entry_type WHERE id = ?').get(input.typeId)) throw new WorldError('entry_type_unknown');
    const id = randomUUID();
    const t = now();
    transaction(this.db, () => {
      // With the system off a new Entry is Canon, so turning it on later does not make everything a Draft (spec M12).
      this.db.prepare(
        `INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by, canon_status)
         SELECT ?, ?, ?, ?, ?, ?, ?, CASE canon_status_enabled WHEN 1 THEN new_entry_canon_status ELSE 'canon' END
         FROM world WHERE singleton = 1`,
      ).run(id, input.typeId, name, t, this.authorId, t, this.authorId);
      recordChange(this.db, this.authorId, 'create', id, t);
    });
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
      if (nameChanged) this.db.prepare('UPDATE entry SET name = ? WHERE id = ?').run(name, id);
      if (aliasesChanged) {
        this.db.prepare('DELETE FROM entry_alias WHERE entry_id = ?').run(id);
        const insert = this.db.prepare('INSERT INTO entry_alias (entry_id, position, name) VALUES (?, ?, ?)');
        aliases.forEach((a, i) => insert.run(id, i, a));
      }
      // Texts that mention this Entry are searched by its current name.
      if (nameChanged) this.rewriteTextsMentioning(id, (doc) => doc);
      const changes: LoggedChange[] = [];
      if (nameChanged) changes.push({ type: 'name', old: current.name, new: name });
      if (aliasesChanged) changes.push({ type: 'aliases', old: current.aliases, new: aliases });
      editEntry(this.db, this.authorId, id, changes);
    });
    return this.get(id);
  }

  /** Sets the Canon Status. Undo sends the old value the same way. Refused while the World does not use Canon Status. */
  setCanonStatus(id: string, canonStatus: CanonStatus, expected?: CanonStatus): EntryDetail {
    return transaction(this.db, () => {
      const current = this.getActive(id);
      if (!canonStatusEnabled(this.db)) throw new WorldError('canon_status_disabled');
      if (expected !== undefined && current.canonStatus !== expected) throw new WorldError('canon_status_changed');
      if (current.canonStatus === canonStatus) return current;
      this.db.prepare('UPDATE entry SET canon_status = ? WHERE id = ?').run(canonStatus, id);
      editEntryValue(this.db, this.authorId, id, 'canon_status', current.canonStatus, canonStatus);
      return this.get(id);
    });
  }

  /** Moves the Entry to the Trash. Nothing is deleted. */
  trash(id: string): EntryDetail {
    return transaction(this.db, () => {
      this.getActive(id);
      const at = now();
      this.db.prepare('UPDATE entry SET trashed_at = ?, trashed_by = ? WHERE id = ?').run(at, this.authorId, id);
      recordChange(this.db, this.authorId, 'trash', id, at);
      return this.get(id);
    });
  }

  /** Takes the Entry out of the Trash and resolves any conflicts with its current Template. */
  restore(id: string): EntryDetail {
    return transaction(this.db, () => {
      const entry = this.get(id);
      if (entry.trashedAt === null) return entry;
      this.templates.reconcileRestoredFields(entry, this.extraFields(id));
      this.db.prepare('UPDATE entry SET trashed_at = NULL, trashed_by = NULL WHERE id = ?').run(id);
      recordChange(this.db, this.authorId, 'restore', id);
      return this.get(id);
    });
  }

  /** Everything in the Trash, the most recently trashed first. */
  listTrash(): TrashedEntry[] {
    const rows = this.db
      .prepare(
        `SELECT e.id, e.type_id, e.name, e.trashed_at, a.name AS trashed_by, e.canon_status
         FROM entry e JOIN author_list a ON a.id = e.trashed_by
         WHERE e.trashed_at IS NOT NULL ORDER BY e.trashed_at DESC, e.rowid DESC`,
      )
      .all() as unknown as Array<{
        id: string; type_id: string; name: string; trashed_at: string; trashed_by: string; canon_status: CanonStatus;
      }>;
    return rows.map((r) => ({
      id: r.id, typeId: r.type_id, name: r.name, trashedAt: r.trashed_at, trashedBy: r.trashed_by, canonStatus: r.canon_status,
    }));
  }

  /**
   * Delete Forever: removes an Entry in the Trash with its Field values, Extra Fields,
   * Aliases, time, Favorites, Revisions, all its Relations, its Map with the Markers on it and
   * its Markers on other Maps. The Places of those Maps get no 'map' row: 'delete_forever' says it. Cannot be undone.
   */
  deleteForever(id: string): void {
    transaction(this.db, () => {
      const row = this.db.prepare('SELECT trashed_at FROM entry WHERE id = ?').get(id) as { trashed_at: string | null } | undefined;
      if (!row) throw new WorldError('entry_not_found');
      if (row.trashed_at === null) throw new WorldError('entry_not_in_trash');
      this.removeForever([id]);
    });
  }

  /** Empty Trash: Delete Forever for everything in the Trash, in one step. Returns how many were deleted. */
  emptyTrash(): number {
    return transaction(this.db, () => {
      const ids = (this.db.prepare('SELECT id FROM entry WHERE trashed_at IS NOT NULL').all() as unknown as Array<{ id: string }>).map((r) => r.id);
      this.removeForever(ids);
      return ids.length;
    });
  }

  /** How many Entries are in the Trash ("Trash (n)" in the World menu). */
  trashCount(): number {
    return (this.db.prepare('SELECT count(*) AS n FROM entry WHERE trashed_at IS NOT NULL').get() as { n: number }).n;
  }

  /** Deletes the Entries for good. The database removes everything that belongs to them (ON DELETE CASCADE). */
  private removeForever(ids: string[]): void {
    const remove = this.db.prepare('DELETE FROM entry WHERE id = ?');
    const gone = new Set(ids);
    const names = new Map(ids.map((id) => [id, this.nameOf(id) ?? '']));
    for (const id of ids) {
      // Mentions in other texts keep the last name (Entries deleted along with it are skipped).
      this.rewriteTextsMentioning(id, (doc) => withDeletedNames(doc, names), gone);
      const extraFields = this.extraFields(id);
      remove.run(id);
      recordChange(this.db, this.authorId, 'delete_forever', id);
      // Choice lists belong to Fields, not Entries; an Extra Field's own list would be left behind.
      for (const field of extraFields) this.templates.dropListIfUnused(field.list_id);
    }
    if (ids.length > 0) this.keepLastNamesInRevisions(names);
  }

  /** Earlier texts keep the last names too, or Changes and Restore would only show "deleted entry". */
  private keepLastNamesInRevisions(names: ReadonlyMap<string, string>): void {
    // One by one: all Revisions of a World together can be large.
    const rows = this.db.prepare(`SELECT id, doc FROM entry_revision WHERE instr(doc, '"type":"mention"') > 0`).iterate() as Iterable<{ id: number; doc: string }>;
    const changed: Array<[doc: string, id: number]> = [];
    for (const { id, doc } of rows) {
      const text = JSON.parse(doc) as TextDoc;
      if (mentionIds(text).some((target) => names.has(target))) changed.push([JSON.stringify(withDeletedNames(text, names)), id]);
    }
    const update = this.db.prepare('UPDATE entry_revision SET doc = ? WHERE id = ?');
    for (const change of changed) update.run(...change);
  }

  setFavorite(id: string, favorite: boolean): EntryDetail {
    this.getActive(id);
    if (favorite) {
      this.db.prepare('INSERT OR IGNORE INTO favorite (author, entry_id, created_at) VALUES (?, ?, ?)').run(this.authorId, id, now());
    } else {
      this.db.prepare('DELETE FROM favorite WHERE author = ? AND entry_id = ?').run(this.authorId, id);
    }
    return this.get(id);
  }

  /**
   * "Don't suggest in this entry" and its Undo. Holds for every Author, but is no change of
   * the Entry: neither the Change Log nor "last edited by" knows about it.
   */
  ignoreLinkSuggestions(id: string, names: readonly string[], ignored: boolean): EntryDetail {
    this.getActive(id);
    const add = this.db.prepare('INSERT OR IGNORE INTO ignored_link_suggestion (entry_id, name, ignored_by, ignored_at) VALUES (?, ?, ?, ?)');
    const remove = this.db.prepare('DELETE FROM ignored_link_suggestion WHERE entry_id = ? AND name = ?');
    transaction(this.db, () => {
      for (const name of names.map(linkNameForm)) {
        if (ignored) add.run(id, name, this.authorId, now());
        else remove.run(id, name);
      }
    });
    return this.get(id);
  }

  /** "Reset ignored suggestions". */
  resetIgnoredLinkSuggestions(id: string): EntryDetail {
    this.getActive(id);
    this.db.prepare('DELETE FROM ignored_link_suggestion WHERE entry_id = ?').run(id);
    return this.get(id);
  }

  /** Sets or removes the fixed Time Span of an Entry. Null means remove. */
  setTimeSpan(id: string, input: unknown): EntryDetail {
    return transaction(this.db, () => {
      const current = this.getActive(id);
      const { base_type: baseType } = this.db.prepare('SELECT base_type FROM entry_type WHERE id = ?')
        .get(current.typeId) as { base_type: BaseType };
      const rules = entryTimeRules(baseType);
      if (!rules) throw new WorldError('time_not_allowed');

      let timeSpan: TimeSpan | null = null;
      if (input === null) {
        if (!current.timeSpan) return current;
        this.db.prepare('DELETE FROM entry_time_span WHERE entry_id = ?').run(id);
      } else {
        const result = readTimeSpan(input, rules.allowsNoEnd);
        if ('error' in result) throw new WorldError(result.error);
        timeSpan = result.value;
        const values = timeSpanValues(timeSpan);
        if (current.timeSpan && timeSpanValues(current.timeSpan).every((value, i) => value === values[i])) return current;
        const columns = TIME_SPAN_COLUMNS.join(', ');
        this.db.prepare(
          `INSERT INTO entry_time_span (entry_id, ${columns})
           VALUES (?, ${values.map(() => '?').join(', ')})
           ON CONFLICT (entry_id) DO UPDATE SET (${columns}) = (${TIME_SPAN_COLUMNS.map((c) => `excluded.${c}`).join(', ')})`,
        ).run(id, ...values);
      }
      editEntry(this.db, this.authorId, id, [{ type: 'time', time: rules.title, old: current.timeSpan, new: timeSpan }]);
      return this.get(id);
    });
  }

  // --- Text (M1.4) -----------------------------------------------------------------------

  /**
   * Saves the text. A real change counts as an edit of the Entry and is kept as a
   * Revision (one per writing session, see REVISION_SESSION_MS). The same text again changes nothing.
   */
  setText(id: string, doc: TextDoc): EntryDetail {
    this.getActive(id);
    transaction(this.db, () => this.writeText(id, doc));
    return this.get(id);
  }

  /**
   * Makes the text of a Revision the Entry's text again, unless it is already. That is always a Revision of
   * its own, also within a writing session, so the text it replaces stays. Undo restores `previousRevisionId`
   * the same way.
   */
  restoreRevision(id: string, revisionId: number): RestoredText {
    return transaction(this.db, () => {
      this.getActive(id);
      const revision = this.db.prepare('SELECT doc FROM entry_revision WHERE id = ? AND entry_id = ?').get(revisionId, id) as { doc: string } | undefined;
      if (!revision) throw new WorldError('revision_not_found');
      const previousRevisionId = this.ensureRevisionOfCurrentText(id);
      this.writeText(id, JSON.parse(revision.doc) as TextDoc, revisionId);
      return { entry: this.get(id), previousRevisionId };
    });
  }

  private writeText(id: string, input: TextDoc, restoredFrom: number | null = null): void {
    const doc = this.withOwnMentionTexts(input);
    const json = storedText(doc);
    const before = this.currentText(id);
    if (before === json) return;

    const previousImages = before === null ? [] : inlineImageIds(JSON.parse(before) as TextDoc);
    const images = inlineImageIds(doc);
    const imagesChanged = previousImages.length !== images.length || images.some((imageId, i) => imageId !== previousImages[i]);
    const t = now();
    this.db
      .prepare('INSERT INTO entry_text (entry_id, doc, plain) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET doc = excluded.doc, plain = excluded.plain')
      .run(id, json, plainText(doc, (target) => this.nameOf(target)));
    this.db.prepare('DELETE FROM mention WHERE entry_id = ?').run(id);
    const insert = this.db.prepare('INSERT INTO mention (entry_id, target_id) VALUES (?, ?)');
    for (const target of mentionIds(doc)) insert.run(id, target);
    const revisionId = this.keepRevision(id, json, t, restoredFrom);
    editEntry(this.db, this.authorId, id, imagesChanged ? ['text', 'image'] : ['text'], t, revisionId);
  }

  private withOwnMentionTexts(doc: TextDoc): TextDoc {
    return withoutNamesAsMentionText(doc, (target) => this.nameOf(target));
  }

  /** The stored JSON, or null until something was written. */
  private currentText(id: string): string | null {
    const row = this.db.prepare('SELECT doc FROM entry_text WHERE entry_id = ?').get(id) as { doc: string } | undefined;
    return row?.doc ?? null;
  }

  /**
   * Keeps `doc` as a Revision of its own without changing the Entry's text (Server Mode, M6.5):
   * text that arrived after a Take Over or that was written offline while someone else changed the Entry.
   * Changes shows it as "Not applied". Returns its id.
   */
  saveRevision(id: string, doc: TextDoc): number {
    // Also for an Entry in the Trash: it gets the text back when restored.
    this.get(id);
    const json = storedText(this.withOwnMentionTexts(doc));
    const t = now();
    const row = this.db.prepare('INSERT INTO entry_revision (entry_id, doc, author, started_at, saved_at, applied) VALUES (?, ?, ?, ?, ?, 0) RETURNING id')
      .get(id, json, this.authorId, t, t) as { id: number };
    return row.id;
  }

  /**
   * Writer Name of the last other Author who changed the text, Fields, Aliases, name or
   * Entry Image after `since` (an `updatedAt` the app saw), or null. Relations do not count.
   */
  changedByOthersSince(id: string, since: string): string | null {
    const row = this.db.prepare(`
      SELECT a.name FROM change_log c JOIN author_list a ON a.id = c.author_id
      WHERE c.entry_id = ? AND c.changed_at > ? AND c.author_id <> ?
        AND c.kind IN ('text', 'field', 'alias', 'image', 'rename')
      ORDER BY c.changed_at DESC, c.id DESC LIMIT 1`).get(id, since, this.authorId) as { name: string } | undefined;
    return row?.name ?? null;
  }

  /** The current name of an Entry, also in the Trash. Null after Delete Forever. */
  nameOf(id: string): string | null {
    const row = this.db.prepare('SELECT name FROM entry WHERE id = ?').get(id) as { name: string } | undefined;
    return row?.name ?? null;
  }

  /**
   * Passes the text of every Entry that mentions `target` (except those in `skip`) through
   * `change`, then stores it with a fresh search text. Not an edit of those Entries:
   * "last edited by" stays and no Revision is kept.
   */
  private rewriteTextsMentioning(target: string, change: (doc: TextDoc) => TextDoc, skip: ReadonlySet<string> = new Set()): void {
    const rows = this.db
      .prepare('SELECT t.entry_id, t.doc FROM entry_text t JOIN mention m ON m.entry_id = t.entry_id WHERE m.target_id = ?')
      .all(target) as unknown as Array<{ entry_id: string; doc: string }>;
    const update = this.db.prepare('UPDATE entry_text SET doc = ?, plain = ? WHERE entry_id = ?');
    for (const r of rows) {
      if (skip.has(r.entry_id)) continue;
      const doc = change(JSON.parse(r.doc) as TextDoc);
      update.run(JSON.stringify(doc), plainText(doc, (x) => this.nameOf(x)), r.entry_id);
    }
  }

  /**
   * The Revision that holds the Entry's current text. Nearly always the last applied one. Added where that
   * one differs: the Entry never had a text, or a Delete Forever before M11 put a last name into the text only.
   */
  private ensureRevisionOfCurrentText(id: string): number {
    const json = this.currentText(id) ?? JSON.stringify(EMPTY_TEXT);
    const last = this.db.prepare('SELECT id, doc, author, saved_at FROM entry_revision WHERE entry_id = ? AND applied = 1 ORDER BY id DESC LIMIT 1')
      .get(id) as { id: number; doc: string; author: string; saved_at: string } | undefined;
    if (last?.doc === json) return last.id;
    const row = this.db.prepare(`
      INSERT INTO entry_revision (entry_id, doc, author, started_at, saved_at)
      SELECT id, $json, coalesce($author, created_by), coalesce($at, created_at), coalesce($at, created_at) FROM entry WHERE id = $id RETURNING id
    `).get({ id, json, author: last?.author ?? null, at: last?.saved_at ?? null }) as { id: number };
    return row.id;
  }

  private keepRevision(id: string, json: string, t: string, restoredFrom: number | null): number {
    // Writing on must not replace the only copy of a rescued text, nor what a Restore brought back.
    const last = this.db
      .prepare('SELECT id, author, saved_at, applied = 1 AND restored_from IS NULL AS written FROM entry_revision WHERE entry_id = ? ORDER BY id DESC LIMIT 1')
      .get(id) as { id: number; author: string; saved_at: string; written: number } | undefined;
    const sameSession = restoredFrom === null && last && last.written === 1 && last.author === this.authorId
      && Date.parse(t) - Date.parse(last.saved_at) < REVISION_SESSION_MS;
    if (sameSession) {
      this.db.prepare('UPDATE entry_revision SET doc = ?, saved_at = ? WHERE id = ?').run(json, t, last.id);
      return last.id;
    }
    const row = this.db.prepare(
      'INSERT INTO entry_revision (entry_id, doc, author, started_at, saved_at, restored_from) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
    ).get(id, json, this.authorId, t, t, restoredFrom) as { id: number };
    return row.id;
  }

  // --- Fields (M1.3) ---------------------------------------------------------------------

  /** Fills, changes or empties (value null) a Template Field or Extra Field of the Entry. */
  setFieldValue(id: string, fieldId: string, value: unknown): EntryDetail {
    const entry = this.getActive(id);
    const field = this.fieldOf(entry, fieldId);
    const result = normalizeFieldValue(fieldDef(field), value, this.templates.optionIds(field.list_id));
    if ('error' in result) throw new WorldError(result.error);
    const before = entry.values[fieldId] ?? null;
    if (JSON.stringify(before) === JSON.stringify(result.value)) return entry;
    transaction(this.db, () => {
      if (result.value === null) this.db.prepare('DELETE FROM field_value WHERE entry_id = ? AND field_id = ?').run(id, fieldId);
      else
        this.db
          .prepare('INSERT INTO field_value (entry_id, field_id, value) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET value = excluded.value')
          .run(id, fieldId, JSON.stringify(result.value));
      editEntry(this.db, this.authorId, id, [
        { type: 'field_value', field: loggedField(field), old: this.loggedValue(field, before), new: this.loggedValue(field, result.value) },
      ]);
    });
    return this.get(id);
  }

  /** The "+" on the entry page: an Extra Field, or with "show on all" a new Template Field. */
  addField(id: string, input: NewEntryFieldInput): EntryWithTypes {
    const entry = this.getActive(id);
    if (input.onAllOfType) {
      transaction(this.db, () => {
        this.templates.addTemplateField(entry.typeId, input);
        recordChange(this.db, this.authorId, 'field', id);
      });
      return { entry: this.get(id), types: this.templates.all() };
    }
    transaction(this.db, () => {
      const draft = this.templates.checkNewField(entry.typeId, input);
      const fields = this.visibleFields(entry);
      checkUniqueReference(draft, fields);
      if (fields.some((f) => sameFieldName(f, draft))) throw new WorldError('field_name_duplicate');
      if (entry.extraFields.length >= LIMITS.fieldsMax) throw new WorldError('too_many_fields');
      const listId = draft.kind === 'choice' ? this.templates.createList(input.options ?? []) : null;
      const position = nextPosition(this.db, 'SELECT MAX(position) AS m FROM field WHERE entry_id = ?', id);
      const field: FieldRow = { ...draft, id: randomUUID(), type_id: null, entry_id: id, list_id: listId, position };
      this.templates.insertField(field);
      editEntry(this.db, this.authorId, id, [{ type: 'field_added', field: loggedField(field) }]);
    });
    return { entry: this.get(id), types: this.templates.all() };
  }

  /** Renames an Extra Field or changes its unit. Template Fields are changed in the settings. */
  updateExtraField(id: string, fieldId: string, patch: UpdateFieldInput): EntryDetail {
    const entry = this.getActive(id);
    const field = this.extraFieldOf(entry, fieldId);
    transaction(this.db, () => {
      this.templates.updateField(field.id, patch, this.visibleFields(entry));
      const after = this.templates.field(fieldId);
      if (after.name === field.name && after.unit === field.unit) return;
      editEntry(this.db, this.authorId, id, [{ type: 'field_changed', old: loggedField(field), new: loggedField(after) }]);
    });
    return this.get(id);
  }

  /** Deletes an Extra Field and its stored value. Reference Fields leave their Relations in place. */
  deleteExtraField(id: string, fieldId: string): EntryDetail {
    const entry = this.getActive(id);
    const field = this.extraFieldOf(entry, fieldId);
    transaction(this.db, () => {
      // Read before the options go with the Field.
      const old = this.loggedValue(field, entry.values[fieldId] ?? null);
      this.db.prepare('DELETE FROM field WHERE id = ?').run(field.id);
      this.templates.dropListIfUnused(field.list_id);
      editEntry(this.db, this.authorId, id, [{ type: 'field_deleted', field: loggedField(field), old }]);
    });
    return this.get(id);
  }

  /** "Show on all <type>" for an existing Extra Field. */
  promoteExtraField(id: string, fieldId: string): EntryWithTypes {
    const entry = this.getActive(id);
    const field = this.extraFieldOf(entry, fieldId);
    transaction(this.db, () => {
      this.templates.promoteExtraField(entry.typeId, field);
      recordChange(this.db, this.authorId, 'field', id);
    });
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

  /** A Field value for the Change Log: chosen options with their names, in list order. */
  private loggedValue(field: FieldRow, value: FieldValue | null): LoggedFieldValue | null {
    if (!Array.isArray(value)) return value;
    return this.templates.options(field.list_id!).filter((option) => value.includes(option.id));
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
}

/** The Entries a text mentions that still exist, with their current names. */
export function mentionedEntries(db: WorldDb, ids: readonly string[]): MentionedEntry[] {
  const rows = db
    .prepare('SELECT id, type_id, name, trashed_at FROM entry WHERE id IN (SELECT value FROM json_each(?)) ORDER BY name')
    .all(JSON.stringify(ids)) as unknown as Array<{ id: string; type_id: string; name: string; trashed_at: string | null }>;
  return rows.map((r) => ({ id: r.id, typeId: r.type_id, name: r.name, trashed: r.trashed_at !== null }));
}

/** A Field for the Change Log, with its name at that time. */
function loggedField({ id, key, name, kind, unit }: FieldRow): LoggedField {
  return { id, key, name, kind, unit };
}

/** The text as the World file keeps it. Refuses one that is too long. */
function storedText(doc: TextDoc): string {
  const json = JSON.stringify(doc);
  if (json.length > LIMITS.textMaxChars) throw new WorldError('entry_text_too_long');
  return json;
}

function summary(row: EntryRow, aliases: string[]): EntrySummary {
  return { id: row.id, typeId: row.type_id, name: row.name, aliases, updatedAt: row.updated_at, favorite: row.favorite === 1,
    canonStatus: row.canon_status,
    ...(row.entry_image_id ? { entryImageId: row.entry_image_id } : {}),
  };
}
