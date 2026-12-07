// Starts the internal server on a free port of this computer only.

import { serve, type ServerType } from '@hono/node-server';
import type { AddressInfo } from 'node:net';
import { createApp, type ServerOptions } from './app';
import type { AppUpdates } from './app-updates';

export interface RunningServer {
  url: string;
  updates?: AppUpdates;
  stop: () => Promise<void>;
}

export function startServer(options: ServerOptions): Promise<RunningServer> {
  const { app, worlds, updates } = createApp(options);
  return new Promise((resolveStart) => {
    // Port 0: the system picks a free port. Only 127.0.0.1, never the network.
    const server: ServerType = serve({ fetch: app.fetch, hostname: '127.0.0.1', port: 0 }, (info: AddressInfo) => {
      resolveStart({
        url: `http://127.0.0.1:${info.port}`,
        updates,
        stop: () =>
          new Promise((resolveStop) => {
            worlds.closeAll();
            server.close(() => resolveStop());
            // The window keeps connections open for reuse; without this, close() waits forever
            // and the app never quits.
            if ('closeAllConnections' in server) server.closeAllConnections();
          }),
      });
    });
  });
}
