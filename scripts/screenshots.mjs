// Starts the built app (npm run build first), clicks through the M1.1 to M1.3 flows and
// saves screenshots to screenshots/. Runs in the cloud with a virtual display
// (xvfb-run), never on the author's PC. Usage: xvfb-run -a npm run screenshots
import { _electron as electron } from 'playwright-core';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const outDir = join(process.cwd(), process.env.WB_SHOTS_DIR ?? 'screenshots');
mkdirSync(outDir, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'wb-shot-user-'));
const worldsDir = mkdtempSync(join(tmpdir(), 'wb-shot-worlds-'));
const env = { ...process.env, WB_USER_DATA: userData, WB_WORLDS_DIR: join(worldsDir, 'Worldbuilding') };
delete env.ELECTRON_RENDERER_URL;

const launch = async () => {
  const app = await electron.launch({ args: ['--no-sandbox', '.'], env });
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => document.fonts.ready);
  return { app, page };
};
const shot = async (page, name) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(outDir, `${name}.png`) });
  console.log('saved', name);
};
const check = (cond, msg) => {
  if (!cond) throw new Error(`Check failed: ${msg}`);
  console.log('ok', msg);
};

try {
  // 1. First start: name
  let { app, page } = await launch();
  await page.getByText('Welcome to Worldbuilding').waitFor();
  await shot(page, '01-welcome');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Enter a name').waitFor();
  await page.getByLabel('Your name').fill('Mara');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 2. Start screen, empty
  await page.getByText('No worlds yet').waitFor();
  await shot(page, '02-start-empty');

  // 3. Create world, with a mistake first
  await page.getByRole('button', { name: 'Create world' }).click();
  await page.getByLabel('Name').fill('Andara Reach');
  await page.getByLabel('Present').fill('50.21');
  await page.getByLabel('Era suffix').fill('GZ');
  await page.getByRole('dialog').getByRole('button', { name: 'Create world' }).click();
  await page.getByText('Enter a whole year').waitFor();
  await shot(page, '03-create-world-error');
  await page.getByLabel('Present').fill('50.214');
  await shot(page, '04-create-world');
  await page.getByRole('dialog').getByRole('button', { name: 'Create world' }).click();

  // 4. World open
  await page.locator('.shell-world-title', { hasText: 'Andara Reach' }).waitFor();
  check((await page.locator('.shell-world-meta').textContent()) === 'Present 50214 GZ', 'present shown with era suffix');
  check((await page.title()) === 'Andara Reach – Worldbuilding', 'window title shows world');
  await shot(page, '05-world');
  await page.locator('.wb-world').click();
  await shot(page, '06-world-menu');
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await page.getByLabel('Present').fill('50220');
  await shot(page, '07-world-settings');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.locator('.settings-saved').waitFor();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByText('Present 50220 GZ').waitFor();
  check(true, 'present changed in world settings');

  // 5. Close the app with the world open, start again: world opens by itself
  await app.close();
  ({ app, page } = await launch());
  await page.locator('.shell-world-title', { hasText: 'Andara Reach' }).waitFor();
  check((await page.locator('.shell-world-meta').textContent()) === 'Present 50220 GZ', 'world reopened after restart with saved settings');

  // --- M1.2: entries, types, aliases, favorites, trash, panels, writing mode ---
  const bar = page.locator('.shell-bar');
  const newEntry = async (name, type) => {
    await bar.getByRole('button', { name: 'New entry' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('radio', { name: type }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
    await page.locator('.entry-title-button', { hasText: name }).waitFor();
  };
  await page.getByText('This world has no entries yet').waitFor();
  await shot(page, '11-world-empty');

  await bar.getByRole('button', { name: 'New entry' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
  await page.getByRole('dialog').getByText('Enter a name').waitFor();
  await page.getByLabel('Name').fill('Ilya Corin');
  await page.getByRole('radio', { name: 'Character' }).click();
  await shot(page, '12-new-entry');
  await page.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
  await page.locator('.entry-title-button', { hasText: 'Ilya Corin' }).waitFor();
  check((await page.locator('.wb-entry-meta').textContent()) === 'Last edited by Mara, just now', 'entry remembers who edited it');

  // Rename by clicking the title
  await page.locator('.entry-title-button').click();
  await page.locator('.entry-title-input').fill('Ilya Corrin');
  await shot(page, '13-rename');
  await page.locator('.entry-title-input').press('Enter');
  await page.locator('.entry-title-button', { hasText: 'Ilya Corrin' }).waitFor();
  check((await page.locator('.wb-side-entry.is-selected').textContent()) === 'Ilya Corrin', 'sidebar shows the new name');

  // Aliases, with a mistake first
  await page.getByRole('button', { name: 'Add alias' }).click();
  await page.getByLabel('Also known as').fill('ilya corrin');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText("An alias cannot be the same as the entry's name").waitFor();
  await shot(page, '14-alias-error');
  await page.getByLabel('Also known as').fill('The Ashen Pilot');
  await page.locator('.alias-actions').getByRole('button', { name: 'Add alias' }).click();
  await page.getByLabel('Also known as').nth(1).fill('Corrin-7');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('The Ashen Pilot, Corrin-7').waitFor();
  check(true, 'aliases saved');

  // Favorite and a few more entries of other types
  await page.getByRole('button', { name: 'Add to favorites' }).click();
  await page.getByRole('button', { name: 'Remove from favorites' }).waitFor();
  await newEntry('Aren Corrin', 'Character');
  await newEntry('Kethran Navy', 'Organization');
  await newEntry('Siege of Halcyon Gate', 'Event');
  await newEntry('Act II: the betrayal', 'Note');
  await newEntry('Kethra IV', 'Place');
  await page.getByRole('button', { name: 'Add to favorites' }).click();
  await page.locator('.wb-side-fav', { hasText: 'Kethra IV' }).waitFor();
  await page.locator('.wb-side-entry', { hasText: 'Ilya Corrin' }).click();
  await page.locator('.entry-title-button', { hasText: 'Ilya Corrin' }).waitFor();
  const favs = (await page.locator('.wb-side-fav').allTextContents()).map((x) => x.trim()).join('|');
  check(favs === 'Ilya Corrin|Kethra IV', `favorites listed at the top (${favs})`);
  await shot(page, '15-entry');

  // Side panels fold away and stay folded after a restart
  await bar.getByRole('button', { name: 'Toggle fields' }).click();
  await shot(page, '16-panel-closed');
  await bar.getByRole('button', { name: 'Toggle sidebar' }).click();
  await shot(page, '17-sidebar-closed');
  await page.getByRole('button', { name: 'Writing mode' }).click();
  await page.getByRole('button', { name: 'Exit writing mode' }).waitFor();
  check((await page.locator('.wb-sidebar').count()) === 0 && (await page.locator('.shell-bar header, header.shell-bar').count()) === 0, 'writing mode shows only the text');
  await shot(page, '18-writing-mode');
  await page.getByRole('button', { name: 'Exit writing mode' }).click();

  await app.close();
  ({ app, page } = await launch());
  await page.locator('.shell-world-title', { hasText: 'Andara Reach' }).waitFor();
  check((await page.locator('.wb-sidebar').count()) === 0, 'closed sidebar remembered after restart');
  await page.locator('.shell-bar').getByRole('button', { name: 'Toggle sidebar' }).click();
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  check((await page.locator('.entry-panel').count()) === 0, 'closed fields column remembered after restart');
  await page.locator('.shell-bar').getByRole('button', { name: 'Toggle fields' }).click();
  check((await page.locator('.wb-entry-aliases').textContent()).includes('The Ashen Pilot, Corrin-7'), 'aliases still there after restart');

  // Trash with undo
  await page.locator('.wb-side-row', { hasText: 'Characters' }).click();
  await page.locator('.wb-side-row', { hasText: 'Characters' }).click();
  await page.locator('.wb-side-entry', { hasText: 'Aren Corrin' }).click();
  await page.getByRole('button', { name: 'More actions' }).click();
  await shot(page, '19-more-menu');
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  await page.getByText('Aren Corrin was moved to the trash').waitFor();
  check((await page.locator('.wb-side-entry', { hasText: 'Aren Corrin' }).count()) === 0, 'trashed entry left the sidebar');
  await shot(page, '20-trashed');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.locator('.entry-title-button', { hasText: 'Aren Corrin' }).waitFor();
  check(true, 'undo brings the entry back');
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await page.locator('.wb-world').click();
  await page.getByRole('menuitem', { name: 'Switch world' }).click();
  await page.getByText('Recent worlds').waitFor();
  await page.getByRole('button', { name: /Open Andara Reach/ }).click();
  await page.getByText('Recently edited').waitFor();
  check((await page.locator('.start-world-name').count()) === 5, 'home lists the five remaining entries');
  await shot(page, '21-world-home');

  // --- M1.3: templates, fields, own types, place kinds ---
  const row = (label) => page.locator('.wb-field-row', { has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) });
  const typeValue = async (label, text) => {
    await page.getByRole('button', { name: `Edit ${label}` }).click();
    await page.getByRole('textbox', { name: label }).fill(text);
    await page.getByRole('textbox', { name: label }).press('Enter');
  };
  await page.locator('.wb-side-fav', { hasText: 'Kethra IV' }).click();
  await page.locator('.entry-title-button', { hasText: 'Kethra IV' }).waitFor();
  const shown = (await page.locator('.wb-field-row dt').allTextContents()).join('|');
  check(shown === 'Kind|Climate|Gravity|Population', `place shows its start template (${shown})`);
  await page.getByRole('button', { name: 'Edit Kind' }).click();
  await page.getByRole('menuitemradio', { name: 'Planet' }).click();
  await typeValue('Climate', 'Cold desert, thin air');
  await typeValue('Gravity', '0,8');
  await typeValue('Population', '1200000');
  await row('Population').getByText('1,200,000').waitFor();
  check((await row('Gravity').locator('dd').textContent()).trim() === '0.8 g', 'number with decimal comma and unit');
  check((await row('Kind').locator('dd').textContent()).trim() === 'Planet', 'kind picked from the place kinds');
  await page.getByRole('button', { name: 'Edit Population' }).click();
  await page.getByRole('textbox', { name: 'Population' }).fill('lots');
  await page.getByRole('textbox', { name: 'Population' }).press('Enter');
  await page.getByText('Enter a number, e.g. 1200 or 0.8').waitFor();
  await shot(page, '23-field-error');
  await page.getByRole('textbox', { name: 'Population' }).press('Escape');

  // "+": an extra field, and one with "show on all places"
  const addField = async (name, kind, onAll) => {
    await page.locator('.wb-fields').getByRole('button', { name: 'Add field' }).click();
    await page.getByRole('group', { name: 'New field' }).getByLabel('Name').fill(name);
    await page.getByRole('radio', { name: kind }).click();
    if (onAll) await page.getByLabel('Show on all places').check();
  };
  await addField('Moons', 'Number', false);
  await page.getByRole('group', { name: 'New field' }).getByRole('button', { name: 'Add field' }).click();
  await typeValue('Moons', '2');
  await addField('Discovered by', 'Text', true);
  await shot(page, '24-add-field');
  await page.getByRole('group', { name: 'New field' }).getByRole('button', { name: 'Add field' }).click();
  await typeValue('Discovered by', 'Survey ship Halcyon');
  await row('Discovered by').getByText('Survey ship Halcyon').waitFor();
  await shot(page, '22-fields');

  // Several choices at once
  await page.locator('.wb-side-row', { hasText: 'Organizations' }).click();
  await page.locator('.wb-side-entry', { hasText: 'Kethran Navy' }).click();
  await page.getByRole('button', { name: 'Edit Categories' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Military' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Government' }).click();
  await row('Categories').getByText('Government, Military').waitFor();
  await shot(page, '25-choice-multiple');
  await page.keyboard.press('Escape');

  // Settings: the Place template, delete a field (values stay), own type, place kinds
  await page.locator('.wb-sidebar-foot').getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('tab', { name: 'Types and templates' }).click();
  await page.locator('.settings-type-rows .wb-side-row', { hasText: 'Place' }).first().click();
  await page.getByRole('button', { name: 'Move Discovered by up' }).click();
  await page.locator('.settings-field-name').nth(3).filter({ hasText: 'Discovered by' }).waitFor();
  check(true, 'template field moved up');
  await shot(page, '26-settings-template');
  await page.getByRole('button', { name: 'More for Gravity' }).click();
  await page.getByRole('menuitem', { name: 'Delete field' }).click();
  await shot(page, '27-delete-field');
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'New type' }).click();
  await page.getByLabel('Name').fill('Starship class');
  await page.getByRole('radio', { name: 'Vehicle' }).click();
  await shot(page, '28-new-type');
  await page.getByRole('button', { name: 'Create type' }).click();
  await page.locator('.settings-template-title', { hasText: 'Starship class' }).waitFor();
  check((await page.locator('.settings-template-meta').textContent()) === 'Own type, based on Vehicle', 'own type built on vehicle');
  await shot(page, '29-own-type');
  await page.getByRole('tab', { name: 'Place kinds' }).click();
  await page.getByLabel('Add option').fill('Asteroid belt');
  await page.getByLabel('Add option').press('Enter');
  await page.getByRole('button', { name: 'Asteroid belt', exact: true }).waitFor();
  await shot(page, '30-place-kinds');
  await page.getByRole('button', { name: 'Close settings' }).click();

  // The deleted Gravity is still on Kethra IV, now as an extra field; the own type works for entries
  await page.locator('.wb-side-fav', { hasText: 'Kethra IV' }).click();
  await row('Gravity').waitFor();
  check((await row('Gravity').locator('dd').textContent()).trim() === '0.8 g', 'value of a deleted template field kept as extra field');
  await page.locator('.shell-bar').getByRole('button', { name: 'New entry' }).click();
  await page.getByLabel('Name').fill('Vigilant');
  await page.getByRole('radio', { name: 'Starship class' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
  await page.locator('.entry-title-button', { hasText: 'Vigilant' }).waitFor();
  check((await page.locator('.wb-field-row dt').allTextContents()).join('|') === 'Class|Crew|Length|Armed', 'own type starts with the vehicle template');
  await shot(page, '31-own-type-entry');

  // Everything is still there after a restart
  await app.close();
  ({ app, page } = await launch());
  await page.locator('.wb-side-fav', { hasText: 'Kethra IV' }).click();
  await row('Discovered by').getByText('Survey ship Halcyon').waitFor();
  check((await row('Population').locator('dd').textContent()).trim() === '1,200,000', 'field values still there after restart');

  // 6. Switch world: start screen with recent list
  await page.locator('.wb-world').click();
  await page.getByRole('menuitem', { name: 'Switch world' }).click();
  await page.getByText('Recent worlds').waitFor();
  await page.getByRole('button', { name: 'Create world' }).click();
  await page.getByLabel('Name').fill('Andara Reach');
  await page.getByLabel('Present').fill('1');
  await page.getByRole('dialog').getByRole('button', { name: 'Create world' }).click();
  await page.getByText('A folder with this name already exists').waitFor();
  await shot(page, '08-create-world-exists');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await shot(page, '09-start-recent');

  // 7. A world folder that disappeared
  await app.close();
  rmSync(join(worldsDir, 'Worldbuilding', 'Andara Reach'), { recursive: true });
  ({ app, page } = await launch());
  await page.getByText('Folder not found').waitFor();
  await shot(page, '10-start-missing');
  await app.close();
  console.log('all checks passed');
} finally {
  rmSync(userData, { recursive: true, force: true });
  rmSync(worldsDir, { recursive: true, force: true });
}
