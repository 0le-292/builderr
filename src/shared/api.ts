// Data exchanged between the interface and the internal server (ADR 0001).
// Shared by both sides so they can never drift apart.

import type { WorldDate } from './calendar';
import type { AppearancePreferences } from './accent-colors';
import type { DashboardPreferences } from './dashboard';
import type { TextDoc } from './text';
import type { TimeSpan } from './time-span';
import type { MovedWorldLocation, RemoteWorldLocation } from './server-api';

export interface AiAccessSettings {
  enabled: boolean;
  port: number;
  otherDevices: boolean;
}

export interface AiAccessState extends AiAccessSettings {
  key: string | null;
  listening: boolean;
}

/** A World as the interface sees it. */
export interface WorldInfo {
  /** Stable id stored inside the world file. Survives moving the folder. */
  id: string;
  name: string;
  /** Text after a World Date, e.g. "GZ" in "50214 GZ". May be empty. */
  eraSuffix: string;
  allowAiAccess: boolean;
  /** "Use Canon Status": off hides every Canon Status, but keeps the stored values. */
  canonStatusEnabled: boolean;
  /** Canon Status of a new Entry while the system is on. Never Discarded. */
  newEntryCanonStatus: NewEntryCanonStatus;
  /** Where the story currently stands, given as a year, month or day. */
  present: WorldDate;
  /** Absolute path of the world folder. */
  path: string;
  /** Identifies this openable Local World folder in the desktop clipboard. */
  clipboardSourceId?: string;
  remote?: RemoteWorldLocation;
  moved?: MovedWorldLocation;
}

export type WorldTime = Pick<WorldInfo, 'eraSuffix' | 'present'>;

export interface RecentWorld {
  path: string;
  /** Name when the world was last opened. */
  name: string;
  /** False when the folder is gone or no longer holds a world. */
  available: boolean;
  moved?: MovedWorldLocation;
}

export interface AppState extends AppearancePreferences {
  /** Null until the author has entered a name on first start. */
  authorName: string | null;
  recentWorlds: RecentWorld[];
  /** Path of the world that was open when the app was last closed. */
  lastWorldPath: string | null;
  /** Suggested place for new worlds. */
  defaultWorldsDir: string;
  layout: LayoutPrefs;
  dashboard: DashboardPreferences;
}

/** Which panels and Place Tree branches are open. Remembered per installation. */
export interface LayoutPrefs {
  sidebarOpen: boolean;
  panelOpen: boolean;
  /** The Places group ('place') and the IDs of expanded Places. */
  expandedPlaceTree: string[];
  /** Null follows Appearance. An explicit selection can include Discarded in the sidebar. */
  sidebarCanonStatuses: CanonStatus[] | null;
}

export interface CreateWorldInput {
  /** Folder in which the new world folder is created. */
  parentDir: string;
  name: string;
  eraSuffix: string;
  present: string;
}

export interface UpdateWorldInput {
  name?: string;
  eraSuffix?: string;
  allowAiAccess?: boolean;
  present?: string;
  canonStatusEnabled?: boolean;
  newEntryCanonStatus?: NewEntryCanonStatus;
}

// --- Canon Status (M12) -----------------------------------------------------------

/** How far the Authors have decided on an Entry. Not to be confused with Certainty (spec M12). */
export const CANON_STATUSES = ['idea', 'draft', 'canon', 'discarded'] as const;
export type CanonStatus = (typeof CANON_STATUSES)[number];
/** "New entries start as": a new Entry is never Discarded. */
export const NEW_ENTRY_CANON_STATUSES = ['idea', 'draft', 'canon'] as const;
export type NewEntryCanonStatus = (typeof NEW_ENTRY_CANON_STATUSES)[number];

// --- Entries (M1.2) ------------------------------------------------------------

/**
 * The Base Types, fixed in code because views like the Family Tree rely on them
 * (ADR 0005). The id doubles as icon name and design variable (--type-<id>).
 * Order = order in the sidebar.
 */
