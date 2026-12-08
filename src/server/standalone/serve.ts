// Starts the standalone server on the network.

import { serve } from '@hono/node-server';
import type { AddressInfo } from 'node:net';
import { createServerApp, type ServerAppOptions } from './app';

export interface ListenOptions extends ServerAppOptions {
  host: string;
  /** 0: the system picks a free port. */
  port: number;
}

export function startStandaloneServer(options: ListenOptions): Promise<{ url: string; stop: () => Promise<void> }> {
  const { app, close } = createServerApp(options);
  return new Promise((resolveStart, rejectStart) => {
    const server = serve({ fetch: app.fetch, hostname: options.host, port: options.port }, (info: AddressInfo) => {
      resolveStart({
        url: `http://${info.family === 'IPv6' ? `[${info.address}]` : info.address}:${info.port}`,
        stop: () =>
          new Promise((resolveStop) => {
            server.close(() => {
              close();
              resolveStop();
            });
            // Otherwise close() waits for connections the apps keep open.
            if ('closeAllConnections' in server) server.closeAllConnections();
          }),
      });
    });
    server.once('error', (err) => {
      close();
      rejectStart(err);
    });
  });
}
