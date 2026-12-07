import type { AppUpdate, AppUpdateState, UpdatePreferences, UpdateStatus } from '../shared/app-updates';

export interface UpdateSource {
  check(): Promise<AppUpdate | null>;
  download(onProgress: (percent: number) => void): Promise<void>;
  install(restart: boolean): boolean;
}

interface UpdateSettings {
  getUpdatePreferences(): UpdatePreferences;
  setUpdatePreferences(prefs: UpdatePreferences): void;
}

export class AppUpdates {
  private status: UpdateStatus = { kind: 'idle' };
  private downloaded: AppUpdate | null = null;
  private started = false;

  constructor(
    private readonly version: string,
    private readonly testBuild: boolean,
    private readonly source: UpdateSource | null,
    private readonly settings: UpdateSettings,
    private readonly now = Date.now,
  ) {
    if (!source || testBuild) return;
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
    const availability = this.testBuild ? 'test-build' : this.source ? 'enabled' : 'unsupported';
    const installed = pendingInstall?.update.version === this.version && pendingInstall.from !== this.version;
    return {
      version: this.version,
      availability,
      autoUpdate,
      status: this.status,
      success: availability === 'enabled' && installed ? pendingInstall.update : null,
    };
  }

  start(): Promise<void> | undefined {
    if (this.started) return;
    this.started = true;
    if (this.settings.getUpdatePreferences().autoUpdate) return this.check();
  }

  setAutoUpdate(autoUpdate: boolean): void {
    if (this.source && !this.testBuild) this.save({ autoUpdate });
  }

  async check(): Promise<void> {
    if (!this.source || this.testBuild || ['checking', 'downloading', 'ready'].includes(this.status.kind)) return;
    this.status = { kind: 'checking' };
    try {
      const update = await this.source.check();
      if (!update) {
        this.save({ lastCheck: { at: this.now(), result: 'current' } });
        this.status = { kind: 'current' };
        return;
      }
      this.save({ lastCheck: { at: this.now(), result: 'available' } });
      this.status = { kind: 'downloading', version: update.version, percent: 0 };
      await this.source.download((percent) => {
        if (this.status.kind !== 'downloading' || !Number.isFinite(percent)) return;
        this.status = { ...this.status, percent: Math.min(100, Math.max(0, Math.round(percent))) };
      });
      this.downloaded = update;
      this.status = { kind: 'ready', version: update.version };
    } catch {
      const at = this.now();
      this.status = { kind: 'failed', at };
      try {
        this.save({ lastCheck: { at, result: 'failed' } });
      } catch (settingsError) {
        console.error('Could not save update status', settingsError);
      }
    }
  }

  acknowledgeSuccess(): void {
    if (this.state().success) this.save({ pendingInstall: null });
  }

  /** Called after the normal close flow has saved and the world files have closed. */
  installOnClose(restart: boolean): void {
    if (!this.downloaded || !this.source) return;
    this.save({ pendingInstall: { from: this.version, update: this.downloaded } });
    if (!this.source.install(restart)) this.save({ pendingInstall: null });
  }

  private save(patch: Partial<UpdatePreferences>): void {
    this.settings.setUpdatePreferences({ ...this.settings.getUpdatePreferences(), ...patch });
  }
}