export const BASE_TYPES = [
  'character',
  'life-form',
  'place',
  'organization',
  'state',
  'event',
  'vehicle',
  'item',
  'technology',
  'culture',
  'concept',
  'note',
] as const;
export type BaseType = (typeof BASE_TYPES)[number];

/**
 * An Entry Type. Built-in types have no name of their own; the interface shows
 * the Base Type's name from the language file. Own types (M1.3) carry a name.
 */
export interface EntryTypeInfo {
  id: string;
  baseType: BaseType;
  name: string | null;
}

// --- Templates, Fields and choice lists (M1.3, ADR 0005) -------------------------

/**
 * What a Field holds. A 'reference' Field holds no value of its own: its content are the
 * Relations of one Relation Type in one direction (ADR 0006).
 */
export const FIELD_KINDS = ['text', 'number', 'boolean', 'choice', 'reference'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/**
 * A Field definition: either part of a Template (typeId set) or an Extra Field of
 * one Entry (entryId set). Fields that came with the World have a key and no name
 * of their own; their name comes from the language file until an author renames them.
 */
export interface FieldDef {
  id: string;
  typeId: string | null;
  entryId: string | null;
  key: string | null;
  name: string | null;
  kind: FieldKind;
  /** The choice list a 'choice' Field picks from. */
  listId: string | null;
  /** 'choice' only: several options at once (e.g. Organization Categories). */
  multiple: boolean;
  /** 'number' only: shown after the value, e.g. "g" or "m". May be empty. */
  unit: string;
  /** 'reference' only: the Relation Type whose Relations fill this Field. */
  relationTypeId: string | null;
  /** 'reference' only: which end of those Relations the Entry is ('source': Kira → is a → Human). */
  direction: RelationEnd | null;
}

/** An Extra Reference Field that a new Template Field may merge with. */
export interface ExtraReferenceField {
  name: string | null;
  relationTypeId: string;
  direction: RelationEnd;
}

/** Choice lists that belong to the World as a whole and have their own place in the settings. */
export type BuiltinList = 'place-kind' | 'organization-category';

export interface ChoiceOption {
  id: string;
  key: string | null;
  name: string | null;
}

/** The options of a 'choice' Field. Place Kinds and Organization Categories are shared lists. */
export interface ChoiceListInfo {
  id: string;
  builtin: BuiltinList | null;
  options: ChoiceOption[];
}

/** Everything about types the interface needs: Entry Types, their Templates and all choice lists. */
export interface WorldTypes {
  /** In sidebar order: each Base Type, followed by the own types built on it. */
  types: EntryTypeInfo[];
  /** All Template Fields of all types, in Template order. */
  fields: FieldDef[];
  lists: ChoiceListInfo[];
}

/** text: string, number: number, boolean: true/false, choice: option ids. Empty Fields have no value. */
export type FieldValue = string | number | boolean | string[];

export interface NewFieldInput {
  name: string;
  kind: FieldKind;
  multiple?: boolean;
  unit?: string;
  /** 'choice' only: names of the first options. */
  options?: string[];
  /** 'reference' only: the Relation Type and the Entry's end of that Relation. */
  relationTypeId?: string;
  direction?: RelationEnd;
}

export interface NewEntryFieldInput extends NewFieldInput {
  /** "Show on all <type>": the Field goes into the Template instead of being an Extra Field. */
  onAllOfType: boolean;
}

export interface UpdateFieldInput {
  name?: string;
  unit?: string;
}

export interface NewTypeInput {
  name: string;
  baseType: BaseType;
}

/** Answer when a change on the entry page may also have changed a Template. */
export interface EntryWithTypes {
  entry: EntryDetail;
  types: WorldTypes;
}

/** An Entry as the sidebar needs it. */
export interface EntrySummary {
  id: string;
  typeId: string;
  name: string;
  /** Other names the Entry is found and linked by. */
  aliases: string[];
  updatedAt: string;
  /** Marked with the star by the Author of this installation. */
  favorite: boolean;
  /** Stored also while the World does not use Canon Status; the interface then hides it. */
  canonStatus: CanonStatus;
  entryImageId?: string | null;
}

/** An Entry with everything the entry page shows. */
export interface EntryDetail extends EntrySummary {
  entryImageId: string | null;
  createdAt: string;
  createdBy: string;
  updatedBy: string;
  /** Set when the Entry is in the Trash. */
  trashedAt: string | null;
  /** Fields of this Entry only, after the Template Fields. */
  extraFields: FieldDef[];
  /** Values by Field id. Empty Fields are missing. */
  values: Record<string, FieldValue>;
  /** The text in the editor's JSON (ADR 0004). Null until something was written. */
  text: TextDoc | null;
  /**
   * Every Entry the text mentions, with its current name. Includes Entries in the
   * Trash, so their Mentions can still show a name. Ids of Entries that no longer
   * exist at all are missing.
   */
  mentioned: MentionedEntry[];
  /** Lifespan, Existence or Event date. Null for an Undated Entry. */
  timeSpan: TimeSpan | null;
  /** Names ignored with "Don't suggest in this entry", for every Author (M11). Pass them to findLinkSuggestions. */
  ignoredLinkSuggestions: string[];
}

export const IMAGE_MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;
export type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];
export const IMAGE_MAX_BYTES = 100_000_000;

