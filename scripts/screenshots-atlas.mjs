import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// A disposable copy of the acceptance World. Use the approved illustration as a real image upload.
export async function atlasScreenshots({ launch, quit, shot, check, worldsDir }) {
  for (const theme of ['graphite', 'paper']) {
    const dir = join(worldsDir, 'atlas-' + theme);
    execFileSync('unzip', ['-q', 'docs/abnahme/kethra-reach.zip', '-d', dir]);
    const world = { name: 'Kethra Reach', path: join(dir, 'Kethra Reach') };
    const profile = join(dir, 'profile');
    mkdirSync(profile);
    writeFileSync(join(profile, 'settings.json'), JSON.stringify({
      theme, authorName: 'Mara Vale', recentWorlds: [world], lastWorldPath: world.path,
    }));
    const { app, page } = await launch({ userDataOverride: profile });
    try {
      page.setDefaultTimeout(6000);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.locator(`html[data-theme="${theme}"] .dashboard-day`).first().waitFor();
      const relief = readFileSync('docs/entwuerfe/m10-relief.js', 'utf8');
      const css = readFileSync('docs/entwuerfe/m10-atlas.css', 'utf8').split('}')[0] + '}';
      await page.addStyleTag({ content: css });
      await page.evaluate(`(() => {
        ${relief}
        const sheet = document.createElement('div');
        sheet.className = 'atlas-sheet';
        const canvas = document.createElement('canvas');
        canvas.hidden = true;
        canvas.width = mapWidth;
        canvas.height = mapHeight;
        sheet.append(canvas);
        document.body.append(sheet);
        drawRelief(canvas);
        window.relief = new Promise(resolve => canvas.toBlob(resolve));
        sheet.remove();
      })()`);
      await page.evaluate(async ({ path, port }) => {
        const call = async (method, route, body) => {
          const image = body instanceof Blob;
          const response = await fetch(window.wb.serverUrl + route, {
            method, headers: { 'content-type': image ? body.type : 'application/json' },
            body: image ? body : JSON.stringify(body),
          });
          if (!response.ok) throw new Error(route + ' ' + await response.text());
          return response.json();
        };
        const { id } = await call('POST', '/api/worlds/open', { path });
        const base = '/api/worlds/' + id;
        const entries = await call('GET', base + '/entries');
        entries.push(await call('POST', base + '/entries', { typeId: 'event', name: 'The Lane Wars' }));
        const entry = name => entries.find(e => e.name === name).id;
        const image = await call('POST', base + '/images?name=atlas.png', await window.relief);
        delete window.relief;
        const photo = await call('POST', base + '/images?name=port.webp', new Blob([port], { type: 'image/webp' }));
        await call('PUT', base + '/entries/' + entry('Port Vale') + '/image', { imageId: photo.id });
        for (const name of ['Andara Galaxy', 'Kethra System', 'Kethra IV', 'Port Vale']) {
          await call('PUT', base + '/entries/' + entry(name) + '/map', { imageId: image.id });
        }
        for (const [name, x, y] of [
          ['Port Vale', .517, .447], ['Ilya Corrin', .38, .55], ['Ashgate', .356, .35],
          ['The Lane Wars', .62, .34], ['Redbank', .643, .58], ['Saltwatch', .54, .69],
          ['West Lantern', .14, .19], ['Kael Corrin', .492, .447], ['Free Vale Front', .542, .447],
          ['Ember Quay', .363, .775], ['Blackglass', .76, .15], ['White Cairn', .87, .89],
        ]) {
          await call('POST', base + '/maps/' + entry('Kethra IV') + '/markers', { entryId: entry(name), x, y });
        }
      }, { path: world.path, port: new Uint8Array(readFileSync('docs/entwuerfe/m5-bilder/port-vale.webp')) });
      const button = name => page.getByRole('button', { name, exact: true });
      const heading = name => page.getByRole('heading', { name, exact: true });
      const marker = name => page.locator(`.atlas-marker[aria-label="${name}"]`);
      const capture = async name => {
        await page.mouse.move(0, 0);
        await page.locator('.atlas-sheet > img').evaluate(img => img.decode());
        await shot(page, 'm10-' + name);
      };
      await button('Atlas').click();
      await heading('Andara Galaxy').waitFor();
      await button('All maps').click();
      await page.locator('.atlas-maps button').filter({ hasText: 'Kethra IV' }).click();
      const port = marker('Port Vale');
      await port.locator('.atlas-count').waitFor();
      check(await page.locator('.atlas-path button').count() === 2, 'Atlas has both ancestor Maps');
      if (theme === 'graphite') {
        await port.click();
        await heading('3 markers here').waitFor();
        await capture('stack');
        await page.locator('.structure-panel').getByRole('button', { name: 'Close' }).click();
      }
      const sheet = page.locator('.atlas-sheet');
      await page.waitForFunction(() => {
        const canvas = document.querySelector('.atlas-viewport');
        const image = document.querySelector('.atlas-sheet');
        return image.clientWidth === Math.round(Math.min(canvas.clientWidth, canvas.clientHeight * 2400 / 1735));
      });
      const box = await sheet.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.wheel(0, -Math.ceil(Math.log(2400 / box.width) / .0015));
      await page.locator('.atlas-sheet > img[src*="map=1"]').waitFor();
      await port.click();
      await heading('Port Vale').waitFor();
      await page.locator('.atlas-detail img').evaluate(img => img.decode());
      if (theme === 'graphite') await capture('marker');
      await page.locator('.structure-panel').getByRole('button', { name: 'Close' }).click();
      await capture(theme);
      if (theme === 'paper') continue;
      const viewport = page.locator('.atlas-viewport');
      const start = await viewport.evaluate(el => el.scrollLeft);
      const bounds = await viewport.boundingBox();
      await page.mouse.move(bounds.x + 100, bounds.y + 100);
      await page.mouse.down();
      await page.mouse.move(bounds.x + 170, bounds.y + 100, { steps: 5 });
      await page.mouse.up();
      check(await viewport.evaluate(el => el.scrollLeft) < start, 'Atlas drag pans the image');
      await viewport.evaluate((el, left) => { el.scrollLeft = left; }, start);
      await button('All maps').click();
      await capture('maps');
      await page.keyboard.press('Escape');
      await page.locator('.atlas-page').getByRole('button', { name: /Not on map yet/ }).click();
      const region = page.locator('.atlas-list li').filter({ hasText: 'Ashfall Region' });
      await region.waitFor();
      await capture('places');
      const canvas = page.locator('.atlas-viewport');
      await region.dragTo(canvas, { targetPosition: { x: 150, y: 170 } });
      await marker('Ashfall Region').waitFor();
      await region.waitFor({ state: 'hidden' });
      await page.locator('.structure-panel').getByRole('button', { name: 'Close' }).click();
      await button('Add marker…').click();
      await page.locator('.switcher input').fill('Neri Asko');
      await page.keyboard.press('Enter');
      await canvas.click({ position: { x: 200, y: 220 } });
      const neri = marker('Neri Asko');
      await neri.waitFor();
      const original = await neri.evaluate(node => node.style.left);
      await neri.dragTo(canvas, { targetPosition: { x: 470, y: 240 } });
      const undo = page.locator('.undo-toast').getByRole('button', { name: 'Undo' });
      await undo.waitFor();
      await page.waitForFunction(left => document.querySelector('[aria-label="Neri Asko"].atlas-marker')?.style.left !== left, original);
      await undo.click();
      await page.waitForFunction(left => document.querySelector('[aria-label="Neri Asko"].atlas-marker')?.style.left === left, original);
      await neri.click({ button: 'right' });
      await page.getByText('Remove marker', { exact: true }).click();
      await neri.waitFor({ state: 'hidden' });
      await undo.click();
      await neri.waitFor();
      await port.dblclick();
      await page.locator('.atlas-path h1').getByText('Port Vale').waitFor();
      await page.locator('.title-back').click();
      await port.waitFor();
      await page.locator('.title-forward').click();
      await page.locator('.atlas-path h1').getByText('Port Vale').waitFor();
      await page.locator('.atlas-path').getByText('Kethra IV').click();
      await marker('Ilya Corrin').dblclick();
      await heading('Ilya Corrin').waitFor();
      check(true, 'Atlas placement, move, remove, Undo, double-click, history and path');
    } finally {
      await quit(app);
    }
  }
}
