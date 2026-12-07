import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSettingsStore } from '../src/server/app-settings';
import { AppUpdates, type UpdateSource } from '../src/server/app-updates';

const CURRENT = '0.5.1';
const NEXT = { version: '0.5.2', notes: '<ul><li>Show the installed version</li></ul>' };
const CHECK_TIME = 1000;

function fakeSource() {
  return {
    check: vi.fn<UpdateSource['check']>().mockResolvedValue(null),
    download: vi.fn<UpdateSource['download']>().mockResolvedValue(undefined),
    install: vi.fn<UpdateSource['install']>().mockResolvedValue(true),
  };
}

let folder: string;
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'builderr-updates-')); });
afterEach(() => rmSync(folder, { force: true, recursive: true }));

function launch(source = fakeSource(), version = CURRENT, testBuild = false) {
  const settings = new AppSettingsStore(folder);
  return { settings, source, updates: new AppUpdates(version, testBuild, source, settings, () => CHECK_TIME) };
}

describe('App Updates', () => {
  it('checks once at startup and coalesces a manual check already in progress', async () => {
    writeFileSync(join(folder, 'settings.json'), JSON.stringify({ authorName: 'Mara' }));
    const { updates, source, settings } = launch();
    const startup = updates.start();
    expect(updates.state()).toMatchObject({ autoUpdate: true, status: { kind: 'checking' } });
    await Promise.all([startup, updates.start(), updates.check()]);
    await updates.start();
    expect(source.check).toHaveBeenCalledTimes(1);
    expect(updates.state().status).toEqual({ kind: 'current' });
    expect(settings.get().authorName).toBe('Mara');
    expect(launch().settings.getUpdatePreferences().lastCheck).toEqual({ result: 'current', at: CHECK_TIME });
  });

  it('remembers Auto-Update off and downloads on a manual check', async () => {
    launch().updates.setAutoUpdate(false);
    const { updates, source } = launch();
    source.check.mockResolvedValue(NEXT);
    await updates.start();
    expect(source.check).not.toHaveBeenCalled();
    expect(updates.state().autoUpdate).toBe(false);
    await updates.check();
    expect(source.check).toHaveBeenCalledTimes(1);
    expect(updates.state().status).toEqual({ kind: 'ready', version: NEXT.version });
    expect(source.install).not.toHaveBeenCalled();
  });

  it('does not start a download when Auto-Update is turned off during the startup check', async () => {
    const { updates, source } = launch();
    source.check.mockResolvedValue(NEXT);
    const startup = updates.start();
    updates.setAutoUpdate(false);
    await startup;
    expect(source.download).not.toHaveBeenCalled();
    expect(updates.state().status).toEqual({ kind: 'available', version: NEXT.version });
    await updates.check();
    expect(updates.state().status).toEqual({ kind: 'ready', version: NEXT.version });
  });

  it('does not ready an automatic download for installation after Auto-Update is switched off mid-download', async () => {
    const { updates, source } = launch();
    source.check.mockResolvedValue(NEXT);
    let finishDownload!: () => void;
    source.download.mockImplementation(() => new Promise<void>((resolve) => { finishDownload = resolve; }));
    const startup = updates.start();
    await Promise.resolve();
    expect(updates.state().status.kind).toBe('downloading');
    updates.setAutoUpdate(false);
    finishDownload();
    await startup;
    expect(updates.state().status).toEqual({ kind: 'available', version: NEXT.version });
    await updates.installOnClose(false);
    expect(source.install).not.toHaveBeenCalled();
  });

  it('keeps startup failures in the status and retries an interrupted download on next start', async () => {
    const first = launch();
    first.source.check.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(NEXT);
    first.source.download.mockRejectedValue(new Error('interrupted'));
    await first.updates.start();
    expect(first.updates.state().status).toEqual({ kind: 'failed', at: CHECK_TIME });
    expect(first.updates.state().success).toBeNull();
    await first.updates.check();
    expect(first.source.download).toHaveBeenCalledTimes(1);
    expect(first.updates.state().status).toEqual({ kind: 'download-failed', version: NEXT.version });
    expect(launch().settings.getUpdatePreferences().lastCheck).toEqual({ result: 'available', at: CHECK_TIME });
    const second = launch();
    second.source.check.mockResolvedValue(NEXT);
    let complete!: () => void;
    second.source.download.mockImplementation((progress) => {
      progress(43.2);
      return new Promise<void>((resolve) => { complete = resolve; });
    });
    const startup = second.updates.start();
    await Promise.resolve();
    expect(second.updates.state().status).toEqual({ kind: 'downloading', version: NEXT.version, percent: 43 });
    complete();
    await startup;
    expect(second.updates.state().status).toEqual({ kind: 'ready', version: NEXT.version });
  });

  it.each([false, true])('records an install after closing and passes restart=%s', async (restart) => {
    const { updates, source } = launch();
    await updates.installOnClose(restart);
    expect(source.install).not.toHaveBeenCalled();
    source.check.mockResolvedValue(NEXT);
    await updates.start();
    expect(source.install).not.toHaveBeenCalled();
    await updates.installOnClose(restart);
    expect(source.install).toHaveBeenCalledExactlyOnceWith(restart);
    const after = launch(fakeSource(), NEXT.version);
    expect(after.updates.state().success).toEqual(NEXT);
    after.updates.acknowledgeSuccess();
    expect(after.updates.state().success).toBeNull();
    expect(launch(fakeSource(), NEXT.version).updates.state().success).toBeNull();
  });

  it('only reports an update successful when the installed version is the expected one', async () => {
    const { updates, source } = launch();
    source.check.mockResolvedValue(NEXT);
    await updates.start();
    await updates.installOnClose(true);
    expect(launch().updates.state().success).toBeNull();
    expect(launch(fakeSource(), NEXT.version).updates.state().success).toBeNull();
  });

  it('reports an installer that failed to start and clears the pending installation', async () => {
    const { updates, source } = launch();
    source.check.mockResolvedValue(NEXT);
    source.install.mockResolvedValue(false);
    await updates.start();
    await expect(updates.installOnClose(true)).resolves.toBe(false);
    expect(launch(fakeSource(), NEXT.version).updates.state().success).toBeNull();
  });

  it('never checks or installs in a Test Build, even on demand', async () => {
    const source = fakeSource();
    source.check.mockResolvedValue(NEXT);
    const { updates } = launch(source, CURRENT, true);
    await updates.start();
    await updates.check();
    await updates.installOnClose(true);
    expect(source.check).not.toHaveBeenCalled();
    expect(source.download).not.toHaveBeenCalled();
    expect(source.install).not.toHaveBeenCalled();
    expect(updates.state().availability).toBe('test-build');
  });
});