export interface ImageFile {
  id: string;
  originalName: string;
  mediaType: ImageMediaType;
  size: number;
  width: number;
  height: number;
  createdBy: string;
  createdAt: string;
}

/** An Entry in the Trash, as the Trash page lists it. */
export interface TrashedEntry {
  id: string;
  typeId: string;
  name: string;
  trashedAt: string;
  trashedBy: string;
  canonStatus: CanonStatus;
}

/** An Entry a text points to, as a Mention shows it. */
export interface MentionedEntry {
  id: string;
  typeId: string;
  name: string;
  trashed: boolean;
}

export interface SetTextInput {
  text: TextDoc;
  /** Server Mode (M6.5): the Entry's `updatedAt` the app last saw. Ignored in Local Worlds. */
  base?: string;
}

// --- Search (M1.5) ----------------------------------------------------------------

/** One Entry found by the search. */
export interface SearchHit {
  entry: EntrySummary;
  /** Set when the Entry was found through this Alias and not through its name. */
  alias: string | null;
  /** Set when the Entry was found through a Field value: that Field's line, "Climate: Cold desert". */
  field: string | null;
  /** A piece of the text around the first match. Null when the text did not match or the name already does. */
  excerpt: string | null;
}

export interface SearchResult {
  query: string;
  /** Best first: name, then Alias, then Field value, then text. The interface groups them by type. */
  hits: SearchHit[];
  /** True when there were more hits than SEARCH_LIMIT. */
  more: boolean;
  /** False when every search word was shorter than SEARCH_MIN_TEXT_CHARS: then only names and Aliases were searched. */
  textSearched: boolean;
}

/** Words shorter than this are looked for in names and Aliases only (the text index works on 3-letter pieces). */
export const SEARCH_MIN_TEXT_CHARS = 3;
export const SEARCH_LIMIT = 200;

export interface CreateEntryInput {
  typeId: string;
  name: string;
}

export interface UpdateEntryInput {
  name?: string;
  /** The complete new list. Order is kept. */
  aliases?: string[];
}

// --- Relations (M2.1, ADR 0005, ADR 0006) ---------------------------------------------

export const RELATION_ENDS = ['source', 'target'] as const;
/** One end of a Relation. In "Mara parent of Kira" Mara is the source, Kira the target. */
export type RelationEnd = (typeof RELATION_ENDS)[number];

