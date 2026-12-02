// Talks to the internal server. The secret is added by the desktop app, not here.

import type {
  ApiErrorBody,
  AppState,
  CreateEntryInput,
  CreateWorldInput,
  EntryDetail,
  EntrySummary,
  EntryTypeInfo,
  ErrorCode,
  LayoutPrefs,
  UpdateEntryInput,
  UpdateWorldInput,
  WorldInfo,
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

  types: (world: string) => call<EntryTypeInfo[]>('GET', `/api/worlds/${world}/types`),
  entries: (world: string) => call<EntrySummary[]>('GET', `/api/worlds/${world}/entries`),
  entry: (world: string, id: string) => call<EntryDetail>('GET', `/api/worlds/${world}/entries/${id}`),
  createEntry: (world: string, input: CreateEntryInput) => call<EntryDetail>('POST', `/api/worlds/${world}/entries`, input),
  updateEntry: (world: string, id: string, patch: UpdateEntryInput) =>
    call<EntryDetail>('PATCH', `/api/worlds/${world}/entries/${id}`, patch),
  trashEntry: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/trash`),
  restoreEntry: (world: string, id: string) => call<EntryDetail>('POST', `/api/worlds/${world}/entries/${id}/restore`),
  setFavorite: (world: string, id: string, favorite: boolean) =>
    call<EntryDetail>(favorite ? 'PUT' : 'DELETE', `/api/worlds/${world}/entries/${id}/favorite`),
};

export function codeOf(err: unknown): ErrorCode {
  return err instanceof ApiError ? err.code : 'internal';
}
