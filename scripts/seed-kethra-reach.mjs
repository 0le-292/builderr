// npm run seed:kethra-reach -- /path/to/parent
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));

export async function loadKethraFixture() {
  const loader = await createServer({ root, configFile: false, server: { middlewareMode: true, watch: null, ws: false }, appType: 'custom' });
  try {
    const { seedKethraReach } = await loader.ssrLoadModule('/scripts/kethra-reach.ts');
    const { startServer } = await loader.ssrLoadModule('/src/server/index.ts');
    return { seedKethraReach, startServer };
  } finally {
    await loader.close();
  }
}

async function main() {
  if (process.argv.length !== 3) throw new Error('Usage: npm run seed:kethra-reach -- /path/to/parent');
  const parentDir = resolve(process.argv[2]);
  const { seedKethraReach, startServer } = await loadKethraFixture();
  const appDataDir = await mkdtemp(join(tmpdir(), 'wb-kethra-fixture-'));
  const token = randomBytes(32).toString('hex');
  try {
    const server = await startServer({ appDataDir, defaultWorldsDir: parentDir, token });
    try {
      const request = async (method, path, body) => {
        const response = await fetch(server.url + path, {
          method,
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
        return response.status === 204 ? undefined : response.json();
      };
      await request('PUT', '/api/app/author', { name: 'Mara' });
      const { world } = await seedKethraReach(request, parentDir);
      console.log(world.path);
    } finally {
      await server.stop();
    }
  } finally {
    await rm(appDataDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
