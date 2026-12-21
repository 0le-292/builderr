// Settings of this installation (not of a World): the Author's name, the
// theme and the recently opened Worlds. Stored as a small JSON file in the
// app's data folder. Each Author has their own installation, so this is per Author.

import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ConnectedServer, ServerWorld } from '../shared/server-api';
import { CANON_STATUSES, type AiAccessSettings, type CanonStatus, type LayoutPrefs } from '../shared/api';
import {
  CALENDAR_MONTHS, DASHBOARD_DEFAULTS, DASHBOARD_SECTIONS,
  type CalendarMonths, type DashboardPreferences, type DashboardSection,
} from '../shared/dashboard';
import type { UpdatePreferences } from '../shared/app-updates';
import { DEFAULT_ACCENT, DEFAULT_APPEARANCE_TOGGLES, DEFAULT_DISCARDED_LIST_MODE, DISCARDED_LIST_MODES, storedAccent, type AppearancePreferences } from '../shared/accent-colors';
import { DEFAULT_THEME, THEMES } from '../shared/design.generated';

import type { LocalAuthor } from './author-list';

export const RECENT_WORLDS_MAX = 10;

export interface StoredRecentWorld {
  path: string;
  name: string;
}

export interface StoredServer extends ConnectedServer {
  protectedToken: string | null;
  cachedWorlds?: ServerWorld[];
}

export function validAiAccess(value: Partial<AiAccessSettings> | undefined): value is AiAccessSettings {
  return typeof value?.enabled === 'boolean' && typeof value.otherDevices === 'boolean'
    && typeof value.port === 'number' && Number.isInteger(value.port) && value.port > 0 && value.port <= 65535;
}

export interface AppSettings extends AppearancePreferences {
  appearanceVersion: number;
  authorName: string | null;
  authorId: string | null;
  previousAuthorNames: string[];
  recentWorlds: StoredRecentWorld[];
  lastWorldPath: string | null;
  layout: LayoutPrefs;
  dashboard: DashboardPreferences;
  updates: UpdatePreferences;
  servers: StoredServer[];
  aiAccess: AiAccessSettings;
  protectedAiKey: string | null;
}

const DEFAULT_LAYOUT: LayoutPrefs = { sidebarOpen: true, panelOpen: true, expandedPlaceTree: [] };
const APPEARANCE_VERSION = 2;
const DEFAULTS: AppSettings = {
  appearanceVersion: APPEARANCE_VERSION,
  authorName: null,
  authorId: null,
  previousAuthorNames: [],
  theme: DEFAULT_THEME,
  accent: DEFAULT_ACCENT,
  ...DEFAULT_APPEARANCE_TOGGLES,
  discardedEntriesInLists: DEFAULT_DISCARDED_LIST_MODE,
  recentWorlds: [],
  lastWorldPath: null,
  layout: DEFAULT_LAYOUT,
  dashboard: DASHBOARD_DEFAULTS,
  servers: [],
  aiAccess: { enabled: false, port: 47821, otherDevices: false },
  protectedAiKey: null,
  updates: { autoUpdate: true, lastCheck: null, pendingInstall: null },
};

export class AppSettingsStore {
  private readonly file: string;
  private settings: AppSettings;

  constructor(appDataDir: string) {
    this.file = join(appDataDir, 'settings.json');
    this.settings = this.load();
    if (this.settings.authorName && !this.settings.authorId) this.author();
  }

  get(): AppSettings {
    return structuredClone(this.settings);
  }

  setAiAccess(aiAccess: AiAccessSettings, protectedAiKey: string | null): void {
    this.update({ aiAccess, protectedAiKey });
  }

  saveServer(server: StoredServer): void {
    const exists = this.settings.servers.some(({ id }) => id === server.id);
    this.update({ servers: exists
      ? this.settings.servers.map((entry) => entry.id === server.id ? server : entry)
      : [...this.settings.servers, server] });
  }

  forgetServer(id: string): void {
    this.update({ servers: this.settings.servers.filter((server) => server.id !== id) });
  }

