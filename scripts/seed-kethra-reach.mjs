// npm run seed:kethra-reach -- /path/to/parent
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createServer } from 'vite';
import sharp from 'sharp';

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
      const { world, ids } = await seedKethraReach(request, parentDir);
      const base = `/api/worlds/${world.id}`;
      // Simple, locally generated placeholders; uploads use the same path as real images.
      const upload = async (label, color) => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="${color}"/><circle cx="400" cy="220" r="130" fill="#819ca5"/><text x="400" y="450" text-anchor="middle" fill="white" font-family="sans-serif" font-size="36">${label}</text></svg>`;
        const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
        const response = await fetch(`${server.url}${base}/images?name=${encodeURIComponent(label + '.png')}`, {
          method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'image/png' }, body: bytes,
        });
        if (!response.ok) throw new Error(`Image upload: ${response.status} ${await response.text()}`);
        return (await response.json()).id;
      };
      const images = {};
      const secondPlanet = await request('POST', `${base}/entries`, { name: 'Varn Prime', typeId: 'place' });
      ids.set('Varn Prime', secondPlanet.id);
      await request('PUT', `${base}/entries/${secondPlanet.id}/fields/place.place-kind`, { value: ['place-kind.planet'] });
      for (const [name, color] of [['Ilya Corrin', '#394b5a'], ['Alys Venn', '#514a61'], ['Kethra IV', '#344c59'], ['Varn Prime', '#435263'], ['Kethran Republic', '#4d5a50'], ['Varn Protectorate', '#5a504d']]) {
        images[name] = await upload(name, color);
        await request('PUT', `${base}/entries/${ids.get(name)}/image`, { imageId: images[name] });
      }
      const planet = await request('GET', `${base}/entries/${ids.get('Kethra IV')}`);
      await request('PUT', `${base}/entries/${ids.get('Kethra IV')}/text`, { text: { type: 'doc', content: [
        ...planet.text.content,
        { type: 'inlineImage', attrs: { imageId: images['Kethra IV'], size: 'small', caption: 'Kethra IV from orbit' } },
        { type: 'inlineImage', attrs: { imageId: images['Kethran Republic'], size: 'medium', caption: '' } },
        { type: 'inlineImage', attrs: { imageId: images['Ilya Corrin'], size: 'full', caption: '' } },
      ] } });
      for (const name of ['Old survey notes', 'Discarded beacon']) {
        const entry = await request('POST', `${base}/entries`, { name, typeId: 'note' });
        await request('POST', `${base}/entries/${entry.id}/trash`);
      }
      console.log(world.path);
    } finally {
      await server.stop();
    }
  } finally {
    await rm(appDataDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
