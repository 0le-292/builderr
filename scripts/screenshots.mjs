import { changesScreenshots } from './screenshots-changes.mjs';
import { linkSuggestionScreenshots } from './screenshots-link-suggestions.mjs';
import { canonStatusScreenshots } from './screenshots-canon-status.mjs';
import { atlasScreenshots } from './screenshots-atlas.mjs';
import { kethraAtlasScreenshots } from './screenshots-kethra-atlas.mjs';
// Starts the built app (npm run build first), clicks through the M1 to M4 flows and
// saves screenshots to screenshots/. Runs in the cloud with a virtual display
// (Xvfb), never on the author's PC. Usage: bash scripts/xvfb.sh npm run screenshots
import { _electron as electron } from 'playwright-core';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { proposeFamilyRename, serverModeScreenshots } from './screenshots-server-mode.mjs';
import { appearanceScreenshots } from './screenshots-appearance.mjs';

const outDir = join(process.cwd(), process.env.WB_SHOTS_DIR ?? 'screenshots');
mkdirSync(outDir, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'wb-shot-user-'));
const worldsDir = mkdtempSync(join(tmpdir(), 'wb-shot-worlds-'));
const env = { ...process.env, WB_USER_DATA: userData, WB_WORLDS_DIR: join(worldsDir, 'Builderr') };
delete env.ELECTRON_RENDERER_URL;

const launch = async ({ testUpdates = false, userDataOverride = userData } = {}) => {
  const app = await electron.launch({ args: ['--no-sandbox', '.'], env: { ...env, WB_USER_DATA: userDataOverride, WB_SCREENSHOT_UPDATES: String(testUpdates) } });
  const page = await app.firstWindow();
  if (process.env.WB_DEBUG) {
    page.on('crash', () => console.log('DEBUG renderer crashed'));
    page.on('pageerror', (err) => console.log('DEBUG pageerror', err.message));
    page.on('console', (m) => m.type() === 'error' && console.log('DEBUG console', m.text()));
    page.on('framenavigated', (f) => console.log('DEBUG navigated', f.url()));
    app.process().stderr?.on('data', (d) => console.log('DEBUG stderr', String(d).slice(0, 300)));
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForLoadState('domcontentloaded');
  await page.evaluate(() => document.fonts.ready);
  return { app, page };
};
/** Closes the app and waits until the process has really ended (it may first finish saving). */
const quit = async (app) => {
  const proc = app.process();
  const exited = proc.exitCode !== null ? Promise.resolve() : new Promise((resolve) => proc.once('exit', resolve));
  await app.close();
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('app did not exit within 15 s')), 15000));
  await Promise.race([exited, timeout]);
};
/** Closes the window like a click on its X, then waits until the app has ended. */
const closeWindow = async (app, page) => {
  const proc = app.process();
  const exited = new Promise((resolve) => proc.once('exit', resolve));
  await page.getByRole('group', { name: 'Window controls' }).getByRole('button', { name: 'Close', exact: true }).click();
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('app did not exit within 15 s')), 15000));
  await Promise.race([exited, timeout]);
  return proc.exitCode;
};
const shot = async (page, name, { directory = outDir, ...options } = {}) => {
  await page.waitForTimeout(250);
  await page.screenshot({ ...options, path: join(directory, `${name}.png`) });
  console.log('saved', name);
};
const check = (cond, msg) => {
  if (!cond) throw new Error(`Check failed: ${msg}`);
  console.log('ok', msg);
};
const checkDiagramCaptions = async (stage, description) => {
  const overlaps = await stage.evaluate((stage) => {
    const origin = stage.getBoundingClientRect();
    const segments = [...stage.querySelectorAll('.family-relation polyline')].flatMap((line) => {
      const points = [...line.points];
      const halfStroke = parseFloat(getComputedStyle(line).strokeWidth) / 2;
      return points.slice(1).map(({ x, y }, i) => ({
        left: origin.left + Math.min(x, points[i].x) - halfStroke,
        right: origin.left + Math.max(x, points[i].x) + halfStroke,
        top: origin.top + Math.min(y, points[i].y) - halfStroke,
        bottom: origin.top + Math.max(y, points[i].y) + halfStroke,
      }));
    });
    const cards = [...stage.querySelectorAll('.family-card')].map((card) => card.getBoundingClientRect());
    const labels = [...stage.querySelectorAll('.family-line-label, .family-pair-years')];
    const bounds = labels.map((label) => label.getBoundingClientRect());
    const intersect = (a, b) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
    return labels.flatMap((label, index) => {
      const box = bounds[index];
      const obstacle = segments.some((line) => intersect(box, line)) ? 'line'
        : cards.some((card) => intersect(box, card)) ? 'card'
        : bounds.slice(index + 1).some((other) => intersect(box, other)) ? 'caption' : '';
      return obstacle ? [`${label.textContent} overlaps a ${obstacle}`] : [];
    });
  });
  check(!overlaps.length, overlaps.length ? `${description} (${overlaps.join(', ')})` : description);
};

const openSettings = async (page) => {
  await page.locator('.wb-world').click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
};

try {
  const changesOnly = process.env.WB_CHANGES_SHOTS_ONLY;
  const linksOnly = process.env.WB_LINK_SUGGESTIONS_SHOTS_ONLY;
  const canonOnly = process.env.WB_CANON_STATUS_SHOTS_ONLY;
  const legacyOnly = process.env.WB_SERVER_MODE_SHOTS_ONLY || process.env.WB_APPEARANCE_SHOTS_ONLY || process.env.WB_ATLAS_SHOTS_ONLY;
  // Parts that can run alone.
  const singlePart = changesOnly || linksOnly || canonOnly;
  const everything = !legacyOnly && !singlePart;
  if (changesOnly || everything) await changesScreenshots({ launch, quit, shot, check, openSettings, worldsDir });
  if (linksOnly || everything) await linkSuggestionScreenshots({ launch, quit, shot, check, openSettings, worldsDir });
  if (canonOnly || everything) await canonStatusScreenshots({ launch, quit, shot, check, openSettings, worldsDir });
  if (!singlePart && !process.env.WB_SERVER_MODE_SHOTS_ONLY && !process.env.WB_APPEARANCE_SHOTS_ONLY) {
    await kethraAtlasScreenshots({ launch, quit, shot, check, worldsDir });
    await atlasScreenshots({ launch, quit, shot, check, worldsDir });
  }
  if (!singlePart && !process.env.WB_SERVER_MODE_SHOTS_ONLY && !process.env.WB_ATLAS_SHOTS_ONLY) {
    await appearanceScreenshots({ launch, quit, shot, check, openSettings, worldsDir });
    if (!process.env.WB_APPEARANCE_SHOTS_ONLY) await previousScreenshots();
  }
  if (!singlePart && !process.env.WB_APPEARANCE_SHOTS_ONLY && !process.env.WB_ATLAS_SHOTS_ONLY) await serverModeScreenshots({ launch, quit, shot, check, worldsDir });
  console.log('all checks passed');
} finally {
  rmSync(userData, { recursive: true, force: true });
  rmSync(worldsDir, { recursive: true, force: true });
}