export const CERTAINTIES = ['confirmed', 'rumor', 'disputed'] as const;
export type Certainty = (typeof CERTAINTIES)[number];

/** Kind of a "parent of" Relation. Only Relation Types with hasParentage carry one. */
export const PARENTAGES = ['biological', 'adopted', 'step', 'foster'] as const;
export type Parentage = (typeof PARENTAGES)[number];

/**
 * A Relation Group. Groups that came with the World have a key and no name of their
 * own; their name comes from the language file until an author renames them.
 */
export interface RelationGroupInfo {
  id: string;
  key: string | null;
  name: string | null;
}

/**
 * A Relation Type. Directed types have two labels, one per side ("parent of" / "child of");
 * two-way types have one ("allied with"). Built-in types carry a key; a label that is null
 * comes from the language file.
 */
export interface RelationTypeInfo {
  id: string;
  key: string | null;
  groupId: string;
  directed: boolean;
  /** Label seen from the source: "parent of". */
  forwardName: string | null;
  /** Label seen from the target: "child of". Directed types only. */
  backwardName: string | null;
  /** Base Types allowed as source. Own Entry Types count as their Base Type. */
  sourceTypes: BaseType[];
  /** Base Types allowed as target. Same as sourceTypes for two-way types. */
  targetTypes: BaseType[];
  /** No chain of Relations of this type may lead back to where it started. Directed types only. */
  noCycles: boolean;
  /** A source has at most one target of this type (a Place lies directly in one Place). Directed types only. */
  singleTarget: boolean;
  /** Relations of this type carry a Parentage. Only the built-in "parent of". */
  hasParentage: boolean;
  /** How many Relations of this type exist, also those to Entries in the Trash. */
  relationCount: number;
  /** How many Reference Fields are built on this type. While there are any, it cannot be deleted. */
  fieldCount: number;
}

/** All Relation Groups in their order, and all Relation Types ordered by group, then position. */
export interface WorldRelationTypes {
  groups: RelationGroupInfo[];
  types: RelationTypeInfo[];
}

export interface NewRelationGroupInput {
  name: string;
}

export interface NewRelationTypeInput {
  groupId: string;
  directed: boolean;
  forwardName: string;
  /** Required when directed. */
  backwardName?: string;
  sourceTypes: BaseType[];
  /** Ignored for two-way types: both sides allow the same types. */
  targetTypes: BaseType[];
  noCycles?: boolean;
  singleTarget?: boolean;
}

/** Labels and group can always change. Allowed types and the two rules only without breaking existing Relations. */
export interface UpdateRelationTypeInput {
  groupId?: string;
  directed?: boolean;
  forwardName?: string;
  backwardName?: string;
  sourceTypes?: BaseType[];
  targetTypes?: BaseType[];
  noCycles?: boolean;
  singleTarget?: boolean;
}

/** A Relation as stored. Two-way Relations are stored with the smaller id as source. */
export interface RelationInfo {
  id: string;
  typeId: string;
  sourceId: string;
  targetId: string;
  certainty: Certainty;
  /** Short text, e.g. "Commander". Empty when not set. */
  role: string;
  /** Set for Relation Types with hasParentage, otherwise null. */
  parentage: Parentage | null;
  timeSpan: TimeSpan | null;
  createdAt: string;
  createdBy: string;
  /** Keeps the original Author when undoing deletion, even after a name change. */
  createdById: string;
  updatedAt: string;
  updatedBy: string;
}

export interface ConnectionEntry {
  id: string;
  name: string;
  /** Set in Connections and "Mentioned in" on the entry page, so Discarded Entries can show grey (M12). */
  canonStatus?: CanonStatus;
}

/** The Place Tree is sent as a flat list of parent links, alphabetically by name. */
export interface PlaceTreeEntry extends ConnectionEntry {
  kind?: ChoiceOption;
  parentId: string | null;
}

