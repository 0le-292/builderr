/** What the desktop part knows about a right-click (Electron's context-menu details). */
export interface ContextInfo {
  /** The word under the mouse if the spell checker marked it, else ''. */
  misspelledWord: string;
  suggestions: string[];
  canCut: boolean;
  canCopy: boolean;
  canPaste: boolean;
  canSelectAll: boolean;
}

export type EditCommand = 'cut' | 'copy' | 'paste' | 'selectAll';
export type WindowAction = 'minimize' | 'toggle-maximized' | 'close';

export interface DesktopBridge {
  /** Address of the internal server. Null when the interface runs in a plain browser. */
  serverUrl: string | null;
  aiBridge(): Promise<{ command: string; args: string[] }>;
  reportOpenWorld(id: string | null): void;
  /** Native folder picker. Resolves to the chosen folder or null if cancelled. */
  pickFolder(title: string, defaultPath?: string): Promise<string | null>;
  /** Opens a folder in Explorer / Finder. */
  showFolder(path: string): Promise<string>;
  saveWorldZip(id: string, name: string): Promise<boolean | 'failed'>;
  onWorldZipStarted(listener: (id: string) => void): () => void;
  /** Opens a Web Link in the author's normal browser. Only http, https and mailto. */
  openWebLink(url: string): Promise<void>;
  /**
   * Runs `save` when the window is about to close; the window closes when it returns true.
   * `save` calls `answering` first: from then on the window may take its time (e.g. to ask the author).
   */
  onBeforeClose(save: (answering: () => void) => Promise<boolean>): void;
  /** Requests a normal window close and restarts after installing the downloaded App Update. */
  restartToUpdate(): Promise<void>;
  /** Operates on this window. Closing still waits for the save check. */
  windowAction(action: WindowAction): Promise<void>;
  isWindowMaximized(): Promise<boolean>;
  onWindowMaximized(listener: (maximized: boolean) => void): () => void;
  /** Calls `listener` with the details of every right-click. Returns a function that stops it. */
  onContextInfo(listener: (info: ContextInfo) => void): () => void;
  /** Cut, Copy, Paste or Select all in the focused text, like the keys do. */
  edit(command: EditCommand): Promise<void>;
  /** Replaces the misspelled word under the last right-click. */
  replaceMisspelling(word: string): Promise<void>;
}

declare global {
  interface Window {
    /** Only present inside the desktop app. */
    wb?: DesktopBridge;
  }
}
