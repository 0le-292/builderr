// node scripts/seed-kethra-atlas.mjs <unpacked M9 Kethra Reach folder> <replacement.webp>
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { loadKethraFixture } from './seed-kethra-reach.mjs';

const sector = 'Kethra Sector';
const system = 'Kethra System';
const planet = 'Kethra IV';
const city = 'Port Vale';

const grid = (color, step) => `<defs><pattern id="grid" width="${step}" height="${step}" patternUnits="userSpaceOnUse">
  <path d="M${step} 0H0V${step}" fill="none" stroke="${color}" stroke-width="1"/></pattern></defs>
  <rect width="1000" height="600" fill="url(#grid)"/>`;

function starfield() {
  let state = 1403;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return Array.from({ length: 235 }, () =>
    `<circle cx="${(next() * 1000).toFixed(2)}" cy="${(next() * 600).toFixed(2)}"
      r="${(.35 + next() * 1.15).toFixed(2)}" fill="#d9e8ff" opacity="${(.2 + next() * .6).toFixed(2)}"/>`).join('');
}

function sheet({ title, legend, background, width, height, ink = '#d1e2eb', drawing }) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 1000 600" preserveAspectRatio="none">
    <rect width="1000" height="600" fill="${background}"/>
    ${drawing}
    <rect x="18" y="18" width="964" height="564" fill="none" stroke="${ink}" stroke-opacity=".45"/>
    <g fill="${ink}" font-family="monospace">
      <text x="37" y="58" font-size="21" letter-spacing="3">${title}</text>
      <text x="37" y="556" font-size="12" letter-spacing="2">${legend}</text>
      <text x="931" y="74" font-size="13" text-anchor="middle">N</text>
      <path d="M931 85l-9 24 9-5 9 5Z"/>
    </g>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 87 });
}

const sectorArt = grid('#213b53', 60) + starfield() + `
  <path d="M40 435Q190 370 280 204T573 67Q773 78 826 192T965 320" fill="none" stroke="#326172" stroke-width="40" opacity=".3"/>
  <path d="M120 467L331 223 636 258 794 368 895 229M331 223L542 439 794 368" fill="none" stroke="#6b9ea8" stroke-dasharray="7 9"/>
  <g fill="#ceecd9" stroke="#6ca9b9" stroke-width="2">
    <circle cx="331" cy="223" r="5"/><circle cx="636" cy="258" r="7"/><circle cx="794" cy="368" r="5"/>
    <circle cx="120" cy="467" r="4"/><circle cx="542" cy="439" r="4"/><circle cx="895" cy="229" r="4"/>
  </g><circle cx="636" cy="258" r="28" fill="none" stroke="#7899b1" stroke-dasharray="2 6"/>`;

const systemArt = starfield() + `
  <g fill="none" stroke="#587589" transform="rotate(-15 438 310)">
    <ellipse cx="438" cy="310" rx="100" ry="56"/><ellipse cx="438" cy="310" rx="190" ry="106"/>
    <ellipse cx="438" cy="310" rx="309" ry="166"/><ellipse cx="438" cy="310" rx="442" ry="227"/>
    <ellipse cx="438" cy="310" rx="456" ry="243" stroke-dasharray="2 8"/>
  </g>
  <circle cx="438" cy="310" r="42" fill="#b88045" opacity=".32"/>
  <circle cx="438" cy="310" r="27" fill="#f3d09a"/>
  <circle cx="527" cy="260" r="6" fill="#cd9b72"/><circle cx="275" cy="254" r="9" fill="#91a2ae"/>
  <circle cx="726" cy="195" r="22" fill="#629eaa"/><path d="M709 184q20 13 29 28" fill="none" stroke="#b9d1c7" stroke-width="5"/>`;

function planetArt(survey) {
  const land = survey ? '#4f7179' : '#9d8061';
  const upland = survey ? '#77918c' : '#c1a17b';
  return grid(survey ? '#333f56' : '#2d4853', 50) + `
    <path d="M31 256Q104 163 217 162L297 94 451 112 543 78 682 122 793 93 948 154 926 257 950 337 861 419 752 412 649 494 480 499 389 444 297 472 197 411 91 409 35 326Z" fill="${land}" stroke="${upland}" stroke-width="4"/>
    <path d="M86 261Q211 162 356 155T625 139Q750 165 877 141L920 173 829 245 710 236 638 316 527 364 441 411 341 378 235 393 125 332Z" fill="${upland}"/>
    <path d="M470 600Q481 516 555 463T596 354Q593 309 554 272T502 219Q476 194 488 147L536 101Q538 163 569 190T628 247Q678 304 660 351T626 437Q581 524 651 600Z" fill="${survey ? '#20334c' : '#254554'}"/>
    <g fill="none" stroke="${survey ? '#c1ba92' : '#e5cbaa'}" opacity=".75">
      <path d="M94 258Q230 168 378 188T478 199M124 277Q240 190 352 217T493 226M149 298Q259 220 348 246T519 253M181 321Q256 245 360 275T533 288M205 345Q297 273 394 317T566 314"/>
      <path d="M661 178Q717 135 808 171T897 196M668 200Q736 167 800 198T886 212M675 222Q754 197 827 224M685 275Q745 242 811 270T910 259M695 307Q776 274 855 305T930 288M696 338Q775 312 831 335T925 321M692 370Q765 344 816 367T900 355"/>
    </g>
    <path d="M331 218Q403 263 556 272Q672 450 802 362" fill="none" stroke="${survey ? '#ffc06e' : '#634b3b'}" stroke-width="2" stroke-dasharray="6 5"/>
    <circle cx="556" cy="272" r="7" fill="${survey ? '#ffc06e' : '#f1dab9'}"/>`;
}