export interface PlaceOverviewRelation {
  id: string;
  entry: ConnectionEntry;
  baseType: BaseType;
  /** The Place at the other end of the Relation, e.g. the source of inherited control. */
  place: ConnectionEntry;
  certainty: Certainty;
  timeSpan: TimeSpan | null;
  ended: boolean;
}

export interface PlaceOverviewData {
  inside: Array<{
    kind: ChoiceOption | null;
    places: Array<{ entry: ConnectionEntry; parent: ConnectionEntry }>;
  }>;
  lifeForms: PlaceOverviewRelation[];
  controlledBy: PlaceOverviewRelation[];
}

export interface RelationConnection {
  kind: 'relation';
  entry: ConnectionEntry;
  relation: RelationInfo;
}

export type Connection =
  | RelationConnection
  | { kind: 'sibling'; entry: ConnectionEntry; half: boolean };

export interface EntryConnections {
  /** Stored Relations shown in Reference Fields, grouped by field id. */
  references: Record<string, ReferenceConnections>;
  groups: Array<{
    id: string;
    label: string;
    sections: Array<{ label: string; connections: Connection[] }>;
  }>;
  mentionedIn: ConnectionEntry[];
  updatedAt: string;
  updatedBy: string;
}

export interface ReferenceConnections {
  /** Targets at the Present, or the latest past Relation when none applies. */
  current: RelationConnection[];
  /** All other targets shown below the main value. */
  others: RelationConnection[];
}

// --- Network (M2.4) ----------------------------------------------------------------------

/** An Entry as the Network shows it. typeId says its Entry Type, so the interface can show the icon. */
export interface NetworkEntry {
  id: string;
  typeId: string;
  name: string;
}

/** A stored Relation as a line of the Network. Label and group come from the Relation Type. */
export interface NetworkRelationLine {
  kind: 'relation';
  id: string;
  typeId: string;
  sourceId: string;
  targetId: string;
  certainty: Certainty;
  role: string;
  parentage: Parentage | null;
  appliesAtPresent: boolean;
}

/** The text of `sourceId` mentions `targetId`. */
export interface NetworkMentionLine {
  kind: 'mention';
  sourceId: string;
  targetId: string;
}

export type NetworkLine = NetworkRelationLine | NetworkMentionLine;

/**
 * An Entry with its direct neighbors (over Relations, with Mentions on request) and every
 * Relation (and Mention) between any two of them. Entries in the Trash are left out.
 */
export interface EntryNeighborhood {
  entryId: string;
  /** The Entry itself and its neighbors, by name. */
  entries: NetworkEntry[];
  lines: NetworkLine[];
}

// --- Family Tree (M4.2) ------------------------------------------------------------------

export const FAMILY_TREE_MAX_DEPTH = 20;

export interface FamilyTreeView {
  ancestors: number;
  descendants: number;
  hideUncertain: boolean;
}

export const FAMILY_TREE_DEFAULT_VIEW: Readonly<FamilyTreeView> = { ancestors: 2, descendants: 2, hideUncertain: false };

export interface FamilyTreeEntry extends NetworkEntry {
  generation: number;
  lifespan: TimeSpan | null;
}

interface FamilyTreeRelation {
  id: string;
  sourceId: string;
  targetId: string;
  certainty: Certainty;
}

export interface FamilyTreePair extends FamilyTreeRelation {
  kind: 'married-to' | 'partner-of';
  timeSpan: TimeSpan | null;
  ended: boolean;
}

export interface FamilyTreeParent extends FamilyTreeRelation {
  kind: 'parent-of';
  parentage: Parentage | null;
  otherParentUnknown: boolean;
}

export interface FamilyTreeSibling extends FamilyTreeRelation {
  kind: 'sibling-of';
}

