import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function canonStatusScreenshots({ launch, quit, shot, check, openSettings, worldsDir }) {
  const dir = join(worldsDir, 'canon-status');
  execFileSync('unzip', ['-q', 'docs/abnahme/kethra-reach.zip', '-d', dir]);
  const world = { name: 'Kethra Reach', path: join(dir, 'Kethra Reach') };
  const profile = join(dir, 'profile');
  mkdirSync(profile);
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({
    authorName: 'Mara', recentWorlds: [world], lastWorldPath: world.path,
  }));
  const directory = process.env.WB_M12_ACCEPTANCE_SHOTS === '1' ? 'docs/screenshots/m12.2' : undefined;
  if (directory) mkdirSync(directory, { recursive: true });

  const start = () => launch({ userDataOverride: profile, testUpdates: true });
  let { app, page } = await start();
  const button = (name, state) => page.getByRole('button', { name, exact: true, ...state });
  const switcher = () => page.locator('.switcher');
  const sidebar = () => page.locator('.wb-sidebar');
  const status = (name) => button(`Canon Status: ${name}`);
  const filter = () => button('Filter by Canon Status');
  const filterOptions = () => sidebar().getByRole('group', { name: 'Canon Status' });
  const setting = () => page.getByRole('switch', { name: 'Use Canon Status' });
  const startValue = () => page.getByLabel('New entries start as');
  const badges = () => page.getByRole('checkbox', { name: 'Show Canon Status in lists' });
  const pending = () => page.getByRole('region', { name: 'Not canon yet' });
  const relations = () => page.locator('.connection-sections');
  const recent = () => page.getByRole('region', { name: 'Recently edited' });
  const closeSettings = () => button('Close settings').click();
  const worldSettings = () => page.getByRole('group', { name: 'World', exact: true }).getByRole('tab', { name: 'General' }).click();
  const find = async (name) => {
    await page.locator('.title-search').click();
    await switcher().locator('input').fill(name);
  };
  const openEntry = async (name) => {
    await find(name);
    await switcher().getByRole('option', { name: new RegExp(name) }).first().click();
    await page.locator('.entry-title-button', { hasText: name }).waitFor();
  };
  const capture = async (theme, name) => {
    await page.mouse.move(0, 0);
    await shot(page, `m12-${theme}-${name}`, { directory });
  };
  const checkDiscardedViews = async (worldId, enabled) => {
    await openEntry('Harlan Corrin');
    await button('Family tree').click();
    const cards = page.locator('.family-card');
    const harlan = cards.filter({ hasText: 'Harlan Corrin' });
    const mira = cards.filter({ hasText: 'Mira Corrin' });
    await harlan.waitFor();
    await mira.waitFor({ state: enabled ? 'hidden' : 'visible' });
    const familyTop = await cards.evaluateAll((nodes) => {
      const bounds = nodes.map((node) => node.getBoundingClientRect());
      const top = Math.min(...bounds.map((rect) => rect.top));
      const row = bounds.filter((rect) => rect.top === top);
      const x = Math.min(...row.map((rect) => rect.left));
      const right = Math.max(...row.map((rect) => rect.right));
      return { x: x - 12, y: top - 8, width: right - x + 24, height: row[0].height + 16 };
    });
    await shot(page, enabled ? 'm12-family-on-detail' : 'm12-family-off-detail', { clip: familyTop });

    await openEntry('Kethra IV');
    const atlasTree = await page.evaluate(async (id) => {
      const response = await fetch(`${window.wb.serverUrl}/api/worlds/${id}/place-tree`);
      if (!response.ok) throw new Error(`Read Place Tree: ${response.status}`);
      return response.json();
    }, worldId);
    check(atlasTree.some((place) => place.name === 'Halcyon Gate') === !enabled,
      'the Place Tree follows the world switch independently of Appearance');
    await button('Map').click();
    await page.getByRole('button', { name: /^Port Vale,/ }).waitFor();
    const gate = page.getByRole('button', { name: /^Halcyon Gate,/ });
    await gate.waitFor({ state: enabled ? 'hidden' : 'visible' });
    if (!enabled) {
      await gate.click();
      const preview = page.locator('.atlas-page .structure-panel');
      const title = preview.getByRole('heading', { name: 'Halcyon Gate' });
      await title.waitFor();
      const { x, y, width } = await preview.boundingBox();
      const { y: titleY, height } = await title.boundingBox();
      await shot(page, 'm12-atlas-marker-detail', { clip: { x, y, width, height: titleY + height - y + 12 } });
    }
    check(true, `the M12 acceptance World ${enabled ? 'hides' : 'shows'} Mira in Family Tree and Halcyon Gate in Atlas`);
  };

  /** Findings of the closing review: pickers, stored Networks and Maps with Discarded Entries (Appearance: Dimmed). */
  const checkDiscardedLeftovers = async (worldId) => {
    // Harlan's Network was left with Mira unfolded before she became Discarded.
    await page.evaluate(async (id) => {
      const base = `${window.wb.serverUrl}/api/worlds/${id}`;
      const entries = await (await fetch(`${base}/entries`)).json();
      const [harlan, mira] = ['Harlan Corrin', 'Mira Corrin'].map((name) => entries.find((entry) => entry.name === name).id);
      const response = await fetch(`${base}/entries/${harlan}/network-view`, {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ unfolded: [harlan, mira], filter: { hideUncertain: false, groupIds: null, mentions: false }, positions: {} }),
      });
      if (!response.ok) throw new Error(`Save Network: ${response.status}`);
    }, worldId);
    await openEntry('Harlan Corrin');
    await button('Network').click();
    const nodes = page.locator('.network-entry-name');
    await nodes.getByText('Harlan Corrin', { exact: true }).waitFor();
    await nodes.nth(1).waitFor();
    check(await nodes.getByText('Mira Corrin', { exact: true }).count() === 0, 'a Discarded Entry unfolded earlier leaves the Network');

    await openEntry('Harlan Corrin');
    await button('Add relation').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'parent of', exact: true }).click();
    await dialog.getByLabel('Find an entry').fill('Mira Corrin');
    const option = dialog.getByRole('option', { name: /Mira Corrin/ }).first();
    await option.and(page.locator('[data-discarded]')).locator('.canon-badge').waitFor();
    await shot(page, 'm12-relation-picker');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    check(true, 'the relation picker dims Discarded Entries and shows their badge');

    await openEntry('Port Vale');
    await status('Canon').click();
    await page.getByRole('menuitemradio', { name: 'Discarded', exact: true }).click();
    await status('Discarded').waitFor();
    await button('Map').click();
    await page.getByRole('heading', { name: 'Port Vale', exact: true }).waitFor();
    await button('Map actions').waitFor();
    check(await page.getByRole('heading', { name: 'Add a map of Port Vale' }).count() === 0, 'a Discarded Place keeps its own Map');
    await shot(page, 'm12-discarded-place-map');
    await openEntry('Port Vale');
    await status('Discarded').click();
    await page.getByRole('menuitemradio', { name: 'Canon', exact: true }).click();
    await status('Canon').waitFor();
    // Later checks wait for the Undo of their own change, not for this one.
    await page.locator('.undo-toast').getByRole('button', { name: 'Dismiss', exact: true }).click();

    await openEntry('Kethra IV');
    await button('Map').click();
    await page.getByRole('button', { name: /^Port Vale,/ }).waitFor();
    await button('Add marker…').first().click();
    await switcher().locator('input').fill('Halcyon Gate');
    await switcher().getByText('No entry has this name or alias').waitFor();
    await page.keyboard.press('Escape');
    await switcher().waitFor({ state: 'hidden' });
    await button('Map actions').click();
    await page.getByRole('menuitem', { name: 'Remove map' }).click();
    await page.getByRole('dialog').getByText('This also removes 1 hidden marker of a discarded or trashed entry.').waitFor();
    await shot(page, 'm12-remove-map-hidden');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    check(true, 'the Atlas offers no Discarded Entries and names hidden Markers before it removes a Map');
  };

  try {
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    const worldId = await seedCanonStatus(page, world.path);
    await quit(app);
    ({ app, page } = await start());
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openEntry('Ilya Corrin');
    await status('Draft').click();
    await status('Draft').press('Escape');
    check(await status('Draft').evaluate((node) => node === document.activeElement), 'Escape closes the status menu and returns focus');
    await status('Draft').click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await status('Canon').waitFor();
    await button('Undo').click();
    await status('Draft').waitFor();
    check(true, 'the keyboard changes Draft to Canon and Undo restores Draft');

    for (const [theme, id] of [['Graphite', 'graphite'], ['Paper', 'paper']]) {
      await openSettings(page);
      await button(theme).click();
      await button(theme, { pressed: true }).waitFor();
      await capture(id, 'appearance');
      await worldSettings();
      await startValue().waitFor();
      check(await startValue().inputValue() === 'draft', 'Draft is the default for new entries');
      await capture(id, 'world');
      await closeSettings();

      await status('Draft').waitFor();
      await relations().locator('[data-discarded] .canon-badge', { hasText: 'Discarded' }).first().waitFor();
      const mentions = page.locator('.mention-group');
      await mentions.locator('summary').click();
      await mentions.locator('[data-discarded] .canon-badge', { hasText: 'Discarded' }).waitFor();
      await mentions.locator('summary').click();
      await page.locator('.shell-content').evaluate((element) => { element.scrollTop = 0; });
      await sidebar().locator('[data-discarded]', { hasText: 'Mira Corrin' }).waitFor();
      await page.locator('.entry-body img').evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
      await capture(id, 'entry');
      await relations().locator('[data-discarded]').first().scrollIntoViewIfNeeded();
      await capture(id, 'relations');
      await page.locator('.shell-content').evaluate((element) => { element.scrollTop = 0; });
      await status('Draft').click();
      const menu = page.getByRole('menu', { name: 'Canon Status', exact: true });
      const active = page.getByRole('menuitemradio', { name: 'Draft', checked: true });
      await active.waitFor();
      check(await menu.getByRole('menuitemradio').count() === 4, 'the status menu shows all four choices');
      const [menuBox, triggerBox] = await Promise.all([menu.boundingBox(), status('Draft').boundingBox()]);
      check(Math.abs(menuBox.x - triggerBox.x) < 1 && menuBox.y > triggerBox.y, 'the menu aligns below the status button');
      await capture(id, 'menu');
      await page.keyboard.press('Escape');

      await filter().click();
      await filterOptions().getByRole('checkbox', { name: 'Canon', exact: true }).uncheck();
      await filterOptions().getByRole('checkbox', { name: 'Discarded', exact: true }).uncheck();
      check(await sidebar().getByText('Mira Corrin', { exact: true }).count() === 0, 'the sidebar filter excludes unselected statuses');
      await capture(id, 'filter');
      if (id === 'graphite') {
        await shot(page, 'm12-filter-detail', { clip: { x: 0, y: 48, width: 440, height: 350 } });
      }
      if (id === 'paper') {
        await quit(app);
        ({ app, page } = await start());
        await page.setViewportSize({ width: 1440, height: 1000 });
        await openEntry('Ilya Corrin');
        await filter().click();
        check(!(await filterOptions().getByRole('checkbox', { name: 'Canon', exact: true }).isChecked()), 'the sidebar filter survives restart');
      }
      await button('Reset filter').click();

      await openSettings(page);
      await badges().click();
      await badges().and(page.getByRole('checkbox', { checked: false })).waitFor();
      await closeSettings();
      await status('Draft').waitFor();
      // The page is new after the settings: its connections arrive a moment later.
      await relations().locator('[data-discarded] .canon-badge').first().waitFor();
      check(await sidebar().locator('.canon-badge').count() === 0,
      'Appearance hides list badges and leaves the entry status and Discarded connections visible');
      await capture(id, 'plain');
      await openSettings(page);
      await badges().click();
      await badges().and(page.getByRole('checkbox', { checked: true })).waitFor();
      await closeSettings();

      await find('Corrin');
      await switcher().locator('[data-discarded]', { hasText: 'Mira Corrin' }).waitFor();
      await capture(id, 'switcher');
      await switcher().getByRole('option', { name: 'Search all texts for “Corrin”' }).click();
      await page.locator('.search-hit[data-discarded]', { hasText: 'Mira Corrin' }).waitFor();
      await capture(id, 'search');

      await button('Dashboard').click();
      await pending().getByText('Ilya Corrin').waitFor();
      await pending().getByText('Harlan Corrin').waitFor();
      check((await pending().locator('.wb-entry-link-name').allTextContents()).slice(0, 2).join() === 'Ilya Corrin,Harlan Corrin',
        'Not canon yet lists Idea and Draft in descending edit order');
      await recent().getByText(/Canon Status/).first().waitFor();
      if (id === 'graphite') {
        await page.setViewportSize({ width: 760, height: 1000 });
        const statusRow = recent().getByRole('listitem').filter({ hasText: /Ilya Corrin.*Canon Status/ }).first();
        await statusRow.scrollIntoViewIfNeeded();
        const { x, width } = await recent().boundingBox();
        const { y, height } = await statusRow.boundingBox();
        await shot(page, 'm12-recent-status-detail', { clip: { x, y, width, height } });
        const pendingPanel = pending();
        await pendingPanel.scrollIntoViewIfNeeded();
        const clip = await pendingPanel.boundingBox();
        await shot(page, 'm12-not-canon-yet-detail', { clip });
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
      await pending().scrollIntoViewIfNeeded();
      await capture(id, 'dashboard');
      await page.locator('.shell-content').evaluate((element) => { element.scrollTop = 0; });
      await button('Customize').click();
      const showPending = page.getByRole('checkbox', { name: 'Not canon yet' });
      await showPending.uncheck();
      await pending().waitFor({ state: 'hidden' });
      await showPending.check();
      await pending().waitFor();
      await capture(id, 'customize');
      await page.keyboard.press('Escape');
      if (id === 'graphite') await openEntry('Ilya Corrin');
    }

    await openEntry('Ilya Corrin');
    const editor = page.locator('.entry-editor');
    await editor.press('Control+Home');
    await page.keyboard.type('@Mira');
    const suggestions = page.locator('.wb-suggest-items .wb-suggest-item');
    await suggestions.filter({ hasText: 'Mira Corrin' }).waitFor();
    check((await suggestions.last().textContent()).includes('Mira Corrin'), 'Discarded entries come last among mention matches');
    await capture('paper', 'mentions');
    await page.keyboard.press('Escape');
    for (const _ of '@Mira') await page.keyboard.press('Backspace');

    await page.keyboard.type('[[Mira]]');
    const mira = editor.locator('.mention').first();
    await mira.getByText('Mira', { exact: true }).waitFor();
    check(await mira.getAttribute('title') === 'Open Mira Corrin', 'closing brackets keep the exact Discarded alias and link to its Entry');

    const openTrash = async () => {
      await page.locator('.wb-world').click();
      await page.getByRole('menuitem', { name: /^Trash/ }).click();
    };
    await openTrash();
    const discardedTrash = () => page.locator('.trash-items [data-discarded]', { hasText: 'Discarded memo' });
    await discardedTrash().locator('.canon-badge').waitFor();
    await page.locator('.trash-items').getByText('Idea memo', { exact: true }).waitFor();
    await capture('paper', 'trash');

    await checkDiscardedLeftovers(worldId);
    await filter().click();
    const idea = filterOptions().getByRole('checkbox', { name: 'Idea', exact: true });
    await idea.uncheck();
    await button('Reset filter').waitFor();
    await idea.check();
    check(await button('Reset filter').count() === 0, 'a selection back at the default follows Appearance again');
    await idea.uncheck();
    await page.keyboard.press('Escape');
    await openSettings(page);
    await button('Hidden').click();
    await button('Hidden', { pressed: true }).waitFor();
    await closeSettings();
    await sidebar().getByText('Mira Corrin', { exact: true }).waitFor({ state: 'hidden' });
    check(await filter().getAttribute('aria-description') === 'Draft, Canon', 'Hidden takes Discarded out of a sidebar selection and keeps the rest');
    await openTrash();
    await page.locator('.trash-items').getByText('Idea memo', { exact: true }).waitFor();
    await discardedTrash().waitFor({ state: 'hidden' });
    await find('Mira Corrin');
    await switcher().getByText('No entry has this name or alias').waitFor();
    const search = page.waitForResponse((response) => response.ok() && response.url().includes('hideDiscarded=1'));
    await switcher().getByRole('option', { name: 'Search all texts for “Mira Corrin”' }).click();
    const { hits } = await (await search).json();
    check(hits.every((hit) => hit.entry.canonStatus !== 'discarded'), 'search omits Discarded results in Hidden mode');
    await filter().click();
    await filterOptions().getByRole('checkbox', { name: 'Discarded', exact: true }).check();
    await sidebar().getByText('Mira Corrin', { exact: true }).waitFor();
    await button('Reset filter').click();
    await sidebar().getByText('Mira Corrin', { exact: true }).waitFor({ state: 'hidden' });
    check(await filter().getByText('3 of 4').isVisible() && await filter().getAttribute('aria-description') === 'Idea, Draft, Canon',
      'reset shows the active statuses when Appearance hides Discarded');
    await capture('paper', 'hidden');
    check(true, 'Hidden removes Discarded entries from search and lists, with an explicit sidebar override');

    await openSettings(page);
    await button('Graphite').click();
    await button('Graphite', { pressed: true }).waitFor();
    await closeSettings();
    await checkDiscardedViews(worldId, true);
    await openSettings(page);
    await worldSettings();
    await startValue().selectOption('idea');
    await setting().click();
    await button('Save changes').click();
    await filter().waitFor({ state: 'hidden' });
    check(await startValue().count() === 0, 'the world switch also hides the start value');
    await closeSettings();
    await checkDiscardedViews(worldId, false);
    await openEntry('Mira Corrin');
    check(await page.locator('.canon-picker, .canon-badge, [data-discarded]').count() === 0, 'a disabled world shows neither badges nor dimming');
    await button('Dashboard').click();
    check(await pending().count() === 0, 'a disabled world hides Not canon yet');
    await button('Customize').click();
    check(await page.getByRole('checkbox', { name: 'Not canon yet' }).count() === 0, 'Customize also hides Not canon yet');
    await shot(page, 'm12-saved-off');
    await page.keyboard.press('Escape');
    await openSettings(page);
    check(await badges().count() === 0, 'a disabled world hides Canon Status appearance controls');
    await worldSettings();
    await setting().click();
    await button('Save changes').click();
    await filter().waitFor();
    check(await startValue().inputValue() === 'idea', 'the saved start value returns when the system is switched on');
    await closeSettings();
    await openEntry('Ilya Corrin');
    await status('Draft').waitFor();
    await editor.press('Control+Home');
    await page.keyboard.type('[[Mira]]');
    await page.locator('.wb-suggest .menu-note').waitFor();
    check((await editor.innerText()).startsWith('[[Mira]]'), 'a hidden exact alias never links to another entry');
    await page.keyboard.press('Escape');

    const held = Promise.withResolvers();
    await page.route('**/entries/*/canon-status', async (route) => {
      await held.promise;
      await route.continue();
    }, { times: 1 });
    try {
      await status('Draft').click();
      await page.getByRole('menuitemradio', { name: 'Canon', exact: true }).click();
      await openEntry('Harlan Corrin');
      await status('Idea').waitFor();
      check(await status('Idea').isDisabled(), 'a pending status save blocks a second change across entries');
    } finally {
      held.resolve();
    }
    await button('Undo').waitFor();
    check(await status('Idea').isEnabled(), 'the next entry can change status once the save finishes');
  } finally {
    if (app.process().exitCode === null) await quit(app);
  }
}

