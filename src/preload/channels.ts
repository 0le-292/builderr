export const IPC = {
  aiBridge: 'wb:ai-bridge',
  reportOpenWorld: 'wb:report-open-world',
  worldZipStarted: 'wb:world-zip-started',
  saveWorldZip: 'wb:save-world-zip',
  pickFolder: 'wb:pick-folder',
  showFolder: 'wb:show-folder',
  openWebLink: 'wb:open-web-link',
  /** Main → window: the window is about to close, save what is left. */
  beforeClose: 'wb:before-close',
  /** Window → main: whether everything is saved and the window may close. */
  readyToClose: 'wb:ready-to-close',
  /** Window → main: the window is alive and handles closing itself (it may ask the author). */
  closeAnswering: 'wb:close-answering',
  restartToUpdate: 'wb:restart-to-update',
  windowAction: 'wb:window-action',
  windowMaximized: 'wb:window-maximized',
  /** Main → window: details of a right-click (spelling, what Cut/Copy/Paste can do). */
  contextInfo: 'wb:context-info',
  /** Window → main: Cut, Copy, Paste or Select all in the focused text. */
  edit: 'wb:edit',
  replaceMisspelling: 'wb:replace-misspelling',
} as const;
