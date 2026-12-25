// Talks to the internal server. The secret is added by the desktop app, not here.

import { IMAGE_MAX_BYTES } from '../../../shared/api';
import type { AppearancePreferences } from '../../../shared/accent-colors';
import type {
  EntryMarker, MapDetail, MapMarker, MapRemovalExpectation, MapSummary, MarkerPosition, NewMarkerInput, RemovedMap, SetMapInput, StoredMarker,
} from '../../../shared/maps';
import type {
  AiAccessSettings,
  AiAccessState,
  ApiErrorBody,
  ApiErrorDetails,
  AppState,
  CanonStatus,
  CreateEntryInput,
  CreateWorldInput,
  EntryConnections,
  EntryDetail,
  EntryNeighborhood,
  NetworkView,
  EntrySummary,
  EntryWithTypes,
  FamilyTree,
  FamilyTreeView,
  ErrorCode,
  ExtraReferenceField,
  FieldValue,
  LayoutPrefs,
  ImageFile,
  PlaceOverviewData,
  PlaceTreeEntry,
  NewEntryFieldInput,
  NewFieldInput,
  NewReferenceInput,
  NewRelationInput,
  NewRelationTypeInput,
  NewTypeInput,
  RelationInfo,
  SearchResult,
  SetTextInput,
  StructureData,
  StructureDetails,
  StructureView,
  Timeline,
  TrashedEntry,
  UpdateEntryInput,
  UpdateFieldInput,
  UpdateRelationInput,
  UpdateRelationTypeInput,
  UpdateWorldInput,
  WorldInfo,
  WorldRelationTypes,
  WorldTypes,
} from '../../../shared/api';
import type {
  ActivityCalendar, CalendarMonths, DashboardCounts, DashboardPreferences, NeedsWork, NotCanonYet, RecentlyEdited,
} from '../../../shared/dashboard';
import type { EntryChange, EntryRevision, RestoredText } from '../../../shared/changes';
import type { LinkedText, LinkUndo, NotLinkedText } from '../../../shared/link-suggestions';
import type { Page } from '../../../shared/paging';
import type { FamilyMember, FamilyRename, FamilyRenameResult } from '../../../shared/family-name';
import type { TimeSpan } from '../../../shared/time-span';
import type { DeletedWorld, ManagedAccount, ManagedAccountPatch, ManagedWorlds, ServerBackups, ServerSettings, WorldAccess, Account, AccountRef, AuthorAssignment, ConnectedServer, ServerListing, WorldMembers } from '../../../shared/server-api';
import type { AppUpdateState } from '../../../shared/app-updates';
import { connectionLost, connectionState, isLiveWorldPath, updateConnection } from './connection';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    /** What some errors tell besides their code (e.g. the Relations a change would break). */
    readonly details: ApiErrorDetails = {},
  ) {
    super(code);
  }
}

export const base = window.wb?.serverUrl ?? '';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await request(method, path, body);
  return (response.status === 204 ? undefined : await response.json().catch(() => null)) as T;
}

async function request(method: string, path: string, body?: unknown): Promise<Response> {
  const binary = body instanceof Blob;
  // In a Server World, changes need the server (M6.5). Only the open text keeps its draft meanwhile.
  const live = isLiveWorldPath(path);
  const change = live && method !== 'GET';
  if (change && !connectionState().online) throw new ApiError('no_connection');
  const counted = change && !path.endsWith('/live/ping');
  if (counted) updateConnection({ writing: connectionState().writing + 1 });
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': binary ? 'application/octet-stream' : 'application/json' },
      body: binary ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('internal');
  } finally {
    if (counted) updateConnection({ writing: Math.max(0, connectionState().writing - 1) });
  }
  if (!res.ok) {
    const data: ApiErrorBody | null = await res.json().catch(() => null);
    const { code, ...details } = data?.error ?? { code: 'internal' as const };
    if (live && code === 'server_unreachable') {
      connectionLost();
      throw new ApiError('no_connection');
    }
    throw new ApiError(code ?? 'internal', details);
  }
  return res;
}

