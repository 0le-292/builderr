// Builds the standalone server (Server Mode) for plain Node, without Electron.
// Packages stay outside the bundle and come from node_modules.

import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    ssr: resolve('src/server/standalone/main.ts'),
    // Not "out": that folder goes into the Windows installer.
    outDir: 'dist/server',
    target: 'node22',
    rollupOptions: { output: { entryFileNames: 'builderr.js' } },
  },
});