export interface FamilyTree {
  hasFamilyRelations: boolean;
  entryId: string;
  view: FamilyTreeView;
  entries: FamilyTreeEntry[];
  pairs: FamilyTreePair[];
  lines: Array<FamilyTreeParent | FamilyTreeSibling>;
}

// --- Structure (M4.4) -------------------------------------------------------------------

export const STRUCTURE_MAX_DEPTH = 20;
export const STRUCTURE_DEFAULT_VIEW: Readonly<StructureView> = { above: 1, below: 2, hideUncertain: false };

export function isStructureType(baseType: BaseType | undefined): baseType is 'state' | 'organization' {
  return baseType === 'state' || baseType === 'organization';
}

export interface StructureView {
  above: number;
  below: number;
  hideUncertain: boolean;
}

export interface StructureEntry extends NetworkEntry {
  level: number;
  existence: TimeSpan | null;
  categories: ChoiceOption[];
  leader: (ConnectionEntry & { additional: number }) | null;
  ended: boolean;
}

export interface StructureLine {
  id: string;
  sourceId: string;
  targetId: string;
  kind: 'part-of' | 'vassal-of';
  certainty: Certainty;
  ended: boolean;
}

export interface StructureData {
  entryId: string;
  view: StructureView;
  entries: StructureEntry[];
  lines: StructureLine[];
}

export interface StructureDetailRelation {
  id: string;
  entry: NetworkEntry;
  certainty: Certainty;
  timeSpan: TimeSpan | null;
  ended: boolean;
}

export interface StructureDetails {
  members: Array<{
    label: string;
    relations: StructureDetailRelation[];
  }>;
  territory: StructureDetailRelation[];
  products: StructureDetailRelation[];
}

// --- Timeline (M3.2, M3.4) -----------------------------------------------------------------

/** The groups of the Timeline, in their order. */
export const TIMELINE_GROUPS = ['events', 'lifespans', 'organizations-states', 'relations'] as const;
export type TimelineGroupId = (typeof TIMELINE_GROUPS)[number];

/** An Entry as the Timeline shows it. typeId says its Entry Type, for the icon. */
export interface TimelineEntry {
  id: string;
  typeId: string;
  name: string;
}

/**
 * A Relation with a Time Span as the Timeline shows it: "Ilya Corrin, member of Kethran Navy".
 * The type comes along so the interface can name it without asking again.
 */
export interface TimelineRelation {
  id: string;
  type: Pick<RelationTypeInfo, 'id' | 'key' | 'forwardName' | 'backwardName'>;
  source: TimelineEntry;
  target: TimelineEntry;
  certainty: Certainty;
}

export type TimelineRow =
  | { kind: 'entry'; entry: TimelineEntry; timeSpan: TimeSpan }
  | { kind: 'relation'; relation: TimelineRelation; timeSpan: TimeSpan };

/**
 * Rows sorted by start, earliest first. An unknown start sorts by the known end,
 * without any date the row goes last. "relations" holds Relation rows only, the others Entry rows.
 */
export interface TimelineGroup {
  id: TimelineGroupId;
  rows: TimelineRow[];
}

/** What the Timeline marks in the accent color for one Entry. */
export interface TimelineHighlight {
  entryId: string;
  /** Its name, also when it has nothing on the Timeline (e.g. a Location without dated Relations). */
  name: string;
  /** Events the Entry "took part in". */
  eventIds: string[];
  /** The Entry's Relations with a Time Span, on either side. */
  relationIds: string[];
}

/** Everything the Timeline shows, in one answer. Entries in the Trash and their Relations are left out. */
export interface Timeline {
  present: WorldDate;
  groups: TimelineGroup[];
  /** Characters, Events, Organizations and States without a Time Span, by name. */
  undated: TimelineEntry[];
  /** Set when asked for an Entry that is not in the Trash. */
  highlight: TimelineHighlight | null;
}

