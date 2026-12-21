import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function appearanceScreenshots({ launch, quit, shot, check, openSettings, worldsDir }) {
  const extracted = join(worldsDir, 'appearance');
  const archive = fileURLToPath(new URL('../docs/abnahme/kethra-reach-m10.zip', import.meta.url));
  execFileSync('unzip', ['-q', archive, '-d', extracted]);
  const world = { name: 'Kethra Reach', path: join(extracted, 'Kethra Reach') };
  const profile = join(extracted, 'profile');
  const settings = { authorName: 'Mara Vale', recentWorlds: [world], lastWorldPath: world.path };
  mkdirSync(profile);
  writeFileSync(join(profile, 'settings.json'), JSON.stringify(settings));

  const acceptanceDir = process.env.WB_M8_ACCEPTANCE_SHOTS === '1'
    ? fileURLToPath(new URL('../docs/screenshots/m8.4/', import.meta.url))
    : undefined;
  if (acceptanceDir) mkdirSync(acceptanceDir, { recursive: true });
  const acceptanceShot = (page, name, options) => shot(page, name, { ...options, directory: acceptanceDir });

  const start = () => launch({ userDataOverride: profile, testUpdates: true });
  let { app, page } = await start();
  try {
    const activity = () => page.getByRole('region', { name: 'Activity calendar' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await activity().locator('.dashboard-day').first().waitFor();
    await acceptanceShot(page, 'm8-first-world');

    await page.setViewportSize({ width: 1440, height: 820 });
    await openSettings(page);
    const button = (name, pressed) => page.getByRole('button', { name, exact: true, pressed });
    const themeIs = (theme) => page.locator(`html[data-theme="${theme}"] .settings`).waitFor();
    const hex = () => page.getByRole('textbox', { name: 'Hex' });
    const notice = () => page.getByText('The accent color is adjusted where it is used for text to keep it readable');
    const picker = () => page.getByLabel('Choose custom color');
    const openCustomColor = async () => {
      const input = picker();
      // Exercise the app's custom color field without opening a native window.
      await input.evaluate((element) => element.addEventListener('click', (event) => event.preventDefault(), { once: true }));
      await input.click();
    };
    const titleBar = () => page.locator('.title-bar');
    const checkTitleBar = async (label) => {
      await page.waitForFunction(() => {
        const bar = document.querySelector('.title-bar');
        const activeButton = bar?.querySelector('.is-on');
        if (!activeButton) return false;
        const sample = document.createElement('span');
        sample.style.color = 'var(--accent-text)';
        sample.style.backgroundColor = 'var(--surface)';
        document.body.append(sample);
        const style = getComputedStyle(sample);
        const matches = getComputedStyle(bar).backgroundColor === style.backgroundColor &&
          getComputedStyle(activeButton).color === style.color;
        sample.remove();
        return matches;
      });
      check(true, `the Title Bar follows ${label}`);
    };

    await themeIs('graphite');
    await button('Theme default', true).waitFor();
    const autoUpdate = page.getByRole('switch', { name: 'Auto-update' });
    const autoUpdateLabel = page.locator('label.settings-row-label').filter({ hasText: /^Auto-update$/ });
    await autoUpdate.and(page.getByRole('switch', { checked: true })).waitFor();
    await autoUpdateLabel.click();
    await autoUpdate.and(page.getByRole('switch', { checked: false })).waitFor();
    await autoUpdateLabel.click();
    await autoUpdate.and(page.getByRole('switch', { checked: true })).waitFor();

    await openCustomColor();
    await hex().waitFor();
    const swatch = page.locator('.appearance-custom-swatch');
    check(await button('Theme default', true).count() === 1 && await swatch.getAttribute('data-selected') === 'false',
      'opening the picker leaves the applied preset selected');
    await page.keyboard.press('Tab');
    check(await hex().evaluate((input) => input === document.activeElement &&
      getComputedStyle(input.parentElement).outlineStyle === 'solid'), 'the Hex field shows keyboard focus');
    await picker().evaluate((input) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#ff70ba');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--accent') === '#ff70ba');
    await swatch.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished));
    });
    check(await swatch.getAttribute('data-selected') === 'true' &&
      await swatch.locator('svg').count() === 0 &&
      await swatch.evaluate((element) => getComputedStyle(element).backgroundColor) === 'rgb(255, 112, 186)',
    'the Custom swatch shows the chosen color in place of the plus');
    await hex().fill('oops');
    await hex().press('Enter');
    await page.getByText('Enter a # followed by six hex digits').waitFor();
    check(await hex().getAttribute('aria-invalid') === 'true', 'invalid hex is marked in the field');
    check(await page.locator('html').evaluate((root) => root.style.getPropertyValue('--accent')) === '#ff70ba',
      'invalid hex leaves the applied color intact');
    await hex().fill('#3D3D3D');
    await hex().press('Enter');
    await notice().waitFor();
    await page.waitForFunction(() => document.querySelector('.appearance-hex input').value === '#3d3d3d');
    await page.locator('.settings-title').click();
    await shot(page, 'm7.3-appearance-graphite');

    await button('Ink', false).click();
    await themeIs('ink');
    await button('Brass', false).click();
    await button('Brass', true).waitFor();
    await hex().waitFor({ state: 'hidden' });
    await checkTitleBar('Ink with Brass');
    await page.locator('.settings-title').click();
    await shot(page, 'm7.3-appearance-ink');

    for (const [label, id] of [['Lapis', 'lapis'], ['Violet', 'violet'], ['Brass', 'brass']]) {
      await button(label).click();
      await button(label, true).waitFor();
      await page.getByRole('button', { name: 'Close settings' }).click();
      await page.locator('.title-search').click();
      await page.locator('.switcher input').fill('Ilya Corrin');
      await page.keyboard.press('Enter');
      await page.locator('.entry-title-button', { hasText: 'Ilya Corrin' }).waitFor();
      await shot(page, `m7.3-entry-${id}`);
      await page.locator('.entry-editor').press('Control+Home');
      await page.keyboard.type('@keth');
      const match = page.locator('.wb-suggest-item.is-active .wb-suggest-name mark').first();
      await match.waitFor();
      check(await match.evaluate((mark) => {
        const sample = document.createElement('span');
        sample.style.color = 'var(--accent-text-active)';
        mark.append(sample);
        const matching = getComputedStyle(mark).color === getComputedStyle(sample).color;
        sample.remove();
        return matching;
      }), `suggestions use the ${label} accent`);
      await shot(page, `m7.3-suggestions-${id}`);
      for (let index = 0; index < '@keth'.length; index++) await page.keyboard.press('Backspace');
      await page.locator('.wb-suggest').waitFor({ state: 'hidden' });
      await openSettings(page);
    }

    await openCustomColor();
    await hex().fill('#122030');
    await hex().press('Enter');
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--accent') === '#122030');
    const toggles = [
      ['Colored type icons', 'data-muted-type-icons'],
      ['Underline entry names', 'data-hover-entry-underlines'],
      ['Frames around sections', 'data-frameless-dashboard'],
    ];
    for (const [name, attribute] of toggles) {
      const checkbox = page.getByRole('checkbox', { name });
      check(await checkbox.isChecked(), `${name} defaults to on`);
      await checkbox.click();
      await page.locator(`html[${attribute}]`).waitFor();
      check(!(await checkbox.isChecked()), `${name} can be turned off`);
    }
    await quit(app);
    ({ app, page } = await start());
    await openSettings(page);
    await themeIs('ink');
    await button('Ink', true).waitFor();
    await hex().waitFor();
    check(await hex().inputValue() === '#122030', 'theme and custom color survive a real app restart');
    for (const [name] of toggles) {
      check(!(await page.getByRole('checkbox', { name }).isChecked()), `${name} stays off after restart`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await acceptanceShot(page, 'm8-ink-restart');
    await button('Graphite', false).click();
    await themeIs('graphite');
    await button('Theme default', false).click();
    await button('Theme default', true).waitFor();
    await page.locator('.settings-title').click();
    await acceptanceShot(page, 'm8-settings-switches-off');
    await page.getByRole('button', { name: 'Close settings' }).click();
    await page.locator('.title-search').click();
    await page.locator('.switcher input').fill('Kethra IV');
    await page.keyboard.press('Enter');
    await page.locator('.entry-title-button', { hasText: 'Kethra IV' }).waitFor();
    await page.locator('.entry-title-button').hover();
    const overviewDates = page.locator('.place-overview-row .wb-rel-span');
    const relationDates = page.locator('.connection-sections .wb-rel-span');
    await overviewDates.first().waitFor({ state: 'attached' });
    await relationDates.first().waitFor({ state: 'attached' });
    const timeEdges = await overviewDates.or(relationDates)
      .evaluateAll((spans) => spans.map((span) => span.getBoundingClientRect().right));
    check(Math.max(...timeEdges) - Math.min(...timeEdges) < 1,
      'Place overview and Relations align all dates on the same right edge');
    const typeHeader = page.locator('[data-entry-type="character"] .wb-side-head');
    if (await typeHeader.getAttribute('aria-expanded') === 'true') await typeHeader.click();
    await page.locator('.entry-title-button').hover();
    const typeIcon = typeHeader.locator('.wb-type-icon');
    const iconColor = () => typeIcon.evaluate((element) => getComputedStyle(element).color);
    const muted = await iconColor();
    await typeHeader.hover();
    const colored = await iconColor();
    check(colored !== muted, 'hover reveals a muted sidebar type icon’s color');
    await typeHeader.click();
    await page.locator('.entry-title-button').hover();
    check(await iconColor() === colored, 'an expanded type keeps its color');
    await typeHeader.click();
    const emptyHeader = page.locator('.wb-side-head.is-empty[aria-expanded="false"]').first();
    const emptyIcon = emptyHeader.locator('.wb-type-icon');
    await page.locator('.entry-title-button').hover();
    const emptyMuted = await emptyIcon.evaluate((element) => getComputedStyle(element).color);
    await emptyHeader.hover();
    const emptyHover = await emptyIcon.evaluate((element) => getComputedStyle(element).color);
    check(emptyHover !== emptyMuted, 'hover reveals the type color even when the sidebar group is empty');
    await page.locator('.entry-title-button').hover();
    const mention = page.locator('.wb-prose .mention .wb-entry-link-name').first();
    const listLink = page.locator('.place-overview .wb-entry-link').first();
    const decoration = (name) => getComputedStyle(name).textDecorationColor;
    check(await mention.evaluate(decoration) !== 'rgba(0, 0, 0, 0)', 'mentions in prose keep their underline');
    check(await listLink.locator('.wb-entry-link-name').evaluate(decoration) === 'rgba(0, 0, 0, 0)',
      'an entry name in a list has no underline at rest');
    await acceptanceShot(page, 'm8-entry-muted');
    await listLink.hover();
    await page.waitForFunction(() => {
      const name = document.querySelector('.place-overview .wb-entry-link:hover .wb-entry-link-name');
      return name && getComputedStyle(name).textDecorationColor !== 'rgba(0, 0, 0, 0)';
    });
    await page.locator('.wb-sidebar-top button').first().click();
    await activity().locator('.dashboard-day').first().waitFor();
    check(await activity().evaluate((panel) => getComputedStyle(panel).borderTopWidth === '0px'),
      'dashboard sections become frameless');
    await acceptanceShot(page, 'm8-dashboard-frameless');

    // Match the draft's image and certainty examples in the extracted test world.
    const portImage = readFileSync(new URL('../docs/entwuerfe/m5-bilder/port-vale.webp', import.meta.url));
    await page.evaluate(async ({ path, bytes }) => {
      const call = async (method, route, body) => {
        const binary = body instanceof Uint8Array;
        const response = await fetch(window.wb.serverUrl + route, {
          method,
          headers: { 'content-type': binary ? 'application/octet-stream' : 'application/json' },
          body: binary ? body : JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`${method} ${route}: ${response.status} ${await response.text()}`);
        return response.json();
      };
      const { id } = await call('POST', '/api/worlds/open', { path });
      const base = `/api/worlds/${id}`;
      const entries = await call('GET', `${base}/entries`);
      const port = entries.find(({ name }) => name === 'Port Vale');
      const varn = entries.find(({ name }) => name === 'Varn Protectorate');
      const entry = `${base}/entries/${port.id}`;
      const { text } = await call('GET', entry);
      const image = await call('POST', `${base}/images?name=port-vale.webp`, new Uint8Array(bytes));
      text.content.push({
        type: 'inlineImage',
        attrs: { imageId: image.id, size: 'medium', caption: 'Port Vale cargo quays below the cliff road' },
      });
      await call('PUT', `${entry}/text`, { text });
      await call('POST', `${base}/relations`, {
        typeId: 'controls', sourceId: varn.id, targetId: port.id, certainty: 'disputed',
      });
    }, { path: world.path, bytes: [...portImage] });

    await openSettings(page);
    for (const [name, attribute] of toggles) {
      await page.getByRole('checkbox', { name, checked: false }).click();
      await page.locator(`html[${attribute}]`).waitFor({ state: 'detached' });
    }
    await page.setViewportSize({ width: 900, height: 560 });
    const themeGrid = page.locator('.appearance-themes');
    await themeGrid.scrollIntoViewIfNeeded();
    check(await themeGrid.getByRole('button').evaluateAll((buttons) => buttons.length === 6 && buttons.every((button) => {
      const { left, right } = button.getBoundingClientRect();
      const dots = button.querySelector('.appearance-theme-dots').getBoundingClientRect();
      const name = button.querySelector('.appearance-theme-preview > :last-child').getBoundingClientRect();
      return dots.left >= left && dots.right <= right && name.left >= left && name.right <= right
        && Math.abs(dots.left + dots.right - left - right) < 1;
    })), 'theme labels and previews fit inside every button at the minimum window width');
    await acceptanceShot(page, 'm8-appearance-narrow');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('.settings-title').scrollIntoViewIfNeeded();

    const settingsTitle = page.locator('.settings-title');
    const closeSettings = () => page.getByRole('button', { name: 'Close settings' }).click();
    const openEntry = async (name) => {
      await page.locator('.title-search').click();
      await page.locator('.switcher input').fill(name);
      await page.keyboard.press('Enter');
      await page.locator('.entry-title-button', { hasText: name }).waitFor();
    };
    const openSidebarView = (name) => page.locator('.wb-sidebar-top')
      .getByRole('button', { name, exact: true }).click();
    const capture = async (name, ready) => {
      await ready.waitFor();
      // Keep navigation and scroll state comparable between themes. Entry searches
      // expand the matching sidebar group automatically.
      for (const group of await page.locator('.wb-side-head').all()) {
        if (await group.getAttribute('aria-expanded') === 'true') await group.click();
      }
      await page.mouse.move(0, 0);
      await acceptanceShot(page, name);
    };
    for (const theme of ['Graphite', 'Zinc', 'Ink', 'Ember', 'Paper', 'Chalk']) {
      const id = theme.toLowerCase();
      const name = (view) => `m8-${id}-${view}`;
      await button(theme).click();
      await themeIs(id);
      await button(theme, true).waitFor();
      await button('Theme default', true).waitFor();
      const palette = await page.locator('html').evaluate((root) => ({
        accent: root.style.getPropertyValue('--accent'),
        scheme: getComputedStyle(root).colorScheme,
      }));
      check(palette.accent === (theme === 'Ember' ? '#f06f2b' : '#69a1e8'), `${theme} uses its default accent`);
      check(palette.scheme === (theme === 'Paper' || theme === 'Chalk' ? 'light' : 'dark'), `${theme} uses the right color scheme`);
      check(await button(theme).locator('.appearance-theme-dots > span').count() === 2, `${theme} shows two preview dots`);
      await button(theme).hover();
      check(await button(theme).evaluate(async (preview) => {
        const style = getComputedStyle(preview);
        const sample = document.createElement('span');
        sample.style.color = style.getPropertyValue('--preview-hover').trim();
        const hover = sample.style.color;
        sample.style.color = style.getPropertyValue('--accent-text-active').trim();
        const selected = sample.style.color;
        await Promise.all(preview.getAnimations().map((animation) => animation.finished));
        return preview.matches(':hover') && style.backgroundColor === hover && style.borderTopColor === selected;
      }), `${theme} uses its preview hover with the active selection border`);
      check(await button('Theme default').evaluate((swatch) => {
        const icon = swatch.querySelector('svg');
        const sample = document.createElement('span');
        sample.style.color = getComputedStyle(swatch).getPropertyValue('--on-accent').trim();
        return icon && getComputedStyle(icon).stroke === sample.style.color;
      }) && await button('Lapis').locator('svg').count() === 0, `${theme} shows a contrasting link icon only on Theme default`);
      await checkTitleBar(`${theme} with Theme default`);
      await capture(name('appearance'), settingsTitle);

      if (palette.scheme === 'light') {
        await openCustomColor();
        await hex().fill('#ffffff');
        await hex().press('Enter');
        await notice().waitFor();
        await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--accent') === '#ffffff');
        await capture(name('custom-accent'), notice());
        await hex().fill('oops');
        await hex().press('Enter');
        await capture(name('hex-error'), page.getByText('Enter a # followed by six hex digits'));
        check(await hex().getAttribute('aria-invalid') === 'true' &&
          await page.locator('html').evaluate((root) => root.style.getPropertyValue('--accent')) === '#ffffff',
        `${theme} marks invalid hex and keeps the applied color`);
        await button('Theme default', false).click();
        await button('Theme default', true).waitFor();
        await notice().waitFor({ state: 'hidden' });
      }

      await closeSettings();
      await openEntry('Port Vale');
      await page.getByText('disputed', { exact: true }).first().waitFor();
      const image = page.getByRole('img', { name: 'Port Vale cargo quays below the cliff road' });
      await image.evaluate((img) => img.decode());
      await page.evaluate(() => document.activeElement?.blur());
      await capture(name('entry'), image);
      if (theme === 'Paper' || theme === 'Ink') {
        const clip = await titleBar().boundingBox();
        check(clip, `${theme} has a visible Title Bar to capture`);
        await acceptanceShot(page, name('title-bar'), { clip });
      }
      await button('Network').click();
      await capture(name('network'), page.locator('.network-page .network-entry.is-root'));

      await openSidebarView('Timeline');
      await capture(name('timeline'), page.locator('.tl-marks').first());

      await openEntry('Ilya Corrin');
      if (palette.scheme === 'light') {
        await page.locator('.wb-entry-head-actions').getByRole('button', { name: 'Show on timeline' }).click();
        const mark = page.locator('.timeline-row.is-highlighted .tl-marks').first();
        await capture(name('timeline-highlight'), mark);
        check(await mark.evaluate((element) => {
          const style = getComputedStyle(element);
          const accent = style.getPropertyValue('--accent-text-active');
          return style.getPropertyValue('--tl-color') === accent && style.getPropertyValue('--tl-hatch') === accent;
        }), `${theme} uses the contrast-adjusted accent for highlighted time marks`);
        await openEntry('Ilya Corrin');
      }
      await button('Family tree').click();
      await capture(name('family-tree'), page.locator('.family-card').first());

      await openEntry('Kethran Republic');
      await button('Structure').click();
      await capture(name('structure'), page.locator('.structure-card').first());

      await openSidebarView('Dashboard');
      await capture(name('dashboard'), activity().locator('.dashboard-day').first());
      if (theme !== 'Chalk') await openSettings(page);
    }
  } finally {
    if (app.process().exitCode === null) await quit(app);
  }

  const freshProfile = join(extracted, 'first-start');
  ({ app, page } = await launch({ userDataOverride: freshProfile }));
  try {
    await page.getByRole('heading', { name: 'Welcome to Builderr' }).waitFor();
    await acceptanceShot(page, 'm8-first-start');
  } finally {
    await quit(app);
  }

  // Use a separate profile with the appearance settings as stored before M8.
  const legacyProfile = join(extracted, 'before-m8');
  mkdirSync(legacyProfile);
  writeFileSync(join(legacyProfile, 'settings.json'), JSON.stringify({
    ...settings, theme: 'ink', accent: { kind: 'choice', id: 'lapis' },
  }));
  ({ app, page } = await launch({ userDataOverride: legacyProfile }));
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page);
    await page.locator('html[data-theme="zinc"] .settings').waitFor();
    await page.getByRole('button', { name: 'Zinc', exact: true, pressed: true }).waitFor();
    await page.getByRole('button', { name: 'Theme default', exact: true, pressed: true }).waitFor();
    check(true, 'a pre-M8 Ink profile opens in Zinc with Theme default');
    await acceptanceShot(page, 'm8-ink-to-zinc');
  } finally {
    await quit(app);
  }
}