/** Where the next page of a list starts. */
const afterQuery = (cursor?: string) => cursor ? `?after=${encodeURIComponent(cursor)}` : '';

export const api = {
  servers: () => call<ServerListing[]>('GET', '/api/servers'),
  refreshServer: (id: string) => call<ServerListing>('GET', `/api/servers/${id}`),
  probeServer: (address: string) => call<{ address: string; registrationOpen: boolean }>('POST', '/api/servers/probe', { address }),
  connectServer: (input: { address: string; email: string; password: string; writerName?: string }) =>
    call<ConnectedServer>('POST', '/api/servers', input),
  signOutServer: (id: string) => call<void>('DELETE', `/api/servers/${id}`),
  renameWriter: (id: string, writerName: string) => call<Account>('PATCH', `/api/servers/${id}`, { writerName }),
  serverAccounts: (id: string, query: string) =>
    call<AccountRef[]>('GET', `/api/servers/${id}/accounts?q=${encodeURIComponent(query)}`),
  uploadAccounts: (id: string) => call<AccountRef[]>('GET', `/api/servers/${id}/accounts?for=upload`),
  openServerWorld: (server: string, id: string) => call<WorldInfo>('GET', `/api/worlds/${server}~${id}`),
  createServerWorld: (server: string, input: Omit<CreateWorldInput, 'parentDir'>) =>
    call<WorldInfo>('POST', `/api/servers/${server}/worlds`, input),
  members: (world: string) => call<WorldMembers>('GET', `/api/worlds/${world}/members`),
  changeMember: (world: string, account: string, add: boolean, access?: WorldAccess) =>
    call<WorldMembers>(add ? 'PUT' : 'DELETE', `/api/worlds/${world}/members/${account}`, add && access ? { access } : undefined),
  changePassword: (id: string, currentPassword: string, newPassword: string) =>
    call<Account>('POST', `/api/servers/${id}/password`, { currentPassword, newPassword }),
  hasMovedWorld: (world: string) => call<boolean>('GET', `/api/local-transfer/moved/${world}`),
  deleteWorld: (world: string, name: string) => call<void>('DELETE', `/api/worlds/${world}`, { name }),
  makeOwner: (world: string, accountId: string) => call<void>('PUT', `/api/worlds/${world}/owner`, { accountId }),
  deletedWorlds: (id: string) => call<DeletedWorld[]>('GET', `/api/servers/${id}/deleted-worlds`),
  restoreWorld: (id: string, world: string) => call<void>('POST', `/api/servers/${id}/deleted-worlds/${world}/restore`),
  settings: (id: string) => {
    const path = `/api/servers/${id}/settings`;
    return {
      worlds: () => call<ManagedWorlds>('GET', path + '/worlds'),
      accounts: () => call<ManagedAccount[]>('GET', path + '/accounts'),
      registration: () => call<ServerSettings>('GET', path),
      setRegistrationOpen: (registrationOpen: boolean) => call<ServerSettings>('PATCH', path, { registrationOpen }),
      update: (account: string, patch: ManagedAccountPatch) => call<ManagedAccount>('PATCH', path + '/accounts/' + account, patch),
      reset: (account: string) => call<{ password: string }>('POST', path + '/accounts/' + account + '/reset-password'),
      startBackup: () => call<ServerBackups>('POST', path + '/backups'),
      backups: () => call<ServerBackups>('GET', path + '/backups'),
    };
  },
  uploadAuthors: (path: string) => call<{ id: string; name: string }[]>('POST', '/api/local-transfer/authors', { path }),
  cancelMove: (path: string) => call<{ published: boolean }>('POST', '/api/local-transfer/cancel', { path }),
  aiAccess: () => call<AiAccessState>('GET', '/api/app/ai-access'),
  setAiAccess: (settings: AiAccessSettings, rotate: boolean) =>
    call<AiAccessState>('PUT', '/api/app/ai-access', { ...settings, rotate }),
  appState: () => call<AppState>('GET', '/api/app'),
  setAppearance: (patch: Partial<AppearancePreferences>) => call<AppearancePreferences>('PATCH', '/api/app/appearance', patch),
  appUpdates: () => call<AppUpdateState>('GET', '/api/app/updates'),
  checkForUpdates: () => call<void>('POST', '/api/app/updates/check'),
  setAutoUpdate: (enabled: boolean) => call<void>('PUT', '/api/app/updates/auto', { enabled }),
  acknowledgeUpdate: () => call<void>('DELETE', '/api/app/updates/success'),
  setAuthorName: (name: string) => call<AppState>('PUT', '/api/app/author', { name }),
  forgetRecent: (path: string) => call<AppState>('DELETE', '/api/app/recent', { path }),
  createWorld: (input: CreateWorldInput) => call<WorldInfo>('POST', '/api/worlds', input),
  openWorld: (path: string) => call<WorldInfo>('POST', '/api/worlds/open', { path }),
  world: (id: string) => call<WorldInfo>('GET', `/api/worlds/${id}`),
  updateWorld: (id: string, patch: UpdateWorldInput) => call<WorldInfo>('PATCH', `/api/worlds/${id}`, patch),
  closeWorld: (id: string) => call<void>('POST', `/api/worlds/${id}/close`),
  setLayout: (layout: LayoutPrefs) => call<AppState>('PUT', '/api/app/layout', layout),

  setDashboard: (dashboard: DashboardPreferences) => call<AppState>('PUT', '/api/app/dashboard', dashboard),
  recentlyEdited: (world: string, after?: string) =>
    call<Page<RecentlyEdited>>('GET', `/api/worlds/${world}/dashboard/recently-edited${afterQuery(after)}`),
  notCanonYet: (world: string, after?: string) =>
    call<Page<NotCanonYet>>('GET', `/api/worlds/${world}/dashboard/not-canon-yet${afterQuery(after)}`),
  activityCalendar: (world: string, months: CalendarMonths) => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const query = new URLSearchParams({ months: String(months), timeZone });
    return call<ActivityCalendar>('GET', `/api/worlds/${world}/dashboard/activity-calendar?${query}`);
  },
  dashboardCounts: (world: string) => call<DashboardCounts>('GET', `/api/worlds/${world}/dashboard/counts`),
  needsWork: (world: string, after?: string) =>
    call<Page<NeedsWork>>('GET', `/api/worlds/${world}/dashboard/needs-work${afterQuery(after)}`),

  familyTree: (world: string, id: string) => call<FamilyTree>('GET', `/api/worlds/${world}/entries/${id}/family-tree`),
  setFamilyTree: (world: string, id: string, view: FamilyTreeView) =>
    call<FamilyTree>('PUT', `/api/worlds/${world}/entries/${id}/family-tree`, view),
  structure: (world: string, id: string) => call<StructureData>('GET', `/api/worlds/${world}/entries/${id}/structure`),
  setStructure: (world: string, id: string, view: StructureView) =>
    call<StructureData>('PUT', `/api/worlds/${world}/entries/${id}/structure`, view),
  structureDetails: (world: string, id: string, hideUncertain: boolean) =>
    call<StructureDetails>('GET', `/api/worlds/${world}/entries/${id}/structure-details?hideUncertain=${Number(hideUncertain)}`),
  setStructureNetwork: (world: string, id: string) => call<void>('POST', `/api/worlds/${world}/entries/${id}/structure-network`),

  types: (world: string) => call<WorldTypes>('GET', `/api/worlds/${world}/types`),
  entries: (world: string) => call<EntrySummary[]>('GET', `/api/worlds/${world}/entries`),
  placeTree: (world: string, includeDiscarded = false) => call<PlaceTreeEntry[]>('GET', `/api/worlds/${world}/place-tree${includeDiscarded ? '?includeDiscarded=1' : ''}`),
  placeOverview: (world: string, id: string) => call<PlaceOverviewData>('GET', `/api/worlds/${world}/entries/${id}/place-overview`),
  search: (world: string, query: string, hideDiscarded: boolean) =>
    call<SearchResult>('GET', `/api/worlds/${world}/search?q=${encodeURIComponent(query)}${hideDiscarded ? '&hideDiscarded=1' : ''}`),
  entry: (world: string, id: string) => call<EntryDetail>('GET', `/api/worlds/${world}/entries/${id}`),
  setCanonStatus: (world: string, id: string, canonStatus: CanonStatus, expected: CanonStatus) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${id}/canon-status`, { canonStatus, expected }),
  uploadImage: async (world: string, file: File) => {
    if (file.size > IMAGE_MAX_BYTES) throw new ApiError('image_too_large');
    return call<ImageFile>('POST', `/api/worlds/${world}/images?name=${encodeURIComponent(file.name)}`, file);
  },
  imageUrl: (world: string, id: string, preview = false) =>
    `${base}/api/worlds/${world}/images/${encodeURIComponent(id)}${preview ? '?preview=1' : ''}`,
  clipboardImage: async (world: string, id: string) => {
    const path = `/api/clipboard/worlds/${encodeURIComponent(world)}/images/${encodeURIComponent(id)}`;
    const response = await request('GET', path);
    const image = await response.blob();
    return new File([image], id, { type: image.type });
  },
  setEntryImage: (world: string, entry: string, imageId: string | null, expected?: string | null) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${entry}/image`, { imageId, expected }),
  createEntry: (world: string, input: CreateEntryInput) => call<EntryDetail>('POST', `/api/worlds/${world}/entries`, input),
  familyMembers: (world: string, id: string) =>
    call<FamilyMember[]>('GET', `/api/worlds/${world}/entries/${id}/family-name`),
  renameFamily: (world: string, id: string, input: FamilyRename, undo = false) =>
    call<FamilyRenameResult>('POST', `/api/worlds/${world}/entries/${id}/family-name`, { ...input, undo }),
  updateEntry: (world: string, id: string, patch: UpdateEntryInput) =>
    call<EntryDetail>('PATCH', `/api/worlds/${world}/entries/${id}`, patch),
  setTimeSpan: (world: string, id: string, span: TimeSpan) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${id}/time-span`, span),
  removeTimeSpan: (world: string, id: string) =>
    call<EntryDetail>('DELETE', `/api/worlds/${world}/entries/${id}/time-span`),
  /** `base`: in a Server World, the last `updatedAt` this program saw, so text written offline never overwrites another Author (M6.5). */
  setText: (world: string, id: string, text: SetTextInput['text'], base?: string) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${id}/text`, { text, base } satisfies SetTextInput),

  // Changes (M11): the Change Log and the Revisions of one Entry, newest first
  changes: (world: string, id: string, after?: string) =>
    call<Page<EntryChange>>('GET', `/api/worlds/${world}/entries/${id}/changes${afterQuery(after)}`),
  revision: (world: string, id: string, revision: number) =>
    call<EntryRevision>('GET', `/api/worlds/${world}/entries/${id}/revisions/${revision}`),
  /** Takes the Edit Lock like any other edit. Undo: restore the answer's `previousRevisionId`. */
  restoreRevision: (world: string, id: string, revision: number) =>
    call<RestoredText>('POST', `/api/worlds/${world}/entries/${id}/revisions/${revision}/restore`),

  // Link Suggestions (M11)
  /** Texts that name this Entry without a Mention. */
  notLinked: (world: string, id: string) => call<NotLinkedText[]>('GET', `/api/worlds/${world}/entries/${id}/not-linked`),
  /** Links the first place in the text of `textEntry` where `word` can mean `target`. Leaves no Edit Lock behind. */
  linkWord: (world: string, textEntry: string, target: string, word: string) =>
    call<LinkedText>('POST', `/api/worlds/${world}/entries/${textEntry}/link`, { targetId: target, text: word }),
  unlinkWord: (world: string, textEntry: string, undo: LinkUndo) =>
    call<EntryDetail>('POST', `/api/worlds/${world}/entries/${textEntry}/unlink`, undo),
  /** "Don't suggest in this entry" (`names` of the Link Suggestion). Undo: the same with `ignored` false. */
  ignoreLinkSuggestions: (world: string, id: string, names: string[], ignored: boolean) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${id}/ignored-link-suggestions`, { names, ignored }),
  resetIgnoredLinkSuggestions: (world: string, id: string) =>
    call<EntryDetail>('DELETE', `/api/worlds/${world}/entries/${id}/ignored-link-suggestions`),

  lockEntry: (world: string, id: string) => call<void>('PUT', `/api/worlds/${world}/entries/${id}/lock`),
  releaseEntry: (world: string, id: string) => call<void>('DELETE', `/api/worlds/${world}/entries/${id}/lock`),
  takeOver: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/take-over`),
  ping: (world: string) => call<void>('POST', `/api/worlds/${world}/live/ping`),
  trashEntry: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/trash`),
  restoreEntry: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/restore`),
  listTrash: (world: string) => call<TrashedEntry[]>('GET', `/api/worlds/${world}/trash`),
  deleteForever: (world: string, id: string) => call<{ deleted: number }>('DELETE', `/api/worlds/${world}/trash/${id}`),
  emptyTrash: (world: string) => call<{ deleted: number }>('DELETE', `/api/worlds/${world}/trash`),
  setFavorite: (world: string, id: string, favorite: boolean) =>
    call<EntryDetail>(favorite ? 'PUT' : 'DELETE', `/api/worlds/${world}/entries/${id}/favorite`),

  // Fields on the entry page
  setFieldValue: (world: string, id: string, field: string, value: FieldValue | null) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${id}/fields/${field}`, { value }),
  addEntryField: (world: string, id: string, input: NewEntryFieldInput) =>
    call<EntryWithTypes>('POST', `/api/worlds/${world}/entries/${id}/fields`, input),
  updateExtraField: (world: string, id: string, field: string, patch: UpdateFieldInput) =>
    call<EntryDetail>('PATCH', `/api/worlds/${world}/entries/${id}/fields/${field}`, patch),
  deleteExtraField: (world: string, id: string, field: string) =>
    call<EntryDetail>('DELETE', `/api/worlds/${world}/entries/${id}/fields/${field}`),
  promoteExtraField: (world: string, id: string, field: string) =>
    call<EntryWithTypes>('POST', `/api/worlds/${world}/entries/${id}/fields/${field}/promote`),

  // Settings: own types, Templates, choice lists
  extraReferenceFields: (world: string, type: string) =>
    call<ExtraReferenceField[]>('GET', `/api/worlds/${world}/types/${type}/extra-reference-fields`),
  createType: (world: string, input: NewTypeInput) => call<WorldTypes>('POST', `/api/worlds/${world}/types`, input),
  renameType: (world: string, type: string, name: string) => call<WorldTypes>('PATCH', `/api/worlds/${world}/types/${type}`, { name }),
  deleteType: (world: string, type: string) => call<WorldTypes>('DELETE', `/api/worlds/${world}/types/${type}`),
  addTemplateField: (world: string, type: string, input: NewFieldInput) =>
    call<WorldTypes>('POST', `/api/worlds/${world}/types/${type}/fields`, input),
  reorderTemplate: (world: string, type: string, ids: string[]) =>
    call<WorldTypes>('PUT', `/api/worlds/${world}/types/${type}/field-order`, { ids }),
  updateTemplateField: (world: string, field: string, patch: UpdateFieldInput) =>
    call<WorldTypes>('PATCH', `/api/worlds/${world}/fields/${field}`, patch),
  deleteTemplateField: (world: string, field: string) => call<WorldTypes>('DELETE', `/api/worlds/${world}/fields/${field}`),
  addOption: (world: string, list: string, name: string) => call<WorldTypes>('POST', `/api/worlds/${world}/lists/${list}/options`, { name }),
  renameOption: (world: string, list: string, option: string, name: string) =>
    call<WorldTypes>('PATCH', `/api/worlds/${world}/lists/${list}/options/${option}`, { name }),
  deleteOption: (world: string, list: string, option: string) =>
    call<WorldTypes>('DELETE', `/api/worlds/${world}/lists/${list}/options/${option}`),
  reorderOptions: (world: string, list: string, ids: string[]) =>
    call<WorldTypes>('PUT', `/api/worlds/${world}/lists/${list}/order`, { ids }),

  // Relation Types and Groups (settings), Relations (M2.1)
  relationTypes: (world: string) => call<WorldRelationTypes>('GET', `/api/worlds/${world}/relation-types`),
  createRelationGroup: (world: string, name: string) => call<WorldRelationTypes>('POST', `/api/worlds/${world}/relation-groups`, { name }),
  renameRelationGroup: (world: string, group: string, name: string) =>
    call<WorldRelationTypes>('PATCH', `/api/worlds/${world}/relation-groups/${group}`, { name }),
  deleteRelationGroup: (world: string, group: string) => call<WorldRelationTypes>('DELETE', `/api/worlds/${world}/relation-groups/${group}`),
  reorderRelationGroups: (world: string, ids: string[]) => call<WorldRelationTypes>('PUT', `/api/worlds/${world}/relation-groups/order`, { ids }),
  reorderRelationTypes: (world: string, group: string, ids: string[]) =>
    call<WorldRelationTypes>('PUT', `/api/worlds/${world}/relation-groups/${group}/order`, { ids }),
  createRelationType: (world: string, input: NewRelationTypeInput) => call<WorldRelationTypes>('POST', `/api/worlds/${world}/relation-types`, input),
  updateRelationType: (world: string, type: string, patch: UpdateRelationTypeInput) =>
    call<WorldRelationTypes>('PATCH', `/api/worlds/${world}/relation-types/${type}`, patch),
  /** `force`: the author confirmed that the type's Relations are deleted with it. */
  deleteRelationType: (world: string, type: string, force: boolean) =>
    call<WorldRelationTypes>('DELETE', `/api/worlds/${world}/relation-types/${type}${force ? '?force=1' : ''}`),
  connectionsOf: (world: string, entry: string) =>
    call<EntryConnections>('GET', `/api/worlds/${world}/entries/${entry}/connections`),
  addReference: (world: string, entry: string, field: string, input: NewReferenceInput) =>
    call<RelationInfo>('POST', `/api/worlds/${world}/entries/${entry}/fields/${field}/references`, input),
  /** `root`: the Entry whose Network is shown, `entry` is unfolded in it. */
  network: (world: string, root: string, entry: string, mentions: boolean) =>
    call<EntryNeighborhood>('GET', `/api/worlds/${world}/entries/${entry}/network?root=${root}${mentions ? '&mentions=1' : ''}`),
  /** The Timeline (M3.2), with what to mark for `highlight` when given. */
  timeline: (world: string, highlight: string | null) =>
    call<Timeline>('GET', `/api/worlds/${world}/timeline${highlight ? `?highlight=${encodeURIComponent(highlight)}` : ''}`),
  networkView: (world: string, entry: string) => call<NetworkView | null>('GET', `/api/worlds/${world}/entries/${entry}/network-view`),
  saveNetworkView: (world: string, entry: string, view: NetworkView) =>
    call<void>('PUT', `/api/worlds/${world}/entries/${entry}/network-view`, view),
  relationsOf: (world: string, entry: string) => call<RelationInfo[]>('GET', `/api/worlds/${world}/entries/${entry}/relations`),
  createRelation: (world: string, input: NewRelationInput) => call<RelationInfo>('POST', `/api/worlds/${world}/relations`, input),
  updateRelation: (world: string, id: string, patch: UpdateRelationInput) => call<RelationInfo>('PATCH', `/api/worlds/${world}/relations/${id}`, patch),
  deleteRelation: (world: string, id: string) => call<RelationInfo>('DELETE', `/api/worlds/${world}/relations/${id}`),
  restoreRelation: (world: string, relation: RelationInfo) => call<RelationInfo>('POST', `/api/worlds/${world}/relations/restore`, { relation }),

  // Maps and Markers (M10.1). Markers take no Edit Lock; Add map, Replace image and Remove map do.
  /** `keep`: a Place whose Map is listed even when the Place is Discarded. */
  maps: (world: string, keep: string | null = null) =>
    call<MapSummary[]>('GET', `/api/worlds/${world}/maps${keep ? `?keep=${keep}` : ''}`),
  map: (world: string, place: string) => call<MapDetail>('GET', `/api/worlds/${world}/maps/${place}`),
  /** Up to 8192 px, for zoom levels from about 100 % screen size (spec M10). */
  mapImageUrl: (world: string, id: string) => `${base}/api/worlds/${world}/images/${encodeURIComponent(id)}?map=1`,
  /** "+ Add map" (expected null) and "Replace image" (expected: the image shown). */
  setMap: (world: string, place: string, imageId: string, expected?: string | null) =>
    call<MapDetail>('PUT', `/api/worlds/${world}/entries/${place}/map`, { imageId, expected } satisfies SetMapInput),
  removeMap: (world: string, place: string, expected: MapRemovalExpectation) => {
    const query = new URLSearchParams({ imageId: expected.imageId, markerCount: String(expected.markerCount) });
    return call<RemovedMap>('DELETE', `/api/worlds/${world}/entries/${place}/map?${query}`);
  },
  restoreMap: (world: string, map: RemovedMap) => call<MapDetail>('POST', `/api/worlds/${world}/entries/${map.placeId}/map/restore`, { map }),
  entryMarkers: (world: string, entry: string) => call<EntryMarker[]>('GET', `/api/worlds/${world}/entries/${entry}/markers`),
  addMarker: (world: string, place: string, input: NewMarkerInput) =>
    call<MapMarker>('POST', `/api/worlds/${world}/maps/${place}/markers`, input),
  /** Also the Undo of a move, with the old position. */
  moveMarker: (world: string, place: string, marker: string, position: MarkerPosition) =>
    call<MapMarker>('PATCH', `/api/worlds/${world}/maps/${place}/markers/${marker}`, position),
  removeMarker: (world: string, place: string, marker: string) =>
    call<StoredMarker>('DELETE', `/api/worlds/${world}/maps/${place}/markers/${marker}`),
  restoreMarker: (world: string, place: string, marker: StoredMarker) =>
    call<MapMarker>('POST', `/api/worlds/${world}/maps/${place}/markers/restore`, { marker }),
};

export function codeOf(err: unknown): ErrorCode {
  return err instanceof ApiError ? err.code : 'internal';
}

/** What an error tells besides its code, e.g. the Entries in a field_name_conflict. */
export function detailsOf(err: unknown): ApiErrorDetails {
  return err instanceof ApiError ? err.details : {};
}


export async function uploadWorld(
  path: string, serverId: string, assignments: AuthorAssignment[], onProgress: (progress: number) => void,
): Promise<WorldInfo> {
  const response = await fetch(base + '/api/local-transfer/upload', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path, serverId, assignments }),
  });
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null) as ApiErrorBody | null;
    throw new ApiError(body?.error.code ?? 'transfer_invalid');
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    let buffer = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) throw new ApiError('transfer_invalid');
      buffer += value;
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';
      for (const event of events) {
        const name = /^event: (.+)$/m.exec(event)?.[1];
        const data = /^data: (.*)$/m.exec(event)?.[1];
        if (name === 'progress') onProgress(Number(data));
        if (name === 'failed') throw new ApiError(data as ErrorCode);
        if (name === 'finished' && data) return JSON.parse(data) as WorldInfo;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
