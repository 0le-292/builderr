// Talks to the internal server. The secret is added by the desktop app, not here.

import type {
  ApiErrorBody,
  AppState,
  CreateEntryInput,
  CreateWorldInput,
  EntryDetail,
  EntrySummary,
  EntryWithTypes,
  ErrorCode,
  FieldValue,
  LayoutPrefs,
  NewEntryFieldInput,
  NewFieldInput,
  NewTypeInput,
  SearchResult,
  SetTextInput,
  UpdateEntryInput,
  UpdateFieldInput,
  UpdateWorldInput,
  WorldInfo,
  WorldTypes,
} from '../../../shared/api';

export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

const base = window.wb?.serverUrl ?? '';

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(base + path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('internal');
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError((data as ApiErrorBody | null)?.error?.code ?? 'internal');
  return data as T;
}

export const api = {
  appState: () => call<AppState>('GET', '/api/app'),
  setAuthorName: (name: string) => call<AppState>('PUT', '/api/app/author', { name }),
  forgetRecent: (path: string) => call<AppState>('DELETE', '/api/app/recent', { path }),
  createWorld: (input: CreateWorldInput) => call<WorldInfo>('POST', '/api/worlds', input),
  openWorld: (path: string) => call<WorldInfo>('POST', '/api/worlds/open', { path }),
  updateWorld: (id: string, patch: UpdateWorldInput) => call<WorldInfo>('PATCH', `/api/worlds/${id}`, patch),
  closeWorld: (id: string) => call<void>('POST', `/api/worlds/${id}/close`),
  setLayout: (layout: LayoutPrefs) => call<AppState>('PUT', '/api/app/layout', layout),

  types: (world: string) => call<WorldTypes>('GET', `/api/worlds/${world}/types`),
  entries: (world: string) => call<EntrySummary[]>('GET', `/api/worlds/${world}/entries`),
  search: (world: string, query: string) => call<SearchResult>('GET', `/api/worlds/${world}/search?q=${encodeURIComponent(query)}`),
  entry: (world: string, id: string) => call<EntryDetail>('GET', `/api/worlds/${world}/entries/${id}`),
  createEntry: (world: string, input: CreateEntryInput) => call<EntryDetail>('POST', `/api/worlds/${world}/entries`, input),
  updateEntry: (world: string, id: string, patch: UpdateEntryInput) =>
    call<EntryDetail>('PATCH', `/api/worlds/${world}/entries/${id}`, patch),
  setText: (world: string, id: string, text: SetTextInput['text']) =>
    call<EntryDetail>('PUT', `/api/worlds/${world}/entries/${id}/text`, { text } satisfies SetTextInput),
  trashEntry: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/trash`),
  restoreEntry: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/restore`),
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
};

export function codeOf(err: unknown): ErrorCode {
  return err instanceof ApiError ? err.code : 'internal';
}
