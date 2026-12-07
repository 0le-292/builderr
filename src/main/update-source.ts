import updaterPackage from 'electron-updater';
import type { UpdateSource } from '../server/app-updates';

export function windowsUpdateSource(): UpdateSource {
  const updater = new updaterPackage.NsisUpdater();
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
    install: (restart) => updater.install(true, restart),
  };
}