async function seedCanonStatus(page, path) {
  const image = (name) => [...readFileSync(`docs/entwuerfe/m5-bilder/${name}.webp`)];
  return page.evaluate(async ({ path, portrait, quay }) => {
    const call = async (method, route, body) => {
      const binary = body instanceof Uint8Array;
      const response = await fetch(window.wb.serverUrl + route, {
        method, headers: { 'content-type': binary ? 'application/octet-stream' : 'application/json' },
        body: binary ? body : JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${await response.text()}`);
      return response.json();
    };
    const { id } = await call('POST', '/api/worlds/open', { path });
    const base = `/api/worlds/${id}`;
    const entries = await call('GET', `${base}/entries`);
    const entry = (name) => entries.find((entry) => entry.name === name);
    const route = (name) => `${base}/entries/${entry(name).id}`;
    for (const [name, canonStatus] of [
      ['Mira Corrin', 'discarded'], ['Harlan Corrin', 'idea'], ['Ilya Corrin', 'draft'],
      ['Halcyon Gate', 'discarded'], ['Kethra IV', 'canon'],
    ]) {
      if (entry(name)?.canonStatus !== canonStatus) throw new Error(`The acceptance ZIP must have ${name} set to ${canonStatus}`);
    }
    for (const [name, canonStatus] of [['Discarded memo', 'discarded'], ['Idea memo', 'idea']]) {
      const memo = await call('POST', `${base}/entries`, { typeId: 'note', name });
      await call('PUT', `${base}/entries/${memo.id}/canon-status`, { canonStatus });
      await call('POST', `${base}/entries/${memo.id}/trash`);
    }
    const addImage = (name, bytes) => call('POST', `${base}/images?name=${name}.webp`, new Uint8Array(bytes));
    const portraitImage = await addImage('ilya-corrin', portrait);
    const quayImage = await addImage('port-vale', quay);
    const ilya = route('Ilya Corrin');
    await call('PUT', `${ilya}/image`, { imageId: portraitImage.id });
    await call('PATCH', route('Mira Corrin'), { aliases: ['Mira'] });
    await call('PATCH', ilya, { aliases: ['The Courier'] });
    await call('PUT', `${ilya}/favorite`, { favorite: true });
    await call('PUT', `${route('Kethra IV')}/favorite`, { favorite: true });
    const connections = await call('GET', `${ilya}/connections`);
    const siblings = connections.groups.flatMap((group) => group.sections.flatMap((section) => section.connections));
    if (!siblings.some((connection) => connection.entry.id === entry('Mira Corrin').id)) {
      await call('POST', `${base}/relations`, { typeId: 'sibling-of', sourceId: entry('Ilya Corrin').id, targetId: entry('Mira Corrin').id });
    }
    const words = (text) => ({ type: 'text', text });
    const mention = (name) => ({ type: 'mention', attrs: { id: entry(name).id } });
    const paragraph = (...content) => ({ type: 'paragraph', content });
    await call('PUT', `${ilya}/text`, { text: { type: 'doc', content: [
      paragraph(words('Ilya Corrin flew the last civilian shuttle out of '), mention('Port Vale'),
        words(' before the blockade. The passenger list gave her a crew of two. Everyone on the docks remembers six.')),
      { type: 'heading', attrs: { level: 2 }, content: [words('The night crossing')] },
      paragraph(words('By the time the harbor lights went out, '), mention('Kael Corrin'),
        words(' had already cleared the lower quay. Ilya waited for the tide to turn, then took the shuttle under the western cranes.')),
      { type: 'inlineImage', attrs: { imageId: quayImage.id, size: 'medium', caption: 'The lower quay at Port Vale' } },
      paragraph(words('At dawn the watch at '), mention('Halcyon Gate'),
        words(' logged a single arrival from Kethra IV. No one signed for the cargo.')),
    ] } });
    await call('PUT', `${route('Mira Corrin')}/text`, {
      text: { type: 'doc', content: [paragraph(mention('Ilya Corrin'), words(' flew the last shuttle.'))] },
    });
    return id;
  }, { path, portrait: image('ilya-corrin'), quay: image('port-vale') });
}
