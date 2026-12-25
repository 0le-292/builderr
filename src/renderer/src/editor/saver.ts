// Automatic saving of the editor text, without React, so it can be tested on its own.

/** Quiet time after the last key press before saving. */
const SAVE_DELAY_MS = 800;
/** Wait before trying a failed save again. */
const RETRY_MS = 5000;

/** Open editors and closed editors whose text has yet to reach the server. */
const savers = new Set<Saver<unknown, unknown>>();
const listeners = new Set<() => void>();

/** Called whenever editor text becomes unsaved or saved, or a save fails. */
export function subscribeToSavers(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function hasClosedSaveFailure(): boolean {
  return [...savers].some((saver) => saver.closed && saver.failed);
}

function notifyListeners(): void {
  for (const listener of listeners) listener();
}

export function hasUnsavedText(): boolean {
  return [...savers].some((saver) => saver.unsaved);
}

/** The connection came back (M6.5): send waiting text now instead of at the next retry. */
export function retryAllEditors(): void {
  for (const saver of savers) saver.retryNow();
}

/** Waits for editor text before closing the window or switching worlds (#52). */
export async function saveAllEditors(): Promise<boolean> {
  // Include editors opened, or text typed, while the first saves were running.
  for (let round = 0; round < 5; round++) {
    const saving = [...savers];
    await Promise.all(saving.map((saver) => saver.flush()));
    if (saving.some((saver) => saver.failed)) return false;
    if ([...savers].every((saver) => !saver.unsaved)) return true;
  }
  return false;
}

/** Sends the newest text to the server, one save at a time. */
export class Saver<Doc, Saved> {
  private pending: Doc | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private current: Promise<void> | null = null;
  private isClosed = true;
  /** The last save failed; its text is kept for trying again. */
  failed = false;

  constructor(
    private readonly send: (doc: Doc) => Promise<Saved>,
    private readonly onSaved: (saved: Saved) => void,
    private readonly onSettled: (failed: boolean) => void,
  ) {}

  get closed(): boolean {
    return this.isClosed;
  }

  get unsaved(): boolean {
    return this.pending !== null || this.current !== null;
  }

  /** The latest draft, including text a reopened editor should show after a failed save. */
  get draft(): Doc | null {
    return this.pending;
  }

  /** Transfer the draft to the recovery notice when the server withdraws write access. */
  takeDraft(): Doc | null {
    const doc = this.pending;
    this.pending = null;
    this.failed = false;
    clearTimeout(this.timer);
    this.forgetIfSaved();
    notifyListeners();
    return doc;
  }

  get saving(): Promise<void> | null {
    return this.current;
  }

  open(): void {
    this.isClosed = false;
    savers.add(this as Saver<unknown, unknown>);
    if (this.pending !== null && !this.current) this.schedule(RETRY_MS);
    notifyListeners();
  }

  changed(doc: Doc): void {
    const first = this.pending === null;
    this.pending = doc;
    this.schedule(SAVE_DELAY_MS);
    if (first) notifyListeners();
  }

  /** Saves right away, e.g. when the connection is back. */
  retryNow(): void {
    if (this.pending !== null && !this.current) void this.flush();
  }

  /** Save on navigation. A closed saver stays available for an explicit retry. */
  close(): Promise<void> {
    this.isClosed = true;
    const done = this.flush();
    this.forgetIfSaved();
    notifyListeners();
    return done;
  }

  /** Saves now, stopping at the first failed attempt so callers can report it. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.current) return this.current;
    if (this.pending === null) return Promise.resolve();

    this.current = this.savePending().finally(() => {
      this.current = null;
      this.forgetIfSaved();
      if (this.failed) this.schedule(RETRY_MS);
      this.onSettled(this.failed);
      notifyListeners();
    });
    return this.current;
  }

  private async savePending(): Promise<void> {
    while (this.pending !== null) {
      const doc = this.pending;
      let saved: Saved;
      try {
        saved = await this.send(doc);
      } catch {
        // A late refusal cannot put a draft back after it moved to the recovery notice.
        this.failed = this.pending !== null;
        return;
      }
      if (this.pending === doc) this.pending = null;
      this.failed = false;
      this.onSaved(saved);
    }
  }

  private forgetIfSaved(): void {
    if (this.closed && !this.unsaved) savers.delete(this as Saver<unknown, unknown>);
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    if (this.closed) return;
    this.timer = setTimeout(() => void this.flush(), ms);
  }
}
