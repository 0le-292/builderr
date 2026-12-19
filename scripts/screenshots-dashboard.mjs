import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const heading = (page) => page.getByRole('heading', { name: 'Dashboard', exact: true });
const region = (page, name) => page.getByRole('region', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const customize = (page) => page.getByRole('group', { name: 'Customize', exact: true });
const calendar = (page) => region(page, 'Activity calendar');
const presence = (page) => region(page, 'Who’s here');

async function appRequest(page, method, path, body) {
  return page.evaluate(async ({ method, path, body }) => {
    const res = await fetch(window.wb.serverUrl + path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? undefined : res.json();
  }, { method, path, body });
}

async function resetDashboardView(page) {
  const openGroups = page.locator('.wb-side-head[aria-expanded="true"]');
  while (await openGroups.count()) await openGroups.first().click();
  await page.locator('.shell-content').evaluate((element) => { element.scrollTop = 0; });
  await heading(page).click();
  await page.evaluate(() => document.activeElement?.blur());
}

export async function localDashboardScreenshots({ page, shot, check, date }) {
  await page.setViewportSize({ width: 1440, height: 920 });
  await heading(page).waitFor();
  const recent = region(page, 'Recently edited');
  const recentRows = recent.getByRole('listitem');
  const sidebar = page.locator('.wb-sidebar-top button');
  check(await sidebar.first().innerText() === 'Dashboard' && await sidebar.first().getAttribute('aria-current') === 'page',
    'Dashboard opens by default and is selected at the top of the sidebar');
  check(await presence(page).count() === 0, 'a Local World does not show Who’s here');
  const day = calendar(page).locator(`button[data-date="${date}"]`);
  await day.waitFor();
  check(await day.getAttribute('aria-label').then((label) => label.includes('Mara 4 entries') && label.includes('Tarin 2 entries')),
    'the calendar identifies both authors’ distinct entry counts');
  await page.keyboard.press('Tab');
  await day.focus();
  check(await day.evaluate((element) => {
    const style = getComputedStyle(element);
    const focusWidth = style.getPropertyValue('--focus-ring-width').trim();
    return style.outlineWidth === focusWidth && style.outlineOffset === focusWidth;
  }), 'calendar keyboard focus uses the design system outline');
  await calendar(page).getByRole('tooltip').waitFor();
  await page.keyboard.press('ArrowLeft');
  check(!(await day.evaluate((element) => document.activeElement === element)), 'arrow keys move between calendar weeks');
  await page.keyboard.press('Escape');
  await calendar(page).getByRole('tooltip').waitFor({ state: 'hidden' });

  check(await recentRows.count() === 20, 'Recently edited starts with 20 grouped rows');
  check(await recentRows.filter({ has: button(page, 'Kethra IV') }).filter({ hasText: 'Mara · text, relations' }).count() === 1,
    'the acceptance ZIP shows both changes to Kethra IV in one row');
  await button(recent, 'Show more').click();
  await recentRows.nth(39).waitFor();
  await recentRows.first().getByRole('button').click();
  await heading(page).waitFor({ state: 'hidden' });
  await button(page, 'Back').click();
  await heading(page).waitFor();
  await button(page, 'Forward').click();
  await heading(page).waitFor({ state: 'hidden' });
  await sidebar.first().click();
  await heading(page).waitFor();
  await button(page, 'Customize').click();
  const needsWork = customize(page).getByRole('checkbox', { name: 'Needs work' });
  check(!(await needsWork.isChecked()), 'Needs work is hidden by default');
  check(await customize(page).getByRole('checkbox', { name: 'Who’s here' }).count() === 0,
    'Who’s here cannot be added to a Local World');
  await page.keyboard.press('Escape');
  await customize(page).waitFor({ state: 'hidden' });
  check(await button(page, 'Customize').evaluate((element) => document.activeElement === element),
    'Escape returns focus to Customize');
  await button(page, 'Customize').click();
  await heading(page).click();
  await customize(page).waitFor({ state: 'hidden' });
  await button(page, 'Customize').click();
  await needsWork.check();
  await page.keyboard.press('Escape');
  const needsWorkPanel = region(page, 'Needs work');
  await button(needsWorkPanel, 'Show more').click();
  const needsWorkRows = needsWorkPanel.getByRole('listitem');
  for (const [name, expected] of [
    ['Drift beacon', ['no text', 'not connected']],
    ['Uncharted relay', ['not connected']],
    ['Relay survey notes', ['no text']],
  ]) {
    const row = needsWorkRows.filter({ has: button(page, name) });
    await row.waitFor();
    const text = await row.innerText();
    check(['no text', 'not connected'].every((reason) => text.includes(reason) === expected.includes(reason)),
      `the acceptance ZIP shows the expected Needs work reasons for ${name}`);
  }
  await resetDashboardView(page);
  await shot(page, 'm7-dashboard-local');
  await day.hover();
  await calendar(page).getByRole('tooltip').filter({ hasText: /Mara 4 entries.*Tarin 2 entries/ }).waitFor();
  await shot(page, 'm7-dashboard-local-calendar');
  await heading(page).hover();

  const shortWidth = (await calendar(page).boundingBox()).width;
  for (const months of [3, 12]) {
    const response = page.waitForResponse((response) =>
      response.ok() && response.url().includes(`/dashboard/activity-calendar?months=${months}&`));
    await button(page, `${months} months`).click();
    const range = await (await response).json();
    await calendar(page).locator(`button[data-date="${range.from}"]`).waitFor();
    check(await button(page, `${months} months`).getAttribute('aria-pressed') === 'true',
      `the calendar loads and selects ${months} months`);
    if (months === 3) check((await calendar(page).boundingBox()).width === shortWidth,
      'the calendar keeps its width when switching from six to three months');
    await shot(page, `m8-dashboard-${months}-months`);
  }
  await appRequest(page, 'GET', '/api/app').then(({ dashboard }) => {
    check(dashboard.calendarMonths === 12 && !dashboard.hidden.includes('needsWork'), 'both choices are saved in App Settings');
  });

  await page.setViewportSize({ width: 900, height: 560 });
  check(await calendar(page).evaluate((panel) => {
    const box = panel.getBoundingClientRect();
    const cells = [...panel.querySelectorAll('.dashboard-calendar-grid > *')].map((cell) => cell.getBoundingClientRect());
    return panel.scrollWidth <= panel.clientWidth && cells.every((cell) => cell.left >= box.left && cell.right <= box.right);
  }), 'the whole 12-month calendar fits its panel at the minimum window width');
  check(await calendar(page).evaluate((panel) => panel.querySelectorAll('.dashboard-calendar-grid .dashboard-day').length % 7 === 0),
    'the calendar shows whole weeks only');
  check(await page.locator('.shell-content').evaluate((element) => element.scrollWidth === element.clientWidth),
    'the Dashboard fits inside the minimum window width');
  await page.setViewportSize({ width: 1440, height: 900 });
}

export async function serverDashboardScreenshots({ page, launch, quit, shot, check, worldsDir, server,
  tarin, tarinLogin, worldId, remoteBase, ilyaId, kethraId, date }) {
  await page.setViewportSize({ width: 1440, height: 920 });
  await presence(page).getByText('Only you right now').waitFor();
  await region(page, 'Needs work').getByRole('listitem').first().waitFor();
  check(await button(page, '12 months').getAttribute('aria-pressed') === 'true', 'the calendar period carries over to another World');
  await button(page, '6 months').click();
  await calendar(page).locator(`button[data-date="${date}"]`).waitFor();
  await resetDashboardView(page);
  await shot(page, 'm7-dashboard-alone');
  await appRequest(page, 'PUT', `${remoteBase}/members/${tarin.account.id}`);
  const secondData = join(worldsDir, 'dashboard-second-app');
  mkdirSync(secondData);
  writeFileSync(join(secondData, 'settings.json'), JSON.stringify({ authorName: 'Tarin Sol' }));
  const second = await launch({ userDataOverride: secondData });
  try {
    await second.page.setViewportSize({ width: 1440, height: 920 });
    await second.page.getByRole('heading', { name: 'My worlds', exact: true }).waitFor();
    await appRequest(second.page, 'POST', '/api/servers', { address: server.url, ...tarinLogin });
    // My worlds reloads its saved server list on startup.
    await second.page.reload();
    await button(second.page, 'Open Kethra Reach').click();
    const localServer = (await appRequest(second.page, 'GET', '/api/servers')).find(({ address }) => address === server.url);
    const secondBase = `/api/worlds/${localServer.id}~${worldId}`;

    await presence(page).getByText('Tarin Sol', { exact: true }).waitFor();
    await presence(second.page).getByText('Mara Vale', { exact: true }).waitFor();
    check(await presence(page).getByText('is editing').count() === 0, 'a second author appears without an Edit Lock');
    await appRequest(second.page, 'PUT', `${secondBase}/entries/${ilyaId}/lock`);
    await appRequest(page, 'PUT', `${remoteBase}/entries/${kethraId}/lock`);
    const ilya = button(presence(page), 'Ilya Corrin');
    await ilya.waitFor();
    await button(presence(second.page), 'Kethra IV').waitFor();
    check(await presence(page).getByText('Mara Vale').count() === 0 &&
      await presence(second.page).getByText('Tarin Sol').count() === 0, 'each Dashboard omits its own author');

    const calendarDay = calendar(page).locator(`button[data-date="${date}"]`);
    await calendarDay.hover();
    await calendar(page).getByRole('tooltip').filter({ hasText: /Mara Vale 4 entries.*Tarin Sol 2 entries/ }).waitFor();
    await shot(page, 'm7-dashboard-server-mara');
    await button(page, 'Customize').click();
    const needsWork = customize(page).getByRole('checkbox', { name: 'Needs work' });
    await needsWork.uncheck();
    await region(page, 'Needs work').waitFor({ state: 'hidden' });
    await shot(page, 'm7-dashboard-customize');
    await needsWork.check();
    await page.keyboard.press('Escape');
    await button(second.page, 'Customize').click();
    await customize(second.page).getByRole('checkbox', { name: 'Needs work' }).check();
    await second.page.keyboard.press('Escape');
    await region(second.page, 'Needs work').getByRole('listitem').first().waitFor();
    await resetDashboardView(second.page);
    await shot(second.page, 'm7-dashboard-server-tarin');

    await ilya.click();
    await page.getByText('Tarin Sol is editing this entry').waitFor();
    await page.locator('.wb-sidebar-top').getByRole('button', { name: 'Dashboard' }).click();
    const recent = region(page, 'Recently edited');
    await region(page, 'World statistics').locator('dd').first().waitFor();
    let reloads = 0;
    const countReload = (request) => {
      if (request.url().endsWith('/dashboard/counts')) reloads++;
    };
    page.on('request', countReload);
    try {
      for (const name of ['Dashboard live check', 'Dashboard burst check']) {
        await appRequest(second.page, 'POST', `${secondBase}/entries`, { name, typeId: 'note' });
      }
      await button(recent, 'Dashboard live check').waitFor();
      await button(recent, 'Dashboard burst check').waitFor();
      check(reloads === 1, 'a burst of Server World changes triggers a single Dashboard reload');
    } finally {
      page.off('request', countReload);
    }
    const pageTwo = /\/dashboard\/recently-edited\?after=/;
    const unblockPage = Promise.withResolvers();
    const delayPage = async (route) => {
      await unblockPage.promise;
      await route.continue();
    };
    await page.route(pageTwo, delayPage, { times: 1 });
    let entry;
    try {
      const pagingStarted = page.waitForRequest((request) => pageTwo.test(request.url()));
      await button(recent, 'Show more').click();
      await pagingStarted;
      const refreshed = page.waitForResponse((response) => response.ok() && response.url().endsWith('/dashboard/counts'));
      entry = await appRequest(second.page, 'POST', `${secondBase}/entries`, { name: 'Dashboard paging check', typeId: 'note' });
      await refreshed;
    } finally {
      unblockPage.resolve();
    }
    await recent.getByRole('listitem').nth(39).waitFor();
    await button(recent, entry.name).waitFor();
    check(true, 'an overlapping live refresh preserves Show more and includes the new edit');

    await button(recent, entry.name).click();
    await page.locator('.entry-title-button').filter({ hasText: entry.name }).waitFor();
    await appRequest(second.page, 'POST', `${secondBase}/entries/${entry.id}/trash`);
    await heading(page).waitFor();
    await button(recent, entry.name).waitFor({ state: 'hidden' });
    check(true, 'trashing an open entry in the other program returns to the Dashboard');

    const ownTrash = button(recent, 'Dashboard burst check');
    const entriesCount = region(page, 'World statistics').locator('dd').first();
    await entriesCount.waitFor();
    const countBeforeTrash = Number(await entriesCount.textContent());
    await ownTrash.click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Move to trash', exact: true }).click();
    await ownTrash.waitFor({ state: 'hidden' });
    await entriesCount.filter({ hasText: new RegExp(`^${countBeforeTrash - 1}$`) }).waitFor();
    check(true, 'trashing an entry through its Dashboard context menu refreshes the list and counts');

    await second.page.locator('.wb-world').click();
    await second.page.getByRole('menuitem', { name: 'Switch world' }).click();
    await presence(page).getByText('Only you right now').waitFor();
    check(true, 'another program’s edit and departure update the open Dashboard');
    await appRequest(page, 'DELETE', `${remoteBase}/entries/${kethraId}/lock`);
  } finally {
    await quit(second.app);
    await page.setViewportSize({ width: 1440, height: 900 });
  }
}
