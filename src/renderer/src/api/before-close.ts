// Everything that must be saved before the window closes (the editor's text, the Network's
// arrangement). The desktop part closes after the first answer it gets, so all of it goes
// through this one listener and is answered together.

const tasks = new Set<() => Promise<unknown>>();
window.wb?.onBeforeClose(() => Promise.all([...tasks].map((task) => task())));

/** Runs `task` before the window closes. Returns a function that takes it back. */
export function saveBeforeClose(task: () => Promise<unknown>): () => void {
  tasks.add(task);
  return () => void tasks.delete(task);
}
