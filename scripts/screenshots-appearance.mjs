import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function appearanceScreenshots({ launch, quit, shot, check, openSettings, worldsDir }) {
  const extracted = join(worldsDir, 'appearance');
  const archive = fileURLToPath(new URL('../docs/abnahme/kethra-reach.zip', import.meta.url));
  execFileSync('unzip', ['-q', archive, '-d', extracted]);
  const world = { name: 'Kethra Reach', path: join(extracted, 'Kethra Reach') };
  const profile = join(extracted, 'profile');
  mkdirSync(profile);
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({
    authorName: 'Mara Vale', recentWorlds: [world], lastWorldPath: world.path,
  }));

  const start = () => launch({ userDataOverride: profile, testUpdates: true });
  let { app, page } = await start();
  try {
    await page.setViewportSize({ width: 1440, height: 820 });
    await openSettings(page);
    const button = (name, pressed) => page.getByRole('button', { name, exact: true, pressed });
    const themeIs = (theme) => page.locator(`html[data-theme="${theme}"] .settings`).waitFor();
    const hex = () => page.getByRole('textbox', { name: 'Hex' });
    const notice = () => page.getByText('The accent color is lightened where it is used for text to keep it readable');
    const picker = page.getByLabel('Choose custom color');
    const swatch = page.locator('.appearance-custom-swatch');

    await themeIs('graphite');
    await button('Lapis', true).waitFor();
    await page.getByRole('switch', { name: 'Auto-update', checked: true }).waitFor();

    // Simulate the chooser's result without opening a native window during the suite.
    await picker.evaluate((input) => input.addEventListener('click', (event) => event.preventDefault(), { once: true }));
    await picker.click();
    await hex().waitFor();
    check(await button('Lapis', true).count() === 1 && await swatch.getAttribute('data-selected') === 'false',
      'opening the picker leaves the applied preset selected');
    await page.keyboard.press('Tab');
    check(await hex().evaluate((input) => input === document.activeElement &&
      getComputedStyle(input.parentElement).outlineStyle === 'solid'), 'the Hex field shows keyboard focus');
    await picker.evaluate((input) => {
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
    const titleColors = await page.evaluate(() => {
      const sample = document.createElement('span');
      sample.style.color = 'var(--accent-text)';
      sample.style.backgroundColor = 'var(--surface)';
      document.body.append(sample);
      const style = getComputedStyle(sample);
      const colors = { color: style.color, background: style.backgroundColor };
      sample.remove();
      return colors;
    });
    await page.waitForFunction(({ color, background }) => {
      const bar = document.querySelector('.title-bar');
      const button = bar.querySelector('.is-on');
      return getComputedStyle(bar).backgroundColor === background && getComputedStyle(button).color === color;
    }, titleColors);
    check(true, 'the Title Bar follows the current theme and accent');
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

    await picker.evaluate((input) => input.addEventListener('click', (event) => event.preventDefault(), { once: true }));
    await picker.click();
    await hex().fill('#122030');
    await hex().press('Enter');
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--accent') === '#122030');
    await quit(app);
    ({ app, page } = await start());
    await openSettings(page);
    await themeIs('ink');
    await button('Ink', true).waitFor();
    await hex().waitFor();
    check(await hex().inputValue() === '#122030', 'theme and custom color survive a real app restart');
  } finally {
    if (app.process().exitCode === null) await quit(app);
  }
}
