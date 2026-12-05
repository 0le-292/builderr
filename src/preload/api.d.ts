export interface DesktopBridge {
  /** Address of the internal server. Null when the interface runs in a plain browser. */
  serverUrl: string | null;
  /** Native folder picker. Resolves to the chosen folder or null if cancelled. */
  pickFolder(title: string, defaultPath?: string): Promise<string | null>;
  /** Opens a folder in Explorer / Finder. */
  showFolder(path: string): Promise<string>;
  /** Opens a Web Link in the author's normal browser. Only http, https and mailto. */
  openWebLink(url: string): Promise<void>;
  /** Runs `save` when the window is about to close; the window closes once it is done. */
  onBeforeClose(save: () => Promise<unknown>): void;
}

declare global {
  interface Window {
    /** Only present inside the desktop app. */
    wb?: DesktopBridge;
  }
}
