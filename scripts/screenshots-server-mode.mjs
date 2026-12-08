import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const credentials = { email: 'mara@example.test', password: 'a screenshot fixture' };

async function launchServer(dataDir) {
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
  const archive = fileURLToPath(new URL('../docs/abnahme/kethra-reach.zip', import.meta.url));
  execFileSync('unzip', ['-q', archive, '-d', unpacked]);
  const worldFolder = join(unpacked, 'Kethra Reach');
  const server = await launchServer(join(worldsDir, 'standalone-server'));
  const cleanup = [server];
  let app;
  try {
    const launched = await launch({ userDataOverride: userData });
    app = launched.app;
    const { page } = launched;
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
      const response = page.waitForResponse((response) => response.url().endsWith('/api/worlds/open') && response.ok());
      await button('Open world folder').click();
      return (await response).json();
    };
    const api = (path) => page.evaluate(async (relative) => {
      const response = await fetch(window.wb.serverUrl + relative);
      if (!response.ok) throw new Error(`${relative}: ${response.status} ${await response.text()}`);
      return response.json();
    }, path);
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
    const signIn = async ({ email, password }) => {
      const signin = dialog('Sign in');
      await signin.getByLabel('Email').fill(email);
      await signin.getByLabel('Password').fill(password);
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
    try {
      db.prepare('INSERT INTO author_list VALUES (?, ?), (?, ?)').run('local-tarin', 'Tarin', 'local-sera', 'Sera');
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
    await button('Family tree').click();
    await page.locator('.family-card').first().waitFor();
    const localFamilyLabels = await familyLabels();
    await page.locator('.side-timeline').click();
    await page.locator('.timeline-row').first().waitFor();
    const localTimelineLabels = await timelineLabels();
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
    await page.locator('.shell-world-title', { hasText: 'Ashfall Chronicles' }).waitFor();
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
    await button('Add member', members).click();
    await button('Remove', members).waitFor();
    await button('Close', members).click();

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
    await button('Remove', members).click();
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
    await extra.stop();
    await button('Open Ashfall Chronicles').click();
    await page.locator('.shell-world-title', { hasText: 'Ashfall Chronicles' }).waitFor();
    await switchWorld();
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
    await page.locator('.shell-world-title', { hasText: 'Kethra Reach' }).waitFor();

    const connected = (await api('/api/servers')).find(({ address }) => address === server.url);
    const hosted = connected.worlds.find(({ name }) => name === 'Kethra Reach');
    const remoteBase = `/api/worlds/${connected.id}~${hosted.id}`;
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
    await kethraRows.nth(1).waitFor();
    await shotState('my-worlds-moved');
    const destination = join(worldsDir, 'kethra-download.zip');
    await app.evaluate(({ dialog }, filePath) => {
      const original = dialog.showSaveDialog;
      dialog.showSaveDialog = async () => {
        dialog.showSaveDialog = original;
        return { canceled: false, filePath };
      };
    }, destination);
    await button('Actions for Kethra Reach', kethraRows.nth(1)).click();
    await menuItem('Download as ZIP').click();
    for (let attempt = 0; attempt < 100 && !existsSync(destination); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    check(existsSync(destination), 'Download as ZIP saves a file through the native save dialog');
    execFileSync('unzip', ['-tq', destination]);
    const zipContents = execFileSync('unzip', ['-Z1', destination], { encoding: 'utf8' });
    check(!zipContents.includes('world.sqlite.before-v'), 'the ZIP omits the local SQLite migration backup');
    await button('Open Kethra Reach', kethraRows.first()).click();
    await openEntry('Kethra IV');
    check(await page.locator('.wb-prose[contenteditable="false"]').isVisible(), 'the moved local World has a read-only editor');
    await shotState('entry-moved');
    check(await button('New entry').count() === 0 && await page.locator('.wb-entry-head-actions [aria-pressed]').count() === 0,
      'the moved local World has no new Entry or Favorite action');
    await page.locator('.wb-world').click();
    check(await menuItem('Settings').count() === 0, 'the moved local World does not offer writable World Settings');
    await menuItem('Trash (2)').click();
    await page.getByRole('heading', { name: 'Trash', exact: true }).waitFor();
    check(await button('Restore').count() === 0 && await button('Empty trash').count() === 0,
      'the moved local World shows Trash without write actions');
    await button('Open server world').click();
    await page.locator('.shell-world-title', { hasText: 'Kethra Reach' }).waitFor();
    check(await button('New entry').isVisible(), 'Open server world returns to the editable copy');

    // A move the server never confirmed: the Author can cancel it.
    await switchWorld();
    await button('Create world').click();
    const form = dialog('Create world');
    await form.getByLabel('Name', { exact: true }).fill('Drift Notes');
    await form.getByLabel('Present', { exact: true }).fill('50240');
    await button('Create world', form).click();
    await page.locator('.shell-world-title', { hasText: 'Drift Notes' }).waitFor();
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
    await page.locator('.shell-world-title', { hasText: 'Drift Notes' }).waitFor();
    check(await button('New entry').first().isVisible(), 'a cancelled move leaves the local World editable');
  } finally {
    if (app) await quit(app);
    for (const server of cleanup.reverse()) await server.stop();
  }
}
