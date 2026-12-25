import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { localDashboardScreenshots, serverDashboardScreenshots } from './screenshots-dashboard.mjs';

const credentials = { email: 'mara@example.test', password: 'a screenshot fixture' };

export async function launchServer(dataDir) {
  const child = spawn(process.execPath, ['dist/server/builderr.js', 'serve'], {
    env: { ...process.env, BUILDERR_PORT: '0', BUILDERR_DATA_DIR: dataDir, BUILDERR_TEST_SERVER: 'false' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: child.stdout });
  try {
    for await (const line of lines) {
      const match = /listening on (http:\/\/[^,]+)/.exec(line);
      if (match) return {
        url: match[1],
        stop: async () => {
          if (child.exitCode !== null) return;
          const exited = once(child, 'exit');
          child.kill('SIGTERM');
          await exited;
        },
      };
    }
    throw new Error('Screenshot server did not start');
  } finally {
    lines.close();
  }
}

async function versionServer(interfaceVersion) {
  const server = createServer((_request, reply) => {
    reply.writeHead(200, { 'content-type': 'application/json' });
    reply.end(JSON.stringify({ interfaceVersion, testServer: false }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}

export async function serverModeScreenshots({ launch, quit, shot, check, worldsDir }) {
  const userData = join(worldsDir, 'server-mode-app');
  mkdirSync(userData);
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ authorName: 'Mara' }));
  const unpacked = join(worldsDir, 'server-mode-worlds');
  const archive = fileURLToPath(new URL('../docs/abnahme/kethra-reach-m10.zip', import.meta.url));
  execFileSync('unzip', ['-q', archive, '-d', unpacked]);
  const worldFolder = join(unpacked, 'Kethra Reach');
  const server = await launchServer(join(worldsDir, 'standalone-server'));
  const cleanup = [server];
  let app;
  try {
    const launched = await launch({ userDataOverride: userData });
    app = launched.app;
    let { page } = launched;
    await page.setViewportSize({ width: 1440, height: 900 });
    const button = (name, root = page) => root.getByRole('button', { name, exact: true });
    const dialog = (name) => page.getByRole('dialog', { name, exact: true });
    const menuItem = (name) => page.getByRole('menuitem', { name, exact: true });
    const myWorlds = () => page.getByRole('heading', { name: 'My worlds', exact: true });
    const shotState = (name) => shot(page, `m6.4-${name}`);
    const switchWorld = async () => {
      await page.locator('.wb-world').click();
      await menuItem('Switch world').click();
      await myWorlds().waitFor();
    };
    const chooseFolder = async (folder) => {
      await app.evaluate(({ dialog }, path) => {
        const original = dialog.showOpenDialog;
        dialog.showOpenDialog = async () => {
          dialog.showOpenDialog = original;
          return { canceled: false, filePaths: [path] };
        };
      }, folder);
      const response = page.waitForResponse((response) => response.url().endsWith('/api/worlds/open'));
      const [opened] = await Promise.all([response, button('Open world folder').evaluate((element) => element.click())]);
      if (!opened.ok()) throw new Error(`Opening World folder: ${opened.status()} ${await opened.text()}`);
      return opened.json();
    };
    const api = (path) => page.evaluate(async (relative) => {
      const response = await fetch(window.wb.serverUrl + relative);
      if (!response.ok) throw new Error(`${relative}: ${response.status} ${await response.text()}`);
      return response.json();
    }, path);
    // Hold a real request in Electron until the screenshot has captured the waiting state.
    const holdFetch = async (match) => {
      await app.evaluate((_electron, text) => {
        const original = globalThis.fetch;
        const held = new Promise((resolve) => {
          globalThis.releaseScreenshotFetch = () => {
            globalThis.fetch = original;
            resolve();
          };
        });
        globalThis.fetch = async (url, options) => {
          if (String(url).includes(text)) await held;
          return original(url, options);
        };
      }, match);
      return () => app.evaluate(() => {
        globalThis.releaseScreenshotFetch();
        delete globalThis.releaseScreenshotFetch;
      });
    };
    const openEntry = async (name) => {
      await page.locator('.title-search').click();
      await page.locator('.switcher input').fill(name);
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name, exact: true }).last().waitFor();
    };
    const connect = async (url) => {
      await button('Connect to server').click();
      const address = dialog('Connect to server');
      await address.getByLabel('Server address').fill(url);
      await button('Continue', address).click();
      return address;
    };
    // Playwright may print fill arguments in failure logs. Keep reset passwords out of them.
    const enterPassword = (field, password) => field.evaluate((input, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, password);
    const signIn = async ({ email, password }) => {
      const signin = dialog('Sign in');
      await signin.getByLabel('Email').fill(email);
      await enterPassword(signin.getByLabel('Password'), password);
      await button('Sign in', signin).click();
    };
    const signOut = async () => {
      await button('Server account').click();
      await button('Sign out', dialog('Server account')).click();
      await button('Server account').waitFor({ state: 'hidden' });
    };
    const createDialog = async (remote) => {
      await button('Create world').click();
      const form = dialog('Create world');
      await form.getByLabel('Name', { exact: true }).fill('Ashfall Chronicles');
      await form.getByLabel('Present', { exact: true }).fill('50240');
      await form.getByLabel('Era suffix', { exact: true }).fill('GZ');
      if (remote) await form.getByLabel('Location', { exact: true }).selectOption({ label: server.url });
      return form;
    };

    await myWorlds().waitFor();
    const local = await chooseFolder(worldFolder);
    const db = new DatabaseSync(join(worldFolder, 'world.sqlite'));
    db.exec('PRAGMA busy_timeout = 5000');
    let dashboardDate;
    try {
      db.exec('BEGIN IMMEDIATE');
      // Moving an Entry into or out of Trash does not update its last edit.
      const mismatchedEdits = db.prepare(`
        SELECT e.name FROM entry e JOIN change_log c ON c.id = (
          SELECT id FROM change_log WHERE entry_id = e.id AND kind NOT IN ('trash', 'restore')
          ORDER BY changed_at DESC, id DESC LIMIT 1
        )
        WHERE e.updated_at <> c.changed_at OR e.updated_by <> c.author_id
      `).all();
      check(!mismatchedEdits.length, 'the acceptance ZIP matches last edit times and authors to the Change Log');
      const mismatchedTrash = db.prepare(`
        SELECT e.name FROM entry e JOIN change_log c ON c.id = (
          SELECT id FROM change_log WHERE entry_id = e.id AND kind = 'trash'
          ORDER BY changed_at DESC, id DESC LIMIT 1
        )
        WHERE e.trashed_at IS NOT NULL AND (e.trashed_at <> c.changed_at OR e.trashed_by <> c.author_id)
      `).all();
      check(!mismatchedTrash.length, 'the acceptance ZIP matches Trash metadata to the Change Log');
      const editsBeforeCreation = db.prepare(`
        SELECT e.name FROM entry e JOIN change_log c ON c.entry_id = e.id
        WHERE c.changed_at < e.created_at OR (c.kind = 'create' AND c.changed_at <> e.created_at)
      `).all();
      check(!editsBeforeCreation.length, 'the acceptance ZIP records changes from each Entry’s creation onward');
      const mismatchedRevisions = db.prepare(`
        SELECT c.id FROM change_log c LEFT JOIN entry_revision r ON r.id = c.revision_id
        WHERE c.kind = 'text' AND (r.id IS NULL OR r.entry_id <> c.entry_id OR r.author <> c.author_id
          OR r.started_at > r.saved_at OR r.saved_at <> c.changed_at)
      `).all();
      check(!mismatchedRevisions.length, 'the acceptance ZIP links text changes to matching Revisions');
      db.prepare('INSERT INTO author_list VALUES (?, ?)').run('local-sera', 'Sera');
      const { latest } = db.prepare('SELECT substr(max(changed_at), 1, 10) AS latest FROM change_log').get();
      check(Boolean(latest), 'the acceptance ZIP contains recorded activity');
      // The M7 calendar example predates the Atlas changes in this same World.
      dashboardDate = db.prepare(`
        SELECT substr(max(c.changed_at), 1, 10) AS day FROM change_log c
        JOIN entry e ON e.id = c.entry_id WHERE e.name = 'Kethra IV' AND c.kind = 'text'
      `).get().day;
      const yesterday = new Date();
      yesterday.setUTCHours(0, 0, 0, 0);
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      const offset = (yesterday.getTime() - Date.parse(latest)) / 86_400_000;
      // Shift only the temporary copy if the real dates are outside the test window.
      if (offset > 60 || offset < 0) {
        db.prepare("UPDATE change_log SET changed_at = strftime('%Y-%m-%dT%H:%M:%fZ', changed_at, ?)").run(`${offset} days`);
        dashboardDate = new Date(Date.parse(dashboardDate) + offset * 86_400_000).toISOString().slice(0, 10);
      }
      db.exec('COMMIT');
    } finally {
      db.close();
    }
    const localBase = `/api/worlds/${local.id}`;
    const entries = await api(`${localBase}/entries`);
    const ilya = entries.find((entry) => entry.name === 'Ilya Corrin');
    const localTree = await api(`${localBase}/entries/${ilya.id}/family-tree`);
    const localTimeline = await api(`${localBase}/timeline`);
    const familyLabels = () => page.locator('.family-card, .family-line-label, .family-pair-years').allTextContents();
    const timelineLabels = () => page.locator('.timeline-row-names, .timeline-row-date').allTextContents();
    await openEntry('Ilya Corrin');
    const familyDialog = await proposeFamilyRename(page);
    const relatives = familyDialog.getByRole('checkbox');
    check(await relatives.count() === 5 && await familyDialog.locator('input:checked').count() === 5,
      'all five Corrin relatives start selected in a Local World');
    await familyDialog.getByText('child of Aren Corrin', { exact: true }).waitFor();
    check(await familyDialog.locator('.wb-certainty-line').count() === 5, 'every relative shows the certainty of the relation');
    await shot(page, 'm9.3-family-name');
    await page.keyboard.press('Escape');
    await familyDialog.waitFor({ state: 'hidden' });
    check((await api(`${localBase}/entries/${ilya.id}`)).name === 'Ilya Corrin', 'Escape cancels the entire rename');
    await button('Family tree').click();
    await page.locator('.family-card').first().waitFor();
    const localFamilyLabels = await familyLabels();
    await page.locator('.side-timeline').click();
    await page.locator('.timeline-row').first().waitFor();
    const localTimelineLabels = await timelineLabels();
    await page.locator('.wb-sidebar-top').getByRole('button', { name: 'Dashboard', exact: true }).click();
    await localDashboardScreenshots({ page, shot, check, date: dashboardDate });
    await quit(app);
    ({ app, page } = await launch({ userDataOverride: userData }));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    await page.getByRole('region', { name: 'Needs work' }).waitFor();
    check(await button('12 months').getAttribute('aria-pressed') === 'true',
      'Customize and the calendar period survive a full program restart');

    await switchWorld();
    await shotState('my-worlds-local');
    await createDialog(false);
    await shotState('create-no-server');
    await button('Cancel', dialog('Create world')).click();

    await button('Connect to server').click();
    await dialog('Connect to server').getByLabel('Server address').fill('http://127.0.0.1:1');
    await shotState('connect-address');
    await button('Continue', dialog('Connect to server')).click();
    await page.getByText('Could not reach this server.', { exact: false }).waitFor();
    await shotState('connect-unreachable');
    await button('Cancel', dialog('Connect to server')).click();

    for (const [version, title, filename] of [
      [1, 'Server needs update', 'server-needs-update'],
      [99, 'Please update Builderr', 'please-update-builderr'],
    ]) {
      const mock = await versionServer(version);
      cleanup.push(mock);
      await connect(mock.url);
      await dialog(title).waitFor();
      if (title === 'Please update Builderr') {
        const message = await dialog(title).innerText();
        check(message.includes('GitHub Actions') && !message.includes('Check for updates'),
          'Without an updater, the dialog explains how to update manually');
      }
      await shotState(filename);
      await button('Close', dialog(title)).click();
    }

    await connect(server.url);
    await dialog('Sign in').waitFor();
    await shotState('sign-in');
    await signIn(credentials);
    await page.getByText(/Email or password/).waitFor();
    await shotState('sign-in-error');
    await button('Create account', dialog('Sign in')).click();
    const registration = dialog('Create account');
    check(await registration.getByLabel('Writer Name').inputValue() === 'Mara', 'registration suggests the local Author name');
    await registration.getByLabel('Writer Name').fill('Mara Vale');
    await registration.getByLabel('Email').fill(credentials.email);
    await registration.getByLabel('Password').fill(credentials.password);
    await shotState('register');
    await button('Create account', registration).click();
    await button('Server account').waitFor();
    await button('Server account').click();
    await dialog('Server account').getByLabel('Writer Name').waitFor();
    await shotState('server-account');
    await button('Close', dialog('Server account')).click();

    const tarinLogin = { email: 'tarin@example.test', password: credentials.password };
    const registerOther = async (writerName, email) => {
      const response = await fetch(server.url + '/api/accounts', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ writerName, email, password: credentials.password }),
      });
      check(response.status === 201, `created the ${writerName} fixture account`);
      return response.json();
    };
    const tarin = await registerOther('Tarin Sol', tarinLogin.email);
    await registerOther('Mira Chen', 'mira@example.test');

    await createDialog(false);
    await shotState('create-local');
    await button('Cancel', dialog('Create world')).click();
    const creation = await createDialog(true);
    await shotState('create-on-server');
    await button('Create world', creation).click();
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    check((await page.title()).startsWith('Ashfall Chronicles – '), 'opened Ashfall Chronicles');
    await switchWorld();
    await page.getByText(/Owner: Mara Vale/).waitFor();
    await shotState('my-worlds-server');

    const ashfall = page.locator('.start-world', { hasText: 'Ashfall Chronicles' });
    await button('Actions for Ashfall Chronicles', ashfall).click();
    await menuItem('Members…').waitFor();
    await shotState('menu-owner');
    await menuItem('Members…').click();
    const members = dialog('Members');
    await members.getByText('People with access').waitFor();
    await shotState('members');
    await members.getByLabel('Find an account').fill(tarinLogin.email);
    await members.getByText('Tarin Sol').waitFor();
    await shotState('members-search');
    // Another manager grants read access while the search result is still open.
    const [listing] = await api('/api/servers');
    const remoteId = listing.id + '~' + listing.worlds.find(w => w.name === 'Ashfall Chronicles').id;
    const grant = await page.evaluate(async path => (await fetch(window.wb.serverUrl + path, {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ access: 'read' }),
    })).status, `/api/worlds/${remoteId}/members/${tarin.account.id}`);
    check(grant === 200, 'concurrent read grant');
    await button('Add member', members).click();
    const access = members.getByLabel('Access for Tarin Sol');
    await access.waitFor();
    await shot(page, 'issue-110-members', { clip: await members.boundingBox() });
    const pair = async name => {
      for (const theme of ['graphite', 'paper']) {
        await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
        await shot(page, `m13-${name}-${theme}`);
      }
      await page.evaluate(() => { document.documentElement.dataset.theme = 'graphite'; });
    };
    check(await access.inputValue() === 'read', 'adding an existing reader does not promote them');
    await button('Actions for Tarin Sol', members).click();
    await page.keyboard.press('Escape');
    check(await members.isVisible() && !await menuItem('Remove').count(), 'Escape closes just the member menu');
    await access.selectOption('write');
    await page.waitForFunction(() => document.querySelector('.member-list select')?.value === 'write');
    await access.selectOption('read');
    await page.waitForFunction(() => document.querySelector('.member-list select')?.value === 'read');
    await pair('members');
    await access.selectOption('write');
    await page.waitForFunction(() => document.querySelector('.member-list select')?.value === 'write');
    await button('Close', members).click();

    const disposable = await createDialog(true);
    await disposable.getByLabel('Name', { exact: true }).fill('West Lantern');
    await button('Create world', disposable).click();
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    await switchWorld();
    await button('Actions for West Lantern').click();
    await menuItem('Delete…').click();
    const deletion = dialog('Delete West Lantern?');
    await deletion.getByLabel('Type West Lantern to confirm').fill('West');
    check(await button('Delete world').isDisabled(), 'partial names cannot confirm deletion');
    await deletion.getByLabel('Type West Lantern to confirm').fill('West Lantern');
    await pair('delete');
    await button('Delete world').click();
    await page.getByRole('button', { name: /Recently deleted/ }).click();
    await pair('recent');
    await button('Server settings').click();
    await button('Restore').waitFor();
    await pair('worlds');
    await button('Restore').click();
    await button('Actions for West Lantern').click();
    await menuItem('Delete…').click();
    await deletion.getByLabel('Type West Lantern to confirm').pressSequentially('West Lantern');
    await button('Delete world').click();
    await button('Restore').waitFor();
    const tab = name => page.getByRole('tab', { name, exact: true }).click();
    await page.route('**/settings/backups', route => route.fulfill({
      json: { running: false, lastFailure: new Date().toISOString(), lastSuccess: null, backups: [] },
    }), { times: 1 });
    await tab('Backups');
    await page.getByText('Check the server log, then try again.').waitFor();
    await button('Back up now').click();
    await page.getByText('Manual', { exact: true }).first().waitFor();
    check(!await page.getByText(/Last backup failed/).count(), 'a successful backup clears the failure warning');
    await pair('backups');
    await tab('Accounts');
    const allow = page.getByLabel('Allow new registrations');
    await allow.click();
    await page.waitForFunction(() => !document.querySelector('.admin input').checked);
    const mira = page.locator('.admin .record', { hasText: 'Mira Chen' });
    const creationRight = mira.getByLabel('Can create worlds');
    const adminRight = mira.getByLabel('Server admin');
    const toggle = async (control, expected) => {
      const result = page.waitForResponse(r => r.request().method() === 'PATCH' && r.url().includes('/settings/accounts/'));
      await control.click();
      check((await result).ok(), 'account change accepted');
      await page.waitForFunction(({ field, checked }) => !field.disabled && field.checked === checked,
        { field: await control.elementHandle(), checked: expected });
    };
    await toggle(adminRight, true);
    await toggle(adminRight, false);
    await toggle(creationRight, false);
    await button('Actions for Mira Chen').click();
    await menuItem('Deactivate…').click();
    await button('Deactivate', dialog('Deactivate Mira Chen?')).click();
    await button('Reactivate', mira).waitFor();
    await page.setViewportSize({ width: 900, height: 720 });
    for (const theme of ['graphite', 'zinc', 'ink', 'ember', 'paper', 'chalk']) {
      const fits = await page.evaluate(value => {
        document.documentElement.dataset.theme = value;
        const main = document.querySelector('.start-content');
        return main.scrollWidth <= main.clientWidth;
      }, theme);
      check(fits, `Accounts fits the minimum window width in ${theme}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await pair('accounts');
    await button('Reactivate', mira).click();
    await creationRight.waitFor();
    check(!await creationRight.isChecked(), 'reactivation keeps the account rights');
    await toggle(creationRight, true);
    await button('Actions for Mira Chen').click();
    await menuItem('Reset password…').click();
    await button('Reset password').click();
    const temporary = await dialog('Temporary password').locator('output').textContent();
    await button('Close', dialog('Temporary password')).click();
    check(await page.locator('output').count() === 0, 'temporary password removed on close');
    await button('Close', page.getByRole('main')).click();
    await page.getByRole('button', { name: /Recently deleted/ }).click();
    await button('Restore').click();
    await button('Actions for West Lantern').waitFor();
    await signOut();
    await connect(server.url);
    await dialog('Sign in').waitFor();
    check(await button('Create account').count() === 0, 'registration closed');
    await signIn({ email: 'mira@example.test', password: temporary });
    const forced = dialog('Set a new password');
    await forced.waitFor();
    await pair('password');
    await enterPassword(forced.getByLabel('Temporary password'), temporary);
    await forced.getByLabel('New password', { exact: true }).fill(credentials.password);
    await forced.getByLabel('Confirm new password').fill(credentials.password);
    await button('Set password').click();
    await button('Server account').click();
    await button('Change password…').click();
    const change = dialog('Change password');
    await change.getByLabel('Current password').fill(credentials.password);
    await change.getByLabel('New password', { exact: true }).fill('changed fixture password');
    await change.getByLabel('Confirm new password').fill('changed fixture password');
    await button('Change password', change).click();
    await change.waitFor({ state: 'hidden' });
    check(await button('Server settings').count() === 0, 'non-admin account has no Server settings');
    await signOut();
    await connect(server.url);
    await signIn(credentials);
    await button('Server settings').click();
    await button('Actions for West Lantern').click();
    await menuItem('Make owner…').click();
    const choose = dialog('Choose a new owner for West Lantern');
    await choose.getByLabel('Find an account').fill('mira@example.test');
    await button('Make owner…', choose).click();
    await button('Make owner', dialog('Make Mira Chen the owner?')).click();
    await page.getByRole('row').filter({ hasText: 'West Lantern' }).getByText('Mira Chen').waitFor();
    await tab('Accounts');
    await button('Actions for Mira Chen').click();
    await menuItem('Deactivate…').click();
    await button('Deactivate', dialog('Deactivate Mira Chen?')).click();
    const blocked = dialog('Can’t deactivate Mira Chen');
    await blocked.getByText('West Lantern').waitFor();
    await button('Close', blocked).click();
    await allow.click();
    await page.waitForFunction(() => document.querySelector('.admin input')?.checked);
    await button('Close', page.getByRole('main')).click();

    await signOut();
    await connect(server.url);
    await dialog('Sign in').waitFor();
    await button('Create account', dialog('Sign in')).click();
    await registration.getByLabel('Email').fill(tarinLogin.email);
    await registration.getByLabel('Password').fill(credentials.password);
    await button('Create account', registration).click();
    await registration.getByText(/already uses this email/i).waitFor();
    await shotState('register-email');
    await button('Sign in', registration).click();
    await signIn(tarinLogin);
    await button('Open Ashfall Chronicles').waitFor();
    await button('Actions for Ashfall Chronicles', ashfall).click();
    await menuItem('Download as ZIP').waitFor();
    check(await menuItem('Members…').count() === 0, 'a Member has no Members action');
    await shotState('menu-member');
    await page.keyboard.press('Escape');
    await signOut();
    await connect(server.url);
    await signIn(credentials);
    await button('Open Ashfall Chronicles').waitFor();
    await button('Actions for Ashfall Chronicles', ashfall).click();
    await menuItem('Members…').click();
    await button('Actions for Tarin Sol', members).click();
    await menuItem('Remove').click();
    const confirmation = dialog('Remove Tarin Sol?');
    await confirmation.waitFor();
    await shotState('members-remove');
    await button('Remove member', confirmation).click();
    await members.getByText('People with access').waitFor();
    check(await members.getByText('Tarin Sol').count() === 0, 'removing a Member updates the roster');
    await shotState('members-removed');
    await button('Close', members).click();

    const extra = await launchServer(join(worldsDir, 'unreachable-server'));
    cleanup.push(extra);
    const addExtra = await fetch(extra.url + '/api/accounts', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...credentials, writerName: 'Mara' }),
    });
    const extraSession = await addExtra.json();
    const created = await fetch(extra.url + '/api/worlds', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${extraSession.token}` },
      body: JSON.stringify({ name: 'Outer Reach', eraSuffix: '', present: '100' }),
    });
    check(created.status === 201, 'the second server has its own World');
    await connect(extra.url);
    await signIn(credentials);
    await button('Open Outer Reach').waitFor();
    await button('Server settings').click();
    const serverSelection = page.locator('.admin select');
    await serverSelection.selectOption({ label: extra.url });
    await button('Actions for Outer Reach').waitFor();
    check(!await button('Actions for Ashfall Chronicles').count(), 'the second server only shows its own Worlds');
    await serverSelection.selectOption({ label: server.url });
    await button('Actions for Ashfall Chronicles').waitFor();
    await button('Close', page.getByRole('main')).click();
    await button('Open Outer Reach').waitFor();
    const releaseSlow = await holdFetch(extra.url + '/api/version');
    try {
      await button('Open Ashfall Chronicles').click();
      await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
      check((await page.title()).startsWith('Ashfall Chronicles – '), 'opened Ashfall Chronicles');
      await switchWorld();
      const outer = page.locator('.start-world', { hasText: 'Outer Reach' });
      await outer.getByText('Checking server…').waitFor();
      await button('Open Ashfall Chronicles').waitFor();
      check(await button('Open Outer Reach').count() === 0,
        'the cached World stays visible and closed while the other server is ready');
      await shotState('my-worlds-checking');
      await extra.stop();
    } finally {
      await releaseSlow();
    }
    await page.getByText(`${extra.url} is unavailable.`, { exact: false }).waitFor();
    check(await page.locator('.start-world.is-missing').getByText('Outer Reach', { exact: true }).isVisible(),
      'My worlds keeps the unavailable server World visible');
    await shotState('my-worlds-unreachable');

    const localRow = page.locator('.start-world', { hasText: 'Kethra Reach' });
    await button('Actions for Kethra Reach', localRow).click();
    await menuItem('Upload to server…').waitFor();
    await shotState('menu-local');
    await menuItem('Upload to server…').click();
    const map = dialog('Upload to server…');
    await map.locator('.server-mapping select').first().waitFor();
    const mapping = await api('/api/servers');
    const owner = mapping.find(({ address }) => address === server.url).account;
    const selectors = map.locator('.server-mapping select');
    check(await selectors.count() === 3, 'upload shows all three names in the Author List');
    await map.getByLabel('Mara', { exact: true }).selectOption(owner.id);
    await map.getByLabel('Tarin', { exact: true }).selectOption(tarin.account.id);
    await map.getByLabel('Sera', { exact: true }).selectOption('');
    await shotState('upload-map');

    await page.route('**/api/local-transfer/upload', (route) => route.fulfill({
      contentType: 'text/event-stream', body: 'event: failed\ndata: server_unreachable\n\n',
    }), { times: 1 });
    await button('Upload world', map).click();
    const failed = dialog('Upload failed');
    await failed.waitFor();
    await shotState('upload-failed');

    let proceed;
    const paused = new Promise((resolve) => { proceed = resolve; });
    await page.route('**/api/local-transfer/upload', async (route) => {
      await paused;
      await route.continue();
    }, { times: 1 });
    await button('Try again', failed).click();
    await dialog('Uploading world…').waitFor();
    await shotState('upload-progress');
    proceed();
    const uploaded = dialog('World uploaded');
    await uploaded.waitFor({ timeout: 30_000 });
    await shotState('upload-finished');
    await button('Open server world', uploaded).click();
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    check((await page.title()).startsWith('Kethra Reach – '), 'opened Kethra Reach');

    const savedServer = (await api('/api/servers')).find(({ address }) => address === server.url);
    const connected = await api(`/api/servers/${savedServer.id}`);
    const hosted = connected.worlds.find(({ name }) => name === 'Kethra Reach');
    const remoteBase = `/api/worlds/${connected.id}~${hosted.id}`;
    const uploadedMaps = await api(`${remoteBase}/maps`);
    check(uploadedMaps.length === 4 && uploadedMaps.some(map => map.width === 9000),
      'the uploaded Kethra Reach keeps all four Maps and the large original');
    check(JSON.stringify(await api(`${remoteBase}/entries/${ilya.id}/family-tree`)) === JSON.stringify(localTree),
      'Kethra Reach has the same Family Tree on the Server');
    check(JSON.stringify(await api(`${remoteBase}/timeline`)) === JSON.stringify(localTimeline),
      'Kethra Reach has the same Timeline on the Server');
    await openEntry('Ilya Corrin');
    await button('Family tree').click();
    await page.locator('.family-card').first().waitFor();
    check(JSON.stringify(await familyLabels()) === JSON.stringify(localFamilyLabels),
      'Kethra Reach shows the same Family Tree cards and relationship labels as locally');
    await shotState('kethra-family-tree');
    await page.locator('.side-timeline').click();
    await page.locator('.timeline-row').first().waitFor();
    check(JSON.stringify(await timelineLabels()) === JSON.stringify(localTimelineLabels),
      'Kethra Reach shows the same Timeline rows and dates as locally');
    await shotState('kethra-timeline');

    await switchWorld();
    const kethraRows = page.locator('.start-world', { hasText: 'Kethra Reach' });
    const remoteActions = button('Actions for Kethra Reach', kethraRows.nth(1));
    await remoteActions.waitFor();
    await shotState('my-worlds-moved');
    await remoteActions.click();
    await menuItem('Delete…').click();
    const movedDeletion = dialog('Delete Kethra Reach?');
    await movedDeletion.getByText(/read-only and out of date/).waitFor();
    await button('Cancel', movedDeletion).click();
    const destination = join(worldsDir, 'kethra-download.zip');
    await app.evaluate(({ dialog }, filePath) => {
      const original = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => {
        dialog.showSaveDialog = original;
        return { canceled: false, filePath };
      };
    }, destination);
    const releaseZip = await holdFetch(`${remoteBase}/download`);
    try {
      await remoteActions.click();
      await menuItem('Download as ZIP').click();
      await page.getByText('Downloading Kethra Reach…', { exact: true }).waitFor();
      await shotState('download-progress');
      await remoteActions.click();
      check(await menuItem('Download as ZIP').isDisabled(), 'a World already downloading cannot start again');
      await page.keyboard.press('Escape');
    } finally {
      await releaseZip();
    }
    const saved = page.getByRole('status').filter({ hasText: 'ZIP file saved for Kethra Reach' });
    await saved.waitFor();
    await shotState('download-saved');
    check(existsSync(destination), 'Download as ZIP saves a file through the native save dialog');
    await button('Dismiss', saved).click();
    execFileSync('unzip', ['-tq', destination]);
    const zipContents = execFileSync('unzip', ['-Z1', destination], { encoding: 'utf8' });
    check(!zipContents.includes('world.sqlite.before-v'), 'the ZIP omits the local SQLite migration backup');
    await button('Open Kethra Reach', kethraRows.first()).click();
    await openEntry('Kethra IV');
    check(await page.locator('.wb-prose[contenteditable="false"]').isVisible(), 'the moved local World has a read-only editor');
    await shotState('entry-moved');
    await button('More actions').click();
    await menuItem('Changes').click();
    await page.locator('.change-list .writing-session').first().waitFor();
    check(await page.locator('.changes').isVisible(), 'Changes stays readable in a moved World');
    await button('Back').click();
    await page.locator('.wb-prose[contenteditable="false"]').waitFor();
    check(await button('New entry').count() === 0 && await page.locator('.wb-entry-head-actions [aria-pressed]').count() === 0,
      'the moved local World has no new Entry or Favorite action');
    await page.locator('.wb-world').click();
    check(await menuItem('Settings').count() === 0, 'the moved local World does not offer writable World Settings');
    await menuItem('Trash (3)').click();
    await page.getByRole('heading', { name: 'Trash', exact: true }).waitFor();
    check(await button('Restore').count() === 0 && await button('Empty trash').count() === 0,
      'the moved local World shows Trash without write actions');
    await button('Open server world').click();
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    check((await page.title()).startsWith('Kethra Reach – '), 'opened Kethra Reach');
    check(await button('New entry').isVisible(), 'Open server world returns to the editable copy');

    const kethraId = entries.find((entry) => entry.name === 'Kethra IV').id;
    await serverDashboardScreenshots({
      page, launch, quit, shot, check, worldsDir, server, tarin, tarinLogin, worldId: hosted.id,
      remoteBase, ilyaId: ilya.id, kethraId, date: dashboardDate,
    });
    await liveScreenshots({
      page, app, shot, check, button, dialog, openEntry, worldsDir, server, tarin,
      worldId: hosted.id, kethraId,
    });

    await switchWorld();
    const copyFolder = join(worldsDir, 'downloaded-world', 'Kethra Reach');
    mkdirSync(copyFolder, { recursive: true });
    execFileSync('unzip', ['-q', destination, '-d', copyFolder]);
    const localCopy = await chooseFolder(copyFolder);
    check(!localCopy.moved, 'the downloaded ZIP opens as a normal Local World');
    await openEntry('Kethra IV');
    await page.locator('.entry-editor[contenteditable="true"]').waitFor();
    await page.getByText(/Last edited by Mara Vale/i).waitFor();
    await shot(page, 'm6.6-download-opened');

    const secondCopyFolder = join(worldsDir, 'second-downloaded-world', 'Kethra Reach');
    mkdirSync(secondCopyFolder, { recursive: true });
    execFileSync('unzip', ['-q', destination, '-d', secondCopyFolder]);
    await inlineImageClipboard({
      page, app, button, dialog, check, shot, switchWorld, localCopy,
      openLocal: () => chooseFolder(copyFolder), openSecondCopy: () => chooseFolder(secondCopyFolder),
    });

    // A move the server never confirmed: the Author can cancel it.
    await switchWorld();
    await button('Create world').click();
    const form = dialog('Create world');
    await form.getByLabel('Name', { exact: true }).fill('Drift Notes');
    await form.getByLabel('Present', { exact: true }).fill('50240');
    await button('Create world', form).click();
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    check((await page.title()).startsWith('Drift Notes – '), 'opened Drift Notes');
    await switchWorld();
    const drift = (await api('/api/app')).recentWorlds.find(({ name }) => name === 'Drift Notes');
    const pending = new DatabaseSync(join(drift.path, 'world.sqlite'));
    try {
      pending.exec('CREATE TABLE moved_world (singleton INTEGER PRIMARY KEY, address TEXT, world_id TEXT, pending INTEGER) STRICT');
      pending.prepare('INSERT INTO moved_world VALUES (1, ?, ?, 1)').run(server.url, '00000000-0000-4000-8000-000000000000');
    } finally {
      pending.close();
    }
    await button('Open Drift Notes').click();
    await page.getByText('awaiting confirmation', { exact: false }).waitFor();
    await shotState('pending-world');
    await switchWorld();
    const driftRow = page.locator('.start-world', { hasText: 'Drift Notes' });
    await driftRow.getByText('not confirmed', { exact: false }).waitFor();
    await button('Actions for Drift Notes', driftRow).click();
    await menuItem('Cancel move…').waitFor();
    await shotState('menu-pending');
    await menuItem('Cancel move…').click();
    const cancel = dialog('Cancel the move?');
    await cancel.waitFor();
    await shotState('cancel-move');
    await button('Cancel move', cancel).click();
    await cancel.waitFor({ state: 'hidden' });
    await driftRow.getByText(drift.path, { exact: true }).waitFor();
    await button('Open Drift Notes').click();
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    check((await page.title()).startsWith('Drift Notes – '), 'opened Drift Notes');
    check(await button('New entry').first().isVisible(), 'a cancelled move leaves the local World editable');
  } finally {
    if (app) await quit(app);
    for (const server of cleanup.reverse()) await server.stop();
  }
}