/** The switches of the Network. */
export interface NetworkFilter {
  /** "Hide uncertain": leave out rumor and disputed Relations. */
  hideUncertain: boolean;
  /** Show Mentions as thin lines. */
  mentions: boolean;
  /** Only these Relation Groups. Null: all. */
  groupIds: string[] | null;
}

export const STRUCTURE_RELATION_GROUPS = ['diplomacy', 'economy'] as const;

/** Where an Entry stands in the Network. `fixed`: the author dragged it there, it stays. */
export interface NetworkPosition {
  x: number;
  y: number;
  fixed: boolean;
}

/**
 * What the Network around one Entry looked like when it was last left: unfolded Entries,
 * switches and arrangement (Issue #53). Kept per installation, so it survives a restart.
 */
export interface NetworkView {
  unfolded: string[];
  filter: NetworkFilter;
  /** By Entry id. */
  positions: Record<string, NetworkPosition>;
}

/** A Relation with the names of both Entries, for messages: "Kethra IV is already located in Andara". */
export interface RelationRef {
  id: string;
  typeId: string;
  sourceId: string;
  sourceName: string;
  targetId: string;
  targetName: string;
}

export interface NewRelationInput {
  typeId: string;
  sourceId: string;
  targetId: string;
  /** Default confirmed. */
  certainty?: Certainty;
  role?: string;
  /** Relation Types with hasParentage only. Default biological. */
  parentage?: Parentage;
  timeSpan?: TimeSpan | null;
  /** For single-target types: replace the overlapping Relations of the source. */
  replace?: boolean;
}

export interface NewReferenceInput {
  otherEntryId: string;
  timeSpan?: TimeSpan | null;
  replace?: boolean;
}

/** Type and Entries of a Relation never change; to change them, delete it and create a new one. */
export interface UpdateRelationInput {
  certainty?: Certainty;
  role?: string;
  parentage?: Parentage;
  /** Null removes the Time Span. Omit to keep the stored Time Span. */
  timeSpan?: TimeSpan | null;
  replace?: boolean;
}

/**
 * Every error the server can report. The interface turns the code into text
 * from the language file; the server never sends interface text.
 */
const ERROR_CODES = [
  'invalid_input',
  'name_required',
  'name_too_long',
  'era_suffix_too_long',
  'era_suffix_looks_like_time',
  'present_date_invalid',
  'parent_dir_missing',
  'world_folder_exists',
  'not_a_world',
  'world_newer_than_app',
  'world_not_open',
  'entry_not_found',
  'image_not_found',
  'image_invalid',
  'image_too_large',
  'family_changed',
  'entry_image_changed',
  'entry_not_in_trash',
  'entry_type_unknown',
  'alias_required',
  'alias_too_long',
  'alias_duplicate',
  'alias_same_as_name',
  'too_many_aliases',
  'type_name_duplicate',
  'type_in_use',
  'type_not_own',
  'field_not_found',
  'field_name_duplicate',
  'field_name_conflict',
  'field_reference_duplicate',
  'field_value_invalid',
  'text_too_long',
  'number_invalid',
  'unit_too_long',
  'option_required',
  'option_duplicate',
  'option_not_found',
  'too_many_fields',
  'too_many_options',
  'entry_text_too_long',
  'revision_not_found',
  // Link Suggestions (M11): the word or the Mention is not in its place anymore.
  'link_suggestion_gone',
  'date_invalid',
  'date_out_of_range',
  'time_span_end_before_start',
  'time_not_allowed',
  'relation_not_found',
  'relation_type_not_found',
  'relation_group_not_found',
  'relation_self',
  'relation_type_not_allowed',
  'relation_duplicate',
  'relation_overlap',
  'relation_cycle',
  'relation_single_target',
  'relation_label_duplicate',
  'relation_group_name_duplicate',
  'relation_group_not_empty',
  'relation_types_required',
  'relation_rule_violated',
  'relation_type_in_use',
  'relation_type_has_field',
  'relation_direction_locked',
  'role_too_long',
  // Maps and Markers (M10).
  'map_not_found',
  'map_exists',
  'map_changed',
  'map_not_place',
  'marker_not_found',
  'marker_exists',
  // Standalone server (M6.2): Accounts and rights.
  'email_invalid',
  'email_taken',
  'password_too_short',
  'password_too_long',
  'login_failed',
  // Rights and Accounts (M13).
  'account_deactivated',
  'registration_closed',
  'password_change_required',
  'password_wrong',
  'password_unchanged',
  'last_server_admin',
  'account_owns_worlds',
  'world_name_mismatch',
  'backup_running',
  'account_not_found',
  'world_not_found',
  'forbidden',
  'unauthorized',
  'server_unreachable',
  'server_needs_update',
  'app_needs_update',
  'test_server_mismatch',
  'server_address_invalid',
  'server_already_connected',
  'world_moved',
  'transfer_conflict',
  'transfer_invalid',
  'entry_locked',
  'entry_changed_offline',
  'entry_trashed',
  // Canon Status (M12).
  'canon_status_changed',
  'canon_status_disabled',
  'no_connection',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: ApiErrorDetails & { code: ErrorCode };
}

