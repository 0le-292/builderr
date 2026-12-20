// Electron main process: starts the internal server, opens the window and
// offers the few things only the desktop can do (native folder picker, clipboard,
// spelling suggestions for the right-click menu).

import { app, BrowserWindow, dialog, ipcMain, Menu, safeStorage, session, shell, type IpcMainEvent } from 'electron';
import { randomBytes } from 'node:crypto';
import { createWriteStream, mkdirSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import en from '../renderer/src/i18n/en.json';
import { THEME_SURFACE, DEFAULT_THEME } from '../shared/design.generated';
import { UUID_PATTERN } from '../shared/server-api';
import { worldFolderName } from '../shared/validation';
import { remoteWorldKey } from '../server/connected-servers';
import { isWebAddress } from '../shared/web-address';
import { startServer, type RunningServer } from '../server/index';
import { AppUpdates } from '../server/app-updates';
import { appMenuTemplate } from './app-menu';
import { IPC } from '../preload/channels';
import { IS_TEST_BUILD, TEST_BUILD_DATA_FOLDER } from './build-info';
import { screenshotUpdateSource, windowsUpdateSource } from './update-source';

// Lets the screenshot script run the app with its own, empty settings.
// A Test Build keeps its settings apart from the normal installation (M5.0).
if (process.env.WB_USER_DATA) app.setPath('userData', process.env.WB_USER_DATA);
else if (IS_TEST_BUILD) app.setPath('userData', join(app.getPath('appData'), TEST_BUILD_DATA_FOLDER));

if (!app.requestSingleInstanceLock()) app.quit();

/** How long the window may take to save before the author is asked whether to close anyway. */
const CLOSE_ANSWER_TIMEOUT_MS = 10_000;

let server: RunningServer | null = null;
let win: BrowserWindow | null = null;
let restartToUpdate = false;

function updateSource() {
  if (IS_TEST_BUILD) return null;
  if (app.isPackaged) return process.platform === 'win32' ? windowsUpdateSource() : null;
  if (process.env.WB_USER_DATA && process.env.WB_SCREENSHOT_UPDATES === 'true') return screenshotUpdateSource();
  return null;
}

async function start(): Promise<void> {
  const menu = appMenuTemplate(process.platform);
  Menu.setApplicationMenu(menu ? Menu.buildFromTemplate(menu) : null);

  const token = randomBytes(32).toString('hex');
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  const defaultWorldsDir = process.env.WB_WORLDS_DIR ?? join(app.getPath('documents'), 'Builderr');

  server = await startServer({
    appDataDir: app.getPath('userData'),
    defaultWorldsDir,
    token,
    testBuild: IS_TEST_BUILD,
    sessionProtection: {
      encrypt: (key) => {
        if (!safeStorage.isEncryptionAvailable()
          || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) return null;
        return safeStorage.encryptString(key).toString('base64');
      },
      decrypt: (key) => {
        try {
          return safeStorage.decryptString(Buffer.from(key, 'base64'));
        } catch {
          return null;
        }
      },
    },
    rendererDir: devUrl ? undefined : join(import.meta.dirname, '../renderer'),
    devOrigin: devUrl ? new URL(devUrl).origin : undefined,
    appUpdates: (settings) => new AppUpdates(
      app.getVersion(),
      IS_TEST_BUILD,
      updateSource(),
      settings,
    ),
  });
  void server.updates?.start();

  // Every request to the internal server carries the secret. The interface code never sees it.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${server.url}/*`] }, (details, done) => {
    done({ requestHeaders: { ...details.requestHeaders, Authorization: `Bearer ${token}` } });
  });

  ipcMain.handle(IPC.aiBridge, () => ({
    command: process.execPath,
    args: [app.isPackaged ? join(process.resourcesPath, 'ai-bridge.cjs') : join(app.getAppPath(), 'src/main/ai-bridge.cjs')],
  }));
  ipcMain.handle(IPC.pickFolder, async (_e, title: string, defaultPath?: string) => {
    if (defaultPath) mkdirSync(defaultPath, { recursive: true });
    const result = await dialog.showOpenDialog(win!, {
      title,
      defaultPath,
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  ipcMain.handle(IPC.showFolder, (_e, path: string) => shell.openPath(path));
  // Web Links open in the normal browser, never in this window. Checked here again: the text could come from anywhere.
  ipcMain.handle(IPC.openWebLink, async (_e, url: unknown) => {
    if (typeof url === 'string' && isWebAddress(url)) await shell.openExternal(url);
  });

  win = new BrowserWindow({
    frame: false,
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 560,
    show: false,
    backgroundColor: THEME_SURFACE[DEFAULT_THEME],
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      additionalArguments: [`--wb-server=${server.url}`],
    },
  });
  win.once('ready-to-show', () => win?.show());
  win.on('maximize', () => win?.webContents.send(IPC.windowMaximized, true));
  win.on('unmaximize', () => win?.webContents.send(IPC.windowMaximized, false));
  ipcMain.handle(IPC.windowMaximized, (event) => event.sender === win?.webContents && win.isMaximized());
  const worldDownloads = new Set<string>();
  ipcMain.handle(IPC.saveWorldZip, async (event, id: unknown, name: unknown) => {
    if (!win || event.sender !== win.webContents || !server || typeof id !== 'string'
      || !remoteWorldKey(id) || typeof name !== 'string' || worldDownloads.has(id)) return false;
    const source = `${server.url}/api/worlds/${id}/download`;
    worldDownloads.add(id);
    let temp: string | undefined;
    try {
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        title: en.server.download,
        defaultPath: join(app.getPath('downloads'), `${worldFolderName(name) || 'Builderr'}.zip`),
        filters: [{ name: 'ZIP', extensions: ['zip'] }],
      });
      if (canceled || !filePath) return false;
      event.sender.send(IPC.worldZipStarted, id);
      temp = `${filePath}.${randomBytes(8).toString('hex')}.part`;
      const result = await fetch(source, { headers: { authorization: `Bearer ${token}` } });
      if (!result.ok || result.headers.get('content-type') !== 'application/zip' || !result.body) {
        await result.body?.cancel();
        return 'failed';
      }
      await pipeline(Readable.fromWeb(result.body as Parameters<typeof Readable.fromWeb>[0]),
        createWriteStream(temp, { flags: 'wx' }));
      await rename(temp, filePath);
      return true;
    } catch {
      return 'failed';
    } finally {
      if (temp) await rm(temp, { force: true }).catch(() => undefined);
      worldDownloads.delete(id);
    }
  });
  ipcMain.handle(IPC.windowAction, (event, action: unknown) => {
    if (event.sender !== win?.webContents) return;
    if (action === 'minimize') win.minimize();
    else if (action === 'toggle-maximized') {
      if (win.isMaximized()) win.unmaximize();
      else win.maximize();
    } else if (action === 'close') win.close();
  });

  // Closing (also through quitting): let the window save what is left first, e.g. the
  // last words typed. The browser's own "beforeunload" is not reliable for this.
  // If saving fails, the window itself asks "Close anyway / Keep open" (#65, M6.5). Only a window
  // that does not answer at all (hung) gets the system dialog: nothing is lost without being
  // asked, and the program can always be closed.
  let saveDone = false;
  let asked = false;
  let answerTimer: ReturnType<typeof setTimeout> | undefined;
  let dialogOpen = false;
  const closeNow = () => {
    saveDone = true;
    win?.close();
  };
  const askHungWindow = async () => {
    if (!win || saveDone || dialogOpen) return;
    dialogOpen = true;
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      message: en.closeWindow.notSaved,
      detail: en.closeWindow.noAnswer,
      buttons: [en.closeWindow.closeAnyway, en.closeWindow.keepOpen],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    dialogOpen = false;
    asked = false;
    if (response === 0) closeNow();
    else restartToUpdate = false;
  };
  const answering = (event: IpcMainEvent) => {
    if (asked && event.sender === win?.webContents) clearTimeout(answerTimer);
  };
  const finishClose = (event: IpcMainEvent, close: boolean) => {
    if (!asked || dialogOpen || event.sender !== win?.webContents) return;
    clearTimeout(answerTimer);
    asked = false;
    if (close === true) closeNow();
    // "Keep open": also no restart into an update.
    else restartToUpdate = false;
  };
  ipcMain.on(IPC.closeAnswering, answering);
  ipcMain.on(IPC.readyToClose, finishClose);
  const reportOpenWorld = (event: IpcMainEvent, id: unknown) => {
    if (!win || event.sender !== win.webContents || event.senderFrame !== win.webContents.mainFrame) return;
    if (id === null || (typeof id === 'string' && (UUID_PATTERN.test(id) || remoteWorldKey(id)))) {
      server?.reportOpenWorld(id);
    }
  };
  ipcMain.on(IPC.reportOpenWorld, reportOpenWorld);
  win.webContents.on('render-process-gone', () => server?.reportOpenWorld(null));
  win.webContents.on('did-start-loading', () => server?.reportOpenWorld(null));
  win.once('closed', () => {
    server?.reportOpenWorld(null);
    ipcMain.removeListener(IPC.reportOpenWorld, reportOpenWorld);
    clearTimeout(answerTimer);
    ipcMain.removeListener(IPC.closeAnswering, answering);
    ipcMain.removeListener(IPC.readyToClose, finishClose);
  });
  win.on('close', (e) => {
    if (saveDone) return;
    e.preventDefault();
    if (asked) return;
    asked = true;
    win?.webContents.send(IPC.beforeClose);
    // A window that does not answer (hung) must not keep the program open for good.
    answerTimer = setTimeout(() => void askHungWindow(), CLOSE_ANSWER_TIMEOUT_MS);
  });
  ipcMain.handle(IPC.restartToUpdate, (event) => {
    if (event.sender !== win?.webContents || server?.updates?.state().status.kind !== 'ready') return;
    restartToUpdate = true;
    win.close();
  });

  // Right-click: Electron shows no menu itself. The window draws its own (ui/ContextMenu.tsx)
  // and gets from here what only the desktop part knows: spelling and what Cut/Copy/Paste can do.
  win.webContents.on('context-menu', (_e, p) => {
    win?.webContents.send(IPC.contextInfo, {
      misspelledWord: p.misspelledWord,
      suggestions: p.dictionarySuggestions,
      canCut: p.editFlags.canCut,
      canCopy: p.editFlags.canCopy,
      canPaste: p.editFlags.canPaste,
      canSelectAll: p.editFlags.canSelectAll,
    });
  });
  ipcMain.handle(IPC.edit, (_e, command: unknown) => {
    const wc = win?.webContents;
    if (!wc) return;
    if (command === 'cut') wc.cut();
    else if (command === 'copy') wc.copy();
    else if (command === 'paste') wc.paste();
    else if (command === 'selectAll') wc.selectAll();
  });
  ipcMain.handle(IPC.replaceMisspelling, (_e, word: unknown) => {
    if (typeof word === 'string') win?.webContents.replaceMisspelling(word);
  });

  // Nothing but our own interface opens inside the window.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(server!.url) && !(devUrl && url.startsWith(devUrl))) e.preventDefault();
  });

  await win.loadURL(devUrl ?? server.url);
}

app.on('second-instance', () => {
  if (win?.isMinimized()) win.restore();
  win?.focus();
});

app.whenReady().then(start);

app.on('window-all-closed', () => app.quit());

app.on('will-quit', (e) => {
  if (!server) return;
  // Close the World files cleanly before the process ends.
  e.preventDefault();
  const s = server;
  server = null;
  // Electron ignores a second quit() during quitting; exit() ends the process directly.
  void s.stop().then(async () => {
    let failed = false;
    try {
      failed = await s.updates?.installOnClose(restartToUpdate) === false;
    } catch (error) {
      console.error('Could not start the Builderr installer', error);
      failed = true;
    }
    if (failed) {
      await dialog.showMessageBox({
        type: 'error',
        message: en.updates.installFailed,
        detail: en.updates.installRetry,
      });
    }
  })
    .catch((error) => console.error('Could not finish closing Builderr', error))
    .finally(() => app.exit(0));
});
