// What both servers answer the same way: the internal one in the app and the standalone one (M6.2).

import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { NEW_ENTRY_CANON_STATUSES, type ApiErrorBody, type ErrorCode, type UpdateWorldInput } from '../shared/api';
import { WorldError } from './world-store';

export const fail = (c: Context, code: ErrorCode, status: 400 | 401 | 403 | 404 | 409 | 413 | 500 = 400) =>
  c.json<ApiErrorBody>({ error: { code } }, status);

/** HTTP status of the errors that are not a plain 400. */
const STATUS: Partial<Record<ErrorCode, ContentfulStatusCode>> = {
  login_failed: 401,
  unauthorized: 401,
  world_moved: 403,
  transfer_conflict: 409,
  forbidden: 403,
  account_deactivated: 403,
  registration_closed: 403,
  password_change_required: 403,
  last_server_admin: 409,
  account_owns_worlds: 409,
  backup_running: 409,
  world_not_open: 404,
  world_not_found: 404,
  account_not_found: 404,
  entry_not_found: 404,
  revision_not_found: 404,
  image_not_found: 404,
  field_not_found: 404,
  option_not_found: 404,
  relation_not_found: 404,
  relation_type_not_found: 404,
  relation_group_not_found: 404,
  map_not_found: 404,
  marker_not_found: 404,
  email_taken: 409,
  // Conflicts the interface answers with a question ("Replace?", "Delete 40 connections?") or a list.
  family_changed: 409,
  entry_image_changed: 409,
  map_exists: 409,
  map_changed: 409,
  marker_exists: 409,
  world_folder_exists: 409,
  relation_single_target: 409,
  relation_overlap: 409,
  relation_type_in_use: 409,
  relation_rule_violated: 409,
  field_name_conflict: 409,
  // Server Mode (M6.5): someone else is writing, or changed the Entry meanwhile.
  entry_locked: 409,
  entry_changed_offline: 409,
  entry_trashed: 409,
  link_suggestion_gone: 409,
  // Canon Status (M12): someone turned the system off meanwhile.
  canon_status_disabled: 409,
  canon_status_changed: 409,
};

export function onError(err: Error, c: Context) {
  if (err instanceof WorldError) {
    return c.json<ApiErrorBody>({ error: { ...err.details, code: err.code } }, STATUS[err.code] ?? 400);
  }
  console.error(err);
  return fail(c, 'internal', 500);
}

export async function readJson(c: Context): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await c.req.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** The settings of a World that can be changed. */
export function asUpdateInput(b: Record<string, unknown> | null): UpdateWorldInput | null {
  if (!b) return null;
  const patch: UpdateWorldInput = {};
  if (b.name !== undefined) {
    if (typeof b.name !== 'string') return null;
    patch.name = b.name;
  }
  if (b.eraSuffix !== undefined) {
    if (typeof b.eraSuffix !== 'string') return null;
    patch.eraSuffix = b.eraSuffix;
  }
  if (b.present !== undefined) {
    if (typeof b.present !== 'string') return null;
    patch.present = b.present;
  }
  if (b.allowAiAccess !== undefined) {
    if (typeof b.allowAiAccess !== 'boolean') return null;
    patch.allowAiAccess = b.allowAiAccess;
  }
  if (b.canonStatusEnabled !== undefined) {
    if (typeof b.canonStatusEnabled !== 'boolean') return null;
    patch.canonStatusEnabled = b.canonStatusEnabled;
  }
  if (b.newEntryCanonStatus !== undefined) {
    const canonStatus = NEW_ENTRY_CANON_STATUSES.find((value) => value === b.newEntryCanonStatus);
    if (!canonStatus) return null;
    patch.newEntryCanonStatus = canonStatus;
  }
  return patch;
}