/** What some errors tell besides their code, so the interface can ask or explain. */
export interface ApiErrorDetails {
  /** The overlapping Relation, or the first to replace for relation_single_target. */
  existing?: RelationRef;
  /** The Relations that would be replaced or that break the changed Relation Type. */
  conflicts?: RelationRef[];
  /** relation_rule_violated: the Reference Fields that would lose their allowed Entry Type. */
  fieldConflicts?: ReferenceFieldConflict[];
  /** relation_type_in_use: how many Relations deleting the type would delete. */
  count?: number;
  /** field_name_conflict: names of the Entries whose same-named Extra Field cannot join. */
  entries?: string[];
  /** account_owns_worlds: the Worlds that need another Owner first. */
  worlds?: Array<{ id: string; name: string }>;
  /** entry_locked, entry_changed_offline: who is writing or changed the Entry. */
  writerName?: string;
  /** entry_locked, entry_changed_offline, entry_trashed: the text was kept as a Revision instead ("Not applied"). */
  savedAsRevision?: boolean;
  /** Comes with savedAsRevision: that Revision, for "View in Changes" (M11). */
  revisionId?: number;
}

export interface ReferenceFieldConflict {
  id: string;
  key: string | null;
  name: string | null;
  entryType: EntryTypeInfo;
}

/** Limits shared by validation on both sides. */
export const LIMITS = {
  nameMaxLength: 120,
  authorNameMaxLength: 60,
  emailMaxLength: 254,
  passwordMinLength: 8,
  passwordMaxLength: 200,
  eraSuffixMaxLength: 12,
  aliasesMax: 50,
  /** Type, Field and option names: short enough for the label column. */
  labelMaxLength: 60,
  unitMaxLength: 12,
  textValueMaxLength: 2000,
  /** Field values beyond this lose precision in JavaScript, so they are refused instead of changed silently. */
  numberAbsMax: 1e15,
  fieldsMax: 100,
  /** Size of an Entry's text as stored (editor JSON). Roughly 300,000 words. */
  textMaxChars: 2_000_000,
  optionsMax: 200,
  /** Role of a Relation, e.g. "Commander". */
  roleMaxLength: 60,
  /** The word a Mention shows instead of the name (M11). */
  mentionTextMaxLength: 200,
  /** Names one "Don't suggest in this entry" can ignore: a word rarely has more than one reading. */
  ignoredNamesMax: 20,
  /**
   * Largest year (positive or negative) a World can use. A World Date is seconds
   * since year 0 (ADR 0003); JavaScript counts whole numbers exactly only up to
   * about 9 * 10^15, which is roughly 285 million years. 250 million leaves room.
   */
  yearAbsMax: 250_000_000,
} as const;