const cityArt = grid('#31484a', 36) + `
  <path d="M25 92H742V183H676V268H748V397H841V493H976V577H25Z" fill="#667971"/>
  <g fill="#394f49" stroke="#829384" stroke-width="4">
    <path d="M80 137H295V252H80ZM332 137H600V252H332ZM80 284H295V410H80ZM332 284H547V410H332ZM582 302H703V405H582ZM90 445H289V543H90ZM328 445H498V536H328ZM529 445H780V540H529Z"/>
  </g>
  <g stroke="#c3b191" stroke-width="6" fill="none">
    <path d="M32 266H680M312 94V568M32 428H789M565 267V431M616 94V268"/>
    <path d="M678 212H823V248H678M744 334H878V369H746M835 445H947V473H837"/>
  </g>
  <path d="M766 95L870 155 893 279 981 352" fill="none" stroke="#8db0ad" stroke-dasharray="6 7"/>
  <rect x="408" y="320" width="68" height="48" rx="6" fill="#a2a57f"/><circle cx="442" cy="344" r="13" fill="#648a86"/>`;

const maps = [
  { place: sector, title: 'KETHRA SECTOR', legend: 'ANDARA SURVEY / JUMP LANES', background: '#14283e', width: 1800, height: 1080,
    drawing: sectorArt, markers: [[system, .636, .43], ['Ilya Corrin', .331, .372]] },
  { place: system, title: 'KETHRA SYSTEM', legend: 'ORBITAL SURVEY / KETHRA PRIMARY', background: '#151e35', width: 1800, height: 1080,
    drawing: systemArt, markers: [[planet, .726, .325]] },
  { place: planet, title: 'KETHRA IV', legend: 'SURFACE SURVEY / RELIEF', background: '#203541', width: 9000, height: 5400,
    drawing: planetArt(false), markers: [[city, .556, .453], ['Ilya Corrin', .331, .363], ['Aren Corrin', .8, .37],
      ['Blackglass Reach', .795, .61], ['Halcyon Gate', .27, .73]] },
  { place: city, title: 'PORT VALE', legend: 'MUNICIPAL SURVEY / STREETS AND QUAYS', background: '#233e47', width: 1800, height: 1080,
    drawing: cityArt, markers: [['Market District', .442, .573]] },
];

if (process.argv.length !== 4) throw new Error('Provide an unpacked M9 Kethra Reach folder and a replacement image path.');
const worldPath = resolve(process.argv[2]);
const database = new DatabaseSync(join(worldPath, 'world.sqlite'), { readOnly: true });
const mara = database.prepare('SELECT id FROM author_list WHERE name = ?').get('Mara');
database.close();
if (!mara) throw new Error('The seed requires the M9 acceptance fixture with its existing authors.');

const profile = await mkdtemp(join(tmpdir(), 'wb-kethra-atlas-'));
try {
  await writeFile(join(profile, 'settings.json'), JSON.stringify({ authorId: mara.id, authorName: 'Mara' }));
  const { startServer } = await loadKethraFixture();
  const token = randomBytes(32).toString('hex');
  const server = await startServer({ appDataDir: profile, defaultWorldsDir: dirname(worldPath), token });
  try {
    const request = async (method, path, body) => {
      const binary = Buffer.isBuffer(body);
      const response = await fetch(server.url + path, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': binary ? 'image/webp' : 'application/json' },
        body: binary || body === undefined ? body : JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
      return response.status === 204 ? undefined : response.json();
    };
    const world = await request('POST', '/api/worlds/open', { path: worldPath });
    const base = `/api/worlds/${world.id}`;
    const entries = await request('GET', base + '/entries');
    const ids = new Map(entries.map(({ name, id }) => [name, id]));
    if (world.name !== 'Kethra Reach' || ids.has(sector) || (await request('GET', base + '/maps')).length) {
      throw new Error('Use a fresh copy of the M9 Kethra Reach acceptance fixture.');
    }
    const id = name => {
      const value = ids.get(name);
      if (!value) throw new Error(`Fixture entry is missing: ${name}`);
      return value;
    };
    const locatedIn = (name, parent, replace = false) => request('POST', base + '/relations', {
      typeId: 'located-in', sourceId: id(name), targetId: id(parent), replace,
    });
    for (const [name, kind, parent] of [
      [sector, 'sector', 'Andara Galaxy'], ['Varn System', 'system', sector],
      ['Drift Station', 'station', system], ['Market District', 'district', city],
    ]) {
      const entry = await request('POST', base + '/entries', { name, typeId: 'place' });
      ids.set(name, entry.id);
      await request('PUT', `${base}/entries/${entry.id}/fields/place.place-kind`, { value: [`place-kind.${kind}`] });
      await locatedIn(name, parent);
    }
    await locatedIn(system, sector, true);

    for (const map of maps) {
      const name = encodeURIComponent(map.place + '.webp');
      const image = await request('POST', `${base}/images?name=${name}`, await sheet(map).toBuffer());
      await request('PUT', `${base}/entries/${id(map.place)}/map`, { imageId: image.id, expected: null });
    }
    for (const { place, markers } of maps) {
      for (const [entry, x, y] of markers) {
        await request('POST', `${base}/maps/${id(place)}/markers`, { entryId: id(entry), x, y });
      }
    }
    await sheet({ ...maps[2], legend: 'SURFACE SURVEY / ALTERNATE PALETTE', background: '#26374d',
      width: 1800, height: 1200, drawing: planetArt(true) }).toFile(resolve(process.argv[3]));
  } finally {
    await server.stop();
  }
} finally {
  await rm(profile, { recursive: true, force: true });
}