async function previousScreenshots() {
  // 1. First start: name
  let { app, page } = await launch();
  await page.getByText('Welcome to Builderr').waitFor();
  await shot(page, '01-welcome');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByText('Enter a name').waitFor();
  await page.getByLabel('Your name').fill('Mara');
  await page.getByRole('button', { name: 'Continue' }).click();

  // 2. Start screen, empty
  await page.getByText('No worlds yet').waitFor();
  await shot(page, '02-start-empty');

  // M5.1: simulate Release states without downloading or installing anything.
  const updateRoute = '**/api/app/updates';
  const currentVersion = '0.5.0';
  const nextVersion = '0.5.17';
  const updates = { version: currentVersion, availability: 'enabled', autoUpdate: true, status: { kind: 'idle' }, success: null };
  await page.route(updateRoute, (route) => route.fulfill({ json: updates }));
  await page.route('**/api/app/updates/check', (route) => {
    updates.status = { kind: 'checking' };
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/app/updates/auto', (route) => {
    updates.autoUpdate = route.request().postDataJSON().enabled;
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/app/updates/success', (route) => {
    updates.success = null;
    return route.fulfill({ status: 204 });
  });
  const startUpdates = page.locator('.start-updates');
  const checkForUpdates = startUpdates.getByRole('button', { name: 'Check for updates' });
  await checkForUpdates.waitFor();
  check(await startUpdates.getByText('Version 0.5.0', { exact: true }).isVisible(), 'start screen shows the installed version');
  await shot(page, 'm5.1-start-updates');
  await checkForUpdates.click();
  await startUpdates.getByText('Checking for updates…').waitFor();
  updates.status = { kind: 'current' };
  await startUpdates.getByText('You’re up to date').waitFor();
  updates.status = { kind: 'ready', version: nextVersion };
  await startUpdates.getByRole('button', { name: 'Restart to update' }).waitFor();
  updates.status = { kind: 'idle' };
  updates.availability = 'test-build';
  await startUpdates.getByText('Test build – updates off').waitFor();
  check(await startUpdates.getByRole('button').count() === 0, 'Test Build shows no update buttons');
  updates.availability = 'enabled';

  // 3. Create world, with a mistake first
  await page.getByRole('button', { name: 'Create world' }).click();
  await page.getByLabel('Name').fill('Andara Reach');
  await page.getByLabel('Present').fill('12.3.50214 14:30');
  await page.getByLabel('Era suffix').fill('GZ');
  const createWorld = page.getByRole('dialog').getByRole('button', { name: 'Create world' });
  await createWorld.click();
  const presentError = page.getByText('Enter a valid date as year, month.year or day.month.year');
  await presentError.waitFor();
  await shot(page, '03-create-world-error');
  await page.getByLabel('Present').fill('3.50214');
  await presentError.waitFor({ state: 'hidden' });
  await shot(page, '04-create-world');
  // The field must also show a server error when the typed date passed client validation.
  await page.route('**/api/worlds', (route) => route.fulfill({
    status: 400, json: { error: { code: 'present_date_invalid' } },
  }), { times: 1 });
  await createWorld.click();
  await presentError.waitFor();
  const entriesLoaded = Promise.withResolvers();
  await page.route('**/api/worlds/*/entries', async (route) => {
    await entriesLoaded.promise;
    await route.continue();
  }, { times: 1 });
  await createWorld.click();

  // 4. World open
  const titleSearch = page.locator('.title-search');
  await titleSearch.hover();
  check(await titleSearch.evaluate((button) => {
    const sample = document.createElement('span');
    sample.style.color = 'var(--ink-faint)';
    sample.style.borderColor = 'var(--line)';
    button.append(sample);
    const faint = getComputedStyle(sample).color;
    const line = getComputedStyle(sample).borderTopColor;
    sample.remove();
    const style = getComputedStyle(button);
    return button.disabled && style.cursor === 'default' && style.color === faint && style.borderTopColor === line;
  }), 'the disabled search stays dim on hover while entries load');
  await shot(page, 'm5.3-search-loading');
  entriesLoaded.resolve();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  check((await page.title()) === 'Andara Reach – Builderr', 'window title shows world');
  await shot(page, '05-world');
  await page.locator('.wb-world').click();
  await shot(page, '06-world-menu');
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  const appGroup = page.getByRole('group', { name: 'App', exact: true });
  const worldGroup = page.getByRole('group', { name: 'World', exact: true });
  await appGroup.getByRole('tab', { name: 'General' }).waitFor();
  check(await worldGroup.getByRole('tab').count() === 5, 'Settings groups App and World show the requested tabs');
  const versionRow = page.locator('.settings-row').filter({ has: page.getByText('Version', { exact: true }) });
  await versionRow.getByText('0.5.0', { exact: true }).waitFor();
  check(await versionRow.getByRole('button', { name: 'Check for updates' }).isVisible(),
    'the update check is beside the installed version');
  const autoUpdate = page.getByRole('switch', { name: 'Auto-update' });
  check(await autoUpdate.isChecked(), 'Auto-update is on by default');
  await autoUpdate.click();
  await page.getByRole('switch', { name: 'Auto-update', checked: false }).waitFor();
  updates.status = { kind: 'failed', at: Date.UTC(2026, 11, 7, 18, 30) };
  await page.getByText(/^Last check failed · .+/).waitFor();
  updates.status = { kind: 'available', version: nextVersion };
  await page.getByText('Update available · 0.5.17').waitFor();
  updates.status = { kind: 'download-failed', version: nextVersion };
  await page.getByText('Couldn’t download 0.5.17. Select Check for updates to try again.').waitFor();
  await page.getByRole('button', { name: 'Check for updates' }).click();
  await page.getByText('Checking for updates…').waitFor();
  updates.status = { kind: 'downloading', version: nextVersion, percent: 43 };
  await page.getByText('Downloading 0.5.17 · 43%').waitFor();
  await shot(page, 'm5.1-app-general');

  await appGroup.getByRole('tab', { name: 'AI Access' }).click();
  const access = page.getByRole('switch', { name: 'AI Access', exact: true });
  check(!await access.isChecked(), 'AI Access starts disabled');
  await access.click();
  const copyClaude = page.getByRole('button', { name: 'Copy for Claude Desktop' });
  await copyClaude.waitFor();
  await shot(page, 'm9-ai-access');
  const readClipboard = () => app.evaluate(({ clipboard }) => clipboard.readText());
  await copyClaude.click();
  await page.getByText('Copied to clipboard', { exact: true }).waitFor();
  const config = JSON.parse(await readClipboard()).mcpServers.builderr;
  const desktop = new Client({ name: 'desktop-test', version: '1' });
  try {
    await desktop.connect(new StdioClientTransport(config));
    const overview = await desktop.callTool({ name: 'world_overview', arguments: {} });
    check(!overview.isError && JSON.parse(overview.content[0].text).name === 'Andara Reach',
      'unchanged Claude Desktop configuration reads the active world via stdio');
  } finally {
    await desktop.close();
  }
  const portInput = page.getByRole('textbox', { name: 'Port' });
  await portInput.fill('47822');
  await page.getByRole('button', { name: 'Copy address' }).click();
  await page.getByText('Address copied', { exact: true }).waitFor();
  check(await readClipboard() === 'http://127.0.0.1:47821/mcp', 'local AI address copied');
  await page.getByRole('button', { name: 'Regenerate key' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Regenerate key' }).click();
  await page.getByText(/Update your connected apps/).waitFor();
  await page.getByRole('button', { name: 'Copy key' }).click();
  await page.getByText('Key copied', { exact: true }).waitFor();
  const rotated = await readClipboard();
  check(rotated.length === 43 && rotated !== config.env.BUILDERR_KEY, 'regenerating replaces the key');
  check(await portInput.inputValue() === '47822', 'rotating the key preserves the unapplied port');
  await app.evaluate(({ clipboard }) => clipboard.clear());
  await access.click();
  await copyClaude.waitFor({ state: 'hidden' });
  const closed = new Client({ name: 'desktop-test', version: '1' });
  const refused = await closed.connect(new StdioClientTransport({ ...config, env: { ...config.env, BUILDERR_KEY: rotated } }))
    .then(() => false, (error) => /Cannot reach Builderr/.test(String(error?.message)));
  await closed.close().catch(() => undefined);
  check(refused, 'switching AI Access off closes the port for Claude Desktop');

  await worldGroup.getByRole('tab', { name: 'General' }).click();
  const allowAi = page.getByRole('switch', { name: 'Allow AI Access' });
  check(await allowAi.isChecked(), 'world allows AI Access by default');
  await shot(page, 'm9-world-ai-access');
  await allowAi.click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.locator('.settings-saved').waitFor();
  await appGroup.getByRole('tab', { name: 'General' }).click();
  await worldGroup.getByRole('tab', { name: 'General' }).click();
  check(!await allowAi.isChecked(), 'world setting stays disabled');
  await allowAi.click();
  check(await page.getByLabel('Present').inputValue() === '3.50214', 'settings show the saved Present with its month');
  await page.getByLabel('Present').fill('12.3.50220');
  await shot(page, '07-world-settings');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.locator('.settings-saved').waitFor();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  updates.status = { kind: 'ready', version: nextVersion };
  const readyToast = page.locator('.update-toast');
  const menuUpdate = page.locator('.world-menu-update');
  await readyToast.getByRole('button', { name: 'Restart now' }).waitFor();
  await page.locator('.wb-world').click();
  await menuUpdate.getByRole('button', { name: 'Restart now' }).waitFor();
  check(await menuUpdate.getByText('Version 0.5.17').isVisible(), 'the World menu shows which update is ready');
  await shot(page, 'm5.1-update-ready');
  await readyToast.getByRole('button', { name: 'Dismiss update notice' }).click();
  await readyToast.waitFor({ state: 'hidden' });
  await page.locator('.wb-world').click();
  await menuUpdate.getByRole('button', { name: 'Restart now' }).waitFor();
  await shot(page, 'm5.3-world-menu-update');
  await page.keyboard.press('Escape');
  updates.version = nextVersion;
  updates.status = { kind: 'current' };
  updates.success = { version: nextVersion, notes: '<ul><li>Programm-Updates in den Einstellungen</li><li>Einstellungen in App und World gruppiert</li></ul>' };
  const successful = page.getByRole('dialog', { name: 'Update successful' });
  await successful.getByText('Installed version 0.5.17').waitFor();
  check(await successful.getByRole('listitem').count() === 2, 'Update successful shows the Release note');
  await shot(page, 'm5.1-update-successful');
  await successful.getByRole('button', { name: 'Close', exact: true }).click();
  await successful.waitFor({ state: 'hidden' });
  await page.unrouteAll({ behavior: 'wait' });

  // #62: an empty world's Timeline still has its axis and the Present line.
  await page.locator('.wb-sidebar-top').getByRole('button', { name: 'Timeline', exact: true }).click();
  await page.locator('.timeline-present-line').waitFor();
  check(await page.locator('.timeline-axis-row').count() === 1 && (await page.locator('.timeline-tick-label').allTextContents()).filter(Boolean).length > 2,
    'without dated rows the Timeline shows its axis');
  check(await page.locator('.timeline-present-label').count() === 1 && await page.locator('.timeline-empty').count() === 1, 'and the Present line with the empty hint');
  await shot(page, '94-timeline-empty');

  // 5. Close the app with the world open, start again: world opens by itself
  await quit(app);
  ({ app, page } = await launch());
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await openSettings(page);
  await page.getByRole('group', { name: 'World', exact: true }).getByRole('tab', { name: 'General' }).click();
  check(await page.getByLabel('Present').inputValue() === '12.3.50220', 'world reopened after restart with the saved Present');
  await page.getByRole('button', { name: 'Close settings' }).click();

  // --- M1.2: entries, types, aliases, favorites, trash, panels, writing mode ---
  const bar = page.locator('.title-bar');
  const newEntry = async (name, type) => {
    await bar.getByRole('button', { name: 'New entry' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('radio', { name: type }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
    await page.locator('.entry-title-button', { hasText: name }).waitFor();
  };
  await page.getByText('This world has no entries yet').waitFor();
  await shot(page, '11-world-empty');
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.getByRole('region', { name: 'Activity calendar' }).locator('button[data-date]').first().waitFor();
  await shot(page, 'm7-dashboard-empty');
  await page.setViewportSize({ width: 1280, height: 800 });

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
  check((await page.locator('.wb-side-entry.is-selected .side-entry-name').textContent()) === 'Ilya Corrin', 'sidebar shows the new name');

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
  const favs = (await page.locator('.wb-side-fav .side-entry-name').allTextContents()).map((x) => x.trim()).join('|');
  check(favs === 'Ilya Corrin|Kethra IV', `favorites listed at the top (${favs})`);
  await shot(page, '15-entry');

  // Side panels fold away and stay folded after a restart
  await bar.getByRole('button', { name: 'Toggle fields' }).click();
  await shot(page, '16-panel-closed');
  await bar.getByRole('button', { name: 'Toggle sidebar' }).click();
  await shot(page, '17-sidebar-closed');
  await page.getByRole('button', { name: 'Writing mode' }).click();
  await page.getByRole('button', { name: 'Exit writing mode' }).waitFor();
  check(await page.locator('.wb-sidebar, .title-search, .wb-world').count() === 0
    && await bar.getByRole('group', { name: 'Window controls' }).isVisible(),
  'writing mode hides the World controls and keeps the window controls');
  await shot(page, '18-writing-mode');
  await page.getByRole('button', { name: 'Exit writing mode' }).click();

  await quit(app);
  ({ app, page } = await launch({ testUpdates: true }));
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  check((await page.locator('.wb-sidebar').count()) === 0, 'closed sidebar remembered after restart');
  await page.locator('.title-bar').getByRole('button', { name: 'Toggle sidebar' }).click();
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  check((await page.locator('.entry-panel').count()) === 0, 'closed fields column remembered after restart');
  await page.locator('.title-bar').getByRole('button', { name: 'Toggle fields' }).click();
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
  await page.getByText('My worlds').waitFor();
  await page.getByRole('button', { name: /Open Andara Reach/ }).click();
  const recent = page.getByRole('region', { name: 'Recently edited' });
  await recent.getByRole('button', { name: 'Kethra IV', exact: true }).first().waitFor();
  check(await recent.getByRole('button', { name: 'Aren Corrin', exact: true }).count() === 0, 'dashboard omits a trashed entry from Recently edited');
  check(await page.getByRole('region', { name: 'World statistics' }).locator('dd').first().textContent() === '5', 'dashboard counts the five remaining entries');
  await shot(page, '21-world-home');

  // --- M1.3: templates, fields, own types, place kinds ---
  const row = (label) => page.locator('.wb-field-row', {
    has: page.locator('.field-row-label', { hasText: new RegExp(`^${label}$`) }),
  });
  const typeValue = async (label, text) => {
    await page.getByRole('button', { name: `Edit ${label}` }).click();
    await page.getByRole('textbox', { name: label }).fill(text);
    await page.getByRole('textbox', { name: label }).press('Enter');
  };
  await page.locator('.wb-side-fav', { hasText: 'Kethra IV' }).click();
  await page.locator('.entry-title-button', { hasText: 'Kethra IV' }).waitFor();
  const shown = (await page.locator('.wb-field-row dt').allTextContents()).join('|');
  check(shown === 'Kind|Climate|Gravity|Population|Located in', `place shows its start template (${shown})`);
  await page.getByRole('button', { name: 'Edit Kind' }).click();
  await page.getByRole('menuitemradio', { name: 'Planet' }).click();
  await typeValue('Climate', 'Cold desert, thin air');
  await typeValue('Gravity', '0,8');
  // German numbers (M1.6): dot between thousands, comma before decimals, preview while typing
  await page.getByRole('button', { name: 'Edit Population' }).click();
  await page.getByRole('textbox', { name: 'Population' }).fill('1.200');
  await page.locator('.field-number-preview', { hasText: '= 1.200' }).waitFor();
  await page.getByRole('textbox', { name: 'Population' }).fill('1.200.000');
  await page.locator('.field-number-preview', { hasText: '= 1.200.000' }).waitFor();
  await shot(page, '22b-number-preview');
  await page.getByRole('textbox', { name: 'Population' }).press('Enter');
  await row('Population').getByText('1.200.000').waitFor();
  check(true, '1.200.000 is read as one million two hundred thousand');
  check((await row('Gravity').locator('dd').textContent()).trim() === '0,8 g', 'number with decimal comma and unit');
  check((await row('Kind').locator('dd').textContent()).trim() === 'Planet', 'kind picked from the place kinds');
  await page.getByRole('button', { name: 'Edit Population' }).click();
  await page.getByRole('textbox', { name: 'Population' }).fill('lots');
  await page.getByRole('textbox', { name: 'Population' }).press('Enter');
  await page.getByText('Enter a number, e.g. 1.200.000 or 0,8').waitFor();
  await shot(page, '23-field-error');
  await page.getByRole('textbox', { name: 'Population' }).fill('0.8');
  await page.getByRole('textbox', { name: 'Population' }).press('Enter');
  await page.getByText('Use a comma for decimals').waitFor();
  check(true, 'a decimal point is refused with a hint instead of guessed');
  await shot(page, '23b-number-decimal-point');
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
  await openSettings(page);
  await page.getByRole('tab', { name: 'Types and templates' }).click();
  await page.locator('.settings-type-rows .wb-side-row', { hasText: 'Place' }).first().click();
  await page.getByRole('button', { name: 'Move Discovered by up' }).click();
  await page.locator('.settings-field-name').nth(4).filter({ hasText: 'Discovered by' }).waitFor();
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
  check((await row('Gravity').locator('dd').textContent()).trim() === '0,8 g', 'value of a deleted template field kept as extra field');
  await page.locator('.title-bar').getByRole('button', { name: 'New entry' }).click();
  await page.getByLabel('Name').fill('Vigilant');
  await page.getByRole('radio', { name: 'Starship class' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create entry' }).click();
  await page.locator('.entry-title-button', { hasText: 'Vigilant' }).waitFor();
  check((await page.locator('.wb-field-row dt').allTextContents()).join('|') === 'Class|Crew|Length|Armed', 'own type starts with the vehicle template');
  await shot(page, '31-own-type-entry');

  // --- M1.4: the text editor with mentions, blocks and autosave ---
  // A getter: after a restart `page` is a new window.
  const ed = () => page.locator('.entry-editor');
  const type = (text) => page.keyboard.type(text, { delay: 15 });
  const saved = () => page.waitForTimeout(1500);
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  await page.locator('.entry-title-button', { hasText: 'Ilya Corrin' }).waitFor();
  check((await ed().locator('p.is-editor-empty').getAttribute('data-placeholder')).startsWith('Write about Ilya Corrin'), 'empty text shows a hint');
  await ed().click();
  await type('## Youth');
  await page.keyboard.press('Enter');
  await type('Ilya grew up in the dockyards of @keth');
  await page.locator('.wb-suggest').waitFor();
  await shot(page, '32-mention-list');
  const listed = (await page.locator('.wb-suggest-name').allTextContents()).join('|');
  check(listed.startsWith('Kethra IV|Kethran Navy'), `suggestion list finds names (${listed})`);
  await page.keyboard.press('Enter');
  await type('where she learned to fly for the [[kethran');
  await page.keyboard.press('Enter');
  await type('until she joined the [[Free Lanes Compact');
  await page.locator('.wb-suggest-create').waitFor();
  await shot(page, '33-create-from-list');
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByLabel('Name').waitFor();
  check((await page.getByRole('dialog').getByLabel('Name').inputValue()) === 'Free Lanes Compact', 'new entry dialog has the typed name');
  await page.getByRole('radio', { name: 'Organization' }).click();
  await shot(page, '34-create-dialog');
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await ed().locator('.mention', { hasText: 'Free Lanes Compact' }).waitFor();
  check((await page.locator('.entry-title-button').textContent()) === 'Ilya Corrin', 'author stays on the entry after creating one from the list');
  await type('. Every dock knows her, meet her there @ noon.');
  check((await page.locator('.wb-suggest').count()) === 0, '"@" followed by a space and no match is just text');
  // Web Links: Ctrl+K on selected text, typed addresses become links, open in the normal browser
  await app.evaluate(({ shell }) => {
    globalThis.opened = [];
    shell.openExternal = async (url) => void globalThis.opened.push(url);
  });
  await type(' Details in the Reach survey');
  for (let i = 0; i < 'Reach survey'.length; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Control+k');
  const card = page.locator('.link-card');
  await card.getByLabel('Text').waitFor();
  check((await card.getByLabel('Text').inputValue()) === 'Reach survey', 'Ctrl+K on selected text opens the link form with that text');
  check((await page.locator('.switcher').count()) === 0, 'Ctrl+K on selected text does not open the quick switcher');
  await card.getByLabel('Web address').fill('javascript:alert(1)');
  await page.keyboard.press('Enter');
  await card.getByText('Enter a web address').waitFor();
  check(true, 'dangerous addresses are refused');
  await card.getByLabel('Web address').fill('example.com/reach');
  await shot(page, '38-link-form');
  await page.keyboard.press('Enter');
  await ed().locator('a.web-link', { hasText: 'Reach survey' }).waitFor();
  await type('.');
  check((await ed().locator('a.web-link').getAttribute('href')) === 'https://example.com/reach', 'link has a name and the full address');
  check((await ed().locator('p', { hasText: 'Reach survey' }).textContent()).includes('Reach survey.'), 'typing goes on right after saving a link');
  await type(' Map: https://example.org ');
  check((await ed().locator('a.web-link').count()) === 2, 'a typed address becomes a link by itself');
  await ed().locator('a.web-link', { hasText: 'Reach survey' }).click();
  await card.getByText('example.com/reach').waitFor();
  await shot(page, '39-link-card');
  await card.getByRole('button', { name: 'Open' }).click();
  await page.waitForTimeout(300);
  check((await app.evaluate(() => globalThis.opened)).join() === 'https://example.com/reach', 'Open sends the link to the normal browser');
  await ed().locator('a.web-link', { hasText: 'example.org' }).click({ modifiers: ['Control'] });
  await page.waitForTimeout(300);
  check((await app.evaluate(() => globalThis.opened)).length === 2, 'Ctrl+click opens a link right away');
  await saved();

  // The click put the cursor inside the link; go on writing at the end of the text.
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await type('/');
  await page.locator('.block-menu').waitFor();
  await shot(page, '35-block-menu');
  await type('quo');
  await page.keyboard.press('Enter');
  await type('Nobody flies the Reach like Corrin.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await type('/table');
  await page.keyboard.press('Enter');
  for (const cell of ['Ship', 'Role', 'Years', 'Vigilant', 'Picket', '50179-50184']) {
    await type(cell);
    await page.keyboard.press('Tab');
  }
  await saved();
  check((await ed().locator('h2').textContent()) === 'Youth', 'markdown shortcut makes a heading');
  check((await ed().locator('blockquote').count()) === 1 && (await ed().locator('table').count()) === 1, 'quote and table from the / menu');
  const mentionNames = async () => (await ed().locator('.mention').allTextContents()).map((x) => x.trim()).join('|');
  const mentions = await mentionNames();
  check(mentions === 'Kethra IV|Kethran Navy|Free Lanes Compact', `three mentions in the text (${mentions})`);
  await page.mouse.click(5, 790);
  await shot(page, '36-entry-text');

  // Renaming an entry changes every mention of it; a click on a mention opens the entry
  await ed().locator('.mention', { hasText: 'Kethra IV' }).click();
  await page.locator('.entry-title-button', { hasText: 'Kethra IV' }).waitFor();
  check(true, 'click on a mention opens the entry');
  await page.locator('.entry-title-button').click();
  await page.locator('.entry-title-input').fill('Kethra Prime');
  await page.locator('.entry-title-input').press('Enter');
  // Kethra's own text links back to Ilya through her alias
  await ed().click();
  await type('Home of @the ash');
  check((await page.locator('.wb-suggest-alias').first().textContent()) === 'The Ashen Pilot', 'aliases are found too');
  await page.keyboard.press('Enter');
  const pilot = ed().locator('.mention', { hasText: 'The Ashen Pilot' });
  await pilot.waitFor();
  check(await pilot.getAttribute('title') === 'Open Ilya Corrin', 'the Mention shows the Alias and names its Entry in the tooltip');
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  await ed().locator('.mention', { hasText: 'Kethra Prime' }).waitFor();
  check(true, 'renamed entry shows its new name in the mention');
  await page.getByRole('button', { name: 'Writing mode' }).click();
  await shot(page, '37-writing-mode-text');
  await page.getByRole('button', { name: 'Exit writing mode' }).click();

  // Prepare an update using the screenshot updater. The close IPC and saving still run in the real app.
  await openSettings(page);
  await page.getByText('You’re up to date').waitFor();
  await page.getByRole('button', { name: 'Check for updates' }).click();
  const updateToast = page.locator('.update-toast');
  const restartNow = updateToast.getByRole('button', { name: 'Restart now' });
  await restartNow.waitFor();
  await page.getByRole('button', { name: 'Close settings' }).click();

  // A failure after navigation must keep both the World and the window open (#62).
  const saveTextPath = '**/api/worlds/*/entries/*/text';
  await page.route(saveTextPath, (route) => route.fulfill({ status: 500, json: { error: { code: 'internal' } } }));
  await ed().locator('p').last().click();
  await page.keyboard.press('End');
  await type(' Words kept for retry.');
  await page.locator('.wb-side-fav', { hasText: 'Kethra Prime' }).click();
  const saveNotice = page.locator('.editor-save-notice');
  await saveNotice.getByText("Couldn't save", { exact: false }).waitFor();
  await page.locator('.wb-world').click();
  const switchSave = page.waitForResponse((response) => response.url().endsWith('/text') && response.status() === 500);
  await page.getByRole('menuitem', { name: 'Switch world' }).click();
  await switchSave;
  await page.waitForFunction(() => document.querySelector('.shell')?.inert === false);
  check(await page.locator('.wb-world').count() === 1, 'a failed closed editor prevents switching worlds');
  // Both entry points must ask the same question and honor Keep open.
  const expectFailedClose = async (button) => {
    await button.click();
    const question = page.getByRole('dialog', { name: 'Your latest changes are not saved' });
    await question.waitFor();
    check(await question.getByRole('button', { name: 'Close anyway' }).isVisible(),
      'the close action asks whether to close anyway after a failed save');
    await question.getByRole('button', { name: 'Keep open' }).click();
    await question.waitFor({ state: 'hidden' });
    check(!page.isClosed() && await restartNow.isVisible(), 'Keep open leaves the World and the ready update open');
  };
  await expectFailedClose(page.getByRole('group', { name: 'Window controls' }).getByRole('button', { name: 'Close', exact: true }));
  await expectFailedClose(restartNow);

  await page.unroute(saveTextPath);
  await saveNotice.getByRole('button', { name: 'Try again' }).click();
  await saveNotice.waitFor({ state: 'detached' });
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  await ed().getByText('Words kept for retry.').waitFor();
  check(true, 'the general Try again saves the text of the closed editor');

  // The fake installer reports a failure. The app must first save the last words and then explain how to retry.
  await app.evaluate(({ dialog }) => {
    globalThis.updateInstallFailure = new Promise((resolve) => {
      const original = dialog.showMessageBox;
      dialog.showMessageBox = async (options) => {
        dialog.showMessageBox = original;
        resolve(options);
        return new Promise((dismiss) => {
          globalThis.dismissInstallerError = () => dismiss({ response: 0, checkboxChecked: false });
        });
      };
    });
  });
  await ed().locator('p').last().click();
  await page.keyboard.press('End');
  await type(' Last words before closing.');
  await restartNow.click();
  const installFailure = await app.evaluate(() => globalThis.updateInstallFailure);
  check(installFailure.type === 'error' && installFailure.detail.includes('Check for updates'),
    'a failed installer shows how to retry');
  const exited = new Promise((resolve) => app.process().once('exit', resolve));
  await app.evaluate(() => { setImmediate(() => globalThis.dismissInstallerError()); });
  await exited;
  ({ app, page } = await launch());
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  await ed().getByText('Last words before closing.').waitFor();
  check((await mentionNames()) === 'Kethra Prime|Kethran Navy|Free Lanes Compact', 'Restart now saves the latest text and keeps mentions intact');

  // Everything is still there after a restart
  await page.locator('.wb-side-fav', { hasText: 'Kethra Prime' }).click();
  await row('Discovered by').getByText('Survey ship Halcyon').waitFor();
  check((await row('Population').locator('dd').textContent()).trim() === '1.200.000', 'field values still there after restart');

  // --- M1.5: quick switcher and search ---
  await page.locator('.title-search').click();
  const switcher = page.locator('.switcher');
  await switcher.waitFor();
  await shot(page, '40-switcher-recent');
  await type('ashen');
  check((await switcher.locator('.wb-suggest-alias').first().textContent()) === 'The Ashen Pilot', 'quick switcher finds aliases');
  await shot(page, '41-switcher');
  await page.keyboard.press('Enter');
  await page.locator('.entry-title-button', { hasText: 'Ilya Corrin' }).waitFor();
  check((await switcher.count()) === 0, 'Enter opens the entry and closes the switcher');
  // In the text without a selection, Ctrl+K is the quick switcher, not a link
  await ed().locator('p').first().click();
  await page.keyboard.press('Control+k');
  await switcher.waitFor();
  check((await page.locator('.link-card').count()) === 0, 'Ctrl+K in the text without selection opens the switcher');
  await page.keyboard.press('Escape');
  await switcher.waitFor({ state: 'detached' });
  check(await page.evaluate(() => !!document.activeElement?.closest('.entry-editor')), 'Esc closes the switcher and goes back to the text');
  await page.keyboard.press('Control+k');
  await switcher.waitFor();
  await type('dockyard');
  await switcher.locator('.wb-suggest-create', { hasText: 'Search all texts for “dockyard”' }).waitFor();
  await shot(page, '42-switcher-texts');
  await page.keyboard.press('Enter');
  const hit = (name) => page.locator('.search-hit', { has: page.locator('.search-hit-name', { hasText: new RegExp(`^${name}$`) }) });
  await hit('Ilya Corrin').waitFor();
  check((await hit('Ilya Corrin').locator('.search-hit-excerpt').textContent()).includes('dockyards of Kethra Prime'), 'text hit shows a piece of the text with the current names');
  // Several types: grouped, in sidebar order; parts of words count
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('kethra');
  await hit('Kethran Navy').waitFor();
  const heads = (await page.locator('.search-group-name').allTextContents()).join('|');
  check(heads === 'Places|Organizations|Characters', `hits grouped by type, best hit first (${heads})`);
  await shot(page, '43-search');
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('ka');
  await page.getByText('Texts are searched from 3 letters on').waitFor();
  check(true, 'short words search names only and say so');
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('ashen halcyon');
  // Kethra Prime is found via "Ashen" in the Mention Text and "Halcyon" in its field "Discovered by".
  await page.locator('.search-hit-name', { hasText: 'Kethra Prime' }).waitFor();
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('corrin zephyr');
  await page.getByText('Nothing found for “corrin zephyr”.').waitFor();
  await shot(page, '44-search-nothing');
  await page.getByRole('textbox', { name: 'Search', exact: true }).fill('pilot');
  await hit('Ilya Corrin').click();
  await page.locator('.entry-title-button', { hasText: 'Ilya Corrin' }).waitFor();
  check(true, 'click on a hit opens the entry');

  // --- M1.6: field values in the search, Back/Forward, right-click menu ---
  await page.locator('.title-search').click();
  await type('thin air');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await hit('Kethra Prime').waitFor();
  const fieldLine = (await hit('Kethra Prime').locator('.search-hit-field').textContent()) ?? '';
  check(fieldLine === 'Climate: Cold desert, thin air', `field value found and shown with its field (${fieldLine})`);
  await shot(page, '45-search-field');

  // Back/Forward with the mouse side buttons (sent as the browser gets them: button 3 back, 4 forward)
  const sideButton = (button) =>
    page.evaluate((b) => {
      const at = document.querySelector('.shell-content');
      for (const type of ['mousedown', 'mouseup']) at.dispatchEvent(new MouseEvent(type, { button: b, bubbles: true, cancelable: true }));
    }, button);
  const title = () => page.locator('.entry-title-button').first().textContent();
  const titleIs = async (name) => {
    await page.locator('.entry-title-button', { hasText: new RegExp(`^${name}$`) }).waitFor();
    return true;
  };
  await hit('Kethra Prime').click();
  await titleIs('Kethra Prime');
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click(); // A
  await titleIs('Ilya Corrin');
  await ed().locator('.mention', { hasText: 'Kethran Navy' }).first().click(); // B
  await titleIs('Kethran Navy');
  await page.keyboard.press('Control+k');
  await type('vigilant');
  await page.keyboard.press('Enter'); // C
  await titleIs('Vigilant');
  await sideButton(3);
  await titleIs('Kethran Navy');
  await sideButton(3);
  await titleIs('Ilya Corrin');
  check(true, 'two steps back from C lead to A');
  await sideButton(4);
  await titleIs('Kethran Navy');
  check(true, 'forward leads to B');
  await sideButton(3);
  await sideButton(3);
  await sideButton(3);
  await page.getByRole('textbox', { name: 'Search', exact: true }).waitFor();
  check((await page.getByRole('textbox', { name: 'Search', exact: true }).inputValue()) === 'thin air', 'back to the search page keeps the search words');
  await hit('Kethra Prime').waitFor();
  check(true, 'back to the search page shows the hits again');
  await sideButton(4);
  await titleIs('Kethra Prime');

  // Right-click menu: in the text
  const menu = page.locator('.context-menu');
  const item = (name) => menu.getByRole('menuitem', { name, exact: true });
  const disabled = async (name) => (await item(name).getAttribute('aria-disabled')) === 'true';
  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
  await titleIs('Ilya Corrin');
  const firstP = ed().locator('p').first();
  await firstP.click();
  await page.keyboard.press('End');
  // Paste is only offered when there is something to paste.
  await app.evaluate(({ clipboard }) => clipboard.writeText('x'));
  await firstP.click({ button: 'right', position: { x: 4, y: 6 } });
  await menu.waitFor();
  check((await menu.locator('.menu-item-label').allTextContents()).join('|') === 'Cut|Copy|Paste|Select all', 'text menu: Cut, Copy, Paste, Select all');
  check((await disabled('Cut')) && (await disabled('Copy')) && !(await disabled('Paste')), 'Cut and Copy greyed out without a selection, Paste available');
  await shot(page, '46-context-text');
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'detached' });
  check(await page.evaluate(() => !!document.activeElement?.closest('.entry-editor')), 'Esc closes the menu, the cursor stays in the text');
  // Copy and Paste through the menu, with the keyboard
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+Home');
  // The page's selection text has line breaks around Mentions; the clipboard gets the plain line.
  const flat = (text) => text.replace(/\s+/g, ' ').trim();
  const line = flat((await page.evaluate(() => window.getSelection()?.toString())) ?? '');
  await firstP.click({ button: 'right', position: { x: 4, y: 6 } });
  await menu.waitFor();
  check(!(await disabled('Copy')), 'Copy available with selected text');
  await page.keyboard.press('ArrowDown'); // Cut
  await page.keyboard.press('ArrowDown'); // Copy
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  check(flat(await app.evaluate(({ clipboard }) => clipboard.readText())) === line, 'Copy in the menu (arrow keys + Enter) copies the selected text');
  await app.evaluate(({ clipboard }) => clipboard.writeText(' PASTED'));
  await page.keyboard.press('End');
  await firstP.click({ button: 'right', position: { x: 4, y: 6 } });
  await item('Paste').click();
  await firstP.filter({ hasText: 'PASTED' }).waitFor();
  check(await page.evaluate(() => !!document.activeElement?.closest('.entry-editor')), 'Paste puts the text where the cursor was');
  await page.keyboard.press('Control+z');

  // On a Web Link
  const reach = ed().locator('a.web-link', { hasText: 'Reach survey' });
  await reach.click({ button: 'right' });
  await menu.waitFor();
  check((await menu.locator('.menu-item-label').allTextContents()).join('|') === 'Open link|Copy address|Edit link|Remove link', 'link menu');
  await shot(page, '47-context-link');
  await item('Copy address').click();
  await page.waitForTimeout(200);
  check((await app.evaluate(({ clipboard }) => clipboard.readText())) === 'https://example.com/reach', 'Copy address copies the full address');
  await reach.click({ button: 'right' });
  await item('Edit link').click();
  // `card` belongs to the window before the restart.
  const linkForm = page.locator('.link-card');
  await linkForm.getByLabel('Web address').waitFor();
  check((await linkForm.getByLabel('Web address').inputValue()) === 'https://example.com/reach', 'Edit link opens the link form');
  await page.keyboard.press('Escape');

  // On an Entry: sidebar, Mention in the text
  const navy = page.locator('.wb-side-entry', { hasText: 'Kethran Navy' });
  await navy.click({ button: 'right' });
  await menu.waitFor();
  const entryActions = ['Open', 'Show in network', 'Show structure', 'Show on timeline', 'Show on map', 'Add image'];
  check((await menu.locator('.menu-item-label').allTextContents()).join('|') ===
    [...entryActions, 'Add to favorites', 'Move to trash'].join('|'), 'entry menu');
  check(await item('Show structure').locator('svg rect').count() === 3, 'Structure menu has its hierarchy icon');
  await shot(page, '48-context-entry');
  await shot(page, 'issue-16-structure-menu');
  for (const label of [...entryActions, 'Add to favorites']) {
    await page.keyboard.press('ArrowDown');
    check((await menu.locator('.menu-item.is-active').textContent())?.trim() === label, `keyboard highlights ${label}`);
  }
  await page.keyboard.press('Enter');
  await page.locator('.wb-side-fav', { hasText: 'Kethran Navy' }).waitFor();
  check(true, 'Add to favorites from the right-click menu');
  await ed().locator('.mention', { hasText: 'Kethran Navy' }).first().click({ button: 'right' });
  await menu.waitFor();
  check((await menu.locator('.menu-item-label').allTextContents()).join('|') ===
    ['Open', 'Change text…', ...entryActions.slice(1), 'Remove from favorites', 'Move to trash'].join('|'),
    'a Mention without custom text adds only Change text below Open');
  await item('Open').click();
  await titleIs('Kethran Navy');

  // On empty space: Back / Forward
  await page.locator('.shell-content').click({ button: 'right', position: { x: 8, y: 16 } });
  await menu.waitFor();
  check((await menu.locator('.menu-item-label').allTextContents()).join('|') === 'Back|Forward', 'empty space has Back and Forward');
  check(await disabled('Forward'), 'Forward greyed out at the newest page');
  await shot(page, '49-context-empty');
  await item('Back').click();
  await titleIs('Ilya Corrin');
  check(true, 'Back in the menu goes back');

  // Right-click in an input field
  await page.locator('.title-search').click();
  await type('abc');
  await page.locator('.switcher input').click({ button: 'right' });
  await menu.waitFor();
  check(!(await disabled('Paste')), 'input fields get the text menu');
  await page.keyboard.press('Escape');
  check((await page.locator('.switcher').count()) === 1, 'Esc closes only the menu, not the switcher underneath');
  await page.keyboard.press('Escape');

  // --- M2.1: relation types and groups in the settings ---
  // Seed the connections needed for the settings rule-conflict checks.
  const apiCall = (method, path, body) =>
    page.evaluate(
      async ([m, p, b]) => {
        const res = await fetch(window.wb.serverUrl + p, {
          method: m,
          headers: b ? { 'content-type': 'application/json' } : undefined,
          body: b ? JSON.stringify(b) : undefined,
        });
        return res.json();
      },
      [method, path, body],
    );
  const appState = await apiCall('GET', '/api/app');
  const worldId = (await apiCall('POST', '/api/worlds/open', { path: appState.lastWorldPath })).id;
  // M9.1: only the window reports the active World. Exercise the packaged main process.
  const probe = createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const aiSettings = { enabled: true, port, otherDevices: false };
  const ai = await apiCall('PUT', '/api/app/ai-access', aiSettings);
  const client = new Client({ name: 'smoke-test', version: '1' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`), {
      requestInit: { headers: { authorization: `Bearer ${ai.key}` } },
    }));
    const result = await client.callTool({ name: 'world_overview', arguments: {} });
    const current = await apiCall('GET', `/api/worlds/${worldId}`);
    check(!result.isError && JSON.parse(result.content[0].text).name === current.name, 'AI Access reads the World shown in the window');
  } finally {
    await client.close();
    await apiCall('PUT', '/api/app/ai-access', { ...aiSettings, enabled: false });
  }
  const relTypes = await apiCall('GET', `/api/worlds/${worldId}/relation-types`);
  check(relTypes.types.length === 34 && relTypes.groups.length === 8, 'world has the start list of relation types');
  const made = async (name, typeId) => apiCall('POST', `/api/worlds/${worldId}/entries`, { name, typeId });
  const sela = await made('Sela Varn', 'character');
  const traders = await made('Free Traders', 'organization');
  const concord = await made('Velmar Concord', 'state');
  const memberOf = relTypes.types.find((ty) => ty.key === 'member-of').id;
  for (const target of [traders, concord]) {
    const rel = await apiCall('POST', `/api/worlds/${worldId}/relations`, { typeId: memberOf, sourceId: sela.id, targetId: target.id });
    check(rel.sourceId === sela.id, `connection to ${target.name} stored`);
  }

  await openSettings(page);
  await page.getByRole('tab', { name: 'Relations' }).click();
  await page.locator('.settings-template-title', { hasText: 'Family' }).waitFor();
  const relRows = async () => (await page.locator('.settings-field-name').allTextContents()).join('|');
  check((await relRows()) === 'parent of / child of|married to|partner of|sibling of', 'family group lists its start types');
  await shot(page, '50-settings-relations');
  await page.locator('.settings-type-rows .wb-side-row', { hasText: 'Places' }).click();
  await page.locator('.settings-template-title', { hasText: 'Places' }).waitFor();
  check(
    (await page.locator('.settings-field-kind').first().textContent()) === 'Place → Place · no circles · one target at a time',
    'located in shows its allowed types and rules',
  );
  await shot(page, '51-settings-relations-places');

  // Even an empty Reference Field can prevent a change to the allowed types.
  await page.locator('.settings-field-name', { hasText: 'comes from / home of' }).click();
  const homeworldRules = page.getByRole('group', { name: 'Edit comes from / home of' });
  await homeworldRules.getByRole('group', { name: 'From' }).getByRole('checkbox', { name: 'Character', exact: true }).click();
  await homeworldRules.getByRole('button', { name: 'Save changes' }).click();
  await homeworldRules.getByRole('alert').getByText('These reference fields do not fit the change.').waitFor();
  await homeworldRules.getByText('Homeworld (reference field on Character)', { exact: true }).waitFor();
  await shot(page, '70-reference-rule-conflict');
  await homeworldRules.getByRole('button', { name: 'Cancel' }).click();

  // An own relation type in Economy
  await page.locator('.settings-type-rows .wb-side-row', { hasText: 'Economy' }).click();
  await page.getByRole('button', { name: 'New relation type' }).click();
  const relForm = page.getByRole('group', { name: 'New relation type' });
  await relForm.getByLabel('Label', { exact: true }).fill('smuggles for');
  await relForm.getByLabel('Label from the other side').fill('uses smuggler');
  await relForm.getByRole('group', { name: 'From' }).getByRole('checkbox', { name: 'Character' }).click();
  await relForm.getByRole('group', { name: 'From' }).getByRole('checkbox', { name: 'Vehicle' }).click();
  await relForm.getByRole('group', { name: 'To' }).getByRole('checkbox', { name: 'Organization' }).click();
  await relForm.getByRole('checkbox', { name: 'Only one target at a time' }).check();
  await shot(page, '52-new-relation-type');
  await relForm.getByRole('button', { name: 'Create relation type' }).click();
  await page.locator('.settings-field-name', { hasText: 'smuggles for / uses smuggler' }).waitFor();
  check(
    (await page.locator('.settings-field-kind').last().textContent()) === 'Character, Vehicle → Organization · one target at a time',
    'own relation type created at the end of its group',
  );

  // Narrowing a used type: the server lists the connections in the way and changes nothing
  await page.locator('.settings-type-rows .wb-side-row', { hasText: 'Organization' }).click();
  await page.locator('.settings-field-name', { hasText: 'member of / has member' }).click();
  const editForm = page.getByRole('group', { name: 'Edit member of / has member' });
  check(await editForm.getByRole('radio', { name: 'Two-way' }).isDisabled(), 'direction is locked while connections use the type');
  await editForm.getByRole('group', { name: 'To' }).getByRole('checkbox', { name: 'State' }).click();
  await editForm.getByRole('button', { name: 'Save changes' }).click();
  await editForm.getByText('These relations do not fit the change').waitFor();
  check((await editForm.locator('.relation-conflict-list li').allTextContents()).join('|') === 'Sela Varn member of Velmar Concord', 'conflict lists the connection');
  await shot(page, '53-relation-type-conflict');
  await editForm.getByRole('button', { name: 'Cancel' }).click();

  // Deleting a used type asks with the number of connections
  await page.getByRole('button', { name: 'More for member of / has member' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByText('2 relations will be deleted with it').waitFor();
  await shot(page, '54-delete-relation-type');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

  // A new group, moved up
  await page.getByRole('button', { name: 'New group' }).click();
  await page.getByLabel('Name').fill('Crime');
  await page.getByRole('button', { name: 'Create group' }).click();
  await page.locator('.settings-template-title', { hasText: 'Crime' }).waitFor();
  await page.getByRole('button', { name: 'Move group up' }).click();
  await page.waitForTimeout(150);
  const groupsShown = (await page.locator('.settings-type-rows .wb-side-label').allTextContents()).join('|');
  check(groupsShown === 'Family|Personal|Organization|Places|Economy|Diplomacy|Events|Crime|General', `new group moved up (${groupsShown})`);
  await shot(page, '55-new-group');
  await page.getByRole('button', { name: 'Close settings' }).click();

  // --- M2.2: connections on the entry page ---
  const connectionDialog = () => page.getByRole('dialog');
  const openByName = async (name) => {
    await page.locator('.title-search').click();
    await page.locator('.switcher input').fill(name);
    await page.keyboard.press('Enter');
    await titleIs(name);
  };
  const makeEntry = async (name, entryType) => {
    await page.locator('.title-bar').getByRole('button', { name: 'New entry' }).click();
    await connectionDialog().getByLabel('Name').fill(name);
    await connectionDialog().getByRole('radio', { name: entryType, exact: true }).click();
    await connectionDialog().getByRole('button', { name: 'Create entry' }).click();
    await titleIs(name);
  };
  const chooseDirection = async (label, query = label) => {
    await page.getByRole('button', { name: 'Add relation', exact: true }).click();
    await connectionDialog().getByLabel('Find a relation type').fill(query);
    await connectionDialog().getByRole('button', { name: label, exact: true }).click();
  };
  const lookFor = async (name) => connectionDialog().getByLabel('Find an entry').fill(name);
  const chooseEntry = async (name) => connectionDialog().getByRole('option', { name: new RegExp(name) }).click();
  const connection = (name) => page.locator('.connection-group .connection-row', {
    has: page.locator('.connection-entry .wb-entry-link-name', { hasText: new RegExp(`^${name}$`) }),
  });
  const referenceValue = (field, name) => row(field).getByRole('button', { name, exact: true });
  const addReference = (field) => row(field).getByRole('button', { name: `Add to ${field}` }).click();
  const editConnection = async (name) => connection(name).getByRole('button', { name: `Edit relation to ${name}` }).click();
  const editWithKeyboard = async (entryLink, editButton) => {
    await page.locator('.title-bar').hover();
    await entryLink.focus();
    await page.keyboard.press('Tab');
    const button = await editButton.elementHandle();
    await page.waitForFunction((el) => document.activeElement === el && getComputedStyle(el).opacity === '1', button);
    await page.keyboard.press('Enter');
  };
  const removeConnection = async (name) => {
    await editConnection(name);
    await connectionDialog().getByRole('button', { name: 'Remove', exact: true }).click();
    await connection(name).waitFor({ state: 'detached' });
  };
  const headings = () => page.locator('.connection-label').allTextContents();

  await makeEntry('Mara', 'Character');
  await makeEntry('Kira', 'Character');
  await makeEntry('Kethra IV', 'Place');
  await makeEntry('Rebellion', 'Organization');
  await page.getByRole('button', { name: 'Add alias' }).click();
  await page.getByLabel('Also known as').fill('Rebel Fleet');
  await page.locator('.alias-actions').getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('.wb-entry-aliases').getByText('Rebel Fleet', { exact: false }).waitFor();
  await openByName('Kira');

  await page.getByRole('button', { name: 'Add relation', exact: true }).click();
  const typeSearch = connectionDialog().getByLabel('Find a relation type');
  await typeSearch.fill(' of');
  await connectionDialog().getByRole('button', { name: 'parent of', exact: true }).waitFor();
  await connectionDialog().getByRole('button', { name: 'child of', exact: true }).waitFor();
  await typeSearch.fill('located in');
  await connectionDialog().getByText('No matching relation types').waitFor();
  await typeSearch.fill('child');
  await shot(page, '56-add-connection-type');
  await connectionDialog().getByRole('button', { name: 'child of', exact: true }).click();
  await lookFor('Mara');
  await chooseEntry('Mara');
  await connection('Mara').waitFor();
  await editWithKeyboard(
    connection('Mara').getByRole('button', { name: 'Mara', exact: true }),
    connection('Mara').getByRole('button', { name: 'Edit relation to Mara' }),
  );
  await connectionDialog().getByLabel('Parentage').selectOption('adopted');
  await shot(page, '58-edit-connection');
  await connectionDialog().getByRole('button', { name: 'Save', exact: true }).click();
  await connection('Mara').getByText('adopted', { exact: true }).waitFor();

  await chooseDirection('member of');
  await lookFor('Rebel Fleet');
  await connectionDialog().locator('.wb-suggest-alias', { hasText: 'Rebel Fleet' }).waitFor();
  await shot(page, '57-add-connection-entry');
  await chooseEntry('Rebellion');
  await editConnection('Rebellion');
  await connectionDialog().getByLabel('Role').fill('Commander');
  await connectionDialog().getByLabel('Certainty').selectOption('rumor');
  await connectionDialog().getByRole('button', { name: 'Save', exact: true }).click();
  await connection('Rebellion').getByText('Commander', { exact: true }).waitFor();
  await connection('Rebellion').getByText('rumor', { exact: true }).waitFor();

  await chooseDirection('comes from');
  await lookFor('Kethra IV');
  await chooseEntry('Kethra IV');
  await referenceValue('Homeworld', 'Kethra IV').waitFor();
  check((await headings()).join('|') === 'Child of|Member of', 'comes from appears only in Homeworld');
  await shot(page, '59-kira-connections');

  await chooseDirection('comes from');
  await lookFor('Kethra IV');
  await chooseEntry('Kethra IV');
  await connectionDialog().getByRole('alert').getByText('These two entries already have this relation').waitFor();
  await connectionDialog().getByRole('button', { name: 'Cancel' }).click();

  await removeConnection('Rebellion');
  const undoToast = page.getByRole('status').filter({ hasText: 'Relation to Rebellion removed' });
  await undoToast.waitFor();
  await shot(page, '60-undo-connection');
  await undoToast.getByRole('button', { name: 'Undo' }).click();
  await connection('Rebellion').getByText('Commander', { exact: true }).waitFor();
  await connection('Rebellion').getByRole('button', { name: 'Rebellion', exact: true }).click();
  await titleIs('Rebellion');
  await connection('Kira').waitFor();
  check((await headings()).includes('Has member'), 'Rebellion shows the reverse label');
  await connection('Kira').getByRole('button', { name: 'Kira', exact: true }).click();
  await titleIs('Kira');
  await connection('Mara').getByRole('button', { name: 'Mara', exact: true }).click();
  await titleIs('Mara');

  await chooseDirection('parent of');
  await lookFor('Neri');
  await connectionDialog().locator('.wb-suggest-create').click();
  await connectionDialog().getByRole('radio', { name: 'Character', exact: true }).waitFor();
  const allowedTargets = await connectionDialog().getByRole('radio').allTextContents();
  check(allowedTargets.map((label) => label.trim()).join('|') === 'Character', `new connection target has a compatible type (${allowedTargets.join('|')})`);
  await connectionDialog().getByRole('button', { name: 'Create entry' }).click();
  await connection('Neri').waitFor();
  await connection('Neri').getByRole('button', { name: 'Neri', exact: true }).click();
  await titleIs('Neri');
  await connection('Kira').getByText('via parents').waitFor();
  check((await connection('Kira').getByText('half', { exact: true }).count()) === 0, 'Children with the same sole parent are siblings');

  await ed().click();
  await type('My sister is @Kira');
  await page.locator('.wb-suggest').waitFor();
  await page.keyboard.press('Enter');
  await ed().locator('.mention', { hasText: 'Kira' }).click();
  await titleIs('Kira');
  await connection('Neri').getByText('via parents').waitFor();
  await openByName('Mara');
  await ed().click();
  await type(' @Kira');
  await page.locator('.wb-suggest').waitFor();
  await page.keyboard.press('Enter');
  await ed().locator('.mention', { hasText: 'Kira' }).click();
  await titleIs('Kira');
  const mentioned = page.locator('.mention-group');
  await mentioned.getByText('Mentioned in (2)', { exact: true }).waitFor();
  check(!(await mentioned.getByRole('button', { name: 'Neri' }).isVisible()), 'Mentioned in starts collapsed');
  await mentioned.locator('summary').scrollIntoViewIfNeeded();
  await shot(page, '61-mentioned-in-collapsed');
  await mentioned.locator('summary').press('Enter');
  await mentioned.getByRole('button', { name: 'Neri' }).waitFor();
  await mentioned.getByRole('button', { name: 'Mara' }).waitFor();
  check(await mentioned.locator('.wb-rel-item .wb-type-icon').count() === 2, 'Mention rows show entry type icons');
  check(await mentioned.locator('.wb-rel-item .wb-btn').count() === 0, 'Mention rows have no edit action');
  await mentioned.getByRole('button', { name: 'Neri' }).scrollIntoViewIfNeeded();
  await mentioned.locator('summary').evaluate((element) => element.blur());
  await shot(page, '61-mentioned-in-open');
  await mentioned.locator('summary').press('Enter');
  check(!(await mentioned.getByRole('button', { name: 'Neri' }).isVisible()), 'Mentioned in collapses with keyboard');
  await mentioned.locator('summary').press('Enter');
  await mentioned.getByRole('button', { name: 'Neri' }).click();
  await titleIs('Neri');

  await openByName('Kira');
  const more = page.getByRole('button', { name: 'More actions' });
  await more.click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  const trashNotice = page.getByRole('status').filter({ hasText: 'Kira' });
  await trashNotice.waitFor();
  await openByName('Mara');
  await connection('Neri').waitFor();
  check((await connection('Kira').count()) === 0, 'Kira disappears from Mara while in the trash');
  await openByName('Rebellion');
  await page.getByText('Mentioned in (0)', { exact: true }).waitFor();
  await page.locator('.mention-group summary').click();
  check(await page.locator('.mention-group .wb-rel-items').count() === 0, 'No empty mention list is rendered');
  await page.locator('.mention-group summary').scrollIntoViewIfNeeded();
  await shot(page, '61-mentioned-in-empty');
  check((await connection('Kira').count()) === 0, 'Kira disappears from Rebellion while in the trash');
  await trashNotice.getByRole('button', { name: 'Undo' }).click();
  await titleIs('Kira');
  await connection('Mara').waitFor();
  await connection('Rebellion').waitFor();

  // --- M2.3: Reference Fields share their values with Connections ---
  await editWithKeyboard(
    referenceValue('Homeworld', 'Kethra IV'),
    row('Homeworld').getByRole('button', { name: 'Edit relation to Kethra IV' }),
  );
  await connectionDialog().getByRole('button', { name: 'Remove', exact: true }).press('Enter');
  await referenceValue('Homeworld', 'Kethra IV').waitFor({ state: 'detached' });
  await page.getByRole('status').filter({ hasText: 'Relation to Kethra IV removed' }).getByRole('button', { name: 'Dismiss' }).click();
  await addReference('Homeworld');
  await lookFor('Kethra IV');
  await chooseEntry('Kethra IV');
  await referenceValue('Homeworld', 'Kethra IV').waitFor();

  await addReference('Species');
  await lookFor('Rebellion');
  await connectionDialog().locator('.wb-suggest-create').waitFor();
  check((await connectionDialog().locator('.wb-suggest-items .wb-suggest-name', { hasText: /^Rebellion$/ }).count()) === 0, 'Species filters out Organizations');
  await lookFor('Human');
  await connectionDialog().locator('.wb-suggest-create').click();
  const speciesTypes = (await connectionDialog().getByRole('radio').allTextContents()).map((label) => label.trim());
  check(speciesTypes.join('|') === 'Life form', `new Species is restricted to Life form (${speciesTypes.join('|')})`);
  await connectionDialog().getByRole('button', { name: 'Create entry' }).click();
  await referenceValue('Species', 'Human').waitFor();
  await row('Species').getByRole('button', { name: 'Edit relation to Human' }).click();
  await connectionDialog().getByLabel('Role').fill('Lineage');
  await connectionDialog().getByLabel('Certainty').selectOption('rumor');
  await shot(page, '63-edit-reference');
  await connectionDialog().getByRole('button', { name: 'Save', exact: true }).click();
  await row('Species').getByText('Lineage', { exact: true }).waitFor();
  await row('Species').getByText('rumor', { exact: true }).waitFor();
  await referenceValue('Species', 'Human').locator('.wb-type-icon').waitFor();
  await referenceValue('Homeworld', 'Kethra IV').locator('.wb-type-icon').waitFor();
  await page.getByRole('heading', { name: 'Fields', exact: true }).hover();
  await shot(page, '64-kira-reference-fields');
  await referenceValue('Species', 'Human').click();
  await titleIs('Human');
  await connection('Kira').waitFor();
  check((await headings()).includes('Includes'), 'Human shows Includes: Kira');
  await shot(page, '65-species-reverse-connection');
  await connection('Kira').getByRole('button', { name: 'Kira', exact: true }).click();
  await titleIs('Kira');
  await referenceValue('Homeworld', 'Kethra IV').click();
  await titleIs('Kethra IV');
  await connection('Kira').waitFor();
  check((await headings()).includes('Home of'), 'Kethra IV shows the reverse label');
  await makeEntry('Andara', 'Place');
  await makeEntry('Vesper', 'Place');
  await openByName('Kethra IV');
  const locateIn = async (name) => {
    await addReference('Located in');
    await lookFor(name);
    await chooseEntry(name);
  };
  await locateIn('Andara');
  await referenceValue('Located in', 'Andara').waitFor();
  await locateIn('Vesper');
  await connectionDialog().getByText('Kethra IV is already located in Andara. Replace?').waitFor();
  await shot(page, '62-replace-connection');
  await connectionDialog().getByRole('button', { name: 'Replace', exact: true }).click();
  await referenceValue('Located in', 'Vesper').waitFor();
  check((await referenceValue('Located in', 'Andara').count()) === 0, 'replacement leaves one location');
  await openByName('Vesper');
  await locateIn('Kethra IV');
  await connectionDialog().getByRole('alert').getByText('This would make a circle: the relation leads back to where it started').waitFor();
  await connectionDialog().getByRole('button', { name: 'Cancel' }).click();

  await makeEntry('Andara Prime', 'State');
  await addReference('Capital');
  await lookFor('Vesper');
  await chooseEntry('Vesper');
  await referenceValue('Capital', 'Vesper').click();
  await titleIs('Vesper');
  await connection('Andara Prime').waitFor();
  check((await headings()).includes('Capital of'), 'the Place shows Capital of: Andara Prime');
  await connection('Andara Prime').getByRole('button', { name: 'Andara Prime', exact: true }).click();
  await titleIs('Andara Prime');

  const fieldForm = () => page.getByRole('group', { name: 'New field' });
  const chooseRelationType = async (label) => {
    const select = fieldForm().getByLabel('Relation type');
    await select.locator('option', { hasText: new RegExp(`^${label}$`) }).waitFor({ state: 'attached' });
    await select.selectOption({ label });
  };
  await addField('Flagship', 'Reference', false);
  await chooseRelationType('owns');
  check((await fieldForm().getByLabel('Direction').locator('option').allTextContents()).join('|') === 'owns', 'State can only be the source of owns');
  check((await fieldForm().getByLabel('Relation type').locator('option', { hasText: 'parent of' }).count()) === 0, 'State cannot use parent of');
  await shot(page, '66-add-reference-field');
  await fieldForm().getByRole('button', { name: 'Add field' }).click();
  await addReference('Flagship');
  await lookFor('Vigilant');
  await chooseEntry('Vigilant');
  await referenceValue('Flagship', 'Vigilant').waitFor();
  await shot(page, '67-state-reference-fields');
  await addField('Other ship', 'Reference', false);
  const relationTypeSelect = fieldForm().getByLabel('Relation type');
  await relationTypeSelect.locator('option', { hasText: /^based in$/ }).waitFor({ state: 'attached' });
  const ownsOption = relationTypeSelect.locator('option', { hasText: /^owns$/ });
  check((await ownsOption.count()) === 0, 'a relation already shown in a field cannot be picked again');
  await fieldForm().getByLabel('Show on all states').check();
  check((await ownsOption.count()) === 0, 'Show on all refuses the same relation under a different name');
  await fieldForm().getByLabel('Name').fill('Flagship');
  await ownsOption.waitFor({ state: 'attached' });
  await fieldForm().getByRole('button', { name: 'Cancel' }).click();
  await row('Flagship').getByRole('button', { name: 'More for Flagship' }).click();
  await page.getByRole('menuitem', { name: 'Delete field' }).click();
  await connectionDialog().getByRole('button', { name: 'Delete', exact: true }).click();
  await row('Flagship').waitFor({ state: 'detached' });
  await connection('Vigilant').waitFor();

  await addField('Bases', 'Reference', false);
  await chooseRelationType('based in');
  await fieldForm().getByLabel('Show on all states').check();
  await fieldForm().getByRole('button', { name: 'Add field' }).click();
  await row('Bases').waitFor();
  await openSettings(page);
  await page.getByRole('tab', { name: 'Types and templates' }).click();
  await page.locator('.settings-type-rows .wb-side-row', { hasText: 'State' }).first().click();
  await page.locator('.settings-field-name', { hasText: /^Bases$/ }).waitFor();
  await page.locator('.settings-template').getByRole('button', { name: 'Add field' }).click();
  await fieldForm().getByLabel('Name').fill('Flagship');
  await fieldForm().getByRole('radio', { name: 'Reference' }).click();
  await chooseRelationType('owns');
  await shot(page, '68-add-template-reference');
  await fieldForm().getByRole('button', { name: 'Add field' }).click();
  await page.locator('.settings-field-name', { hasText: /^Flagship$/ }).waitFor();
  await page.getByRole('button', { name: 'Close settings' }).click();
  await referenceValue('Flagship', 'Vigilant').waitFor();
  check((await connection('Vigilant').count()) === 0, 'new template field picks up the existing connection');

  // Show the Relations layout with several directions and all three certainties.
  const examples = [
    { name: 'Sel Ombra', type: 'parent-of', fromKira: false, certainty: 'confirmed' },
    { name: 'Dace Halvarn', type: 'parent-of', fromKira: false, certainty: 'rumor' },
    { name: 'Tessaly Venn', type: 'partner-of', fromKira: true, certainty: 'confirmed' },
    { name: 'Tam Asher-Corrin', type: 'parent-of', fromKira: true, certainty: 'confirmed' },
    { name: 'Oren Tal', type: 'rival-of', fromKira: true, certainty: 'disputed' },
  ];
  for (const { name } of examples) await makeEntry(name, 'Character');
  const sceneEntries = await apiCall('GET', `/api/worlds/${worldId}/entries`);
  const idOf = (name) => sceneEntries.find((e) => e.name === name).id;
  for (const { name, type, fromKira, certainty } of examples) {
    const typeId = relTypes.types.find((relationType) => relationType.key === type).id;
    const sourceId = idOf(fromKira ? 'Kira' : name);
    const targetId = idOf(fromKira ? name : 'Kira');
    const result = await apiCall('POST', `/api/worlds/${worldId}/relations`, { typeId, sourceId, targetId, certainty });
    check(result.certainty === certainty, `relation to ${name} stored with certainty ${certainty}`);
  }
  await openByName('Kira');
  const relationsPanel = page.getByRole('region', { name: 'Relations', exact: true });
  for (const { name, certainty } of examples) {
    const relation = connection(name);
    await relation.locator(`.wb-certainty-${certainty}`).waitFor();
    await relation.getByRole('button', { name, exact: true }).locator('.wb-type-icon').waitFor();
    if (certainty !== 'confirmed') await relation.getByText(certainty, { exact: true }).waitFor();
  }
  const relationHeadings = await headings();
  check(['Child of', 'Sibling of', 'Parent of', 'Partner of', 'Member of', 'Rival of'].every((label) => relationHeadings.includes(label)),
    'Relations shows direction labels');
  await page.getByRole('heading', { name: 'Fields', exact: true }).hover();
  await relationsPanel.screenshot({ path: join(outDir, '69-relations-panel.png') });
  console.log('saved 69-relations-panel');

  // --- M2.4: the Network ---
  await makeEntry('Tovan', 'Character');
  await makeEntry('Free Worlds', 'Organization');
  const networkEntries = await apiCall('GET', `/api/worlds/${worldId}/entries`);
  const networkId = (name) => networkEntries.find((e) => e.name === name).id;
  const relate = async (type, source, target, certainty = 'confirmed') => {
    const typeId = relTypes.types.find((relationType) => relationType.key === type).id;
    const result = await apiCall('POST', `/api/worlds/${worldId}/relations`, { typeId, sourceId: networkId(source), targetId: networkId(target), certainty });
    check(result.id !== undefined, `${source} ${type} ${target}`);
  };
  await relate('member-of', 'Tovan', 'Rebellion');
  await relate('allied-with', 'Free Worlds', 'Rebellion');
  await openByName('Kira');
  const canvas = page.locator('.network-canvas');
  const box = (name) => canvas.locator('.network-entry', { has: page.locator('.network-entry-name', { hasText: new RegExp(`^${name}$`) }) });
  const settled = () => page.locator('.network-canvas[data-settled="true"]').waitFor();
  const shownNodes = async () => (await canvas.locator('.network-entry-name').allTextContents()).sort();

  await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Network', exact: true }).click();
  await page.getByRole('heading', { name: 'Network of Kira' }).waitFor();
  await settled();
  const fromKira = await shownNodes();
  check(['Mara', 'Rebellion', 'Kethra IV', 'Dace Halvarn', 'Oren Tal'].every((name) => fromKira.includes(name)), `Kira's network shows her neighbors (${fromKira.join(', ')})`);
  check(!fromKira.includes('Tovan') && !fromKira.includes('Neri'), 'neighbors of neighbors wait until unfolded');
  check((await canvas.locator('g.network-relation.is-rumor').count()) >= 2, 'rumors are drawn as rumor lines');
  check((await canvas.locator('g.network-relation.is-disputed').count()) === 1, 'the dispute is drawn as a dotted line');
  await shot(page, '71-network');

  // The label appears over a line: the rumor between Dace Halvarn and Kira.
  const rumorLines = canvas.locator('g.network-relation.is-rumor .network-hit');
  const tooltip = page.locator('.network-tooltip');
  let label = '';
  for (let i = 0; i < (await rumorLines.count()) && !label.startsWith('Dace Halvarn'); i++) {
    await rumorLines.nth(i).hover({ force: true });
    label = (await tooltip.locator('.text-ui').textContent({ timeout: 2000 }).catch(() => '')) ?? '';
  }
  check(label === 'Dace Halvarn parent of Kira', `hovering a line shows its label from the arrow's side (${label})`);
  check((await tooltip.locator('.network-tooltip-details').textContent()) === 'rumor', 'the label says rumor');
  await shot(page, '72-network-label');
  await page.locator('.network-head').hover();

  await box('Rebellion').click();
  await box('Tovan').waitFor();
  await box('Free Worlds').waitFor();
  await settled();
  check(await box('Rebellion').getAttribute('aria-pressed') === 'true', 'the unfolded Rebellion is marked');
  await shot(page, '73-network-unfolded');

  await page.getByRole('button', { name: 'Hide uncertain' }).click();
  await box('Dace Halvarn').waitFor({ state: 'detached' });
  await settled();
  const certainOnly = await shownNodes();
  check(!certainOnly.includes('Oren Tal'), 'the disputed rival disappears with Hide uncertain');
  check(!certainOnly.includes('Rebellion') && !certainOnly.includes('Tovan'), 'what hangs only on a rumor disappears with it');
  check((await canvas.locator('g.is-rumor, g.is-disputed').count()) === 0, 'no uncertain lines are left');
  await shot(page, '74-network-hide-uncertain');
  await page.getByRole('button', { name: 'Hide uncertain' }).click();
  await box('Dace Halvarn').waitFor();

  await page.getByRole('button', { name: 'Relation group' }).click();
  await page.getByRole('menuitemradio', { name: 'Family' }).click();
  await box('Rebellion').waitFor({ state: 'detached' });
  await settled();
  const family = await shownNodes();
  check(family.join('|') === ['Dace Halvarn', 'Kira', 'Mara', 'Sel Ombra', 'Tam Asher-Corrin', 'Tessaly Venn'].join('|'), `Family shows only family lines (${family.join(', ')})`);
  await shot(page, '75-network-family');
  await page.getByRole('button', { name: 'Relation group' }).click();
  await page.getByRole('menuitemradio', { name: 'All groups' }).click();
  await box('Rebellion').waitFor();

  await page.getByRole('button', { name: 'Mentions', exact: true }).click();
  await box('Neri').waitFor();
  check((await canvas.locator('g.network-mention').count()) >= 1, 'Mentions appear as thin lines when switched on');
  await settled();
  await shot(page, '76-network-mentions');
  await page.getByRole('button', { name: 'Mentions', exact: true }).click();
  await box('Neri').waitFor({ state: 'detached' });

  // Drag a node: it stays where it is dropped.
  const before = await box('Tovan').boundingBox();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 60, before.y + before.height / 2 + 40, { steps: 6 });
  await page.mouse.up();
  await settled();
  const after = await box('Tovan').boundingBox();
  check(Math.abs(after.x - before.x - 60) < 3 && Math.abs(after.y - before.y - 40) < 3, 'a dragged node stays where it was dropped');
  check(await box('Tovan').getAttribute('aria-pressed') === 'false', 'dragging does not unfold');

  // Double-click opens the Entry; Back returns to the Network as it was.
  await box('Mara').dblclick();
  await titleIs('Mara');
  await page.locator('.shell-content').click({ button: 'right', position: { x: 8, y: 8 } });
  await page.getByRole('menuitem', { name: 'Back' }).click();
  await page.getByRole('heading', { name: 'Network of Kira' }).waitFor();
  await box('Tovan').waitFor();
  check(true, 'Back returns to the Network with the Rebellion still unfolded');
  check(await box('Mara').getAttribute('aria-pressed') === 'false', 'a double-click opens Mara without unfolding her');

  // Right-click on a node offers "Show in network" for that Entry.
  await box('Kethra IV').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show in network' }).click();
  await page.getByRole('heading', { name: 'Network of Kethra IV' }).waitFor();
  await box('Kira').waitFor();
  await openByName('Kira');

  // --- M3.1: fixed Time Spans on the entry page ---
  const entryBar = page.locator('header.title-bar');
  const timeBlock = page.getByRole('region', { name: /^(Lifespan|Existence|Date)$/ });
  const timeRow = (label) => timeBlock.locator('.wb-field-row').filter({
    has: page.getByText(label, { exact: true }),
  });
  const timeDialog = page.getByRole('dialog');
  const boundaryChoice = (name) => timeDialog.getByRole('combobox', { name, exact: true });
  const saveTime = () => timeDialog.getByRole('button', { name: 'Save', exact: true }).click();
  await openByName('Ilya Corrin');
  await timeBlock.getByRole('button', { name: 'Undated' }).click();
  const born = timeDialog.getByRole('group', { name: 'Born' });
  check(await timeDialog.getByRole('combobox').count() === 2, 'the Lifespan editor has one selection per boundary');
  check(await boundaryChoice('Born').inputValue() === 'exact', 'the birth defaults to Exact');
  check(await boundaryChoice('Died').inputValue() === 'open', 'a new Lifespan ends at Today by default');
  await boundaryChoice('Born').selectOption('circa');
  await born.getByLabel('Date', { exact: true }).fill('9.50167');
  await shot(page, '77-lifespan-editor');
  await saveTime();
  const birthValue = timeRow('Born').getByRole('button', { name: 'c. 9.50167 GZ · age c. 52' });
  await birthValue.waitFor();
  check(await birthValue.locator('.wb-date-uncertain').textContent() === 'c. 9.50167 GZ', 'the circa birth date is marked uncertain and the age counts completed years');
  await timeRow('Died').getByRole('button', { name: '—', exact: true }).waitFor();
  check(await timeRow('Died').locator('.wb-date-uncertain').count() === 0, 'an open Lifespan end has no uncertainty mark');
  await shot(page, '78-lifespan');

  await entryBar.getByRole('button', { name: 'Toggle fields' }).click();
  await timeBlock.waitFor({ state: 'detached' });
  await entryBar.getByRole('button', { name: 'Toggle fields' }).click();
  await page.getByRole('button', { name: 'Writing mode' }).click();
  await timeBlock.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Exit writing mode' }).click();
  await birthValue.waitFor();
  await birthValue.click();
  await boundaryChoice('Died').selectOption('unknown');
  await saveTime();
  await timeRow('Died').getByRole('button', { name: 'unknown', exact: true }).waitFor();
  check(await timeRow('Died').locator('.wb-date-uncertain').textContent() === 'unknown', 'an unknown end is marked uncertain');
  await timeRow('Born').getByRole('button', { name: 'c. 9.50167 GZ', exact: true }).waitFor();

  await openByName('Siege of Halcyon Gate');
  await timeBlock.getByRole('button', { name: 'Undated' }).click();
  const start = timeDialog.getByRole('group', { name: 'Start', exact: true });
  const end = timeDialog.getByRole('group', { name: 'End', exact: true });
  check(await timeDialog.getByRole('combobox').count() === 2, 'the Event editor has one selection per boundary');
  check(await boundaryChoice('End').inputValue() === 'none', 'an Event defaults to a single date');
  await boundaryChoice('Start').selectOption('between');
  await start.getByLabel('Date', { exact: true }).fill('50175');
  await start.getByLabel('Second date').fill('50177');
  await boundaryChoice('End').selectOption('exact');
  await end.getByLabel('Date', { exact: true }).fill('50170');
  await saveTime();
  await timeDialog.getByRole('alert').filter({ hasText: 'The end cannot be earlier than the start.' }).waitFor();
  await end.getByLabel('Date', { exact: true }).fill('50184');
  await shot(page, '79-event-time-editor');
  await saveTime();
  await timeRow('Start').getByRole('button', { name: 'between 50175 and 50177 GZ' }).waitFor();
  const eventEnd = timeRow('End').getByRole('button', { name: '50184 GZ' });
  await eventEnd.waitFor();
  check(await timeBlock.locator('.wb-field-row').count() === 2, 'an Event range shows separate Start and End rows');
  check(await eventEnd.locator('.wb-date-uncertain').count() === 0, 'the exact Event end has no uncertainty mark');
  await shot(page, '80-event-time');
  await eventEnd.click();
  check(await start.getByLabel('Second date').inputValue() === '50177', 'the second date is restored for editing');
  await boundaryChoice('Start').selectOption('exact');
  await start.getByLabel('Date', { exact: true }).fill('50184');
  await boundaryChoice('End').selectOption('none');
  await saveTime();
  const eventDate = timeRow('When').getByRole('button', { name: '50184 GZ' });
  await eventDate.waitFor();
  check(await timeBlock.locator('.wb-field-row').count() === 1, 'a single-date Event shows one When row');
  await shot(page, '81-event-single-date');
  await eventDate.click();
  await timeDialog.getByRole('button', { name: 'Remove time', exact: true }).click();
  await timeBlock.getByRole('button', { name: 'Undated' }).waitFor();
  await openByName('Human');
  await page.getByText('Life expectancy in years', { exact: true }).waitFor();
  check(await timeBlock.count() === 0, 'Life forms show Life expectancy in years without a Time Span');

  // --- M3.2: the Timeline ---
  // A Time Span from years only: World Dates are seconds since 1 January of year 0 (ADR 0003).
  const yearDate = (y) => ({
    value: (365 * y + Math.floor((y + 3) / 4) - Math.floor((y + 99) / 100) + Math.floor((y + 399) / 400)) * 86400,
    granularity: 'year',
  });
  const at = (y, precision = 'exact') => ({ kind: 'date', date: yearDate(y), precision });
  const tlEntries = await apiCall('GET', `/api/worlds/${worldId}/entries`);
  const entryNamed = async (name, typeId) => tlEntries.find((e) => e.name === name) ?? (await made(name, typeId));
  const dated = async (name, typeId, span) => {
    const entry = await entryNamed(name, typeId);
    await apiCall('PUT', `/api/worlds/${worldId}/entries/${entry.id}/time-span`, span);
    return entry;
  };
  const ilya = await dated('Ilya Corrin', 'character', { start: at(50161, 'circa'), end: { kind: 'open' } });
  await dated('Harlan Corrin', 'character', { start: at(50098), end: at(50170) });
  await dated('Kael Corrin', 'character', { start: at(50164), end: { kind: 'unknown' } });
  const laneWars = await dated('The Lane Wars', 'event', {
    start: { kind: 'date', precision: 'between', date: yearDate(50175), date2: yearDate(50177) },
    end: at(50189),
  });
  const siege = await dated('Siege of Halcyon Gate', 'event', { start: at(50184) });
  await dated('Treaty of Varn', 'event', { start: at(50190, 'circa') });
  const jan1 = yearDate(50220).value;
  await dated('Varn Armistice', 'event', {
    start: { kind: 'date', precision: 'exact', date: { value: jan1 + 71 * 86400, granularity: 'day' } }, // 12 March, a leap year
  });
  await dated('Raid on Varn Station', 'event', {
    start: { kind: 'date', precision: 'exact', date: { value: jan1 + 213 * 86400, granularity: 'month' } }, // 1 August
  });
  await dated('Free Lanes Compact', 'organization', { start: at(50171), end: { kind: 'open' } });
  const tookPartIn = relTypes.types.find((ty) => ty.key === 'took-part-in').id;
  for (const event of [siege, laneWars]) {
    await apiCall('POST', `/api/worlds/${worldId}/relations`, { typeId: tookPartIn, sourceId: ilya.id, targetId: event.id });
  }

  const timelineRow = (name) => page.locator('.timeline-row:not(.is-relation)', { has: page.locator('.wb-entry-link-name', { hasText: new RegExp(`^${name}$`) }) });
  const zoomButton = (name) => page.getByRole('group', { name: 'Zoom' }).getByRole('button', { name, exact: true });
  const tickLabels = async () => (await page.locator('.timeline-tick-label').allTextContents()).filter(Boolean);
  await page.locator('.wb-sidebar-top').getByRole('button', { name: 'Timeline', exact: true }).click();
  await page.getByRole('heading', { name: 'Timeline', exact: true }).waitFor();
  await page.getByText('Present 12.3.50220 GZ', { exact: true }).waitFor();
  await timelineRow('Ilya Corrin').waitFor();
  check((await page.locator('.timeline-group-toggle .text-label').allTextContents()).join('|') === 'Events|Lifespans|Organizations & States|Relations', 'the Timeline shows its four groups');
  const lifespanNames = await page.locator('.timeline-group').nth(1).locator('.timeline-row .wb-entry-link-name').allTextContents();
  check(lifespanNames.slice(0, 3).join('|') === 'Harlan Corrin|Ilya Corrin|Kael Corrin', `Lifespans are sorted by their start (${lifespanNames.join(', ')})`);
  check(await timelineRow('Ilya Corrin').locator('.tl-fuzz').count() === 1 && await timelineRow('Ilya Corrin').locator('.tl-arrow').count() === 1, 'a circa birth is hatched and an open end has an arrow');
  check(await timelineRow('The Lane Wars').locator('.tl-fuzz').count() === 1 && await timelineRow('The Lane Wars').locator('.tl-core').count() === 1, 'the war is a bar with a hatched start');
  check(await timelineRow('Treaty of Varn').locator('.tl-tick').count() === 1 && await timelineRow('Treaty of Varn').locator('.tl-fuzz').count() === 1, 'a circa Event is a stroke with hatching');
  check(await timelineRow('Kael Corrin').locator('.tl-edge').count() === 1, 'an unknown end has a dashed edge');
  check(await timelineRow('Ilya Corrin').locator('.timeline-row-date').textContent() === 'c. 50161 GZ – today', 'the row shows its date as text');
  const presentLine = await page.locator('.timeline-present-line').boundingBox();
  const armisticeTick = await timelineRow('Varn Armistice').locator('.tl-tick').boundingBox();
  const raidTick = await timelineRow('Raid on Varn Station').locator('.tl-tick').boundingBox();
  check(presentLine && armisticeTick && Math.abs(armisticeTick.x + armisticeTick.width / 2 - presentLine.x) < 0.1, 'the Present line matches an Event on that exact day');
  check(presentLine && raidTick && raidTick.x + raidTick.width / 2 > presentLine.x, 'an Event later in the same year lies in the darkened area');
  check(await page.locator('.timeline-after-present').count() === 2, 'the area after the Present is darkened');
  check((await page.locator('.timeline-undated-card').allTextContents()).some((text) => text.trim().startsWith('Kethran Navy')), 'Undated lists Entries without a date');
  check(await zoomButton('Decades').getAttribute('aria-pressed') === 'true', 'the Timeline opens at Decades');
  await shot(page, '82-timeline');

  await zoomButton('Years').click();
  await page.waitForFunction(() => document.querySelector('.timeline-zoom [aria-pressed="true"]')?.textContent === 'Years');
  const yearTicks = await tickLabels();
  check(yearTicks.length > 3 && Number(yearTicks[1]) - Number(yearTicks[0]) <= 2, `Years shows single years (${yearTicks.slice(0, 4).join(', ')})`);
  await shot(page, '83-timeline-years');
  await zoomButton('Fit all').click();
  const track = await page.locator('.timeline-track').boundingBox();
  const harlan = await timelineRow('Harlan Corrin').locator('.tl-core').boundingBox();
  check(harlan.x >= track.x && harlan.x + harlan.width <= track.x + track.width, 'Fit all brings everything into view');
  await shot(page, '84-timeline-fit-all');
  await zoomButton('Centuries').click();
  const beforeWheel = await tickLabels();
  await page.mouse.move(track.x + track.width / 2, track.y + 120);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -600);
  await page.keyboard.up('Control');
  await page.waitForFunction((before) => [...document.querySelectorAll('.timeline-tick-label')].map((el) => el.textContent).filter(Boolean).join('|') !== before, beforeWheel.join('|'));
  check(await zoomButton('Centuries').getAttribute('aria-pressed') === 'false', 'Ctrl + wheel zooms in steplessly');
  await zoomButton('Decades').click();

  await page.getByRole('button', { name: /^Lifespans/ }).click();
  await timelineRow('Harlan Corrin').waitFor({ state: 'detached' });
  check(await page.locator('.timeline-group').nth(1).locator('.tl-mini').count() >= 3, 'a collapsed group shows its bars small in one line');
  await shot(page, '85-timeline-collapsed');
  await page.getByRole('button', { name: 'Collapse all' }).click();
  await page.getByRole('button', { name: 'Expand all' }).click();
  await timelineRow('Harlan Corrin').waitFor();

  await timelineRow('Ilya Corrin').locator('.timeline-entry').click();
  await titleIs('Ilya Corrin');
  await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Show on timeline' }).click();
  const chip = page.locator('.timeline-highlight');
  await chip.waitFor();
  check((await chip.textContent()).includes('Ilya Corrin'), 'Show on timeline highlights the Entry');
  check(await timelineRow('Ilya Corrin').getAttribute('class').then((c) => c.includes('is-highlighted')), 'the highlighted row is in the accent color');
  check(await timelineRow('Siege of Halcyon Gate').getAttribute('class').then((c) => c.includes('is-highlighted'))
    && await timelineRow('The Lane Wars').getAttribute('class').then((c) => c.includes('is-highlighted')), 'the Events Ilya took part in are highlighted too');
  check(!(await timelineRow('Harlan Corrin').getAttribute('class')).includes('is-highlighted'), 'others stay as they are');
  const area = await page.locator('.timeline-scroll').boundingBox();
  await page.waitForFunction(() => {
    const row = document.querySelector('.timeline-row.is-highlighted');
    const scroller = document.querySelector('.timeline-scroll');
    return row && scroller && scroller.scrollTop > 0;
  });
  const ilyaBox = await timelineRow('Ilya Corrin').boundingBox();
  check(ilyaBox.y >= area.y && ilyaBox.y + ilyaBox.height <= area.y + area.height, 'Show on timeline scrolls to the highlighted row');
  await shot(page, '86-timeline-highlight');
  await chip.getByRole('button', { name: 'Clear highlight' }).click();
  await chip.waitFor({ state: 'detached' });

  await page.locator('.wb-side-fav', { hasText: 'Kethran Navy' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show on timeline' }).click();
  await chip.filter({ hasText: 'Kethran Navy' }).waitFor();
  const navyCard = page.locator('.timeline-undated-card', { hasText: 'Kethran Navy' });
  check((await navyCard.getAttribute('class')).includes('is-highlighted'), 'Show on timeline from the right-click menu marks an Undated Entry');
  await page.waitForFunction(() => {
    const card = document.querySelector('.timeline-undated-card.is-highlighted');
    if (!card) return false;
    const box = card.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= window.innerHeight;
  });
  check(true, 'Show on timeline scrolls down to the Undated card (#62)');
  await shot(page, '95-timeline-undated');
  await navyCard.locator('.wb-entry-link').click();
  await titleIs('Kethran Navy');

  // --- M3.3: Time Spans on Relations ---
  const relationBoundary = (name) => connectionDialog().getByRole('group', { name, exact: true });
  const setRelationBoundary = async (name, option, date) => {
    const boundary = relationBoundary(name);
    await boundary.getByRole('combobox').selectOption(option);
    if (date) await boundary.getByLabel('Date', { exact: true }).fill(date);
  };
  const enableRelationTime = () => connectionDialog().getByRole('checkbox', { name: 'Time span' }).check();
  const saveRelation = () => connectionDialog().getByRole('button', { name: 'Save', exact: true }).click();

  await openByName('Ilya Corrin');
  await chooseDirection('member of');
  await lookFor('Kethran Navy');
  await chooseEntry('Kethran Navy');
  await editConnection('Kethran Navy');
  await connectionDialog().getByLabel('Role').fill('Pilot');
  await enableRelationTime();
  await setRelationBoundary('Start', 'exact', '50179');
  await setRelationBoundary('End', 'exact', '50184');
  check(await relationBoundary('End').locator('option[value="none"]').count() === 0, 'a Relation time span requires an end');
  check(await relationBoundary('End').locator('option[value="unknown"]').count() === 1, 'a Relation can have an unknown end');
  await shot(page, '87-edit-relation-time');
  await saveRelation();
  await connection('Kethran Navy').getByText('50179 – 50184 GZ', { exact: true }).waitFor();
  check(await connection('Kethran Navy').locator('.connection-entry + .connection-details + .wb-rel-span').count() === 1
    && await connection('Kethran Navy').locator('.connection-details').textContent() === 'Pilot',
  'the membership role stays next to the entry name and the time span follows it');

  await chooseDirection('member of');
  await enableRelationTime();
  await setRelationBoundary('Start', 'exact', '50185');
  await setRelationBoundary('End', 'open');
  await lookFor('Free Lanes Compact');
  await chooseEntry('Free Lanes Compact');
  await connection('Free Lanes Compact').getByText('50185 GZ – today', { exact: true }).waitFor();
  check(await connection('Kethran Navy').evaluate((el) => el.classList.contains('is-ended'))
    && !(await connection('Free Lanes Compact').evaluate((el) => el.classList.contains('is-ended'))), 'only the ended membership is faded');
  await page.getByRole('heading', { name: 'Relations', exact: true }).hover();
  await page.locator('.shell-content').evaluate((container) => { container.scrollTop = 0; });
  await shot(page, '88-membership-time');
  await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Network' }).click();
  await settled();
  check(await canvas.locator('.network-relation.is-outside-present').count() === 1, 'the ended membership has a faint line in the Network');
  await shot(page, '89-network-relation-time');

  await makeEntry('Haven', 'Place');
  await openByName('Andara Prime');
  await row('Capital').getByRole('button', { name: 'Edit relation to Vesper' }).click();
  await enableRelationTime();
  await setRelationBoundary('Start', 'exact', '50160');
  await setRelationBoundary('End', 'exact', '6.50220');
  await saveRelation();
  await addReference('Capital');
  await enableRelationTime();
  await setRelationBoundary('Start', 'unknown');
  await setRelationBoundary('End', 'exact', '50160');
  await lookFor('Andara');
  await chooseEntry('Andara');
  await referenceValue('Capital', 'Vesper').waitFor();
  await referenceValue('Capital', 'earlier: Andara (until 50160 GZ)').waitFor();
  check(await connectionDialog().count() === 0, 'a capital handover in the same year saves without Replace');
  await addReference('Capital');
  await enableRelationTime();
  await setRelationBoundary('Start', 'exact', '6.50220');
  await setRelationBoundary('End', 'open');
  await lookFor('Haven');
  await chooseEntry('Haven');
  await referenceValue('Capital', 'Haven (6.50220 GZ – today)').waitFor();
  await referenceValue('Capital', 'Vesper').waitFor();
  check(await row('Capital').getByRole('button', { name: /^earlier:/ }).count() === 1, 'only the past capital has the earlier prefix');
  await page.getByRole('heading', { name: 'Fields', exact: true }).hover();
  await shot(page, '90-capital-history');

  const setPresent = async (date) => {
    await openSettings(page);
    await page.getByRole('group', { name: 'World', exact: true }).getByRole('tab', { name: 'General' }).click();
    await page.getByLabel('Present').fill(date);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.locator('.settings-saved').waitFor();
    await page.getByRole('button', { name: 'Close settings' }).click();
  };
  await setPresent('6.50220');
  await openByName('Andara Prime');
  await referenceValue('Capital', 'Haven').waitFor();
  await referenceValue('Capital', 'earlier: Vesper (50160 – 6.50220 GZ)').waitFor();
  check(await row('Capital').locator('.connection-row:not(.is-reference-history)').count() === 1,
    'Haven is the sole main Capital at the handover, with Vesper under earlier (#62)');
  await shot(page, '97-capital-handover');
  await setPresent('12.3.50220');
  await openByName('Andara Prime');
  await referenceValue('Capital', 'Vesper').waitFor();

  // --- M3.4: Relations on the Timeline ---
  const neri = await made('Neri Asko', 'character');
  const partnerOf = relTypes.types.find((ty) => ty.key === 'partner-of').id;
  await apiCall('POST', `/api/worlds/${worldId}/relations`, {
    typeId: partnerOf, sourceId: ilya.id, targetId: neri.id, certainty: 'rumor', timeSpan: { start: at(50193), end: { kind: 'open' } },
  });
  const relationRow = (text) => page.locator('.timeline-row.is-relation', { has: page.locator(`.timeline-row-names[title="${text}"]`) });
  const navyRow = relationRow('Ilya Corrin, member of Kethran Navy');
  const rumorRow = page.locator('.timeline-row.is-relation', { has: page.locator('.timeline-certainty', { hasText: 'rumor' }) });
  await page.locator('.wb-sidebar-top').getByRole('button', { name: 'Timeline', exact: true }).click();
  await navyRow.waitFor();
  check(await page.locator('.timeline-group-toggle .text-label').last().textContent() === 'Relations', 'Relations come last');
  check(await navyRow.locator('.timeline-row-date').textContent() === '50179 – 50184 GZ' && await navyRow.locator('.tl-core').count() === 1,
    'a membership with a Time Span is a bar on the Timeline');
  check(await relationRow('Ilya Corrin, member of Free Lanes Compact').locator('.tl-arrow').count() === 1, 'an ongoing membership runs to the Present');
  check(await rumorRow.count() === 1 && (await rumorRow.locator('.timeline-relation-text').textContent()).includes('partner of'), 'a rumored Relation shows the word rumor');
  const relationNames = await page.locator('.timeline-row.is-relation .timeline-row-names').evaluateAll((els) => els.map((el) => el.title));
  check(relationNames.indexOf('Ilya Corrin, member of Kethran Navy') < relationNames.indexOf('Ilya Corrin, member of Free Lanes Compact'),
    `Relations are sorted by their start (${relationNames.join(', ')})`);
  check(!relationNames.some((name) => name.includes('took part in')), 'timeless Relations stay off the Timeline');
  // Done when (M3): a Lifespan, a war and a membership with a Time Span are on the Timeline.
  check(await timelineRow('Ilya Corrin').locator('.tl-arrow').count() === 1 && await timelineRow('The Lane Wars').locator('.tl-core').count() === 1
    && await navyRow.locator('.tl-core').count() === 1, 'a Lifespan, a war and a membership appear on the Timeline');
  const havenRow = relationRow('Andara Prime, has capital Haven');
  const havenCore = await havenRow.locator('.tl-core').boundingBox();
  const havenArrow = await havenRow.locator('.tl-arrow').boundingBox();
  const presentNow = await page.locator('.timeline-present-line').boundingBox();
  check(havenCore && havenArrow && havenArrow.x > havenCore.x + havenCore.width / 2 && havenCore.x > presentNow.x,
    'a span that begins after the Present has its arrow right behind its bar, not at the Present (#62)');
  await navyRow.scrollIntoViewIfNeeded();
  await shot(page, '91-timeline-relations');

  const relationCount = () => page.locator('.timeline-group-toggle', { hasText: 'Relations' }).locator('.timeline-count').textContent();
  const countBefore = Number(await relationCount());
  const lifespansBefore = await page.locator('.timeline-group').nth(1).locator('.timeline-row').count();
  await page.getByRole('button', { name: 'Hide uncertain' }).click();
  await rumorRow.waitFor({ state: 'detached' });
  check(Number(await relationCount()) === countBefore - 1 && await navyRow.count() === 1, 'Hide uncertain hides the rumor only');
  check(await page.locator('.timeline-group').nth(1).locator('.timeline-row').count() === lifespansBefore, 'Hide uncertain leaves Entries alone');
  await shot(page, '92-timeline-hide-uncertain');
  await page.getByRole('button', { name: 'Hide uncertain' }).click();
  await rumorRow.waitFor();

  await openByName('Ilya Corrin');
  await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Show on timeline' }).click();
  await chip.filter({ hasText: 'Ilya Corrin' }).waitFor();
  const isHighlighted = async (locator) => (await locator.getAttribute('class')).includes('is-highlighted');
  check(await isHighlighted(navyRow) && await isHighlighted(relationRow('Ilya Corrin, member of Free Lanes Compact')) && await isHighlighted(rumorRow),
    'highlighting a Character marks its Relations');
  const capitalRows = page.locator('.timeline-row.is-relation', { has: page.locator('.timeline-row-names[title^="Andara Prime"]') });
  check(await capitalRows.count() > 0 && !(await isHighlighted(capitalRows.first())), 'other Relations stay as they are');
  await navyRow.scrollIntoViewIfNeeded();
  await shot(page, '93-timeline-highlight-relations');

  // #62: "Show on timeline" for a Location: it has no row of its own, its capital Relation comes into view.
  await chip.getByRole('button', { name: 'Clear highlight' }).click();
  await page.locator('.wb-side-entry', { hasText: 'Haven' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show on timeline' }).click();
  await chip.filter({ hasText: 'Haven' }).waitFor();
  check(await isHighlighted(havenRow) && await chip.locator('.timeline-highlight-none').count() === 0, 'a Location highlights its dated Relations');
  await page.waitForFunction(() => {
    const row = document.querySelector('.timeline-row.is-relation.is-highlighted');
    const scroller = document.querySelector('.timeline-scroll');
    if (!row || !scroller) return false;
    const a = row.getBoundingClientRect();
    const b = scroller.getBoundingClientRect();
    return a.top >= b.top && a.bottom <= b.bottom;
  });
  check(true, 'Show on timeline scrolls to the Relation of a Location');
  await shot(page, '96-timeline-place');
  await openByName('Kethra IV');
  await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Show on timeline' }).click();
  await chip.filter({ hasText: 'Kethra IV' }).waitFor();
  check(await chip.locator('.timeline-highlight-none').textContent() === 'Nothing dated yet', 'an Entry with nothing on the Timeline says so');
  await chip.getByRole('button', { name: 'Clear highlight' }).click();

  // Issue #53 last: it restarts the program, so the helpers bound to the first window end here.
  await openByName('Kira');
  // Issue #53: Levels with "+" and "−"; unfolded Entries, switches and the arrangement survive
  // a restart; Reset starts over. These helpers ask the current window, also after the restart.
  const netBox = (name) => page.locator('.network-canvas .network-entry', { has: page.locator('.network-entry-name', { hasText: new RegExp(`^${name}$`) }) });
  const netSettled = () => page.locator('.network-canvas[data-settled="true"]').waitFor();
  const levelText = () => page.locator('.network-level').textContent();
  const openKiraNetwork = async () => {
    await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Network', exact: true }).click();
    await page.getByRole('heading', { name: 'Network of Kira' }).waitFor();
    await netSettled();
  };
  const networkPositions = () => page.locator('.network-canvas .network-entry').evaluateAll((nodes) =>
    Object.fromEntries(nodes.map((node) => [node.dataset.entryId, {
      x: parseFloat(node.style.left),
      y: parseFloat(node.style.top),
    }])),
  );
  // CSS serializes layout coordinates to fewer decimal places than the saved data.
  const samePosition = (a, b) => b && Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01;

  await openKiraNetwork();
  check((await levelText()) === 'Level 2', 'with the Rebellion unfolded the network shows Level 2');
  await page.getByRole('button', { name: 'Show one level less' }).click();
  await netBox('Tovan').waitFor({ state: 'detached' });
  check((await levelText()) === 'Level 1', '"−" folds the outer level again');
  check(await page.getByRole('button', { name: 'Show one level less' }).isDisabled(), '"−" stops at the start entry');
  await page.getByRole('button', { name: 'Show one level more' }).click();
  await netBox('Tovan').waitFor();
  await netBox('Free Worlds').waitFor();
  await netSettled();
  check((await levelText()) === 'Level 2', '"+" unfolds every shown entry at once');
  check(await netBox('Mara').getAttribute('aria-pressed') === 'true' && await netBox('Kethra IV').getAttribute('aria-pressed') === 'true', 'all neighbors are marked unfolded');
  await page.getByRole('button', { name: 'Mentions', exact: true }).click();
  await netBox('Neri').waitFor();
  await netSettled();
  const dragFrom = await netBox('Tovan').boundingBox();
  await page.mouse.move(dragFrom.x + dragFrom.width / 2, dragFrom.y + dragFrom.height / 2);
  await page.mouse.down();
  await page.mouse.move(dragFrom.x + dragFrom.width / 2 + 90, dragFrom.y + dragFrom.height / 2 - 50, { steps: 6 });
  await page.mouse.up();
  await netSettled();
  await shot(page, '77-network-levels');
  const positionsBefore = await networkPositions();
  const tovanId = await netBox('Tovan').getAttribute('data-entry-id');

  // Close the window right away (the last save happens while closing) and start again.
  await closeWindow(app, page);
  ({ app, page } = await launch());
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await openByName('Kira');
  const restoredView = page.waitForResponse((response) =>
    response.request().method() === 'GET' && response.url().endsWith('/network-view') && response.ok(),
  );
  await openKiraNetwork();
  await netBox('Free Worlds').waitFor();
  check((await levelText()) === 'Level 2', 'after a restart the network is unfolded as it was left');
  check(await page.getByRole('button', { name: 'Mentions', exact: true }).getAttribute('aria-pressed') === 'true', 'the switches are kept too');
  await netBox('Neri').waitFor();
  const savedNetwork = await (await restoredView).json();
  const positionsAfter = await networkPositions();
  check(savedNetwork.positions[tovanId]?.fixed && samePosition(positionsBefore[tovanId], positionsAfter[tovanId]),
    'the dragged entry is where it was dropped');
  // Measuring node boxes again can move unpinned entries. Check the positions loaded before that layout pass.
  check(Object.entries(positionsBefore).every(([id, position]) => samePosition(position, savedNetwork.positions[id])),
    'the saved positions of all visible entries are loaded after a restart');
  await shot(page, '78-network-after-restart');

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await netBox('Tovan').waitFor({ state: 'detached' });
  await netSettled();
  check((await levelText()) === 'Level 1', 'Reset folds everything back to the start entry');
  check(await netBox('Rebellion').getAttribute('aria-pressed') === 'false', 'nothing but the start entry is unfolded after Reset');
  await shot(page, '79-network-reset');
  await page.getByRole('button', { name: 'Mentions', exact: true }).click();
  await openByName('Kira');

  // 6. Switch world: start screen with recent list
  const startState = await page.evaluate(async () => (await fetch('/api/app')).json());
  const exampleWorld = startState.recentWorlds[0];
  const recentWorlds = [exampleWorld, ...Array.from({ length: 9 }, (_, i) => ({
    ...exampleWorld, name: `Example World ${i + 2}`, path: `Worlds/Example World ${i + 2}`,
  }))];
  await page.route('**/api/app', (route) => route.fulfill({
    json: { ...startState, lastWorldPath: null, recentWorlds },
  }), { times: 1 });
  await page.locator('.wb-world').click();
  await page.getByRole('menuitem', { name: 'Switch world' }).click();
  await page.getByText('My worlds').waitFor();
  await page.getByRole('button', { name: 'Create world' }).click();
  await page.getByLabel('Name').fill('Andara Reach');
  await page.getByLabel('Present').fill('1');
  await page.getByRole('dialog').getByRole('button', { name: 'Create world' }).click();
  await page.getByText('A folder with this name already exists').waitFor();
  await shot(page, '08-create-world-exists');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await shot(page, '09-start-recent');
  const startTitleBar = page.getByRole('banner', { name: 'Title bar' });
  await startTitleBar.getByRole('button', { name: 'Maximize', exact: true }).waitFor();
  check(await startTitleBar.locator('.wb-world, .title-search, .title-history').count() === 0,
    'the Start screen title bar has only window controls');
  await page.route(updateRoute, (route) => route.fulfill({
    json: { version: currentVersion, availability: 'enabled', autoUpdate: true, status: { kind: 'ready', version: nextVersion }, success: null },
  }));
  await page.locator('.start-updates').getByRole('button', { name: 'Restart to update' }).waitFor();
  await page.locator('.update-toast').getByRole('button', { name: 'Dismiss update notice' }).click();
  await page.setViewportSize({ width: 900, height: 560 });
  const recentList = page.locator('.start-list');
  const updateFooter = page.locator('.start-updates');
  check(await recentList.locator('li').count() === 10, 'the Start screen lists ten recent Worlds');
  check(await updateFooter.getByText('Version 0.5.0').evaluate((label) => getComputedStyle(label).fontVariantNumeric === 'tabular-nums'),
    'the Start screen version uses tabular numbers');
  const footerBefore = await updateFooter.boundingBox();
  check(footerBefore && footerBefore.y + footerBefore.height <= 560, 'the update footer fits in the minimum window height');
  await shot(page, 'm5.3-start');
  await recentList.locator('li').last().scrollIntoViewIfNeeded();
  check(await updateFooter.evaluate((footer) => footer.getBoundingClientRect().bottom === window.innerHeight)
    && (await updateFooter.boundingBox())?.y === footerBefore.y, 'the update footer stays in place while recent Worlds scroll');
  await page.unroute(updateRoute);

  // 7. A world folder that disappeared
  await page.getByRole('button', { name: 'Create world', exact: true }).click();
  await page.getByRole('dialog', { name: 'Create world' }).waitFor();
  const windowControls = startTitleBar.getByRole('group', { name: 'Window controls' });
  check(await windowControls.getByRole('button').evaluateAll((buttons) => buttons.every((button) => {
    const { x, y, width, height } = button.getBoundingClientRect();
    return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })), 'the open dialog leaves all three window controls clickable');
  await shot(page, 'm5.3-window-controls-dialog');
  check(await closeWindow(app, page) === 0, 'Close exits Builderr while the Create world dialog is open');
  rmSync(join(worldsDir, 'Builderr', 'Andara Reach'), { recursive: true });
  ({ app, page } = await launch());
  await page.getByText('Folder not found').waitFor();
  await shot(page, '10-start-missing');

  // Extract the shipped acceptance World outside the default Worlds folder.
  const archive = fileURLToPath(new URL('../docs/abnahme/kethra-reach-m10.zip', import.meta.url));
  const extracted = join(worldsDir, 'acceptance');
  execFileSync('unzip', ['-q', archive, '-d', extracted]);
  const worldFolder = join(extracted, 'Kethra Reach');
  const fixtureDb = new DatabaseSync(join(worldFolder, 'world.sqlite'), { readOnly: true });
  const planetAuthor = fixtureDb.prepare(`SELECT a.name FROM entry e JOIN author_list a ON a.id = e.updated_by
    WHERE e.name = 'Kethra IV'`).get().name;
  const fixtureTrash = fixtureDb.prepare(`SELECT e.name, a.name AS author FROM entry e
    JOIN author_list a ON a.id = e.trashed_by WHERE e.trashed_at IS NOT NULL`).all();
  fixtureDb.close();

  // Supply the folder selection in place of interacting with the native dialog under Xvfb.
  await app.evaluate(({ dialog }, folder) => {
    const showOpenDialog = dialog.showOpenDialog;
    dialog.showOpenDialog = async () => {
      dialog.showOpenDialog = showOpenDialog;
      return { canceled: false, filePaths: [folder] };
    };
  }, worldFolder);
  const opened = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/worlds/open'
    && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Open world folder', exact: true }).click();
  const response = await opened;
  check(response.ok(), 'Open world folder accepts the extracted Kethra Reach folder');
  const world = await response.json();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  await shot(page, '108-kethra-reach-opened');

  const fixtureApi = (method, path, body) => page.evaluate(async ([method, path, body]) => {
    const response = await fetch(window.wb.serverUrl + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return response.status === 204 ? undefined : response.json();
  }, [method, path, body]);
  const fixtureBase = `/api/worlds/${world.id}`;
  const worldEntries = await fixtureApi('GET', `${fixtureBase}/entries`);
  const ids = new Map(worldEntries.map(({ name, id }) => [name, id]));

  // M5.3: navigate with the title bar and compare the normal, maximized and narrow layouts.
  const worldTitleBar = page.getByRole('banner', { name: 'Title bar' });
  const titleHistory = worldTitleBar.getByRole('navigation', { name: 'Page history' });
  const back = titleHistory.getByRole('button', { name: 'Back' });
  const forward = titleHistory.getByRole('button', { name: 'Forward' });
  check(await back.isDisabled() && await forward.isDisabled(), 'a newly opened World starts with empty page history');
  await openByName('Kethra IV');
  await titleIs('Kethra IV');
  await back.click();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await forward.click();
  await titleIs('Kethra IV');
  // Verify the actual shipped ZIP, including the image files after extraction.
  const acceptanceImages = page.locator('.inline-image-block img');
  await acceptanceImages.nth(2).waitFor({ state: 'attached' });
  check(await acceptanceImages.count() === 3, 'acceptance ZIP contains three Inline Images');
  for (const image of await acceptanceImages.all()) await image.evaluate((img) => img.decode());
  await page.locator('.entry-image-open img').evaluate((img) => img.decode());
  check(await page.locator('.inline-image-block figcaption').first().textContent() === 'Kethra IV from orbit', 'acceptance caption survives ZIP handover');
  await shot(page, 'm5.7-acceptance-images');
  await page.locator('.wb-entry-meta').filter({ hasText: `Last edited by ${planetAuthor},` }).waitFor();
  await shot(page, 'm6.1-kethra-entry');
  const acceptanceTrash = await fixtureApi('GET', `${fixtureBase}/trash`);
  check(acceptanceTrash.length === 3, 'acceptance ZIP contains three trashed Entries');
  await worldTitleBar.locator('.wb-world').click();
  await page.getByRole('menuitem', { name: 'Trash (3)', exact: true }).click();
  const acceptanceTrashHeading = page.getByRole('heading', { name: 'Trash', exact: true });
  await acceptanceTrashHeading.waitFor();
  for (const { name, author } of fixtureTrash) {
    const row = page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });
    await row.getByRole('cell', { name: author, exact: true }).waitFor();
  }
  await acceptanceTrashHeading.hover();
  await shot(page, 'm6.1-kethra-trash');
  await shot(page, 'm9.4-trash');
  await back.click();
  await titleIs('Kethra IV');
  await openByName('Kael Varos');
  await titleIs('Kael Varos');
  const button = (name, root = page) => root.getByRole('button', { name, exact: true });
  const renameKael = () => proposeFamilyRename(page, 'Kael Loran');
  const varos = await renameKael();
  check(await varos.getByRole('checkbox').count() === 3, 'only three active Varos relatives are offered');
  const relatives = ['Elda', 'Nilo', 'Rina'];
  for (const name of relatives) {
    check(await varos.getByRole('checkbox', { name: `${name} Varos` }).isChecked(), `${name} Varos starts selected`);
  }
  await shot(page, 'm9.4-varos');
  const firstCheckbox = varos.getByRole('checkbox').first();
  await firstCheckbox.focus();
  await page.keyboard.press('Shift+Tab');
  check(await button('Only Kael Varos', varos).evaluate((element) => element === document.activeElement),
    'Shift+Tab from the first checkbox wraps to the primary button');
  await page.keyboard.press('Tab');
  check(await firstCheckbox.evaluate((element) => element === document.activeElement),
    'Tab from the primary button wraps to the first checkbox');

  const varosEntries = worldEntries.filter(({ name }) => ['Kael', ...relatives].some((person) => name === `${person} Varos`));
  check(varosEntries.length === 4, 'the ZIP contains all four active Varos entries');
  const undoKael = async (renamed) => {
    await page.getByRole('heading', { name: 'Kael Loran', exact: true }).waitFor();
    const current = new Map((await fixtureApi('GET', `${fixtureBase}/entries`)).map(({ id, name }) => [id, name]));
    for (const { id, name } of varosEntries) {
      const expected = renamed.includes(name) ? name.replace(' Varos', ' Loran') : name;
      check(current.get(id) === expected, `the current name is ${expected}`);
    }
    await button('Undo').click();
    await page.getByRole('heading', { name: 'Kael Varos', exact: true }).waitFor();
    const restored = new Map((await fixtureApi('GET', `${fixtureBase}/entries`)).map(({ id, name }) => [id, name]));
    check(varosEntries.every(({ id, name }) => restored.get(id) === name), 'one Undo restores all Varos names');
  };
  await button('Rename selected (3)', varos).click();
  await undoKael(varosEntries.map(({ name }) => name));
  await renameKael();
  await varos.getByRole('checkbox', { name: 'Nilo Varos' }).uncheck();
  await button('Rename selected (2)', varos).click();
  await undoKael(['Kael Varos', 'Elda Varos', 'Rina Varos']);
  await renameKael();
  await page.keyboard.press('Enter');
  await undoKael(['Kael Varos']);

  await page.locator('.wb-world').click();
  await page.getByRole('menuitem', { name: 'Trash (3)', exact: true }).click();
  await page.getByRole('heading', { name: 'Trash', exact: true }).waitFor();
  await button('Siv Varos').waitFor();

  await openByName('Kethra IV');
  await titleIs('Kethra IV');
  // Later scenarios start with their own clean image and trash fixtures.
  await fixtureApi('DELETE', `${fixtureBase}/trash`);
  for (const name of ['Kethra IV', 'Ilya Corrin']) await fixtureApi('PUT', `${fixtureBase}/entries/${ids.get(name)}/image`, { imageId: null });
  const acceptancePlanet = await fixtureApi('GET', `${fixtureBase}/entries/${ids.get('Kethra IV')}`);
  await fixtureApi('PUT', `${fixtureBase}/entries/${ids.get('Kethra IV')}/text`, {
    text: { ...acceptancePlanet.text, content: acceptancePlanet.text.content.filter((node) => node.type !== 'inlineImage') },
  });
  await worldTitleBar.getByRole('button', { name: 'Toggle sidebar' }).click();
  check(await worldTitleBar.locator('.wb-world').isVisible() && await worldTitleBar.getByRole('button', { name: 'Search', exact: true }).isVisible(),
    'World menu and search stay available with the sidebar folded');
  await worldTitleBar.getByRole('button', { name: 'Toggle sidebar' }).click();
  await page.setViewportSize({ width: 1440, height: 680 });
  await page.locator('.entry-title-button').hover();
  await shot(page, 'm5.3-world');
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await back.click();
  await titleIs('Kethra IV');
  check(await forward.isEnabled(), 'Forward remains available after going back from Timeline');
  await page.setViewportSize({ width: 900, height: 576 });
  const writingMode = worldTitleBar.getByRole('button', { name: 'Writing mode' });
  check(await writingMode.isVisible() && !await writingMode.locator('span').isVisible(),
    'at 900 px Writing mode uses an icon and a tooltip');
  check(await worldTitleBar.evaluate((bar) => bar.scrollWidth <= bar.clientWidth
    && getComputedStyle(bar).appRegion === 'drag'
    && [...bar.querySelectorAll('button')].every((button) => getComputedStyle(button).appRegion === 'no-drag')),
  'all title bar controls fit at 900 px and stay clickable within the drag region');
  await shot(page, 'm5.3-compact');

  // Native X11 window state needs a window manager. Bare Xvfb still checks the layouts above.
  const nativeWindow = () => app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    return { maximized: win.isMaximized(), minimized: win.isMinimized(), bounds: win.getContentBounds() };
  });
  const x11Manager = spawnSync('xprop', ['-root', '_NET_SUPPORTING_WM_CHECK'], { encoding: 'utf8' });
  if (x11Manager.stdout?.includes('window id #')) {
    const maximize = worldTitleBar.getByRole('button', { name: 'Maximize', exact: true });
    const restore = worldTitleBar.getByRole('button', { name: 'Restore window' });
    await maximize.click();
    await restore.waitFor();
    const { maximized, bounds: { width, height } } = await nativeWindow();
    check(maximized, 'Maximize changes the native window state');
    await page.setViewportSize({ width, height });
    await shot(page, 'm5.3-maximized');
    await restore.click();
    await maximize.waitFor();
    check(!(await nativeWindow()).maximized, 'Restore returns the window to its normal state');

    const minimized = app.evaluate(({ BrowserWindow }) => new Promise((resolve) => {
      BrowserWindow.getAllWindows()[0].once('minimize', resolve);
    }));
    await worldTitleBar.getByRole('button', { name: 'Minimize', exact: true }).click();
    await minimized;
    check((await nativeWindow()).minimized, 'Minimize changes the native window state');
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].restore());
  } else {
    console.log('Native maximize and minimize checks require an X11 window manager');
  }
  await page.setViewportSize({ width: 1440, height: 900 });

  const familyBox = (name) => page.locator('.family-card').filter({ has: page.getByText(name, { exact: true }) });
  const familyCanvas = () => page.locator('.family-canvas');
  const familyReady = (name) => page.locator('.family-canvas[aria-busy="false"]').getByText(name, { exact: true }).waitFor();
  const depth = (name) => page.getByRole('group', { name, exact: true }).locator('.network-level').last();
  const uncertain = () => page.getByRole('button', { name: 'Hide uncertain', exact: true });
  const openIlyaFamily = async () => {
    await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click();
    await titleIs('Ilya Corrin');
    const familyButton = page.getByRole('button', { name: 'Family tree', exact: true });
    check(await familyButton.locator('svg circle').count() === 3, 'Family tree button has its branching icon');
    await shot(page, 'issue-16-character');
    await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Show family tree' }).waitFor();
    check(await page.getByRole('menuitem', { name: 'Show family tree' }).locator('svg circle').count() === 3, 'Family tree menu has its branching icon');
    await shot(page, 'issue-16-character-menu');
    await page.keyboard.press('Escape');
    await familyButton.click();
    await page.getByRole('heading', { name: 'Family tree of Ilya Corrin' }).waitFor();
    await familyReady('Ilya Corrin');
  };
  await openIlyaFamily();
  check(await depth('Ancestors').textContent() === '2' && await depth('Descendants').textContent() === '2', 'Family tree opens with two generations in each direction');
  check(await familyBox('Ilya Corrin').evaluate((box) => box.classList.contains('is-root')), 'Ilya has the accent frame');
  check(await familyBox('Ilya Corrin').locator('.family-date-uncertain').textContent() === 'c. 50161 GZ', 'the uncertain birth date is marked');
  check(await familyBox('Orla Ombra').getByText('Undated').count() === 1, 'a missing Lifespan says Undated');
  check(await page.locator('.family-lines .is-rumor .network-line').evaluate((line) => getComputedStyle(line).strokeDasharray !== 'none'),
    'the rumor is dashed');
  check(await page.locator('.family-line-label').filter({ hasText: /^Rumor$/ }).count() === 1, 'the line says Rumor');
  check((await page.locator('.family-legend li').allTextContents()).slice(0, 3).join('|') === 'confirmed|rumor|disputed',
    'the Family tree legend uses lowercase');
  check(await page.locator('.family-lines .is-confirmed .network-line').evaluateAll((lines) => lines.every((line) => getComputedStyle(line).strokeDasharray === 'none')),
    'confirmed parentage, siblings and pairs have solid lines');
  check(await page.locator('.family-stage .family-ring').count() === 5, 'all five marriages show a ring and the partnership has none');
  const adopted = page.locator('.family-stage').getByText('Adopted', { exact: true });
  check(await adopted.count() === 1, 'Adopted is written once');
  const sameChildBranch = await adopted.evaluate((label, orlaId) => {
    const stage = label.closest('.family-stage');
    const card = stage.querySelector(`.family-card[data-entry-id="${orlaId}"]`);
    const labelBounds = label.getBoundingClientRect();
    const stageBounds = stage.getBoundingClientRect();
    const x = labelBounds.left - stageBounds.left;
    const y = labelBounds.top + labelBounds.height / 2 - stageBounds.top;
    return [...stage.querySelectorAll('.family-relation polyline')].some((line) => {
      const points = [...line.points];
      const childPort = points.at(-1);
      const bend = points.at(-2);
      return x > childPort.x && x <= childPort.x + parseFloat(getComputedStyle(stage).getPropertyValue('--space-2'))
        && childPort.y === card.offsetTop && childPort.x === card.offsetLeft
        && bend.x === childPort.x && y > bend.y && y < childPort.y;
    });
  }, ids.get('Orla Ombra'));
  check(sameChildBranch, 'Adopted is beside Orla’s own vertical branch below the shared junction');
  check(await page.locator('.family-stage').getByText('Sibling', { exact: true }).count() === 1, 'the explicit sibling has a label');
  check(await page.locator('.family-stage').getByText('biological', { exact: true }).count() === 0, 'biological has no label');
  check(await page.locator('.family-stage').getByText('Other parent unknown', { exact: true }).count() === 3, 'each single known parent has a label');
  const joryBranch = page.locator(`.family-relation[data-members~="${ids.get('Harlan Corrin')}"][data-members~="${ids.get('Jory Vance')}"]`);
  check(await joryBranch.evaluate((branch) => {
    const stage = branch.closest('.family-stage');
    const caption = stage.querySelector(`[data-line-caption="${branch.dataset.relationId}"]`);
    const line = branch.querySelector('polyline');
    const points = [...line.points];
    const end = points.at(-2);
    const start = points.at(-3);
    const origin = stage.getBoundingClientRect();
    const box = caption.getBoundingClientRect();
    const center = (box.left + box.right) / 2 - origin.left;
    return start.y === end.y && center > Math.min(start.x, end.x) && center < Math.max(start.x, end.x)
      && box.bottom < end.y + origin.top;
  }), 'Harlan’s horizontal branch to Jory runs below its caption');
  await checkDiagramCaptions(page.locator('.family-stage'), 'Ilya’s Family tree captions clear the lines and cards');
  const endedPair = page.locator('.family-pair-label', { hasText: '50120 – 50139 GZ' });
  check(await endedPair.locator('.family-ring').count() === 1 && await endedPair.evaluate((pair) => {
    const ongoing = document.querySelector('.family-pair-label:not(.is-ended)');
    return getComputedStyle(pair).color !== getComputedStyle(ongoing).color;
  }), 'Harlan’s ended marriage has a dimmer ring and years');
  check(await page.locator('.family-lines .is-ended .network-line').first().evaluate((line) =>
    getComputedStyle(line).stroke !== getComputedStyle(document.querySelector('.family-lines .is-confirmed:not(.is-ended) .network-line')).stroke),
    'an ended marriage has a dimmer line');
  check(await page.locator('.family-stage').evaluate((stage) => {
    const clearance = parseFloat(getComputedStyle(stage).getPropertyValue('--space-6'));
    const cards = [...stage.querySelectorAll('.family-card')].map((card) => ({
      id: card.dataset.entryId,
      left: card.offsetLeft - card.offsetWidth / 2,
      right: card.offsetLeft + card.offsetWidth / 2,
      top: card.offsetTop,
      bottom: card.offsetTop + card.offsetHeight,
    }));
    return [...stage.querySelectorAll('.family-relation')].every((relation) => {
      const members = new Set(relation.dataset.members.split(' '));
      const points = [...relation.querySelector('polyline').points];
      return points.slice(1).every((point, i) => {
        const previous = points[i];
        const left = Math.min(point.x, previous.x), right = Math.max(point.x, previous.x);
        const top = Math.min(point.y, previous.y), bottom = Math.max(point.y, previous.y);
        return cards.every((card) => members.has(card.id) || Math.hypot(
          Math.max(card.left - right, left - card.right, 0),
          Math.max(card.top - bottom, top - card.bottom, 0),
        ) >= clearance - 0.5);
      });
    });
  }), 'lines keep space-6 clear of unrelated cards');
  check(await familyCanvas().evaluate((canvas) => {
    const viewport = canvas.getBoundingClientRect();
    return [...canvas.querySelectorAll('.family-card')].every((card) => {
      const box = card.getBoundingClientRect();
      return box.left >= viewport.left && box.right <= viewport.right;
    });
  }), 'all of Ilya’s family fits across the draft viewport');
  const highlightedBefore = await page.locator('.family-lines .is-active').count();
  await familyBox('Ilya Corrin').hover();
  check(await page.locator('.family-lines .is-active').count() > highlightedBefore, 'hovering Ilya highlights her lines');
  await page.getByRole('heading', { name: 'Family tree of Ilya Corrin' }).hover();
  await shot(page, '97-family-tree');

  await page.getByRole('button', { name: 'Show one more generation of ancestors' }).click();
  await familyReady('Ilya Corrin');
  check(await depth('Ancestors').textContent() === '3' && await depth('Descendants').textContent() === '2', 'ancestors can grow independently');
  await checkDiagramCaptions(page.locator('.family-stage'), 'the extended Family tree captions clear the lines and cards');
  await shot(page, '98-family-tree-more-ancestors');
  await uncertain().click();
  await familyReady('Ilya Corrin');
  check(await familyBox('Dace Halvorn').count() === 0 && await uncertain().getAttribute('aria-pressed') === 'true',
    'Hide uncertain removes the rumored father and marks the switch');
  check(await familyBox('Orin Asko-Corrin').count() === 1 && await familyBox('Lia Asko-Corrin').count() === 1, 'the cousin marriage shows each person once');
  await checkDiagramCaptions(page.locator('.family-stage'), 'the confirmed Family tree captions clear the lines and cards');
  await shot(page, '99-family-tree-hide-uncertain');

  await familyCanvas().focus();
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => {
    const card = document.activeElement;
    if (!card?.matches('.family-card:focus-visible')) return false;
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(card);
    return outlineStyle === 'solid' && outlineWidth === '2px' && outlineOffset === '2px';
  }), 'keyboard focus gives a person card a 2 px outline with a 2 px offset');

  await page.setViewportSize({ width: 1120, height: 680 });
  const familyBounds = await familyCanvas().boundingBox();
  const scrollLeft = () => familyCanvas().evaluate((element) => element.scrollLeft);
  const x = familyBounds.x + familyBounds.width - 30;
  const y = familyBounds.y + 12;
  const beforePan = await scrollLeft();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 180, y, { steps: 6 });
  await page.mouse.up();
  check(await scrollLeft() > beforePan, 'dragging pans an overflowing family tree');

  await familyBox('Ilya Corrin').click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show family tree' }).waitFor();
  await page.keyboard.press('Escape');
  await familyBox('Ilya Corrin').click();
  await titleIs('Ilya Corrin');
  await sideButton(3);
  await familyReady('Ilya Corrin');
  await sideButton(4);
  await titleIs('Ilya Corrin');

  await page.locator('.wb-side-fav', { hasText: 'Ilya Corrin' }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Show family tree' }).click();
  await familyReady('Ilya Corrin');
  await page.getByRole('button', { name: 'Center on…' }).click();
  const picker = () => page.getByRole('dialog', { name: 'Center on…' });
  await picker().getByRole('textbox').fill('Kethra IV');
  check(await picker().getByRole('option').count() === 0, 'Center on searches Characters only');
  await picker().getByRole('textbox').fill('Alys Venn');
  await picker().getByRole('textbox').press('Enter');
  await familyReady('Alys Venn');
  check(await depth('Ancestors').textContent() === '2' && await uncertain().getAttribute('aria-pressed') === 'false',
    'another center has its own settings');
  await page.getByText('No family relations yet', { exact: true }).waitFor();
  await sideButton(3);
  await familyReady('Ilya Corrin');

  await closeWindow(app, page);
  ({ app, page } = await launch());
  await openIlyaFamily();
  check(await depth('Ancestors').textContent() === '3' && await uncertain().getAttribute('aria-pressed') === 'true',
    'the ancestor depth and uncertain switch survive a restart');

  // Review cases live only in this run, so the shared fixture and the baseline images stay comparable.
  const day = (year, dayOfJanuary) => ({
    ...at(year), date: { value: yearDate(year).value + (dayOfJanuary - 1) * 86400, granularity: 'day' },
  });
  const alys = ids.get('Alys Venn');
  const relationsPath = `${fixtureBase}/relations`;
  for (const [partner, certainty] of [['Oren Tal', 'rumor'], ['Tessaly Venn', 'disputed']]) {
    const pair = { typeId: 'married-to', sourceId: alys, targetId: ids.get(partner), certainty };
    await fixtureApi('POST', relationsPath, { ...pair, timeSpan: { start: day(50120, 18), end: day(50139, 24) } });
    await fixtureApi('POST', relationsPath, { ...pair, timeSpan: { start: at(50240), end: { kind: 'open' } } });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Center on…' }).click();
  await picker().getByRole('textbox').fill('Alys Venn');
  await picker().getByRole('textbox').press('Enter');
  await familyReady('Alys Venn');

  const reviewStage = page.locator('.family-stage');
  for (const [certainty, word] of [['rumor', 'Rumor'], ['disputed', 'Disputed']]) {
    const years = reviewStage.getByText(`18.1.50120 – 24.1.50139 GZ · ${word}`, { exact: true });
    const datesFit = await years.evaluate((label, certainty) => {
      const stage = label.closest('.family-stage');
      const line = stage.querySelector(`.family-relation.is-${certainty}.is-ended`);
      const points = [...line.querySelector('polyline').points];
      const horizontalEnd = points.findIndex((point, i) => i > 0 && point.y === points[i - 1].y && point.x !== points[i - 1].x);
      const horizontalCenter = (points[horizontalEnd - 1].x + points[horizontalEnd].x) / 2;
      const stageBox = stage.getBoundingClientRect();
      const bounds = label.getBoundingClientRect();
      const cards = [...stage.querySelectorAll('.family-card')].map((card) => card.getBoundingClientRect());
      return bounds.left >= stageBox.left && bounds.right <= stageBox.right
        && Math.abs((bounds.left + bounds.right) / 2 - stageBox.left - horizontalCenter) < 1
        && cards.every((card) => bounds.right <= card.left || bounds.left >= card.right || bounds.bottom <= card.top || bounds.top >= card.bottom)
        && getComputedStyle(label).fontVariantNumeric === 'tabular-nums';
    }, certainty);
    check(datesFit, `the full ${certainty} day range uses tabular numbers and fits centered above its own line`);

    const muted = await reviewStage.evaluate((stage, certainty) => {
      const ended = stage.querySelector(`.family-pair-label.is-${certainty}.is-ended`);
      const ongoing = stage.querySelector(`.family-pair-label.is-${certainty}:not(.is-ended)`);
      const color = (label) => getComputedStyle(label.querySelector('.family-pair-years')).color;
      const ring = (label) => getComputedStyle(label.querySelector('.family-ring svg')).stroke;
      const line = getComputedStyle(stage.querySelector(`.family-relation.is-${certainty}.is-ended .network-line`));
      const muted = getComputedStyle(stage.querySelector('.family-lifespan')).color;
      return color(ended) === muted && color(ongoing) !== muted && ring(ended) === muted && ring(ongoing) !== muted
        && line.strokeDasharray !== 'none' && (line.strokeLinecap === 'round') === (certainty === 'disputed');
    }, certainty);
    check(muted, `an ended ${certainty} marriage dims its years, certainty label and ring while keeping the line pattern`);
  }
  await checkDiagramCaptions(reviewStage, 'the Marriage captions clear the lines and cards');
  await page.getByRole('heading', { name: 'Family tree of Alys Venn' }).hover();
  await shot(page, '100-family-tree-pair-dates');

  // M4.3: Open a deep Entry from search to reveal its path, then use the tree and the overview.
  const placeGroup = () => page.locator('.wb-side-section[data-entry-type="place"]');
  const placeEntry = (name) => placeGroup().getByRole('button', { name, exact: true });
  const placeOverview = () => page.getByRole('region', { name: 'Place overview' });
  const overviewEntry = (name) => placeOverview().getByRole('button', { name, exact: true });
  const overviewRow = (name) => placeOverview().locator('.place-overview-row').filter({
    has: page.getByRole('button', { name, exact: true }),
  });
  const checkPlaceContextFocus = async (name, context) => {
    await overviewEntry(name).focus();
    await page.keyboard.press('Tab');
    const hasFocusRing = await overviewRow(name).getByRole('button', { name: context, exact: true }).evaluate((button) => {
      const style = getComputedStyle(button);
      return button === document.activeElement && style.outlineStyle === 'solid'
        && style.outlineWidth === '2px' && style.outlineOffset === '2px';
    });
    check(hasFocusRing, `${context} has the standard keyboard focus ring`);
  };
  await openByName('Vale Dockworks');
  await placeEntry('Vale Dockworks').waitFor();
  for (const name of ['Andara Galaxy', 'Kethra System', 'Kethra IV', 'Ashfall Region', 'Port Vale', 'Harbor District']) {
    check(await placeEntry(`Collapse ${name}`).getAttribute('aria-expanded') === 'true', `the open Place reveals ${name}`);
  }
  check(await placeEntry('Vale Dockworks').getAttribute('aria-current') === 'page', 'the open Place is selected');
  await overviewEntry('· via Kethra IV').first().waitFor();

  await placeEntry('Kethra IV').click();
  await titleIs('Kethra IV');
  await overviewEntry('from Ashfall Region').waitFor();
  const directConfirmedStroke = await overviewRow('Kethran Republic').locator('.wb-certainty-line line')
    .evaluate((line) => getComputedStyle(line).stroke);
  const stationParent = await placeEntry('Halcyon Gate').evaluate((entry) =>
    entry.closest('.place-branches').closest('.place-branch').querySelector('.place-branch-entry').textContent.trim());
  check(stationParent === 'Kethra IV', 'Halcyon Gate appears under its current Place');
  const characters = page.locator('[data-entry-type="character"] .wb-side-head[aria-expanded="true"]');
  if (await characters.count()) await characters.click();
  await page.locator('.wb-sidebar-sections').evaluate((sidebar) => { sidebar.scrollTop = 0; });
  await page.locator('.entry-title-button').hover();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('.wb-sidebar').screenshot({ path: join(outDir, '101-place-tree.png') });

  await page.setViewportSize({ width: 1440, height: 1620 });
  await shot(page, '102-kethra-iv-place-overview');
  await overviewEntry('Show 2 more').click();
  await overviewEntry('White Cairn').waitFor();
  await overviewEntry('Show fewer').click();
  await overviewEntry('White Cairn').waitFor({ state: 'detached' });
  check(await overviewEntry('Vale Dockworks').count() === 1, 'Inside shows the building deep in the tree');
  await checkPlaceContextFocus('Vale Dockworks', 'in Harbor District');
  await checkPlaceContextFocus('Ash glasswing', 'from Ashfall Region');
  await overviewEntry('from Ashfall Region').click();
  await titleIs('Ashfall Region');
  await placeEntry('Port Vale').click();
  await titleIs('Port Vale');
  await page.setViewportSize({ width: 1440, height: 875 });
  await overviewEntry('· via Kethra IV').first().waitFor();
  const controllerRows = await placeOverview().locator('.place-overview-row').filter({
    has: page.locator('.wb-certainty-line'),
  }).evaluateAll((rows) => rows.map((row) => [
    row.querySelector('.wb-entry-link-name').textContent,
    row.querySelector('.place-overview-context')?.textContent ?? '',
    row.classList.contains('is-ended'),
  ]));
  check(JSON.stringify(controllerRows) === JSON.stringify([
    ['Free Vale Front', '', false],
    ['Kethran Republic', '· via Kethra IV', false],
    ['Varn Protectorate', '· via Kethra IV', true],
  ]), 'Port Vale shows direct control, inherited control via Kethra IV and ended control');
  check(await overviewEntry('Free Vale Front').locator('..').getByText('rumor', { exact: true }).count() === 1,
    'direct control shows its certainty');
  const controlColors = (name) => overviewRow(name).evaluate((row) => [
    getComputedStyle(row.querySelector('.wb-entry-link-name')).color,
    getComputedStyle(row.querySelector('.wb-type-icon > .wb-icon')).color,
    getComputedStyle(row.querySelector('.wb-certainty-line line')).stroke,
    getComputedStyle(row.querySelector('.place-overview-context')).color,
    getComputedStyle(row.querySelector('.wb-rel-span')).color,
  ]);
  const ongoingColors = await controlColors('Kethran Republic');
  const endedColors = await controlColors('Varn Protectorate');
  check(ongoingColors[2] !== directConfirmedStroke, 'ongoing inherited confirmed control has a muted line');
  check(ongoingColors.every((color, i) => color !== endedColors[i]), 'ended inherited control is more muted than the ongoing row');
  await page.locator('.entry-title-button').hover();
  await shot(page, '103-port-vale-place-overview');
  await checkPlaceContextFocus('Kethran Republic', '· via Kethra IV');

  // Keep the draft screenshots on the shared fixture and exercise additional certainty on Port Vale.
  const uncertainControllers = [['Kethran Navy', 'rumor'], ['Ashfall Commonwealth', 'disputed']];
  const extraControls = [];
  for (const [name, certainty] of uncertainControllers) {
    extraControls.push(await fixtureApi('POST', relationsPath, {
      typeId: 'controls',
      sourceId: ids.get(name),
      targetId: ids.get('Ashfall Region'),
      certainty,
      timeSpan: { start: at(50255), end: { kind: 'open' } },
    }));
  }
  await placeEntry('Kethra IV').click();
  await titleIs('Kethra IV');
  await placeEntry('Port Vale').click();
  await titleIs('Port Vale');
  for (const [name, certainty] of uncertainControllers) {
    const correctColor = await overviewRow(name).getByText(certainty, { exact: true }).evaluate((word, certainty) => {
      const row = word.closest('.place-overview-row');
      const line = getComputedStyle(row.querySelector('.wb-certainty-line line'));
      const swatch = new Option();
      swatch.style.color = getComputedStyle(row).getPropertyValue(`--certainty-${certainty}`).trim();
      return row.classList.contains('is-inherited') && !row.classList.contains('is-ended')
        && getComputedStyle(word).color === swatch.style.color && line.stroke === swatch.style.color && line.strokeDasharray !== 'none';
    }, certainty);
    check(correctColor, `ongoing inherited ${certainty} keeps its certainty color and line pattern`);
  }

  for (const { id } of extraControls) await fixtureApi('DELETE', `${relationsPath}/${id}`);
  await placeEntry('Collapse Ashfall Region').click();
  await placeEntry('Port Vale').waitFor({ state: 'detached' });
  await closeWindow(app, page);
  ({ app, page } = await launch());
  await placeEntry('Expand Ashfall Region').waitFor();
  await placeEntry('Halcyon Gate').waitFor();
  check(await placeEntry('Port Vale').count() === 0, 'collapsed and expanded Place branches survive a restart');
  await openByName('Port Vale');
  await placeEntry('Port Vale').waitFor();

  {
    // M4.4: Structure is a place in History, with a second view for the selected Entry's other Relations.
    await page.setViewportSize({ width: 1440, height: 880 });
    await openByName('Kethran Republic');
    await titleIs('Kethran Republic');
    const structureButton = page.getByRole('button', { name: 'Structure', exact: true });
    check(await structureButton.locator('svg rect').count() === 3, 'Structure button has its hierarchy icon');
    await shot(page, 'issue-16-state');
    await structureButton.click();
    const structure = () => page.locator('.structure-canvas');
    const structureCard = (name) => structure().getByRole('button', { name, exact: true });
    const structureHeading = (name) => page.getByRole('heading', { name: `Structure of ${name}`, exact: true });
    const lineTo = (name) => structure().locator(`.family-relation[data-members~="${ids.get(name)}"]`);
    const navyPanel = () => page.getByRole('complementary', { name: 'Kethran Navy', exact: true });
    const plainHeader = () => page.locator('.structure .network-title, .network-page .network-title');
    await structureHeading('Kethran Republic').waitFor();
    await structureCard('Joint Border Authority').waitFor();
    check(await structureCard('Joint Border Authority').count() === 1 && await lineTo('Joint Border Authority').count() === 2,
      'the Joint Border Authority has one card and two parents');
    check(await structureCard('Harbor Commission').evaluate((box) => box.classList.contains('is-ended')), 'the dissolved Harbor Commission is muted');
    await structure().getByText('Vassal', { exact: true }).waitFor();
    check((await page.locator('.family-legend li').allTextContents()).join('|') === 'confirmed|rumor|disputed',
      'the Structure legend uses lowercase');
    await structureCard('Kethran Navy').click();
    await navyPanel().getByRole('button', { name: 'Picket cutter', exact: true }).waitFor();
    check(await structureCard('Kethran Navy').innerText().then((text) => text.includes('Alys Venn') && text.includes('+2') && !text.includes('Aren Corrin')),
      'the Navy card shows its first current leader and two more');
    check(await navyPanel().locator('.is-ended').filter({ hasText: 'Aren Corrin' }).count() === 1,
      'the former leader is marked as ended in Members');
    await navyPanel().getByRole('heading', { name: 'Territory' }).waitFor();
    await navyPanel().getByRole('heading', { name: 'Products' }).waitFor();

    const clearance = await structure().evaluate((canvas) => {
      const gap = parseFloat(getComputedStyle(canvas).getPropertyValue('--space-6'));
      const stage = canvas.querySelector('.family-stage').getBoundingClientRect();
      const boxes = [...canvas.querySelectorAll('.structure-card')];
      return [...canvas.querySelectorAll('.family-relation')].every((line) => {
        const points = [...line.querySelector('polyline').points];
        const related = line.dataset.members.split(' ');
        return boxes.filter((box) => !related.includes(box.dataset.entryId)).every((box) => {
          const bounds = box.getBoundingClientRect();
          return points.slice(1).every(({ x, y }, index) => {
            const previous = points[index];
            return Math.max(x, previous.x) <= bounds.left - stage.left - gap
              || Math.min(x, previous.x) >= bounds.right - stage.left + gap
              || Math.max(y, previous.y) <= bounds.top - stage.top - gap
              || Math.min(y, previous.y) >= bounds.bottom - stage.top + gap;
          });
        });
      });
    });
    check(clearance, 'every Structure line clears unrelated cards by space-6');
    await checkDiagramCaptions(structure().locator('.family-stage'), 'the Republic’s Structure captions clear the lines and cards');
    await structureCard('Joint Border Authority').hover();
    check(await lineTo('Joint Border Authority').and(structure().locator('.is-active')).count() === 2,
      'hovering the joint authority highlights both of its lines');
    for (const type of ['place', 'state']) {
      const group = page.locator(`.wb-side-section[data-entry-type="${type}"] .wb-side-head[aria-expanded="true"]`);
      if (await group.isVisible()) await group.click();
    }
    await page.locator('.wb-sidebar-sections').evaluate((section) => { section.scrollTop = 0; });
    await structureHeading('Kethran Republic').hover();
    await shot(page, '104-kethran-republic-structure');

    await uncertain().click();
    await navyPanel().getByRole('button', { name: 'Varn Station', exact: true }).waitFor({ state: 'detached' });
    await uncertain().click();
    await navyPanel().getByRole('button', { name: 'Varn Station', exact: true }).waitFor();
    await navyPanel().getByRole('button', { name: 'Show relations', exact: true }).click();
    const navyNetwork = () => page.getByRole('heading', { name: 'Network of Kethran Navy', exact: true });
    const groupFilter = () => page.getByRole('button', { name: 'Relation group', exact: true });
    const networkNode = (name) => page.locator('.network-canvas').getByText(name, { exact: true });
    await navyNetwork().waitFor();
    await networkNode('Picket cutter').waitFor();
    await networkNode('Joint Border Authority').waitFor();
    check((await groupFilter().innerText()).includes('Diplomacy & Economy'), 'Show relations enables Diplomacy and Economy together');
    check(await networkNode('Halcyon Gate').count() === 0 && await networkNode('Alys Venn').count() === 0,
      'Show relations hides other relation groups');
    await page.getByRole('button', { name: 'Fit to view', exact: true }).click();
    await shot(page, '105-kethran-navy-filtered-network');

    await plainHeader().click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Back', exact: true }).click();
    await structureHeading('Kethran Republic').waitFor();
    await structureCard('Joint Border Authority').dblclick();
    await titleIs('Joint Border Authority');
    await page.getByRole('button', { name: 'Structure', exact: true }).click();
    await structureHeading('Joint Border Authority').waitFor();
    await structureCard('Varn Protectorate').waitFor();
    check(await lineTo('Joint Border Authority').count() === 2 && await structure().locator('.family-relation').count() === 2,
      'centering the joint authority shows the two immediate parent lines from the draft');
    await structureHeading('Joint Border Authority').hover();
    await shot(page, '106-joint-border-authority-structure');
    await page.getByRole('button', { name: 'Center on…' }).click();
    await picker().getByRole('textbox').fill('Ilya Corrin');
    await picker().getByText('No entry has this name or alias', { exact: true }).waitFor();
    check(true, 'Center on limits results to States and Organizations');
    await picker().getByRole('textbox').fill('Varn Protectorate');
    await picker().getByRole('textbox').press('Enter');
    await structureHeading('Varn Protectorate').waitFor();
    await structureCard('Joint Border Authority').waitFor();
    check(await lineTo('Joint Border Authority').count() === 2, 'the joint authority keeps both visible parents when centered on Varn');
    await page.getByRole('button', { name: 'Center on…' }).click();
    await picker().getByRole('textbox').fill('Kethran Republic');
    await picker().getByRole('textbox').press('Enter');
    await structureHeading('Kethran Republic').waitFor();
    await structureCard('Varn Protectorate').waitFor();

    await page.setViewportSize({ width: 950, height: 630 });
    const dragArea = await structure().boundingBox();
    const beforePan = await structure().evaluate((canvas) => canvas.scrollLeft);
    await page.mouse.move(dragArea.x + dragArea.width / 2, dragArea.y + 12);
    await page.mouse.down();
    const direction = beforePan > 0 ? 1 : -1;
    await page.mouse.move(dragArea.x + dragArea.width / 2 + direction * 80, dragArea.y + 12, { steps: 4 });
    await page.mouse.up();
    check(await structure().evaluate((canvas) => canvas.scrollLeft) !== beforePan, 'dragging pans Structure');
    await page.setViewportSize({ width: 1440, height: 880 });
    await page.getByRole('button', { name: 'Show one fewer level above' }).click();
    await structureCard('Andara Prime').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'Show one fewer level below' }).click();
    await structureCard('Harbor Commission').waitFor({ state: 'detached' });
    check(await depth('Above').innerText() === '0' && await depth('Below').innerText() === '1', 'Above and Below change independently');
    check(await lineTo('Joint Border Authority').count() === 2, 'the joint authority keeps both parents with Below set to 1');

    await closeWindow(app, page);
    ({ app, page } = await launch());
    await openByName('Kethran Republic');
    await titleIs('Kethran Republic');
    const republicRow = page.locator(`.wb-sidebar [data-entry-id="${ids.get('Kethran Republic')}"]`);
    await republicRow.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Show structure', exact: true }).click();
    await structureCard('Kethran Republic').waitFor();
    check(await depth('Above').innerText() === '0' && await depth('Below').innerText() === '1', 'Structure remembers each depth after restart');
    await openByName('Kethran Navy');
    await titleIs('Kethran Navy');
    await page.getByRole('button', { name: 'Network', exact: true }).click();
    await navyNetwork().waitFor();
    await networkNode('Picket cutter').waitFor();
    check((await groupFilter().innerText()).includes('Diplomacy & Economy') && await networkNode('Halcyon Gate').count() === 0,
      'the chosen Network filter survives a restart and an ordinary Network launch');

    // Keep the main screenshots on the shared fixture. Add a separate pair for repeated, disputed Relations.
    await page.setViewportSize({ width: 1440, height: 880 });
    await makeEntry('Orinth League', 'State');
    await makeEntry('Talren Principality', 'State');
    const entries = await fixtureApi('GET', `${fixtureBase}/entries`);
    const parent = entries.find(({ name }) => name === 'Orinth League');
    const child = entries.find(({ name }) => name === 'Talren Principality');
    for (const year of [50100, 50110, 50120]) {
      await fixtureApi('POST', relationsPath, {
        typeId: 'vassal-of', sourceId: child.id, targetId: parent.id, certainty: 'disputed',
        timeSpan: { start: at(year), end: at(year + 5) },
      });
    }
    await page.getByRole('button', { name: 'Structure', exact: true }).click();
    await structureHeading(child.name).waitFor();
    const disputedLabels = structure().getByText('Vassal · Disputed', { exact: true });
    await disputedLabels.last().waitFor();
    check(await disputedLabels.count() === 3, 'each disputed vassal relation has its own certainty label');
    const captionsFit = await disputedLabels.evaluateAll((labels) => {
      const stage = labels[0].closest('.family-stage');
      const origin = stage.getBoundingClientRect();
      const paths = new Map([...stage.querySelectorAll('.family-relation')].map((path) => [
        path.dataset.relationId, [...path.querySelector('polyline').points],
      ]));
      const gap = parseFloat(getComputedStyle(stage).getPropertyValue('--space-1'));
      return labels.every((label) => {
        const box = label.getBoundingClientRect();
        const x = box.left - origin.left - gap;
        const y = (box.top + box.bottom) / 2 - origin.top;
        const points = paths.get(label.dataset.lineCaption);
        return points?.slice(1).some((end, index) => {
          const start = points[index];
          return start.x === end.x && Math.abs(x - start.x) < 1
            && y >= Math.min(start.y, end.y) - 1 && y <= Math.max(start.y, end.y) + 1;
        });
      });
    });
    check(captionsFit, 'each disputed vassal caption sits beside its own line');
    await checkDiagramCaptions(structure().locator('.family-stage'), 'the three disputed vassal captions clear the lines and cards');
    await structureHeading(child.name).hover();
    await shot(page, '107-disputed-vassal-labels');

    // Exercise Issue #18 with branches whose parents have no direct Relation to each other.
    const addEntry = (name, typeId) => fixtureApi('POST', `${fixtureBase}/entries`, { name, typeId });
    const addCenter = async (name, entryType) => {
      await makeEntry(name, entryType);
      const entries = await fixtureApi('GET', `${fixtureBase}/entries`);
      return entries.find((entry) => entry.name === name);
    };
    const addRelation = (typeId, source, target) =>
      fixtureApi('POST', relationsPath, { typeId, sourceId: source.id, targetId: target.id });
    const markAsRumor = (relation) => fixtureApi('PATCH', `${relationsPath}/${relation.id}`, { certainty: 'rumor' });
    const lineBetween = (canvas, source, target) =>
      canvas.locator(`.family-relation[data-members~="${source.id}"][data-members~="${target.id}"]`);

    const league = await addEntry('Merrow League', 'state');
    const authority = await addEntry('Harbor Authority', 'organization');
    const council = await addCenter('Lyran Council', 'State');
    await addRelation('part-of', authority, council);
    const leagueLine = await addRelation('part-of', authority, league);
    await page.getByRole('button', { name: 'Structure', exact: true }).click();
    await structureHeading(council.name).waitFor();
    await structureCard(league.name).waitFor();
    check(await structureCard(authority.name).count() === 1
      && await lineBetween(structure(), authority, council).count() === 1
      && await lineBetween(structure(), authority, league).count() === 1, 'one shared authority shows both parent lines');
    await structureHeading(council.name).hover();
    await shot(page, 'issue-18-structure');
    await markAsRumor(leagueLine);
    await uncertain().click();
    await structureCard(league.name).waitFor({ state: 'detached' });
    check(await lineBetween(structure(), authority, league).count() === 0 && await lineBetween(structure(), authority, council).count() === 1,
      'Structure hides just the rumored parent line and its entry');

    const soren = await addEntry('Soren Kell', 'character');
    const tala = await addEntry('Tala Vael', 'character');
    const nima = await addCenter('Nima Vael', 'Character');
    await addRelation('parent-of', nima, tala);
    const sorenLine = await addRelation('parent-of', soren, tala);
    await page.getByRole('button', { name: 'Family tree', exact: true }).click();
    await familyReady(nima.name);
    const unknownParent = () => familyCanvas().getByText('Other parent unknown', { exact: true });
    check(await familyBox(soren.name).count() === 1
      && await lineBetween(familyCanvas(), nima, tala).count() === 1
      && await lineBetween(familyCanvas(), soren, tala).count() === 1
      && await unknownParent().count() === 0, 'both known parents have their own lines to the child');
    await page.getByRole('heading', { name: `Family tree of ${nima.name}` }).hover();
    await shot(page, 'issue-18-family-tree');
    await markAsRumor(sorenLine);
    await uncertain().click();
    await familyReady(nima.name);
    await unknownParent().waitFor();
    check(await familyBox(soren.name).count() === 0 && await lineBetween(familyCanvas(), nima, tala).count() === 1,
      'Family Tree hides the rumored parent and labels the remaining line');
  }

  // M4.3 custom Place types add entries after the screenshots of the shared fixture.
  const catalog = await fixtureApi('POST', `${fixtureBase}/types`, { name: 'Outpost', baseType: 'place' });
  const outpostType = catalog.types.find(({ name }) => name === 'Outpost');
  const outpost = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: outpostType.id, name: 'Ridge outpost' });
  await fixtureApi('POST', relationsPath, { typeId: 'located-in', sourceId: outpost.id, targetId: ids.get('Port Vale') });
  for (let i = 1; i <= 11; i++) {
    const lifeForm = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: 'life-form', name: `Ridge species ${i}` });
    const controller = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: 'state', name: `Ridge state ${i}` });
    await fixtureApi('POST', relationsPath, { typeId: 'comes-from', sourceId: lifeForm.id, targetId: outpost.id });
    await fixtureApi('POST', relationsPath, { typeId: 'controls', sourceId: controller.id, targetId: outpost.id });
    await fixtureApi('POST', relationsPath, { typeId: 'controls', sourceId: controller.id, targetId: ids.get('Port Vale') });
  }
  await quit(app);
  ({ app, page } = await launch());
  await openByName('Ridge outpost');
  await placeEntry('Ridge outpost').waitFor();
  const outpostGroup = page.locator(`[data-entry-type="${outpostType.id}"]`);
  await outpostGroup.getByRole('button', { name: 'Ridge outpost', exact: true }).waitFor();
  check(await outpostGroup.locator('.place-branch').count() === 0, 'own Place types also appear in their own flat list');
  const lifeForms = placeOverview().getByRole('heading', { name: 'Life forms from here' }).locator('..');
  const controllers = placeOverview().getByRole('heading', { name: 'Controlled by' }).locator('..');
  await lifeForms.getByRole('button', { name: 'Ridge species 11', exact: true }).waitFor();
  check(await lifeForms.locator('.place-overview-row').count() === 11, 'Life forms from here shows all 11 entries');
  check(await controllers.locator('.place-overview-row:not(.is-inherited)').count() === 11
    && await controllers.locator('.place-overview-row.is-inherited').count() > 11,
    'Controlled by shows all direct and inherited entries past 10');
  check(await placeOverview().getByRole('button', { name: /Show \d+ more/ }).count() === 0,
    'the full lists have no Show more button');

  await makeEntry('Soren Vale', 'Character');
  const fosterParent = (await fixtureApi('GET', `${fixtureBase}/entries`)).find(({ name }) => name === 'Soren Vale');
  for (const [name, parentage, certainty] of [['Nila Vale', 'foster', 'confirmed'], ['Taran Vale', 'step', 'disputed']]) {
    const child = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: 'character', name });
    await fixtureApi('POST', relationsPath, {
      typeId: 'parent-of', sourceId: fosterParent.id, targetId: child.id, parentage, certainty,
    });
  }
  await page.getByRole('button', { name: 'Family tree', exact: true }).click();
  await familyReady(fosterParent.name);
  const parentageStage = page.locator('.family-stage');
  await parentageStage.getByText('Foster · Other parent unknown', { exact: true }).waitFor();
  await parentageStage.getByText('Step · Other parent unknown · Disputed', { exact: true }).waitFor();
  await checkDiagramCaptions(parentageStage, 'Foster and disputed Step captions clear the lines and cards');

  // M5.4b: Trash uses the real server, including its rewrite of deleted Mentions.
  const alternate = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: 'note', name: 'Act II: alternate ending' });
  const rell = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: 'character', name: 'Dockmaster Rell' });
  const depot = await fixtureApi('POST', `${fixtureBase}/entries`, { typeId: 'place', name: 'Greywater Depot' });
  await fixtureApi('PUT', `${fixtureBase}/entries/${alternate.id}/text`, {
    text: { type: 'doc', content: [{ type: 'paragraph', content: [
      { type: 'text', text: 'Ilya reaches Port Vale after ' },
      { type: 'mention', attrs: { id: rell.id } },
      { type: 'text', text: ' has closed the harbor.' },
    ] }] },
  });
  await fixtureApi('POST', `${fixtureBase}/entries/${rell.id}/trash`);
  await fixtureApi('POST', `${fixtureBase}/entries/${depot.id}/trash`);
  await quit(app);
  ({ app, page } = await launch());
  await page.setViewportSize({ width: 1440, height: 680 });
  await openByName(alternate.name);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Move to trash' }).click();
  const alternateNotice = page.getByRole('status').filter({ hasText: alternate.name });
  await alternateNotice.getByRole('button', { name: 'Dismiss' }).click();
  const trashMenu = (count) => page.getByRole('menuitem', { name: `Trash (${count})`, exact: true });
  const trashHeading = page.getByRole('heading', { name: 'Trash', exact: true });
  const trashRow = (name) => page.getByRole('row').filter({ has: page.getByRole('button', { name, exact: true }) });
  const trashHistory = page.getByRole('navigation', { name: 'Page history' });
  const trashBack = trashHistory.getByRole('button', { name: 'Back' });
  const trashForward = trashHistory.getByRole('button', { name: 'Forward' });
  await page.locator('.wb-world').click();
  await trashMenu(3).waitFor();
  await shot(page, 'm5.4b-world-menu');
  await trashMenu(3).click();
  await trashHeading.waitFor();
  check((await page.locator('.trash-items tbody .wb-entry-link-name').allTextContents()).join('|') ===
    [alternate.name, depot.name, rell.name].join('|'), 'Trash shows the newest deletion first');
  check(await trashRow(alternate.name).getByRole('cell', { name: 'Mara', exact: true }).isVisible()
    && !!await trashRow(alternate.name).locator('time').getAttribute('title')
    && await trashRow(alternate.name).locator('.wb-type-icon').isVisible(), 'Trash shows the author, exact time tooltip and type icon');
  check(await trashRow(alternate.name).locator('.trash-actions').evaluate((actions) => {
    const [restore, remove] = actions.querySelectorAll('button');
    return restore.getBoundingClientRect().top === remove.getBoundingClientRect().top;
  }), 'Restore and Delete forever sit side by side');
  await trashBack.click();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
  await trashForward.click();
  await trashHeading.waitFor();
  await trashHeading.hover();
  await shot(page, 'm5.4b-trash');

  const deleteForever = { name: 'Delete forever', exact: true };
  await trashRow(rell.name).getByRole('button', { name: rell.name, exact: true }).click();
  await page.getByText('In trash · Read only', { exact: true }).waitFor();
  await trashBack.click();
  await trashHeading.waitFor();
  await trashRow(rell.name).getByRole('button', deleteForever).click();
  const confirmDelete = page.getByRole('dialog', { name: 'Delete forever?' });
  await confirmDelete.getByText('This cannot be undone.').waitFor();
  await shot(page, 'm5.4b-delete-forever');
  await page.keyboard.press('Escape');
  await confirmDelete.waitFor({ state: 'detached' });
  check(await trashRow(rell.name).isVisible(), 'Escape cancels permanent deletion');
  await trashRow(rell.name).getByRole('button', deleteForever).click();
  await confirmDelete.getByRole('button', deleteForever).click();
  await trashRow(rell.name).waitFor({ state: 'detached' });
  check(await trashForward.isDisabled(), 'history skips a read-only Entry after it is deleted forever');

  await trashRow(alternate.name).getByRole('button', { name: alternate.name, exact: true }).click();
  const readOnly = page.getByText('In trash · Read only', { exact: true });
  const deletedMention = page.locator('.wb-prose .mention.is-deleted', { hasText: rell.name });
  await deletedMention.waitFor();
  check(await deletedMention.evaluate((span) => !span.matches('[role="link"], [data-entry-id]')
    && !span.closest('[contenteditable="true"]')
    && getComputedStyle(span).color !== getComputedStyle(span.closest('.wb-prose')).color),
  'a permanently deleted Mention keeps its muted name without a link in the read-only text');
  await readOnly.hover();
  await shot(page, 'm5.4b-read-only');
  await page.getByRole('button', deleteForever).click();
  await confirmDelete.getByText(alternate.name, { exact: true }).waitFor();
  await confirmDelete.getByRole('button', { name: 'Cancel' }).click();
  await trashBack.click();
  await trashHeading.waitFor();
  await trashForward.click();
  await readOnly.waitFor();
  await trashBack.click();
  await trashHeading.waitFor();

  const emptyTrash = { name: 'Empty trash', exact: true };
  await page.getByRole('button', emptyTrash).click();
  const confirmEmpty = page.getByRole('dialog', { name: 'Empty trash?' });
  await confirmEmpty.getByText('Permanently delete all 2 entries in the trash and their relations?').waitFor();
  await shot(page, 'm5.4b-empty-confirmation');
  await confirmEmpty.getByRole('button', { name: 'Cancel' }).click();
  await trashRow(depot.name).getByRole('button', { name: 'Restore', exact: true }).click();
  await trashRow(depot.name).waitFor({ state: 'detached' });
  await openByName(depot.name);
  await titleIs(depot.name);
  await page.locator('.wb-world').click();
  await trashMenu(1).click();
  await page.getByRole('button', emptyTrash).click();
  await confirmEmpty.getByText('Permanently delete the 1 entry in the trash and its relations?').waitFor();
  await confirmEmpty.getByRole('button', emptyTrash).click();
  await page.getByText('Trash is empty', { exact: true }).waitFor();
  await shot(page, 'm5.4b-empty');
  await page.locator('.wb-world').click();
  await trashMenu(0).waitFor();
  check((await fixtureApi('GET', `${fixtureBase}/trash`)).length === 0, 'Empty trash persists');

  // M5 #15: exercise the native wheel event, pointer dragging and navigation in both diagrams.
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 880 });
  for (const { button, entry, slug } of [
    { button: 'Family tree', entry: 'Ilya Corrin', slug: 'family-tree' },
    { button: 'Structure', entry: 'Kethran Republic', slug: 'structure' },
  ]) {
    await openByName(entry);
    await page.getByRole('button', { name: button, exact: true }).click();
    const canvas = page.locator('.family-canvas');
    const card = canvas.locator('.family-card.is-root');
    await card.waitFor();
    await card.scrollIntoViewIfNeeded();
    const baseline = await card.boundingBox();
    const pointer = { x: baseline.x + baseline.width * 0.4, y: baseline.y + baseline.height * 0.6 };
    const closeTo = (actual, expected) => Math.abs(actual - expected) < 1.5;
    const anchored = (box) => closeTo(box.x + box.width * 0.4, pointer.x) &&
      closeTo(box.y + box.height * 0.6, pointer.y);
    const wheel = async (delta) => {
      await page.mouse.move(pointer.x, pointer.y);
      await page.keyboard.down('Control');
      await page.mouse.wheel(0, delta);
      await page.keyboard.up('Control');
    };
    const waitForScale = (scale) => page.waitForFunction((scale) =>
      Math.abs(document.querySelector('.family-stage')?.currentCSSZoom - scale) < 0.001, scale);
    const normalWindowZoom = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor());

    await wheel(320);
    await waitForScale(Math.exp(-320 * 0.0015));
    const smaller = await card.boundingBox();
    check(smaller.width < baseline.width && anchored(smaller), `${button} zooms out around the pointer`);
    await page.locator('.network-title').hover();
    await shot(page, `issue-15-${slug}-zoom-out`);

    await wheel(-620);
    const enlargedScale = Math.exp(300 * 0.0015);
    await waitForScale(enlargedScale);
    const larger = await card.boundingBox();
    check(larger.width > baseline.width && anchored(larger), `${button} zooms in around the pointer`);
    check(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor()) === normalWindowZoom,
      `${button} keeps the window zoom unchanged`);
    await page.locator('.network-title').hover();
    await shot(page, `issue-15-${slug}-zoom-in`);

    // Drag from the card itself to check movement and that dragging does not open it.
    await page.mouse.move(pointer.x, pointer.y);
    await page.mouse.down();
    await page.mouse.move(pointer.x - 45, pointer.y - 30, { steps: 6 });
    await page.mouse.up();
    const dragged = await card.boundingBox();
    check(closeTo(dragged.x, larger.x - 45) && closeTo(dragged.y, larger.y - 30), `${button} pans while zoomed`);

    const top = await canvas.evaluate((el) => el.scrollTop);
    await page.mouse.wheel(0, 40);
    await page.waitForFunction((top) => document.querySelector('.family-canvas').scrollTop > top, top);
    await waitForScale(enlargedScale);
    const beforeEntry = await card.boundingBox();
    if (slug === 'structure') await card.dblclick();
    else await card.click();
    await titleIs(entry);
    await trashBack.click();
    await waitForScale(enlargedScale);
    const restored = await card.boundingBox();
    check(closeTo(restored.x, beforeEntry.x) && closeTo(restored.y, beforeEntry.y),
      `${button} opens the entry while zoomed and restores the zoom and position on Back`);
  }

  // M5.5: upload through the real file picker and drop zone, view, remove and undo.
  await page.keyboard.press('Escape');
  await openByName('Kethra IV');
  await titleIs('Kethra IV');
  await page.setViewportSize({ width: 1440, height: 900 });
  const imagePanel = page.getByRole('complementary', { name: 'Entry details' });
  const addImage = imagePanel.getByRole('button', { name: 'Add image', exact: true });
  const openImage = imagePanel.getByRole('button', { name: 'Open image', exact: true });
  const imageAsset = (name) => fileURLToPath(new URL(`../docs/entwuerfe/m5-bilder/${name}.webp`, import.meta.url));
  const chooseImage = async (trigger, file) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), trigger.click()]);
    await chooser.setFiles(file);
  };
  const waitImage = async (locator) => {
    await locator.waitFor();
    await locator.evaluate((img) => img.decode());
  };
  const scrollEntry = (top) => page.locator('.entry-title-button').evaluate((title, top) => {
    let scroll = title.parentElement;
    while (scroll && !['auto', 'scroll'].includes(getComputedStyle(scroll).overflowY)) scroll = scroll.parentElement;
    scroll.scrollTop = top;
  }, top);

  await addImage.waitFor({ state: 'attached' });
  await page.locator('.entry-title-button').click({ button: 'right' });
  const addFromMenu = page.getByRole('menuitem', { name: 'Add image', exact: true });
  await addFromMenu.waitFor();
  await chooseImage(addFromMenu, imageAsset('kethra-iv'));
  await waitImage(openImage.locator('img'));
  const previewSrc = await openImage.locator('img').getAttribute('src');
  check(previewSrc.endsWith('?preview=1'), 'the Entry Image uses its preview');
  await page.locator('.entry-title-button').hover();
  await shot(page, 'm5.5-entry-image');
  await openImage.hover();
  await shot(page, 'm5.5-entry-image-hover');
  await openImage.click();
  const viewer = page.getByRole('dialog', { name: 'Kethra IV' });
  await waitImage(viewer.locator('img'));
  check(await viewer.locator('img').getAttribute('src') === previewSrc.split('?')[0], 'the viewer loads the original');
  await shot(page, 'm5.5-viewer');
  await page.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });
  await openImage.click();
  await viewer.locator('img').click();
  await viewer.waitFor({ state: 'detached' });
  await openImage.hover();

  const replaceImage = imagePanel.getByRole('button', { name: 'Replace', exact: true });
  await chooseImage(replaceImage, imageAsset('port-vale'));
  await page.waitForFunction((previous) => {
    const image = document.querySelector('.entry-image-open img');
    return image?.complete && image.naturalWidth && image.getAttribute('src') !== previous;
  }, previewSrc);
  await openImage.hover();
  await imagePanel.getByRole('button', { name: 'Remove', exact: true }).click();
  const imageNotice = page.getByRole('status').filter({ hasText: 'Image removed' });
  await imageNotice.getByRole('button', { name: 'Undo' }).click();
  await waitImage(openImage.locator('img'));

  await openByName('Ilya Corrin');
  await titleIs('Ilya Corrin');
  await page.setViewportSize({ width: 1440, height: 1400 });
  await addImage.scrollIntoViewIfNeeded();
  await page.locator('.entry-title-button').hover();
  await shot(page, 'm5.5-no-image');
  await chooseImage(addImage, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not an image') });
  const imageError = imagePanel.getByRole('alert').filter({ hasText: 'Choose a PNG, JPG, WebP or GIF up to 100 MB.' });
  await imageError.scrollIntoViewIfNeeded();
  await shot(page, 'm5.5-image-error');
  await page.setViewportSize({ width: 1440, height: 900 });
  await scrollEntry(0);

  const droppedFile = await page.evaluateHandle(async (data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], 'ilya-corrin.webp', { type: 'image/webp' }));
    return transfer;
  }, [...readFileSync(imageAsset('ilya-corrin'))]);
  await imagePanel.dispatchEvent('dragover', { dataTransfer: droppedFile });
  await imagePanel.getByText('Drop image here').waitFor();
  await imagePanel.dispatchEvent('drop', { dataTransfer: droppedFile });
  await droppedFile.dispose();
  await waitImage(openImage.locator('img'));
  await page.locator('.entry-title-button').hover();
  check(await openImage.locator('img').evaluate((img) =>
    img.naturalHeight > img.naturalWidth && img.clientHeight === img.clientWidth
    && getComputedStyle(img).objectFit === 'contain'), 'portrait remains whole and centered within a square');
  await shot(page, 'm5.5-portrait');

  // M5.6: all three ways to add an Inline Image, followed by editing and reopening the entry.
  await openByName('Kethra IV');
  await page.setViewportSize({ width: 1440, height: 1260 });
  const prose = page.locator('.entry-editor');
  await prose.click();
  await page.keyboard.press('Control+a');
  for (const [index, paragraph] of [
    'Kethra IV is a cold desert world in the Kethra System. Vessels approach over the southern ice cap.',
    '',
    'Halcyon Gate relays traffic to the surface.',
    'The coastal route ends at Port Vale.',
  ].entries()) {
    if (index) await page.keyboard.press('Enter');
    await page.keyboard.insertText(paragraph);
  }
  const paragraphs = prose.locator(':scope > p');
  await paragraphs.nth(1).click();
  await page.keyboard.type('/');
  const imageOption = page.getByRole('option', { name: 'Image', exact: true });
  await imageOption.hover();
  await shot(page, 'm5.6-slash-menu');
  const uploadGate = Promise.withResolvers();
  await page.route('**/api/worlds/*/images?name=*', async (route) => {
    await uploadGate.promise;
    await route.continue();
  }, { times: 1 });
  const [inlineChooser] = await Promise.all([page.waitForEvent('filechooser'), imageOption.click()]);
  try {
    await inlineChooser.setFiles(imageAsset('kethra-iv'));
    await prose.getByRole('status').filter({ hasText: 'Adding image…' }).waitFor();
    await shot(page, 'm5.6-adding');
  } finally {
    uploadGate.resolve();
  }
  const inlineImages = prose.locator('.inline-image-block');
  await waitImage(inlineImages.first().locator('img'));
  await inlineImages.first().getByRole('button', { name: 'Small', exact: true }).click();

  const imageTransfer = async (name) => page.evaluateHandle(({ bytes, name }) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], name, { type: 'image/webp' }));
    return data;
  }, { bytes: [...readFileSync(imageAsset(name))], name: `${name}.webp` });
  // Put the fixture onto the OS clipboard, like an image copied from another program.
  const clipboardPng = await page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/webp' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    return canvas.toDataURL('image/png');
  }, [...readFileSync(imageAsset('halcyon-gate'))]);
  await app.evaluate(({ clipboard, ClipboardItem }, png) => {
    const bytes = Buffer.from(png.split(',')[1], 'base64');
    const blob = new Blob([bytes], { type: 'image/png' });
    return clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }, clipboardPng);
  await paragraphs.filter({ hasText: 'Halcyon Gate' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Control+v');
  const mediumImage = inlineImages.nth(1);
  await waitImage(mediumImage.locator('img'));
  const mediumCaption = 'Halcyon Gate on the outer approach to Kethra IV';
  await mediumImage.getByRole('textbox', { name: 'Caption' }).fill(mediumCaption);

  const transfer = await imageTransfer('port-vale');
  const coast = paragraphs.filter({ hasText: 'The coastal route' });
  const coastBox = await coast.boundingBox();
  const dropPoint = { clientX: coastBox.x + 30, clientY: coastBox.y + coastBox.height - 2 };
  await prose.dispatchEvent('dragover', { dataTransfer: transfer, ...dropPoint });
  await prose.getByText('Drop image here').waitFor();
  await shot(page, 'm5.6-drop');
  await prose.dispatchEvent('drop', { dataTransfer: transfer, ...dropPoint });
  await transfer.dispose();
  const fullImage = inlineImages.nth(2);
  await waitImage(fullImage.locator('img'));
  const caption = 'Port Vale cargo quays below the cliff road';
  await fullImage.getByRole('button', { name: 'Open image' }).click();
  const emptyViewer = page.getByRole('dialog', { name: 'Image viewer' });
  await waitImage(emptyViewer.locator('img'));
  await page.keyboard.press('Escape');
  await emptyViewer.waitFor({ state: 'detached' });
  await fullImage.getByRole('button', { name: 'Full width' }).click();
  await fullImage.getByRole('textbox', { name: 'Caption' }).fill(caption);
  await fullImage.getByRole('button', { name: 'Open image' }).click();
  const inlineViewer = page.getByRole('dialog', { name: caption });
  await waitImage(inlineViewer.locator('img'));
  check(await inlineViewer.locator('img').getAttribute('src') ===
    (await fullImage.locator('img').getAttribute('src')).split('?')[0], 'Inline Image viewer loads the original and shows its caption');
  await page.setViewportSize({ width: 1440, height: 900 });
  await scrollEntry(0);
  await shot(page, 'm5.6-viewer');
  await page.keyboard.press('Escape');
  await inlineViewer.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement?.classList.contains('entry-editor'));
  await page.keyboard.press('Delete');
  await fullImage.waitFor({ state: 'detached' });
  await page.keyboard.press('Control+z');
  await waitImage(fullImage.locator('img'));
  check(await inlineImages.count() === 3, 'Undo restores an Inline Image after Delete');

  await page.setViewportSize({ width: 1440, height: 1260 });
  await scrollEntry(0);
  const originalOrder = await inlineImages.locator('img').evaluateAll((images) => images.map((img) => img.src).join('|'));
  await fullImage.locator('img').dragTo(paragraphs.first(), {
    targetPosition: { x: 30, y: 1 },
  });
  await page.waitForFunction((previous) => {
    const current = [...document.querySelectorAll('.entry-editor .inline-image-block img')].map((img) => img.src).join('|');
    return current !== previous && current.split('|').length === 3;
  }, originalOrder);
  console.log('ok dragging moves the Inline Image within the text');
  await page.keyboard.press('Control+z');
  check(await inlineImages.locator('img').evaluateAll((images) => images.map((img) => img.src).join('|')) === originalOrder,
    'Undo restores the position of the moved Inline Image');

  await openByName('Ilya Corrin');
  await openByName('Kethra IV');
  await waitImage(inlineImages.nth(2).locator('img'));
  check(await inlineImages.locator('figure').evaluateAll((figures) => figures.map((figure) =>
    Math.round(100 * figure.getBoundingClientRect().width / figure.parentElement.getBoundingClientRect().width)).join('|')) === '33|67|100',
    'all three sizes persist when the entry is reopened');
  check(await inlineImages.nth(2).locator('figcaption').textContent() === caption, 'the caption persists when the entry is reopened');
  await page.locator('.entry-title-button').hover();
  await scrollEntry(0);
  await shot(page, 'm5.6-three-sizes');
  await inlineImages.nth(1).getByRole('button', { name: 'Open image' }).click();
  await page.getByRole('dialog', { name: mediumCaption }).waitFor();
  await page.keyboard.press('Escape');
  await inlineImages.nth(1).getByRole('textbox', { name: 'Caption' }).waitFor();
  await scrollEntry(0);
  await shot(page, 'm5.6-selected');

  await quit(app);
}
