import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// A disposable copy of the acceptance World. Use the approved illustration as a real image upload.
export async function atlasScreenshots({ launch, quit, shot, check, worldsDir }) {
  for (const theme of ['graphite', 'paper', 'chalk']) {
    const dir = join(worldsDir, 'atlas-' + theme);
    execFileSync('unzip', ['-q', 'docs/abnahme/kethra-reach-m10.zip', '-d', dir]);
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
      const button = name => page.getByRole('button', { name, exact: true });
      const heading = name => page.getByRole('heading', { name, exact: true });
      // These scenarios supply their own Maps to exercise the approved design's overlapping Markers.
      await page.evaluate(async path => {
        const request = async (method, route, body) => {
          const response = await fetch(window.wb.serverUrl + route, {
            method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
          });
          if (!response.ok) throw new Error(`${method} ${route}: ${await response.text()}`);
          return response.json();
        };
        const { id } = await request('POST', '/api/worlds/open', { path });
        const base = `/api/worlds/${id}`;
        for (const { placeId } of await request('GET', base + '/maps')) {
          await request('DELETE', `${base}/entries/${placeId}/map`);
        }
      }, world.path);
      if (theme === 'graphite') {
        await button('Atlas').click();
        await heading('No maps yet').waitFor();
        await shot(page, 'm10-empty');
        await button('Dashboard').click();
      }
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
      const fixture = await page.evaluate(async ({ path, port }) => {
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
        const at = year => ({
          kind: 'date', precision: 'exact',
          date: { granularity: 'year', value: (365 * year + Math.floor((year + 3) / 4) -
            Math.floor((year + 99) / 100) + Math.floor((year + 399) / 400)) * 86400 },
        });
        await call('PUT', base + '/entries/' + entry('The Lane Wars') + '/time-span', {
          start: at(50182), end: at(50189),
        });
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
        await call('POST', base + '/maps/' + entry('Andara Galaxy') + '/markers', { entryId: entry('Ilya Corrin'), x: .5, y: .5 });
        return { base, planet: entry('Kethra IV'), navy: entry('Kethran Navy') };
      }, { path: world.path, port: new Uint8Array(readFileSync('docs/entwuerfe/m5-bilder/port-vale.webp')) });
      await page.reload();
      await heading('Dashboard').waitFor();
      const marker = name => page.locator(`.atlas-marker[aria-label^="${name},"]`);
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
        await page.locator('.atlas-stack-item').filter({ hasText: 'Kael Corrin' }).click();
        await heading('Kael Corrin').waitFor();
        check(await marker('Kael Corrin').locator('.atlas-count').textContent() === '+2',
          'selecting an outer marker keeps the overlapping group together');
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
      if (theme === 'chalk') continue;
      if (theme === 'graphite') {
        const ended = marker('The Lane Wars');
        check(await ended.evaluate(node => {
          const style = getComputedStyle(node);
          return node.classList.contains('is-ended') && style.borderTopColor === style.color &&
            getComputedStyle(node.querySelector('.wb-type-icon')).color === style.color;
        }), 'past Events have a muted Marker label, icon and border');
        check(!await port.evaluate(node => node.classList.contains('is-ended')), 'Places keep their Marker color');
        await ended.hover();
        await shot(page, 'm10-ended-marker');
        await button('Map actions').click();
        await capture('actions');
        await page.getByRole('menuitem', { name: 'Remove map' }).click();
        const confirm = page.getByRole('dialog', { name: 'Remove map and its 12 markers?' });
        await confirm.waitFor();
        await capture('remove');
        await confirm.getByRole('button', { name: 'Cancel' }).click();
        await button('Map actions').waitFor();
      }
      if (theme === 'paper') {
        await port.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        check(await port.evaluate(el => {
          const label = el.querySelector('.atlas-name').getBoundingClientRect();
          const canvas = el.closest('.atlas-viewport').getBoundingClientRect();
          return el.matches(':focus-visible') && label.left >= canvas.left && label.right <= canvas.right;
        }), 'keyboard focus brings the marker and its label into view');
        await capture('focus');
        await button('Fit to view').click();
        await port.locator('.atlas-count').waitFor();
        await port.dblclick({ delay: 350 });
        await page.locator('.atlas-path h1').getByText('Port Vale').waitFor();
        check(true, 'the panel stays closed during a slow double-click on a fitted Map');
        continue;
      }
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
      await marker('Redbank').click();
      await heading('Redbank').waitFor();
      check(await marker('Redbank').evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.right <= el.closest('.atlas-viewport').getBoundingClientRect().right;
      }), 'the preview keeps a marker near the right edge visible');
      await page.locator('.structure-panel').getByRole('button', { name: 'Close' }).click();
      await button('Add marker…').click();
      await page.locator('.switcher input').fill('a');
      await page.locator('.switcher-list [role="option"]').nth(8).waitFor();
      await page.keyboard.press('Control+k');
      check(await page.locator('.switcher').count() === 1, 'marker search reaches beyond eight matches without a second switcher');
      await page.locator('.switcher input').fill('Neri Asko');
      await page.keyboard.press('Enter');
      await canvas.click({ position: { x: 200, y: 220 } });
      const neri = marker('Neri Asko');
      await neri.waitFor();
      const original = await neri.evaluate(node => node.style.left);
      await neri.dragTo(canvas, { targetPosition: { x: 470, y: 240 } });
      const undo = page.locator('.undo-toast').getByRole('button', { name: 'Undo' });
      await undo.waitFor();
      await page.waitForFunction(left => document.querySelector('[aria-label^="Neri Asko,"].atlas-marker')?.style.left !== left, original);
      await undo.click();
      await page.waitForFunction(left => document.querySelector('[aria-label^="Neri Asko,"].atlas-marker')?.style.left === left, original);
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

      const ilyaRow = page.locator('.wb-sidebar [data-entry-id]').filter({ hasText: 'Ilya Corrin' }).first();
      await ilyaRow.click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Show on map' }).click();
      await heading('Kethra IV').waitFor();
      const ilya = marker('Ilya Corrin');
      await page.waitForFunction(() => document.querySelector('.atlas-marker[aria-label^="Ilya Corrin,"][aria-pressed="true"]'));
      await page.locator('.title-back').click();
      await heading('Ilya Corrin').waitFor();
      await page.locator('.title-forward').click();
      await ilya.waitFor();
      check(await ilya.getAttribute('aria-pressed') === 'true', 'Show on map picks the deeper Map and Forward restores its highlight');
      await port.click();
      await heading('3 markers here').waitFor();
      await ilyaRow.click({ button: 'right' });
      await page.getByRole('menuitem', { name: 'Show on map' }).click();
      await page.waitForFunction(() => document.querySelector('.atlas-marker[aria-label^="Ilya Corrin,"][aria-pressed="true"]'));
      check(true, 'repeating Show on map brings the highlight back after selecting another Marker');
      await page.locator('.wb-side-section[data-entry-type="character"] .wb-side-head[aria-expanded="true"]').click();

      const openEntry = async name => {
        await page.keyboard.press('Control+k');
        await page.locator('.switcher input').fill(name);
        await page.keyboard.press('Enter');
        await heading(name).waitFor();
      };
      await button('Map actions').click();
      await page.getByRole('menuitem', { name: 'Remove map' }).click();
      const staleConfirm = page.getByRole('dialog', { name: 'Remove map and its 14 markers?' });
      await staleConfirm.waitFor();
      check(await page.evaluate(async ({ base, planet, navy }) => {
        const response = await fetch(window.wb.serverUrl + base + '/maps/' + planet + '/markers', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ entryId: navy, x: .9, y: .05 }),
        });
        return response.ok;
      }, fixture), 'another edit adds a Marker while Remove map is open');
      await staleConfirm.getByRole('button', { name: 'Remove map' }).click();
      await staleConfirm.waitFor({ state: 'hidden' });
      await page.getByRole('alert').getByText(/The map has changed/).waitFor();
      await button('Map actions').click();
      await page.getByRole('menuitem', { name: 'Remove map' }).click();
      const freshConfirm = page.getByRole('dialog', { name: 'Remove map and its 15 markers?' });
      await freshConfirm.getByRole('button', { name: 'Remove map' }).click();
      await heading('Add a map of Kethra IV').waitFor();

      await openEntry('Port Vale');
      await button('Show on map').click();
      const noMarker = page.getByRole('status').filter({ hasText: 'Not on any map yet' });
      await noMarker.waitFor();
      await undo.click();
      await noMarker.getByRole('button', { name: 'Dismiss' }).click();
      await page.locator('.title-back').click();
      await port.waitFor();
      await ilya.waitFor();
      check(true, 'Remove map refreshes a stale confirmation and Undo stays reachable alongside a notice');

      await openEntry('Port Vale');
      await button('Map').waitFor();
      await shot(page, 'm10-place-map');
      await button('Show on map').click();
      await heading('Kethra IV').waitFor();
      check(await port.getAttribute('aria-pressed') === 'true', 'Show on map highlights the Entry on a different Map');
      await capture('show-on-map');
      await page.locator('.title-back').click();
      await button('Map').click();
      await heading('Port Vale').waitFor();
      await button('Map actions').click();
      await page.getByRole('menuitem', { name: 'Remove map' }).click();
      await page.getByRole('dialog', { name: 'Remove map?' }).getByRole('button', { name: 'Remove map' }).click();
      await heading('Add a map of Port Vale').waitFor();
      await page.locator('.title-back').click();
      await button('Add map').waitFor();
      await page.locator('.undo-toast').getByRole('button', { name: 'Dismiss' }).click();
      await shot(page, 'm10-place-add');
      await button('Add map').click();
      await heading('Add a map of Port Vale').waitFor();
      await shot(page, 'm10-drop-map');

      const photo = 'docs/entwuerfe/m5-bilder/port-vale.webp';
      const transfer = await page.evaluateHandle(bytes => {
        const data = new DataTransfer();
        data.items.add(new File([new Uint8Array(bytes)], 'port-vale.webp', { type: 'image/webp' }));
        return data;
      }, [...readFileSync(photo)]);
      await page.locator('.atlas-drop').dispatchEvent('drop', { dataTransfer: transfer });
      await page.locator('.atlas-sheet > img').evaluate(image => image.decode());
      await button('Atlas').click();
      await heading('Port Vale').waitFor();
      await button('Map actions').click();
      const picked = page.waitForEvent('filechooser');
      await page.getByRole('menuitem', { name: 'Replace image' }).click();
      const replacement = page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/map'));
      await (await picked).setFiles('docs/entwuerfe/m10-atlas.png');
      check((await replacement).ok(), 'file chooser replaces a Map image added by drop');

      await openEntry('Harbor District');
      await button('Show on map').click();
      await noMarker.waitFor();
      await shot(page, 'm10-no-marker');
      await noMarker.getByRole('button', { name: 'Dismiss' }).click();
      await button('Atlas').click();
      await heading('Port Vale').waitFor();
      await button('Dashboard').click();
      const recent = page.locator('.dashboard-row').filter({ hasText: 'Port Vale' }).first();
      await recent.getByText(/· map ·/).waitFor();
      const today = page.locator('button.dashboard-day').last();
      check(await today.getAttribute('data-level') !== '0', 'the Activity calendar shows the day with Map changes');
      await today.hover();
      await page.getByRole('tooltip').filter({ hasText: 'Mara Vale' }).waitFor();
      await shot(page, 'm10-dashboard-map');
      check(true, 'Sidebar returns to the last Map and Dashboard names the Map change');
    } finally {
      await quit(app);
    }
  }
}
