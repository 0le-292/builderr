import type { AppUpdate, AppUpdateState, UpdatePreferences, UpdateStatus } from '../shared/app-updates';

export interface UpdateSource {
  check(): Promise<AppUpdate | null>;
  download(onProgress: (percent: number) => void): Promise<void>;
  install(restart: boolean): Promise<boolean>;
}

interface UpdateSettings {
  getUpdatePreferences(): UpdatePreferences;
  setUpdatePreferences(prefs: UpdatePreferences): void;
}

export class AppUpdates {
  private status: UpdateStatus = { kind: 'idle' };
  private downloaded: AppUpdate | null = null;
  private started = false;
  private downloadRequested = false;
  private readonly availability: AppUpdateState['availability'];
  private readonly source: UpdateSource | null;

  constructor(
    private readonly version: string,
    testBuild: boolean,
    source: UpdateSource | null,
    private readonly settings: UpdateSettings,
    private readonly now = Date.now,
  ) {
    this.source = testBuild ? null : source;
    this.availability = testBuild ? 'test-build' : this.source ? 'enabled' : 'unsupported';
    if (!this.source) return;
    const { lastCheck, pendingInstall } = settings.getUpdatePreferences();
    if (pendingInstall && pendingInstall.update.version !== version) {
      try {
        this.save({ pendingInstall: null });
      } catch (error) {
        console.error('Could not clear previous update status', error);
      }
    }
    if (lastCheck?.result === 'failed') this.status = { kind: 'failed', at: lastCheck.at };
    if (lastCheck?.result === 'current') this.status = { kind: 'current' };
  }

  state(): AppUpdateState {
    const { autoUpdate, pendingInstall } = this.settings.getUpdatePreferences();
    const installed = pendingInstall?.update.version === this.version && pendingInstall.from !== this.version;
    return {
      version: this.version,
      availability: this.availability,
      autoUpdate,
      status: this.status,
      success: this.source && installed ? pendingInstall.update : null,
    };
  }

  start(): Promise<void> | undefined {
    if (this.started) return;
    this.started = true;
    if (this.settings.getUpdatePreferences().autoUpdate) return this.check('startup');
  }

  setAutoUpdate(autoUpdate: boolean): void {
    if (this.source) this.save({ autoUpdate });
  }

  async check(trigger: 'manual' | 'startup' = 'manual'): Promise<void> {
    const source = this.source;
    if (!source || this.status.kind === 'downloading' || this.status.kind === 'ready') return;
    if (this.status.kind === 'checking') {
      if (trigger === 'manual') this.downloadRequested = true;
      return;
    }
    this.downloadRequested = trigger === 'manual';
    this.status = { kind: 'checking' };
    let update: AppUpdate | null;
    try {
      update = await source.check();
      this.save({ lastCheck: { at: this.now(), result: update ? 'available' : 'current' } });
    } catch {
      const at = this.now();
      this.status = { kind: 'failed', at };
      try {
        this.save({ lastCheck: { at, result: 'failed' } });
      } catch (settingsError) {
        console.error('Could not save update status', settingsError);
      }
      return;
    }
    if (!update) {
      this.status = { kind: 'current' };
      return;
    }
    const { version } = update;
    if (!this.downloadAllowed()) {
      this.status = { kind: 'available', version };
      return;
    }
    this.status = { kind: 'downloading', version, percent: 0 };
    try {
      await source.download((percent) => {
        if (this.status.kind !== 'downloading' || !Number.isFinite(percent)) return;
        this.status = { kind: 'downloading', version, percent: Math.min(100, Math.max(0, Math.round(percent))) };
      });
      if (!this.downloadAllowed()) {
        this.status = { kind: 'available', version };
        return;
      }
      this.downloaded = update;
      this.status = { kind: 'ready', version };
    } catch {
      this.status = { kind: 'download-failed', version };
    }
  }

  private downloadAllowed(): boolean {
    return this.downloadRequested || this.settings.getUpdatePreferences().autoUpdate;
  }

  acknowledgeSuccess(): void {
    if (this.state().success) this.save({ pendingInstall: null });
  }

  /** Called after the normal close flow has saved and the world files have closed. */
  async installOnClose(restart: boolean): Promise<boolean | undefined> {
    if (!this.downloaded || !this.source) return;
    this.save({ pendingInstall: { from: this.version, update: this.downloaded } });
    let started = false;
    try {
      started = await this.source.install(restart);
      return started;
    } finally {
      if (!started) this.save({ pendingInstall: null });
    }
  }

  private save(patch: Partial<UpdatePreferences>): void {
    this.settings.setUpdatePreferences({ ...this.settings.getUpdatePreferences(), ...patch });
  }
}
