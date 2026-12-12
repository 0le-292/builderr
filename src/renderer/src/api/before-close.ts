// Everything that must be saved before the window closes (editor text and view settings). The desktop part closes after the first answer it gets, so all of it goes
// through this one listener and is answered together.
// If something could not be saved, the author decides in a Builderr dialog (M6.5, design
// "m6-sync-close"): "Close anyway" or "Keep open". Nothing is lost without being asked.

import { useSyncExternalStore } from 'react';
import { hasUnsavedText } from '../editor/saver';
import { t } from '../i18n/i18n';
import { connectionState } from './connection';

/** Longer than this, and the author is asked instead of waiting on. */
const SAVE_TIMEOUT_MS = 8000;

const tasks = new Set<() => Promise<unknown>>();

export interface CloseQuestion {
  body: string;
  answer: (close: boolean) => void;
}

let question: CloseQuestion | null = null;
const questionListeners = new Set<() => void>();

function setQuestion(next: CloseQuestion | null): void {
  question = next;
  for (const listener of questionListeners) listener();
}

/** The open "Close anyway / Keep open" question, for the dialog in App. */
export function useCloseQuestion(): CloseQuestion | null {
  return useSyncExternalStore((listener) => {
    questionListeners.add(listener);
    return () => void questionListeners.delete(listener);
  }, () => question);
}

function ask(body: string): Promise<boolean> {
  return new Promise((resolve) => setQuestion({
    body,
    answer: (close) => {
      setQuestion(null);
      resolve(close);
    },
  }));
}

async function runTasks(): Promise<boolean> {
  const results = Promise.allSettled([...tasks].map(async (task) => task()))
    .then((all) => all.every((result) => result.status === 'fulfilled' && result.value !== false));
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), SAVE_TIMEOUT_MS));
  return Promise.race([results, timeout]);
}

window.wb?.onBeforeClose(async (answering) => {
  // The window is alive and answers itself; the desktop part stops waiting for a hung window.
  answering();
  if (question) return false;
  const { worldId, online, serverName } = connectionState();
  // Without a connection, the text typed since the last save cannot be saved: ask right away.
  const offline = worldId !== null && !online && hasUnsavedText();
  // Keep the text stable until all close tasks have answered.
  document.body.inert = true;
  const saved = !offline && await runTasks();
  document.body.inert = false;
  if (saved) return true;
  return ask(offline ? t('closeWindow.noConnection', { server: serverName }) : t('closeWindow.saveFailed'));
});

/** Runs `task` before the window closes. Returns a function that takes it back. */
export function saveBeforeClose(task: () => Promise<unknown>): () => void {
  tasks.add(task);
  return () => void tasks.delete(task);
}
