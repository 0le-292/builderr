import type { StdioOptions } from 'node:child_process';
import updaterPackage from 'electron-updater';
import type { UpdateSource } from '../server/app-updates';

class WindowsUpdater extends updaterPackage.NsisUpdater {
  private installerStarted?: () => void;

  startInstaller(restart: boolean): Promise<boolean> {
    return new Promise((resolve) => {
      const finish = (started: boolean) => {
        clearTimeout(timeout);
        this.removeListener('error', failed);
        this.installerStarted = undefined;
        resolve(started);
      };
      const failed = () => finish(false);
      const timeout = setTimeout(failed, 30_000);
      this.installerStarted = () => finish(true);
      this.once('error', failed);
      if (!this.install(true, restart)) failed();
    });
  }

  protected override async spawnLog(command: string, args?: string[], env?: NodeJS.ProcessEnv, stdio?: StdioOptions) {
    try {
      const started = await super.spawnLog(command, args, env, stdio);
      if (started) this.installerStarted?.();
      return started;
    } catch (error) {
      // The updater's shell fallback cannot confirm a launch for a missing installer.
      // Report that failure through the updater's error event, preserving elevation for EACCES.
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error('The update installer could not be found', { cause: error });
      }
      throw error;
    }
  }
}

/** Used by the screenshot runner to exercise closing without launching an installer. */
export function screenshotUpdateSource(): UpdateSource {
  let firstCheck = true;
  return {
    async check() {
      if (!firstCheck) return { version: '0.5.17', notes: '' };
      firstCheck = false;
      return null;
    },
    async download() {},
    async install() {
      await new Promise<void>((resolve) => setImmediate(resolve));
      return false;
    },
  };
}

export function windowsUpdateSource(): UpdateSource {
  const updater = new WindowsUpdater();
  updater.autoDownload = false;
  // The main process installs only after its own save and close flow succeeds.
  updater.autoInstallOnAppQuit = false;
  updater.disableWebInstaller = true;
  return {
    async check() {
      const result = await updater.checkForUpdates();
      if (!result?.isUpdateAvailable) return null;
      const { version, releaseNotes } = result.updateInfo;
      return { version, notes: typeof releaseNotes === 'string' ? releaseNotes : '' };
    },
    async download(onProgress) {
      const progress = ({ percent }: { percent: number }) => onProgress(percent);
      updater.on('download-progress', progress);
      try {
        await updater.downloadUpdate();
      } finally {
        updater.removeListener('download-progress', progress);
      }
    },
    install: (restart) => updater.startInstaller(restart),
  };
}
