// Bridge between the window and the desktop. Exposes only what the interface
// cannot do through the internal server.

import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from './channels';
import type { ContextInfo, DesktopBridge } from './api';

const serverArg = process.argv.find((a) => a.startsWith('--wb-server='));

const bridge: DesktopBridge = {
  serverUrl: serverArg ? serverArg.slice('--wb-server='.length) : null,
  aiBridge: () => ipcRenderer.invoke(IPC.aiBridge),
  reportOpenWorld: (id) => ipcRenderer.send(IPC.reportOpenWorld, id),
  pickFolder: (title, defaultPath) => ipcRenderer.invoke(IPC.pickFolder, title, defaultPath),
  saveWorldZip: (id, name) => ipcRenderer.invoke(IPC.saveWorldZip, id, name),
  onWorldZipStarted: (listener) => {
    const handler = (_e: unknown, id: string) => listener(id);
    ipcRenderer.on(IPC.worldZipStarted, handler);
    return () => void ipcRenderer.removeListener(IPC.worldZipStarted, handler);
  },
  showFolder: (path) => ipcRenderer.invoke(IPC.showFolder, path),
  openWebLink: (url) => ipcRenderer.invoke(IPC.openWebLink, url),
  onContextInfo: (listener) => {
    const handler = (_e: unknown, info: ContextInfo) => listener(info);
    ipcRenderer.on(IPC.contextInfo, handler);
    return () => void ipcRenderer.removeListener(IPC.contextInfo, handler);
  },
  edit: (command) => ipcRenderer.invoke(IPC.edit, command),
  replaceMisspelling: (word) => ipcRenderer.invoke(IPC.replaceMisspelling, word),
  restartToUpdate: () => ipcRenderer.invoke(IPC.restartToUpdate),
  windowAction: (action) => ipcRenderer.invoke(IPC.windowAction, action),
  isWindowMaximized: () => ipcRenderer.invoke(IPC.windowMaximized),
  onWindowMaximized: (listener) => {
    const handler = (_e: unknown, maximized: boolean) => listener(maximized);
    ipcRenderer.on(IPC.windowMaximized, handler);
    return () => void ipcRenderer.removeListener(IPC.windowMaximized, handler);
  },
  onBeforeClose: (save) => {
    ipcRenderer.on(IPC.beforeClose, () => {
      void save(() => ipcRenderer.send(IPC.closeAnswering))
        .then(
          (saved) => ipcRenderer.send(IPC.readyToClose, saved),
          () => ipcRenderer.send(IPC.readyToClose, false),
        );
    });
  },
};

contextBridge.exposeInMainWorld('wb', bridge);
