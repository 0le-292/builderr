// Automatic saving of the editor text, without React, so it can be tested on its own.

/** Quiet time after the last key press before saving. */
const SAVE_DELAY_MS = 800;
/** Wait before trying a failed save again. */
const RETRY_MS = 5000;

/** Every open editor's saver. */
const openSavers = new Set<Saver<unknown, unknown>>();
/** Rounds of saving while the author keeps typing, before giving up on waiting. */
const SAVE_ALL_ROUNDS = 5;

/**
 * Saves the text of every open editor now and waits for it, including saves still running.
 * False if one of them failed: its text stays and is tried again, its editor shows the hint.
 * Before the window closes and before switching worlds (#52).
 */
export async function saveAllEditors(): Promise<boolean> {
  const savers = [...openSavers];
  // Text typed while waiting is sent too, so it does not count as a failure.
  for (let round = 0; round < SAVE_ALL_ROUNDS; round++) {
    await Promise.all(savers.map((s) => s.flush()));
    if (savers.some((s) => s.failed) || savers.every((s) => !s.unsaved)) break;
  }
  return savers.every((s) => !s.unsaved);
}

/**
 * Sends the newest text to the server, one save at a time. Changes made while a save
 * runs are sent right after it. A failed text stays pending and is tried again.
 */
export class Saver<Doc, Saved> {
  private pending: Doc | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private current: Promise<void> | null = null;
  private closed = false;
  /** The last save failed; its text is kept for trying again. */
  failed = false;

  constructor(
    private readonly send: (doc: Doc) => Promise<Saved>,
    private readonly onSaved: (saved: Saved) => void,
    private readonly onFailed: (failed: boolean) => void,
    private readonly track: (p: Promise<unknown>) => void,
  ) {}

  /** True while there is text the server does not have yet. */
  get unsaved(): boolean {
    return this.pending !== null || this.current !== null;
  }

  /** The editor is shown: saveAllEditors includes it. */
  open(): void {
    openSavers.add(this as Saver<unknown, unknown>);
  }

  changed(doc: Doc): void {
    this.pending = doc;
    this.schedule(SAVE_DELAY_MS);
  }

  /** Saves what is left once and stops retrying. For when the editor goes away. */
  close(): Promise<void> {
    openSavers.delete(this as Saver<unknown, unknown>);
    const done = this.flush();
    this.closed = true;
    return done;
  }

  /** Saves now. Resolves when everything is saved (or the save failed). */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.current) return this.current.then(() => (this.pending ? this.flush() : undefined));
    if (!this.pending) return Promise.resolve();
    const doc = this.pending;
    this.pending = null;
    this.current = this.send(doc).then(
      (saved) => {
        this.failed = false;
        this.onFailed(false);
        this.onSaved(saved);
      },
      () => {
        // Keep the newest text: a change typed meanwhile is newer than the failed one.
        this.pending ??= doc;
        this.failed = true;
        this.onFailed(true);
        this.schedule(RETRY_MS);
      },
    );
    const done = this.current.finally(() => {
      this.current = null;
      if (this.pending) this.schedule(SAVE_DELAY_MS);
    });
    this.track(done);
    return done;
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    if (this.closed) return;
    this.timer = setTimeout(() => void this.flush(), ms);
  }
}
