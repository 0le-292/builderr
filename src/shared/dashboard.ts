export const DASHBOARD_SECTIONS = ['recentlyEdited', 'activityCalendar', 'counts', 'whosHere', 'needsWork'] as const;
export type DashboardSection = typeof DASHBOARD_SECTIONS[number];

export const CALENDAR_MONTHS = [3, 6, 12] as const;
export type CalendarMonths = typeof CALENDAR_MONTHS[number];

export interface DashboardPreferences {
  hidden: DashboardSection[];
  calendarMonths: CalendarMonths;
}

export const DASHBOARD_DEFAULTS: DashboardPreferences = { hidden: ['needsWork'], calendarMonths: 6 };

export type ChangeKind = 'text' | 'field' | 'alias' | 'image' | 'relation' | 'trash' | 'restore'
  | 'delete_forever' | 'settings' | 'create' | 'rename';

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
  nextOffset: number | null;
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
