// Electron main process: starts the internal server, opens the window and
// offers the few things only the desktop can do (native folder picker, clipboard,
// spelling suggestions for the right-click menu).

import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell, type IpcMainEvent } from 'electron';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_SURFACE, DEFAULT_THEME } from '../shared/design.generated';
import { isWebAddress } from '../shared/web-address';
import { startServer, type RunningServer } from '../server/index';
import { IPC } from '../preload/channels';

// Lets the screenshot script run the app with its own, empty settings.
if (process.env.WB_USER_DATA) app.setPath('userData', process.env.WB_USER_DATA);

if (!app.requestSingleInstanceLock()) app.quit();

let server: RunningServer | null = null;
let win: BrowserWindow | null = null;

async function start(): Promise<void> {
  Menu.setApplicationMenu(null);

  const token = randomBytes(32).toString('hex');
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  const defaultWorldsDir = process.env.WB_WORLDS_DIR ?? join(app.getPath('documents'), 'Worldbuilding');

  server = await startServer({
    appDataDir: app.getPath('userData'),
    defaultWorldsDir,
    token,
    rendererDir: devUrl ? undefined : join(import.meta.dirname, '../renderer'),
    devOrigin: devUrl ? new URL(devUrl).origin : undefined,
  });

  // Every request to the internal server carries the secret. The interface code never sees it.
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${server.url}/*`] }, (details, done) => {
    done({ requestHeaders: { ...details.requestHeaders, Authorization: `Bearer ${token}` } });
  });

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

  // Closing (also through quitting): let the window save what is left first, e.g. the
  // last words typed. The browser's own "beforeunload" is not reliable for this.
  let saveDone = false;
  let asked = false;
  const finishClose = (event: IpcMainEvent, saved: boolean) => {
    if (!asked || event.sender !== win?.webContents) return;
    asked = false;
    if (saved !== true) return;
    saveDone = true;
    win.close();
  };
  ipcMain.on(IPC.readyToClose, finishClose);
  win.once('closed', () => ipcMain.removeListener(IPC.readyToClose, finishClose));
  win.on('close', (e) => {
    if (saveDone) return;
    e.preventDefault();
    if (asked) return;
    asked = true;
    win?.webContents.send(IPC.beforeClose);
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
  void s.stop().finally(() => app.exit(0));
});
