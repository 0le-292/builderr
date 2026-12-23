import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { launchServer } from './screenshots-server-mode.mjs';

// A separate Server World, so the second Author can really hold and release an Edit Lock.
async function seed(url) {
  const client = randomUUID();
  const request = async (method, path, body, token) => {
    const response = await fetch(url + '/api' + path, {
      method, headers: { 'content-type': 'application/json', 'x-builderr-client': client,
        ...(token && { authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
    return response.status === 204 ? null : response.json();
  };
  const account = (writerName) => ({ writerName, email: randomUUID() + '@example.test', password: randomUUID() });
  const { token } = await request('POST', '/accounts', account('Mara'));
  const { email, password, writerName } = account('Tarin');
  const second = await request('POST', '/accounts', { email, password, writerName });
  const { id } = await request('POST', '/worlds', { name: 'Kethra Reach', present: '50214', eraSuffix: 'GZ' }, token);
  const call = (method, path, body) => request(method, `/worlds/${id}${path}`, body, token);
  await call('PUT', '/members/' + second.account.id);
  const create = async (name, typeId = 'character') => (await call('POST', '/entries', { name, typeId })).id;
  const varos = await create('Kael Varos');
  const corrin = await create('Kael Corrin');
  const ilya = await create('Ilya Corrin');
  const port = await create('Port Vale', 'place');
  const crossing = await create('The night crossing', 'note');
  await create('Halcyon Gate', 'place');
  await create('Kethra IV', 'place');
  await create('Kethran Navy', 'organization');
  await call('PUT', `/entries/${corrin}/canon-status`, { canonStatus: 'canon' });
  await call('PATCH', `/entries/${ilya}`, { aliases: ['The Courier'] });
  const mention = (id, label = null) => ({ type: 'mention', attrs: { id, label } });
  const paragraph = (...parts) => ({ type: 'paragraph', content: parts.map((part) => typeof part === 'string' ? { type: 'text', text: part } : part) });
  const write = async (entry, ...content) => {
    await call('PUT', `/entries/${entry}/text`, { text: { type: 'doc', content } });
    await call('DELETE', `/entries/${entry}/lock`);
  };
  await write(crossing,
    paragraph(mention(ilya, 'The Courier'), ' had the passenger list. At dusk, Kael waited for the last shuttle.'),
    paragraph('Kael watched ', mention(port), ' disappear into the mist. The Courier had promised to wait at Halcyon Gate, but Kael knew the Kethran Navy had closed the route to Kethra IV.'));
  // An Entry ending in a heading can trigger TipTap's automatic trailing paragraph.
  await write(port, paragraph('The watch let Kael Varos through before the gates closed.'),
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Next stop at Halcyon Gate' }] });
  await write(ilya, paragraph('She found Kael’s name on the passenger list twice.'));
  await write(varos, paragraph('The last passenger to leave ', mention(port), ' before the blockade.'));
  await call('PUT', `/entries/${ilya}/lock`);
  return { id, crossing, ilya, port, login: { address: url, email, password }, call };
}

export async function linkSuggestionScreenshots({ launch, quit, shot, check, openSettings, worldsDir }) {
  const dir = join(worldsDir, 'suggestions');
  const profile = join(dir, 'profile');
  mkdirSync(profile, { recursive: true });
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ authorName: 'Tarin' }));
  const server = await launchServer(dir);
  let app;
  try {
    const { id, crossing, ilya, port, login, call } = await seed(server.url);
    const launched = await launch({ userDataOverride: profile, testUpdates: true });
    app = launched.app;
    const { page } = launched;
    await page.setViewportSize({ width: 1440, height: 1140 });
    const button = (name, root = page) => root.getByRole('button', { name, exact: true });
    const item = (name) => page.getByRole('menuitem', { name, exact: true });
    const open = async (name) => {
      await page.locator('.title-search').click();
      await page.locator('.switcher input').fill(name);
      await page.keyboard.press('Enter');
      await page.getByRole('heading', { name, exact: true }).last().waitFor();
    };
    const closeSettings = () => button('Close settings').click();
    const capture = async (theme, name) => {
      await page.mouse.move(0, 0);
      // Frame the part under review, as in the enlarged design excerpts.
      const area = ['off', 'appearance'].includes(name) ? page.locator('.appearance-toggles')
        : ['closed', 'open'].includes(name) ? page.getByRole('region', { name: 'Relations' })
        : editor;
      const { x, y, width, height } = await area.boundingBox();
      const clip = { x: x - 24, y: y - 24, width: width + 48, height: height + 48 };
      if (name === 'menu') clip.height = 430;
      if (name === 'appearance' || name === 'off') {
        clip.y = y - 10;
        clip.height = height + 34;
        clip.x = x - 16;
        clip.width = width + 32;
      }
      await shot(page, `m11-${theme}-${name}`, { clip, caret: 'initial' });
    };
    const history = () => {
      const db = new DatabaseSync(join(dir, 'worlds', id, 'world.sqlite'), { readOnly: true });
      try {
        return JSON.stringify(['entry_text', 'entry_revision', 'change_log'].map((table) =>
          db.prepare(`SELECT * FROM ${table} WHERE entry_id IN (?, ?) ORDER BY rowid`).all(crossing, port)));
      } finally { db.close(); }
    };
    await page.getByRole('heading', { name: 'My worlds', exact: true }).waitFor();
    await page.evaluate(async (login) => {
      const result = await fetch(window.wb.serverUrl + '/api/servers', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(login),
      });
      if (!result.ok) throw new Error('Could not connect to test server');
    }, login);
    await page.reload();
    await button('Open Kethra Reach').click();
    await page.locator('.sync-line.is-saved').waitFor();
    const editor = page.locator('.entry-editor');
    const marks = editor.locator('.link-suggestion');
    const kael = marks.filter({ hasText: /^Kael$/ }).first();
    const courier = editor.locator('.mention', { hasText: 'The Courier' }).first();
    const popup = page.locator('.link-suggestion-popup');
    const toggle = page.getByRole('checkbox', { name: 'Link suggestions' });
    const group = page.locator('.not-linked');
    const row = (name) => group.locator('.not-linked-source', { hasText: name });
    const changeText = async (theme) => {
      await courier.click({ button: 'right' });
      await item('Use entry name').waitFor();
      if (theme) await capture(theme, 'menu');
      await item('Change text…').click();
      const input = page.getByLabel('Text for Ilya Corrin');
      await input.waitFor();
      check(await input.inputValue() === 'The Courier', 'Change text starts with the displayed Alias');
      return input;
    };
    let writes = 0;
    page.on('request', (request) => {
      if (request.method() === 'PUT' && request.url().endsWith('/text')) writes++;
    });
    const before = history();
    await open('The night crossing');
    await kael.waitFor();
    await page.waitForTimeout(1100);
    await open('Port Vale');
    await editor.locator('h2 .link-suggestion').waitFor();
    await page.waitForTimeout(1100);
    check(await editor.locator('h2:last-child').count() === 1, 'marking a final heading adds no trailing paragraph');
    await open('Kael Varos');
    await group.waitFor();
    check(writes === 0 && history() === before, 'opening, decorating and closing creates no save, Revision or Change Log row');

    for (const theme of ['Graphite', 'Paper']) {
      const key = theme.toLowerCase();
      await openSettings(page);
      await button(theme).click();
      await button('Muted dots').click();
      await toggle.click();
      await page.getByRole('button', { name: 'Muted dots', disabled: true }).waitFor();
      await capture(key, 'off');
      await closeSettings();
      await page.locator('.mention-group').waitFor();
      check(!await group.count(), 'switch hides Not linked');
      await open('The night crossing');
      await courier.waitFor();
      check(!await marks.count(), 'switch hides marks');
      await changeText();
      await page.keyboard.press('Escape');
      for (const style of ['Muted', 'Accent', 'Shaded']) {
        await openSettings(page);
        if (!await toggle.isChecked()) await toggle.click();
        await page.getByRole('checkbox', { name: 'Link suggestions', checked: true }).waitFor();
        await button(style + ' dots').click();
        await page.getByRole('button', { name: style + ' dots', pressed: true }).waitFor();
        if (style === 'Muted') await capture(key, 'appearance');
        await closeSettings();
        await editor.locator('.link-suggestion.' + style.toLowerCase()).first().waitFor();
        await capture(key, style.toLowerCase());
        if (style !== 'Muted') continue;
        await kael.click();
        await popup.waitFor();
        check(await popup.getByRole('menuitem').count() === 3 && !await popup.locator('.is-active').count(), 'two targets and Ignore, no preselection');
        check(await page.evaluate(() => getSelection().anchorNode.textContent === 'Kael' && getSelection().anchorOffset > 0), 'the caret is inside the word');
        await capture(key, 'popup');
        await page.keyboard.press('Escape');
        await popup.waitFor({ state: 'hidden' });
        await changeText(key);
        await capture(key, 'mention');
        await button('Cancel', page.locator('.word-card')).click();
      }
      await open('Kael Varos');
      await group.getByText('Not linked (3)').waitFor();
      check(!await group.evaluate((node) => node.open), 'Not linked starts closed');
      await capture(key, 'closed');
      await group.locator('summary').click();
      await group.getByText('Mara is editing').waitFor();
      check(await button('Link', row('Ilya Corrin')).isDisabled() && await button("Don't suggest", row('Ilya Corrin')).isEnabled(),
        'an Edit Lock disables only Link and names its holder');
      await group.evaluate((node) => node.scrollIntoView({ block: 'nearest' }));
      await capture(key, 'open');
    }

    await button('Link', row('Port Vale')).click();
    await group.getByText('Not linked (2)').waitFor();
    await page.getByText('Mentioned in (1)').waitFor();
    await button('Undo').click();
    await group.getByText('Not linked (3)').waitFor();
    await page.getByText('Mentioned in (0)').waitFor();
    await button("Don't suggest", row('Ilya Corrin')).click();
    await group.getByText('Not linked (2)').waitFor();
    await button('Undo').click();
    await group.getByText('Not linked (3)').waitFor();
    check(true, 'Link and Ignore each support Undo in the other text');

    await button('Ilya Corrin', group).click();
    await page.locator('.wb-prose[contenteditable="false"]').waitFor();
    check(!await page.locator('.wb-prose .link-suggestion').count(), 'read-only text has no marks');
    await call('DELETE', `/entries/${ilya}/lock`);
    await editor.locator('.link-suggestion', { hasText: 'Kael’s' }).waitFor();
    await open('The night crossing');
    await button('Writing mode').click();
    await button('Exit writing mode').waitFor();
    check(!await marks.count(), 'Writing Mode has no marks');
    await button('Exit writing mode').click();
    await kael.click();
    await page.keyboard.press('Enter');
    await popup.waitFor({ state: 'hidden' });
    check(await editor.locator('p').count() === 3, 'Enter without arrow selection inserts a paragraph');
    await page.keyboard.press('Control+z');
    await kael.click();
    await popup.waitFor();
    await page.keyboard.press('ArrowDown');
    await popup.locator('.is-active', { hasText: 'Kael Corrin' }).waitFor();
    await page.keyboard.press('Enter');
    const linked = editor.locator('.mention', { hasText: /Kael/ });
    await linked.waitFor();
    check((await linked.getAttribute('title')).includes('Kael Corrin') && await linked.evaluate((node) =>
      node.querySelector('.wb-entry-link-name').textContent === 'Kael' &&
      node.closest('.node-mention').nextSibling.textContent.startsWith(' waited')), 'linking keeps the word and spacing');
    await page.keyboard.type(' smiled');
    await page.keyboard.press('Control+z');
    await editor.getByText('smiled').waitFor({ state: 'hidden' });
    check(await linked.count() === 1, 'undo of the words typed next keeps the link');
    await page.keyboard.press('Control+z');
    await linked.waitFor({ state: 'hidden' });
    // The other Author saves another Entry: a popup and a menu that are open stay, and still link.
    const otherAuthorSaves = async (name) => {
      await call('PATCH', `/entries/${port}`, { aliases: [name] });
      await page.waitForTimeout(2500);
    };
    await kael.click();
    await popup.waitFor();
    await otherAuthorSaves('Old Harbor');
    check(await popup.isVisible(), 'a save of the other Author does not close the popup');
    await popup.getByRole('menuitem', { name: 'Link to Kael Corrin' }).click();
    await linked.waitFor();
    await page.keyboard.press('Control+z');
    await linked.waitFor({ state: 'hidden' });
    await kael.click({ button: 'right' });
    await item('Link to Kael Corrin').waitFor();
    await otherAuthorSaves('Harbor Nine');
    await item('Link to Kael Corrin').click();
    await linked.waitFor();
    check(true, 'the right-click menu still links after a save of the other Author');
    await page.keyboard.press('Control+z');
    await linked.waitFor({ state: 'hidden' });
    await kael.click();
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const word = getSelection().anchorNode;
      getSelection().collapse(word, word.textContent.length);
    });
    await page.keyboard.press('Shift+F10');
    await item('Link to Kael Corrin').waitFor();
    check(true, 'the keyboard menu links with the caret right after the word');
    await page.keyboard.press('Escape');
    await kael.click({ button: 'right' });
    await item('Link to Kael Corrin').waitFor();
    await item("Don't suggest in this entry").click();
    await kael.waitFor({ state: 'hidden' });
    check(await marks.count() > 0, 'ignoring removes all occurrences of just this name');
    await button('Undo').click();
    await kael.waitFor();
    await kael.click();
    await item("Don't suggest in this entry").click();
    await kael.waitFor({ state: 'hidden' });
    await button('More actions').click();
    await item('Reset ignored suggestions').click();
    await kael.waitFor();
    await button('More actions').click();
    check(!await item('Reset ignored suggestions').count(), 'no reset without ignored suggestions');
    await page.keyboard.press('Escape');
    const input = await changeText();
    await input.fill('Courier');
    await input.press('Enter');
    const courierText = editor.locator('.mention', { hasText: /Courier/ });
    await courierText.click({ button: 'right' });
    await item('Use entry name').click();
    await editor.locator('.mention', { hasText: 'Ilya Corrin' }).waitFor();
    await editor.press('Control+End');
    for (const trigger of ['@', '[[']) {
      await page.keyboard.type(' ' + trigger + 'the cour', { delay: 15 });
      await page.locator('.wb-suggest-alias').first().waitFor();
      await page.keyboard.press('Enter');
      await courier.waitFor();
    }
    check(await editor.locator('.mention', { hasText: 'The Courier' }).count() === 2, 'both triggers keep the Alias');
  } finally {
    if (app) await quit(app);
    await server.stop();
  }
}
