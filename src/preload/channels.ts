export const IPC = {
  pickFolder: 'wb:pick-folder',
  showFolder: 'wb:show-folder',
  openWebLink: 'wb:open-web-link',
  /** Main → window: the window is about to close, save what is left. */
  beforeClose: 'wb:before-close',
  /** Window → main: everything is saved, close now. */
  readyToClose: 'wb:ready-to-close',
} as const;
