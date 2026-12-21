import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Exercise the original M10 map flows with the current ZIP and replacement image.
export async function kethraAtlasScreenshots({ launch, quit, shot, check, worldsDir }) {
  const dir = join(worldsDir, 'kethra-atlas');
  execFileSync('unzip', ['-q', 'docs/abnahme/kethra-reach.zip', '-d', dir]);
  const world = { name: 'Kethra Reach', path: join(dir, 'Kethra Reach') };
  // M10 expects all original markers, including the Discarded example added in M12.
  const db = new DatabaseSync(join(world.path, 'world.sqlite'));
  try {
    db.exec('UPDATE world SET canon_status_enabled = 0');
  } finally {
    db.close();
  }
  const profile = join(dir, 'profile');
  mkdirSync(profile);
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({
    theme: 'graphite', authorName: 'Mara', recentWorlds: [world], lastWorldPath: world.path,
  }));

  let { app, page } = await launch({ userDataOverride: profile });
  try {
    const button = name => page.getByRole('button', { name, exact: true });
    const menuItem = name => page.getByRole('menuitem', { name, exact: true });
    const heading = name => page.getByRole('heading', { name, exact: true });
    const marker = name => page.locator(`.atlas-marker[aria-label^="${name},"]`);
    const sheet = () => page.locator('.atlas-sheet');
    const mapImage = () => sheet().locator('> img');
    const decodeMap = async () => {
      await mapImage().waitFor();
      await mapImage().evaluate(img => img.decode());
    };
    const capture = async name => {
      await page.mouse.move(0, 0);
      await decodeMap();
      await shot(page, 'm10.4-' + name);
    };
    const openEntry = async name => {
      await page.keyboard.press('Control+k');
      const switcher = page.locator('.switcher');
      await switcher.locator('input').fill(name);
      await switcher.getByRole('option', { name: new RegExp(name) }).first().click();
      await heading(name).waitFor();
    };
    const position = name => marker(name).evaluate(el => [
      Number((parseFloat(el.style.left) / parseFloat(el.parentElement.style.width)).toFixed(5)),
      Number((parseFloat(el.style.top) / parseFloat(el.parentElement.style.height)).toFixed(5)),
    ].join(','));
    const city = 'Port Vale';
    const planet = 'Kethra IV';
    const places = ['Kethra Sector', 'Kethra System', planet, city];
    const missing = ['Varn System', 'Drift Station', 'Ashfall Region', 'Harbor District'];

    await page.setViewportSize({ width: 1440, height: 900 });
    await heading('Dashboard').waitFor();
    await button('Atlas').click();
    for (const [index, place] of places.entries()) {
      if (index > 0) await marker(place).dblclick();
      await heading(place).waitFor();
      const unplaced = page.locator('.atlas-list li');
      await page.getByRole('button', { name: /Not on map yet/ }).click();
      await unplaced.getByText(missing[index], { exact: true }).waitFor();
      check(await unplaced.count() === 1, `${place} has exactly one direct Place left to map`);
      await capture(['sector', 'system', 'planet', 'city'][index]);
    }

    await button('All maps').click();
    check(await page.locator('.atlas-maps button').count() === 4, 'the shipped ZIP opens with exactly four Maps');
    await page.keyboard.press('Escape');
    await page.locator('.atlas-path').getByText(planet, { exact: true }).click();
    await heading(planet).waitFor();
    const box = await sheet().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -Math.ceil(Math.log(8192 / box.width) / .0015) - 30);
    const largeImage = sheet().locator('> img[src*="map=1"]');
    await largeImage.waitFor();
    check(await largeImage.evaluate(async img => {
      await img.decode();
      return img.naturalWidth === 8192;
    }), 'the 9000px original opens at high zoom with an 8192px Map Version');
    await button('Fit to view').click();

    const planetMarkers = [city, 'Ilya Corrin', 'Aren Corrin', 'Blackglass Reach', 'Halcyon Gate'];
    const positions = names => Promise.all(names.map(position));
    const before = await positions(planetMarkers);
    const replace = page.waitForResponse(response => response.request().method() === 'PUT'
      && new URL(response.url()).pathname.endsWith('/map'));
    const chooseFile = page.waitForEvent('filechooser');
    await button('Map actions').click();
    await menuItem('Replace image').click();
    await (await chooseFile).setFiles('docs/abnahme/kethra-iv-survey.webp');
    const replacement = await replace;
    check(replacement.ok(), 'Replace image saves the replacement');
    const { image: { id: imageId } } = await replacement.json();
    const replacementImage = () => mapImage().and(page.locator(`img[src*="/images/${imageId}"]`));
    await replacementImage().evaluate(img => img.decode());
    check(JSON.stringify(await positions(planetMarkers)) === JSON.stringify(before),
      'Replace image preserves every Marker’s relative position');
    await capture('replacement');

    const move = page.waitForResponse(response => response.ok() && response.request().method() === 'PATCH'
      && response.url().includes('/markers/'));
    await marker(city).dragTo(sheet(), { targetPosition: { x: 470, y: 250 } });
    const { x, y } = await (await move).json();
    const moved = [Number(x.toFixed(5)), Number(y.toFixed(5))].join(',');
    check(moved !== before[0], 'dragging a Marker saves a new position');
    await quit(app);
    ({ app, page } = await launch({ userDataOverride: profile }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await heading('Dashboard').waitFor();
    await openEntry(city);
    await button('Show on map').click();
    await heading(planet).waitFor();
    await page.locator('.atlas-marker[aria-label^="Port Vale,"][aria-pressed="true"]').waitFor();
    check(await position(city) === moved, 'Restart preserves the moved Marker and Show on map highlights it');
    await capture('show-on-map');

    await page.getByRole('button', { name: /Not on map yet/ }).click();
    const ashfall = page.locator('.atlas-list li').filter({ hasText: 'Ashfall Region' });
    await ashfall.dragTo(sheet(), { targetPosition: { x: 324, y: 368 } });
    await marker('Ashfall Region').waitFor();
    await ashfall.waitFor({ state: 'hidden' });
    const remainingMarkers = [...planetMarkers, 'Ashfall Region'];
    const beforeRemove = await positions(remainingMarkers);
    await button('Map actions').click();
    await menuItem('Remove map').click();
    const removing = page.getByRole('dialog', { name: 'Remove map and its 6 markers?' });
    await capture('remove');
    await removing.getByRole('button', { name: 'Remove map', exact: true }).click();
    await heading('Add a map of Kethra IV').waitFor();
    await button('Undo').click();
    await replacementImage().evaluate(img => img.decode());
    check(JSON.stringify(await positions(remainingMarkers)) === JSON.stringify(beforeRemove),
      'Undo restores the replacement image and every Marker’s position');

    await openEntry(city);
    await button('More actions').click();
    await menuItem('Move to trash').click();
    await button('Atlas').click();
    await heading(planet).waitFor();
    await marker(city).waitFor({ state: 'hidden' });
    await button('All maps').click();
    await page.locator('.atlas-maps').getByText(city, { exact: true }).waitFor({ state: 'hidden' });
    await page.keyboard.press('Escape');
    await page.locator('.wb-world').click();
    await menuItem('Trash (4)').click();
    const trashedCity = page.getByRole('row').filter({ hasText: city });
    await trashedCity.getByRole('button', { name: 'Restore', exact: true }).waitFor();
    await shot(page, 'm10.4-trash');
    await trashedCity.getByRole('button', { name: 'Restore', exact: true }).click();
    await button('Atlas').click();
    await marker(city).dblclick();
    await heading(city).waitFor();
    await marker('Market District').waitFor();
    check(true, 'Trash hides the Map and incoming Marker, and Restore brings both back');
  } finally {
    await quit(app);
  }
}
