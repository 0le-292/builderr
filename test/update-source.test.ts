import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { windowsUpdateSource } from '../src/main/update-source';

vi.mock('electron-updater', () => ({
  default: {
    NsisUpdater: class extends EventEmitter {
      install() {
        // Accept the request without reporting a spawn or an error.
        return true;
      }
    },
  },
}));

it('reports failure after 30 seconds if the installer never confirms launch', async () => {
  vi.useFakeTimers();
  try {
    const completed = vi.fn();
    void windowsUpdateSource().install(false).then(completed);

    await vi.advanceTimersByTimeAsync(29_999);
    expect(completed).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(completed).toHaveBeenCalledExactlyOnceWith(false);
  } finally {
    vi.useRealTimers();
  }
});