async function inlineImageClipboard({ page, app, button, dialog, check, shot, switchWorld, localCopy, openLocal, openSecondCopy }) {
  const prose = page.locator('.entry-editor');
  const caption = 'Kethra IV from orbit';
  const image = () => prose.getByRole('img', { name: caption, exact: true }).first();
  const waitImage = () => page.waitForFunction((alt) => [...document.querySelectorAll('.entry-editor img')]
    .some((img) => img.alt === alt && img.complete && img.naturalWidth > 0), caption);
  const copy = async () => {
    await waitImage();
    const url = new URL(await image().getAttribute('src'));
    url.search = '';
    const imageId = url.pathname.split('/').pop();
    await image().click();
    const viewer = page.getByRole('dialog', { name: caption, exact: true });
    await viewer.waitFor();
    await page.keyboard.press('Escape');
    await viewer.waitFor({ state: 'detached' });
    // The viewer restores TipTap focus on the next animation frame. Focusing
    // the DOM directly in between can replace the selected image with a caret.
    await page.locator('.entry-editor:focus .ProseMirror-selectednode img')
      .and(image()).waitFor();
    await page.keyboard.press('Control+c');
    const sourceId = await app.evaluate(async ({ clipboard }, id) => {
      // The system clipboard can still return the previous copy just after Ctrl+C.
      const deadline = Date.now() + 3000;
      do {
        const [item] = await clipboard.read();
        const html = item?.types.includes('text/html') ? await (await item.getType('text/html')).text() : '';
        const figure = html.match(new RegExp(`<figure\\b[^>]*\\bdata-image-id="${id}"[^>]*>`))?.[0];
        const source = figure?.match(/\bdata-image-source="([^"]+)"/)?.[1];
        if (source) return source;
        await new Promise((resolve) => setTimeout(resolve, 50));
      } while (Date.now() < deadline);
      return null;
    }, imageId);
    check(sourceId, 'copy selects the current Inline Image and identifies its source');
    url.pathname = `/api/clipboard/worlds/${sourceId}/images/${imageId}`;
    return url.href;
  };
  const createEntry = async (name) => {
    await button('New entry', page.locator('.title-bar')).click();
    const form = dialog('New entry');
    await form.getByLabel('Name', { exact: true }).fill(name);
    await form.getByRole('radio', { name: 'Character', exact: true }).click();
    await button('Create entry', form).click();
    await page.getByRole('heading', { name, exact: true }).last().waitFor();
  };
  const paste = async (sourceUrl) => {
    await page.locator('.entry-editor[contenteditable="true"]').waitFor();
    await prose.focus();
    const saved = page.waitForResponse((response) =>
      response.request().method() === 'PUT' && response.url().endsWith('/text') && response.ok());
    await page.keyboard.press('Control+v');
    await waitImage();
    check((await image().locator('xpath=ancestor::figure').getAttribute('class')).includes('is-small'),
      'pasting keeps the Inline Image size and caption');
    const url = new URL(await image().getAttribute('src'));
    url.search = '';
    check(url.pathname.split('/').pop() !== new URL(sourceUrl).pathname.split('/').pop(),
      'pasting uses a new Image File ID in the target World');
    const hashes = await page.evaluate(async (urls) => Promise.all(urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Reading clipboard fixture: ${response.status}`);
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer()))].join(',');
    })), [sourceUrl, url.href]);
    check(hashes[0] === hashes[1], 'pasting copies the original image bytes');
    await saved;
  };

  const localImage = await copy();
  await switchWorld();
  await button('Open Ashfall Chronicles').click();
  await createEntry('Imported Image');
  await paste(localImage);
  await shot(page, 'm6.6-inline-image-server');

  const serverImage = await copy();
  await switchWorld();
  await openLocal();
  await createEntry('Returned Image');
  await paste(serverImage);
  const returnedImage = await copy();
  await switchWorld();
  const secondCopy = await openSecondCopy();
  check(secondCopy.id === localCopy.id && secondCopy.clipboardSourceId !== localCopy.clipboardSourceId,
    'the two extracted copies share the World ID and have different clipboard sources');
  await createEntry('Image from another local copy');
  await paste(returnedImage);
  await shot(page, 'm6.6-inline-image-local-copy');
}

export async function proposeFamilyRename(page, newName = 'Ilya Corran') {
  await page.locator('.entry-title-button').click();
  const input = page.locator('.entry-title-input');
  await input.fill(newName);
  await input.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Also rename family members?' });
  await dialog.waitFor();
  return dialog;
}

/**
 * Working at the same time (M6.5). Mara works in the app; Tarin Sol is a second program
 * that talks to the server directly.
 */
async function liveScreenshots({ page, app, shot, check, button, dialog, openEntry, worldsDir, server, tarin, worldId, kethraId }) {
  const liveShot = (name) => shot(page, `m6.5-${name}`);
  const tarinClient = randomUUID();
  const asTarin = async (method, path, body) => {
    const response = await fetch(`${server.url}/api/worlds/${worldId}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${tarin.token}`, 'x-builderr-client': tarinClient,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  };
  const editable = () => page.locator('.wb-prose[contenteditable="true"]');
  // At the end of a paragraph without Mentions (a click on one opens its Entry). The Entry ends
  // with images, which typing at its very end would replace.
  const type = async (words) => {
    await editable().locator('p', { hasText: 'trade through Port Vale' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(words);
  };
  const top = () => page.locator('.shell-content').evaluate((element) => { element.scrollTop = 0; });
  const storedTexts = () => {
    const db = new DatabaseSync(join(worldsDir, 'standalone-server', 'worlds', worldId, 'world.sqlite'), { readOnly: true });
    try {
      return [
        ...db.prepare('SELECT doc FROM entry_text WHERE entry_id = ?').all(kethraId),
        ...db.prepare('SELECT doc FROM entry_revision WHERE entry_id = ?').all(kethraId),
      ].map((row) => row.doc).join('\n');
    } finally {
      db.close();
    }
  };

  await openEntry('Ilya Corrin');
  await proposeFamilyRename(page);
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Ilya Corran', exact: true }).waitFor();
  const names = async () => (await asTarin('GET', '/entries')).body.map((e) => e.name);
  check((await names()).filter((name) => name.endsWith(' Corran')).length === 1, 'Enter renames only Ilya');
  await button('Undo').click();
  await page.getByRole('heading', { name: 'Ilya Corrin', exact: true }).waitFor();

  const familyDialog = await proposeFamilyRename(page);
  await familyDialog.getByRole('checkbox', { name: 'Mira Corrin' }).uncheck();
  const kael = (await asTarin('GET', '/entries')).body.find((entry) => entry.name === 'Kael Corrin');
  await asTarin('PUT', `/entries/${kael.id}/lock`);
  await button('Rename selected (4)', familyDialog).click();
  await page.getByText('Not renamed: Kael Corrin (Tarin Sol is editing)', { exact: true }).waitFor();
  const changedNames = await names();
  check(changedNames.includes('Mira Corrin') && changedNames.includes('Kael Corrin') &&
    changedNames.filter((name) => name.endsWith(' Corran')).length === 4, 'only selected, unlocked relatives are renamed');
  await page.locator('.entry-editor [data-placeholder*="Ilya Corran"]').waitFor();
  await shot(page, 'm9.3-family-skipped');
  await shot(page, 'm9.4-family-skipped');
  await button('Undo').click();
  await page.getByRole('heading', { name: 'Ilya Corrin', exact: true }).waitFor();
  await page.locator('.entry-editor [data-placeholder*="Ilya Corrin"]').waitFor();
  check((await names()).filter((name) => name.endsWith(' Corrin')).length === 6, 'one Undo restores every changed name');
  await asTarin('DELETE', `/entries/${kael.id}/lock`);

  await openEntry('Kethra IV');
  await page.locator('.sync-line.is-saved').waitFor();
  await top();
  await liveShot('sync-saved');

  // Tarin starts writing: Mara can read, sees who writes, and may take over.
  check((await asTarin('PUT', `/entries/${kethraId}/lock`)).status === 204, 'Tarin takes the Edit Lock');
  await page.getByText('Tarin Sol is editing this entry').waitFor();
  check(await editable().count() === 0, 'an Entry locked by someone else cannot be edited');
  check(await button('Add relation').isEnabled(), 'Relations stay available while someone else writes');
  await top();
  await liveShot('entry-locked');
  await button('Take over').click();
  await editable().waitFor();
  check(await page.getByText('Tarin Sol is editing this entry').count() === 0, 'Take over ends the notice');

  // Tarin takes the Entry back while Mara is typing: no sentence is lost.
  await type(' The docks are quiet tonight.');
  check((await asTarin('POST', `/entries/${kethraId}/take-over`)).status === 200, 'Tarin takes over');
  await page.getByText('Tarin Sol has taken over').waitFor();
  await top();
  await liveShot('entry-taken-over');
  for (let attempt = 0; attempt < 50 && !storedTexts().includes('The docks are quiet tonight.'); attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  check(storedTexts().includes('The docks are quiet tonight.'), 'the text of the author taken over from is kept');
  check((await asTarin('DELETE', `/entries/${kethraId}/lock`)).status === 204, 'Tarin leaves the Entry');
  await editable().waitFor();

  // Saving…
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/entries/*/text', async (route) => { await held; await route.continue(); }, { times: 1 });
  await type(' Saving now.');
  await page.locator('.sync-line.is-saving').waitFor();
  await top();
  await liveShot('sync-saving');
  release();
  await page.locator('.sync-line.is-saved').waitFor();

  // The connection breaks: Mara keeps typing, everything else waits.
  await page.route('**/live', (route) => route.abort());
  await page.route('**/entries/*/text', (route) => route.fulfill({
    status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 'server_unreachable' } }),
  }), { times: 1 });
  await type(' The path down to the old docks is still lit at night.');
  await page.locator('.sync-line.is-offline').waitFor();
  check(await editable().count() === 1, 'the open text stays editable without a connection');
  check(await button('New entry').isDisabled(), 'New entry waits for the connection');
  await top();
  await liveShot('sync-offline');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  const closing = dialog('Your latest changes are not saved');
  await closing.waitFor();
  await top();
  await liveShot('sync-close');
  await button('Keep open', closing).click();
  await closing.waitFor({ state: 'hidden' });

  // Meanwhile Tarin changes the Entry; Mara's offline text must not overwrite it.
  check((await asTarin('POST', `/entries/${kethraId}/take-over`)).status === 200, 'Tarin takes over while Mara is offline');
  const current = (await asTarin('GET', `/entries/${kethraId}`)).body;
  const changed = { ...current.text, content: [...current.text.content, {
    type: 'paragraph', content: [{ type: 'text', text: 'After dark, cargo crews use the upper road because the old docks are closed.' }],
  }] };
  check((await asTarin('PUT', `/entries/${kethraId}/text`, { text: changed, base: current.updatedAt })).status === 200, 'Tarin saves');
  await asTarin('DELETE', `/entries/${kethraId}/lock`);
  await page.unroute('**/live');
  await page.getByText('Tarin Sol changed this entry while you were offline.').waitFor({ timeout: 20_000 });
  await page.getByText('After dark, cargo crews use the upper road', { exact: false }).waitFor();
  check(storedTexts().includes('still lit at night'), 'the offline text is kept as a Revision');
  await top();
  await liveShot('sync-revision');
  await button('View in Changes', page.locator('.live-notice')).click();
  await page.locator('.revision[aria-current=true] .unapplied').waitFor();
  await page.locator('.comparison .wb-prose').getByText(/still lit at night/).first().waitFor();
  check(true, 'the conflict opens the rescued text in Changes');
  await asTarin('PUT', `/entries/${kethraId}/lock`);
  await page.locator('.comparison button:disabled').waitFor();
  check(await button('Restore').isDisabled(), 'another author’s Edit Lock prevents Restore');
  await asTarin('DELETE', `/entries/${kethraId}/lock`);
  await page.locator('.comparison-heading button:enabled').waitFor();

  // Tarin moves the Entry to the Trash while its Changes are open, and the Trash list answers late.
  await page.locator('.changes').evaluate((node) => { node.dataset.kept = 'yes'; });
  const slowTrash = async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  };
  await page.route('**/trash', slowTrash);
  check((await asTarin('POST', `/entries/${kethraId}/trash`)).status === 200, 'Tarin moves the open Entry to the Trash');
  await page.locator('.comparison button:disabled').waitFor();
  const kept = page.locator('.changes[data-kept=yes] .revision[aria-current=true] .unapplied');
  check(await kept.count() === 1, 'Changes stays open on the chosen Revision while the Entry goes to the Trash');
  check((await asTarin('POST', `/entries/${kethraId}/restore`)).status === 200, 'Tarin restores the Entry');
  await page.locator('.comparison-heading button:enabled').waitFor();
  check(await kept.count() === 1, 'and while it comes back');
  await page.unroute('**/trash', slowTrash);

  // Observe the Marker's Change Log before changing the image on the same Map.
  const port = (await asTarin('GET', '/entries')).body.find(entry => entry.name === 'Port Vale');
  const { entryImageId } = (await asTarin('GET', `/entries/${kethraId}`)).body;
  const mapPath = `/maps/${port.id}`;
  const markerPath = mapPath + '/markers';
  await openEntry('Port Vale');
  await button('Map').click();
  await page.locator('.atlas-path h1').getByText('Port Vale').waitFor();
  const sheet = page.locator('.atlas-sheet');
  const mapImage = sheet.locator('> img');
  await mapImage.evaluate(img => img.decode());
  const added = await asTarin('POST', markerPath, { entryId: kael.id, x: .3, y: .4 });
  check(added.status === 201, 'the second author adds a Marker');
  const marker = page.locator('.atlas-marker[aria-label^="Kael Corrin,"]');
  await marker.waitFor();
  await button('Dashboard').click();
  const recent = page.getByRole('region', { name: 'Recently edited', exact: true })
    .getByRole('listitem').filter({ has: button('Port Vale') });
  await recent.getByText(/^Tarin Sol · map ·/).waitFor();
  await shot(page, 'm10.4-recently-edited');
  await button('Atlas').click();
  await marker.waitFor();

  const lockPath = `/entries/${port.id}/lock`;
  check((await asTarin('PUT', lockPath)).status === 204, 'Tarin takes the Edit Lock on Port Vale');
  const originalImage = await mapImage.getAttribute('src');
  const pick = page.waitForEvent('filechooser');
  await button('Map actions').click();
  await page.getByRole('menuitem', { name: 'Replace image' }).click();
  await (await pick).setFiles('docs/abnahme/kethra-iv-survey.webp');
  await page.getByRole('alert').getByText('Someone else is editing this entry right now.', { exact: true }).waitFor();
  check(await mapImage.getAttribute('src') === originalImage, 'the other author’s Edit Lock prevents image replacement');
  await shot(page, 'm10.4-locked');
  const moved = page.waitForResponse(response => response.request().method() === 'PATCH'
    && new URL(response.url()).pathname.endsWith(markerPath + '/' + added.body.id));
  await marker.dragTo(sheet, { targetPosition: { x: 470, y: 250 } });
  const movedResponse = await moved;
  check(movedResponse.ok(), 'Mara can move a Marker while Tarin holds the Edit Lock');
  const { x, y } = await movedResponse.json();
  check(x !== .3 || y !== .4, 'the move under the Edit Lock changes the Marker position');
  check((await asTarin('DELETE', lockPath)).status === 204, 'Tarin releases the Edit Lock on Port Vale');

  check((await asTarin('PUT', `/entries/${port.id}/map`, { imageId: entryImageId })).status === 200,
    'the second author can replace the Map once the Edit Lock is released');
  const replacement = mapImage.and(page.locator(`img[src*="/images/${entryImageId}"]`));
  await replacement.evaluate(img => img.decode());
  await asTarin('DELETE', lockPath);
  const left = await marker.evaluate(node => node.style.left);
  check((await asTarin('PATCH', markerPath + '/' + added.body.id, { x: .6, y: .4 })).status === 200,
    'the second author moves the Marker');
  await page.waitForFunction(left => {
    const current = document.querySelector('.atlas-marker[aria-label^="Kael Corrin,"]');
    return current && current.style.left !== left;
  }, left);
  check((await asTarin('DELETE', markerPath + '/' + added.body.id)).status === 200,
    'the second author removes the Marker');
  await marker.waitFor({ state: 'hidden' });
  check((await asTarin('DELETE', `/entries/${port.id}/map`)).status === 200, 'the second author removes the Map');
  await page.getByRole('heading', { name: 'Add a map of Port Vale', exact: true }).waitFor();
  await page.locator('.atlas-sheet').waitFor({ state: 'hidden' });
  await asTarin('DELETE', lockPath);
  check(true, 'Atlas receives image replacement, marker creation, move, removal and Map removal live');

  await writingOnAfterReconnect({ page, check, openEntry, asTarin, editable });
}

/** Mara has an Entry open without typing. What Tarin changes there must not turn her next words into a rescued Revision. */
async function writingOnAfterReconnect({ page, check, openEntry, asTarin, editable }) {
  const { id } = (await asTarin('GET', '/entries')).body.find((entry) => entry.name === 'Ilya Corrin');
  const entryPath = `/entries/${id}`;
  const stored = async () => (await asTarin('GET', entryPath)).body;
  await openEntry('Ilya Corrin');
  await editable().waitFor();

  const whileOffline = async (change) => {
    await page.route('**/live', (route) => route.abort());
    // Any answer like this ends the live connection. Waiting for the next ping would take half a minute.
    await page.route('**/favorite', (route) => route.fulfill({
      status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 'server_unreachable' } }),
    }), { times: 1 });
    await page.locator('.wb-entry-head-actions [aria-pressed]').click();
    await page.locator('.sync-line.is-offline').waitFor();
    await change();
    await asTarin('DELETE', `${entryPath}/lock`);
    await page.unroute('**/live');
    await page.locator('.sync-line.is-saved').waitFor();
  };
  const write = async (after, words) => {
    await editable().locator('p', { hasText: after }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(words);
    for (let attempt = 0; attempt < 50 && !JSON.stringify((await stored()).text).includes(words); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return JSON.stringify((await stored()).text).includes(words) && await page.locator('.live-notice').count() === 0;
  };

  await whileOffline(async () => {
    const { text, updatedAt } = await stored();
    const added = { type: 'paragraph', content: [{ type: 'text', text: 'Tarin wrote this meanwhile.' }] };
    const saved = await asTarin('PUT', `${entryPath}/text`, { text: { type: 'doc', content: [...(text?.content ?? []), added] }, base: updatedAt });
    check(saved.status === 200, 'Tarin changes the text while Mara is offline without typing');
  });
  await editable().getByText('Tarin wrote this meanwhile.').waitFor();
  check(await write('Tarin wrote this meanwhile.', ' Mara goes on.'), 'after the reconnect Mara writes on in the newer text');

  await page.evaluate(() => document.activeElement?.blur());
  await page.locator('.sync-line.is-saved').waitFor();
  await asTarin('POST', `${entryPath}/take-over`);
  await asTarin('DELETE', `${entryPath}/lock`);
  await editable().waitFor();
  await whileOffline(async () => {
    check((await asTarin('PATCH', entryPath, { aliases: ['The Quartermaster'] })).status === 200, 'Tarin only adds an Alias while Mara is offline');
  });
  await page.getByText('The Quartermaster').first().waitFor();
  check(await write('Tarin wrote this meanwhile.', ' And on.'), 'a change next to the text does not refuse it either');
  await page.evaluate(() => document.activeElement?.blur());
  await page.locator('.sync-line.is-saved').waitFor();

  // Deleting an option in the settings names no Entry: the open page still has to drop it.
  const { fields, lists } = (await asTarin('GET', '/types')).body;
  const port = (await asTarin('GET', '/entries')).body.find((entry) => entry.name === 'Port Vale');
  const portPath = `/entries/${port.id}`;
  await openEntry('Port Vale');
  const field = fields.find((candidate) => candidate.typeId === port.typeId && candidate.kind === 'choice');
  const known = new Set(lists.find((list) => list.id === field.listId).options.map((option) => option.id));
  const after = (await asTarin('POST', `/lists/${field.listId}/options`, { name: 'Short-lived' })).body;
  const option = after.lists.find((list) => list.id === field.listId).options.find((candidate) => !known.has(candidate.id));
    const chosen = await asTarin('PUT', `${portPath}/fields/${field.id}`, { value: [option.id] });
  check(chosen.status === 200, 'Tarin chooses an option for the open Entry');
  await asTarin('DELETE', `${portPath}/lock`);
  await page.getByText('Short-lived').first().waitFor();
  const reloaded = page.waitForResponse(async (response) => response.request().method() === 'GET'
    && new URL(response.url()).pathname.endsWith(portPath) && !(field.id in (await response.json()).values));
  check((await asTarin('DELETE', `/lists/${field.listId}/options/${option.id}`)).status === 200, 'and deletes it in the settings');
  await reloaded;
  check(true, 'the open page loads the Entry without the deleted option');
}
