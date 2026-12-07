import { defineConfig } from 'vitest/config';

// The Windows runner on GitHub is 20-40 times slower for tests that write a world file
// (whole run about 170 s instead of a few seconds). Tests that create many entries then
// pass the default 5 s limit without anything being wrong. Linux keeps the default.
const slowFileSystem = process.platform === 'win32';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    testTimeout: slowFileSystem ? 60_000 : 5_000,
    hookTimeout: slowFileSystem ? 60_000 : 10_000,
  },
});
