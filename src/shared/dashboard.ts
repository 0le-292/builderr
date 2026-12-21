import type { CanonStatus } from './api';
import type { ChangeKind } from './change-log';

export const DASHBOARD_SECTIONS = ['recentlyEdited', 'activityCalendar', 'counts', 'whosHere', 'needsWork', 'notCanonYet'] as const;
export type DashboardSection = typeof DASHBOARD_SECTIONS[number];

export const CALENDAR_MONTHS = [3, 6, 12] as const;
export type CalendarMonths = typeof CALENDAR_MONTHS[number];

export interface DashboardPreferences {
  hidden: DashboardSection[];
  calendarMonths: CalendarMonths;
}

export const DASHBOARD_DEFAULTS: DashboardPreferences = { hidden: ['needsWork'], calendarMonths: 6 };

interface DashboardEntry {
  entryId: string;
  entryName: string;
  typeId: string;
}

export interface RecentlyEdited extends DashboardEntry {
  authorId: string;
  authorName: string;
  changedAt: string;
  kinds: Exclude<ChangeKind, 'settings' | 'trash' | 'delete_forever'>[];
}

export interface DashboardPage<T> {
  rows: T[];
  /** Pass back as `after` to continue below the last row. */
  nextCursor: string | null;
}

export interface ActivityCalendar {
  /** Inclusive dates in the program's time zone, formatted as YYYY-MM-DD. */
  from: string;
  through: string;
  /** Only days with activity. */
  days: {
    date: string;
    entryCount: number;
    authors: { authorId: string; authorName: string; entryCount: number }[];
  }[];
}

export interface DashboardCounts {
  entries: number;
  relations: number;
  events: number;
}

export interface NeedsWork extends DashboardEntry {
  updatedAt: string;
  reasons: ('no_text' | 'not_connected')[];
}

export interface NotCanonYet extends DashboardEntry {
  canonStatus: Extract<CanonStatus, 'idea' | 'draft'>;
  updatedAt: string;
}