  setAuthorName(name: string): void {
    const trimmed = name.trim();
    const previous = this.settings.authorName;
    if (this.settings.authorId && trimmed === previous) return;
    this.update({
      authorId: this.settings.authorId ?? randomUUID(),
      authorName: trimmed,
      previousAuthorNames: previous && previous !== trimmed
        ? [...new Set([...this.settings.previousAuthorNames, previous])] : this.settings.previousAuthorNames,
    });
  }

  author(): LocalAuthor {
    const id = this.settings.authorId ?? randomUUID();
    if (!this.settings.authorId) this.update({ authorId: id });
    return { id, name: this.settings.authorName ?? '', previousNames: this.settings.previousAuthorNames };
  }

  /** Moves a World to the top of the recent list and remembers it as the last open one. */
  rememberOpened(path: string, name: string): void {
    const rest = this.settings.recentWorlds.filter((w) => !samePath(w.path, path));
    this.update({
      recentWorlds: [{ path, name }, ...rest].slice(0, RECENT_WORLDS_MAX),
      lastWorldPath: path,
    });
  }

  /** Keeps the cached name in the recent list current after a rename. */
  renameRecent(path: string, name: string): void {
    this.update({ recentWorlds: this.settings.recentWorlds.map((w) => (samePath(w.path, path) ? { ...w, name } : w)) });
  }

  setLayout(layout: LayoutPrefs): void {
    this.update({ layout });
  }

  setAppearance(patch: Partial<AppearancePreferences>): AppearancePreferences {
    this.update(patch);
    return this.appearance();
  }

  appearance(): AppearancePreferences {
    const { theme, accent, coloredTypeIcons, underlineEntryNames, dashboardSectionFrames,
      showCanonStatusInLists, discardedEntriesInLists } = this.settings;
    return { theme, accent, coloredTypeIcons, underlineEntryNames, dashboardSectionFrames,
      showCanonStatusInLists, discardedEntriesInLists };
  }

  setDashboard(dashboard: DashboardPreferences): void {
    this.update({ dashboard });
  }

  getUpdatePreferences(): UpdatePreferences {
    return structuredClone(this.settings.updates);
  }

  setUpdatePreferences(updates: UpdatePreferences): void {
    this.update({ updates });
  }

  forget(path: string): void {
    this.update({
      recentWorlds: this.settings.recentWorlds.filter((w) => !samePath(w.path, path)),
      lastWorldPath: this.settings.lastWorldPath && samePath(this.settings.lastWorldPath, path) ? null : this.settings.lastWorldPath,
    });
  }

  /** Called when the author leaves a World on purpose: next start shows the start screen. */
  clearLastWorld(): void {
    this.update({ lastWorldPath: null });
  }

