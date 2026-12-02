// Data exchanged between the interface and the internal server (ADR 0001).
// Shared by both sides so they can never drift apart.

import type { ThemeId } from './design.generated';

/** A World as the interface sees it. */
export interface WorldInfo {
  /** Stable id stored inside the world file. Survives moving the folder. */
  id: string;
  name: string;
  /** Text after the year, e.g. "GZ" in "50214 GZ". May be empty. */
  eraSuffix: string;
  /** The year the story currently stands at. Stored as a plain year until M3 (World Date, ADR 0003). */
  presentYear: number;
  /** Absolute path of the world folder. */
  path: string;
}

export interface RecentWorld {
  path: string;
  /** Name when the world was last opened. */
  name: string;
  /** False when the folder is gone or no longer holds a world. */
  available: boolean;
}

export interface AppState {
  /** Null until the author has entered a name on first start. */
  authorName: string | null;
  theme: ThemeId;
  recentWorlds: RecentWorld[];
  /** Path of the world that was open when the app was last closed. */
  lastWorldPath: string | null;
  /** Suggested place for new worlds. */
  defaultWorldsDir: string;
}

export interface CreateWorldInput {
  /** Folder in which the new world folder is created. */
  parentDir: string;
  name: string;
  eraSuffix: string;
  presentYear: number;
}

export interface UpdateWorldInput {
  name?: string;
  eraSuffix?: string;
  presentYear?: number;
}

/**
 * Every error the server can report. The interface turns the code into text
 * from the language file; the server never sends interface text.
 */
export const ERROR_CODES = [
  'invalid_input',
  'name_required',
  'name_too_long',
  'era_suffix_too_long',
  'present_year_invalid',
  'parent_dir_missing',
  'world_folder_exists',
  'not_a_world',
  'world_newer_than_app',
  'world_not_open',
  'unauthorized',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: { code: ErrorCode };
}

/** Limits shared by validation on both sides. */
export const LIMITS = {
  nameMaxLength: 120,
  authorNameMaxLength: 60,
  eraSuffixMaxLength: 12,
  /**
   * Largest year (positive or negative) a World can use. A World Date is seconds
   * since year 0 (ADR 0003); JavaScript counts whole numbers exactly only up to
   * about 9 * 10^15, which is roughly 285 million years. 250 million leaves room.
   */
  yearAbsMax: 250_000_000,
} as const;
