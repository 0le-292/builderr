// Changes of one Entry (M11, spec docs/specs/m11-2-linkvorschlaege-changes.md): what the Change Log
// and the Revisions know about it. Every name is the one at the time of the change, so a row stays
// readable after the Field, option, Relation Type or other Entry was deleted. Things that came with
// the World carry their key, so the interface can take the name from its language file.

import type { CanonStatus, ChoiceOption, EntryDetail, FieldDef, MentionedEntry, RelationInfo } from './api';
import type { ChangeKind } from './change-log';
import type { TextDoc } from './text';
import type { EntryTimeRules, TimeSpan } from './time-span';

/**
 * Saves of the same Author within this time after the last one belong to the same
 * writing session and update its Revision instead of adding a new one. Autosave
 * saves about once a second while typing; one Revision per save would be thousands.
 */
export const REVISION_SESSION_MS = 10 * 60 * 1000;

export type LoggedField = Pick<FieldDef, 'id' | 'key' | 'name' | 'kind' | 'unit'>;
/** Like FieldValue, but the chosen options come with their names. */
export type LoggedFieldValue = string | number | boolean | ChoiceOption[];

/** A Relation Type as this Entry sees it. The label is `connectionLabel(key, name, side)`. */
export interface LoggedRelationType {
  id: string;
  key: string | null;
  name: string | null;
  side: 'forward' | 'backward';
}
export type LoggedRelation = Pick<RelationInfo, 'certainty' | 'role' | 'parentage' | 'timeSpan'>;

/**
 * What the World file keeps as JSON in `change_log.details`. Never change the meaning of a stored part.
 * `indirect`: a Field changed along with something else, not on the Entry's page: its option was deleted in the
 * settings, or the Entry came back from the Trash. That can happen while another Author writes in the Entry.
 */
export type StoredChangeDetails =
  | { type: 'name'; old: string; new: string }
  | { type: 'aliases'; old: string[]; new: string[] }
  /** Lifespan, Existence or Event date. Null: Undated. */
  | { type: 'time'; time: EntryTimeRules['title']; old: TimeSpan | null; new: TimeSpan | null }
  /** Null: empty. */
  | { type: 'field_value'; field: LoggedField; old: LoggedFieldValue | null; new: LoggedFieldValue | null; indirect?: true }
  | { type: 'field_added'; field: LoggedField }
  /** An Extra Field got another name or unit. */
  | { type: 'field_changed'; old: LoggedField; new: LoggedField; indirect?: true }
  /** `old` is its last value. */
  | { type: 'field_deleted'; field: LoggedField; old: LoggedFieldValue | null }
  /** `old` null: added. `new` null: deleted. `entry` is the other end. */
  | {
      type: 'relation'; relationId: string; relationType: LoggedRelationType; entry: { id: string; name: string };
      old: LoggedRelation | null; new: LoggedRelation | null;
    };

export type ChangeDetails = StoredChangeDetails | { type: 'canon_status'; old: CanonStatus; new: CanonStatus };

/** A saved state of the text, without the text itself. */
export interface RevisionSummary {
  id: number;
  startedAt: string;
  savedAt: string;
  /** False: "Not applied". The server only rescued it, it never was the Entry's text. */
  applied: boolean;
  /**
   * The last applied one, so the Entry's text right now. Only a last name that a Delete Forever
   * before M11 put into the text can be missing here, until the next Restore.
   */
  current: boolean;
  /** Set when Restore made this Revision. */
  restoredFrom: { id: number; savedAt: string } | null;
}

/** One row in Changes. Neighboring rows of one Author within a Writing Session form a block (interface). */
export interface EntryChange {
  /** Unique within the Entry. */
  id: string;
  kind: Exclude<ChangeKind, 'settings'>;
  changedAt: string;
  authorId: string;
  authorName: string;
  /** Null for kinds without values and for changes from before M11. */
  details: ChangeDetails | null;
  /** Set for 'text'. */
  revision: RevisionSummary | null;
}

/** A Revision with its text, to read and compare. */
export interface EntryRevision extends RevisionSummary {
  authorId: string;
  authorName: string;
  text: TextDoc;
  /** Every Entry this text mentions, as in EntryDetail. */
  mentioned: MentionedEntry[];
  /** The Entry's text before this one, to compare with. Null for the first. */
  previousId: number | null;
}

export interface RestoredText {
  entry: EntryDetail;
  /** Undo restores this Revision: the text right before. */
  previousRevisionId: number;
}
