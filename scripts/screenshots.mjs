// Starts the built app (npm run build first), clicks through the M1.1 flow and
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
  await page.getByRole('menuitem', { name: 'World settings' }).click();
  await page.getByLabel('Present').fill('50220');
  await shot(page, '07-world-settings');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByText('Present 50220 GZ').waitFor();
  check(true, 'present changed in world settings');

  // 5. Close the app with the world open, start again: world opens by itself
  await app.close();
  ({ app, page } = await launch());
  await page.locator('.shell-world-title', { hasText: 'Andara Reach' }).waitFor();
  check((await page.locator('.shell-world-meta').textContent()) === 'Present 50220 GZ', 'world reopened after restart with saved settings');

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
