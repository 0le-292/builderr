export interface AppUpdate {
  version: string;
  notes: string;
}

export type UpdateStatus =
  | { kind: 'idle' | 'checking' | 'current' }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'ready'; version: string }
  | { kind: 'failed'; at: number };

export interface AppUpdateState {
  version: string;
  availability: 'enabled' | 'test-build' | 'unsupported';
  autoUpdate: boolean;
  status: UpdateStatus;
  success: AppUpdate | null;
}

export interface UpdatePreferences {
  autoUpdate: boolean;
  lastCheck: { at: number; result: 'current' | 'available' | 'failed' } | null;
  pendingInstall: { from: string; update: AppUpdate } | null;
}
