import { describe, expect, it } from 'vitest';
import { startServer } from '../src/server/index';
import { TOKEN, tempDir } from './helpers';

describe('internal server', () => {
  it('stops quickly even while a client keeps its connection open', async () => {
    const dir = tempDir();
    const server = await startServer({ appDataDir: dir, defaultWorldsDir: dir, token: TOKEN });
    const res = await fetch(`${server.url}/api/app`, { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(res.status).toBe(200);
    await res.text(); // fetch keeps the connection alive for reuse
    const started = Date.now();
    await server.stop();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('listens on this computer only', async () => {
    const dir = tempDir();
    const server = await startServer({ appDataDir: dir, defaultWorldsDir: dir, token: TOKEN });
    expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    await server.stop();
  });
});