  private update(patch: Partial<AppSettings>): void {
    const updated = { ...this.settings, ...patch };
    mkdirSync(dirname(this.file), { recursive: true });
    // Write to a temporary file first so a crash never leaves half a file behind.
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(updated, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
    this.settings = updated;
  }

  private load(): AppSettings {
    if (!existsSync(this.file)) return structuredClone(DEFAULTS);
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<AppSettings>;
      const legacyAppearance = (raw.appearanceVersion ?? 0) < APPEARANCE_VERSION;
      const theme = THEMES.find((id) => id === raw.theme) ?? DEFAULT_THEME;
      const accent = storedAccent(raw.accent);
      return {
        appearanceVersion: APPEARANCE_VERSION,
        authorName: typeof raw.authorName === 'string' && raw.authorName.trim() ? raw.authorName.trim() : null,
        authorId: typeof raw.authorId === 'string' && raw.authorId ? raw.authorId : null,
        previousAuthorNames: Array.isArray(raw.previousAuthorNames)
          ? raw.previousAuthorNames.filter((name) => typeof name === 'string' && name.length > 0) : [],
        theme: legacyAppearance && theme === 'ink' ? 'zinc' : theme,
        accent: legacyAppearance && accent.kind === 'choice' && accent.id === 'lapis' ? DEFAULT_ACCENT : accent,
        coloredTypeIcons: typeof raw.coloredTypeIcons === 'boolean' ? raw.coloredTypeIcons : DEFAULTS.coloredTypeIcons,
        underlineEntryNames: typeof raw.underlineEntryNames === 'boolean' ? raw.underlineEntryNames : DEFAULTS.underlineEntryNames,
        dashboardSectionFrames: typeof raw.dashboardSectionFrames === 'boolean' ? raw.dashboardSectionFrames : DEFAULTS.dashboardSectionFrames,
        showCanonStatusInLists: typeof raw.showCanonStatusInLists === 'boolean' ? raw.showCanonStatusInLists : DEFAULTS.showCanonStatusInLists,
        discardedEntriesInLists: DISCARDED_LIST_MODES.find((mode) => mode === raw.discardedEntriesInLists) ?? DEFAULT_DISCARDED_LIST_MODE,
        recentWorlds: Array.isArray(raw.recentWorlds)
          ? raw.recentWorlds
              .filter((w) => w && typeof w.path === 'string' && typeof w.name === 'string')
              .slice(0, RECENT_WORLDS_MAX)
          : [],
        lastWorldPath: typeof raw.lastWorldPath === 'string' ? raw.lastWorldPath : null,
        layout: {
          sidebarOpen: typeof raw.layout?.sidebarOpen === 'boolean' ? raw.layout.sidebarOpen : DEFAULT_LAYOUT.sidebarOpen,
          panelOpen: typeof raw.layout?.panelOpen === 'boolean' ? raw.layout.panelOpen : DEFAULT_LAYOUT.panelOpen,
          expandedPlaceTree: placeTreeExpansion(raw.layout?.expandedPlaceTree) ?? [],
          sidebarCanonStatuses: storedCanonStatuses(raw.layout?.sidebarCanonStatuses),
        },
        dashboard: dashboardPreferences(raw.dashboard),
        aiAccess: validAiAccess(raw.aiAccess) ? raw.aiAccess : DEFAULTS.aiAccess,
        protectedAiKey: typeof raw.protectedAiKey === 'string' ? raw.protectedAiKey : null,
        updates: storedUpdatePreferences(raw.updates),
        servers: Array.isArray(raw.servers) ? raw.servers.filter((server) =>
          server && typeof server.id === 'string' && typeof server.address === 'string'
          && typeof server.account?.writerName === 'string'
          && (server.protectedToken === null || typeof server.protectedToken === 'string')) : [],
      };
    } catch {
      // A damaged settings file must never stop the app from starting.
      return structuredClone(DEFAULTS);
    }
  }
}

export function storedCanonStatuses(raw: unknown): CanonStatus[] | null | undefined {
  if (raw === null) return null;
  if (!Array.isArray(raw)) return undefined;
  const canonStatuses = CANON_STATUSES.filter((canonStatus) => raw.includes(canonStatus));
  return raw.every((value) => canonStatuses.includes(value)) ? canonStatuses : undefined;
}

export function dashboardPreferences(raw: unknown): DashboardPreferences {
  const values = raw as { hidden?: unknown; calendarMonths?: unknown } | null | undefined;
  const { hidden, calendarMonths } = values ?? {};
  return {
    hidden: Array.isArray(hidden) && hidden.every((section: unknown) =>
      DASHBOARD_SECTIONS.includes(section as DashboardSection))
      ? [...new Set<DashboardSection>(hidden)]
      : [...DASHBOARD_DEFAULTS.hidden],
    calendarMonths: CALENDAR_MONTHS.find((months) => months === calendarMonths) ?? DASHBOARD_DEFAULTS.calendarMonths,
  };
}

function storedUpdatePreferences(raw: UpdatePreferences | undefined): UpdatePreferences {
  const check = raw?.lastCheck;
  const install = raw?.pendingInstall;
  return {
    autoUpdate: typeof raw?.autoUpdate === 'boolean' ? raw.autoUpdate : DEFAULTS.updates.autoUpdate,
    lastCheck: check && Number.isFinite(check.at) && Math.abs(check.at) <= 8.64e15 &&
      (check.result === 'current' || check.result === 'available' || check.result === 'failed') ? check : null,
    pendingInstall: typeof install?.from === 'string' && typeof install.update?.version === 'string' &&
      typeof install.update.notes === 'string' ? install : null,
  };
}

export function placeTreeExpansion(raw: unknown): string[] | null {
  if (!Array.isArray(raw) || !raw.every((id) => typeof id === 'string' && id.length > 0)) return null;
  return [...new Set<string>(raw)];
}

/** Windows paths are case-insensitive; compare them that way there. */
export function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}
