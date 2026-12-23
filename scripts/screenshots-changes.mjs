import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

// Give the temporary copy of Kethra Reach a history with two authors, including
// a rescued text. Everything after that, including Restore and Undo, goes through the UI.
function seed(db) {
  const entry = name => db.prepare('SELECT id FROM entry WHERE name = ?').get(name).id;
  const id = entry('Ilya Corrin');
  const author = name => db.prepare('SELECT id FROM author_list WHERE name = ?').get(name).id;
  const mara = author('Mara'), tarin = author('Tarin');
  const text = text => ({ type: 'text', text });
  const mention = name => ({ type: 'mention', attrs: { id: entry(name) } });
  const p = (...content) => ({ type: 'paragraph', content });
  const doc = (flight, crew, kael, ending) => JSON.stringify({ type: 'doc', content: [
    p(text(`Ilya Corrin flew the ${flight} shuttle out of `), mention('Port Vale'), text(' before the blockade.')),
    p(text('The passenger list gave her a crew of ' + crew)),
    p(text('At dawn '), mention(kael), text(' found the list under the pilot’s seat.' + ending)),
  ] });
  const initial = doc('first', 'six.', 'Kael Varos', '');
  const second = doc('last civilian', 'two. Everyone on the docks remembers six.', 'Kael Corrin', ' His name was on it twice.');
  const current = doc('last civilian', 'four.', 'Kael Corrin', ' His name was on it twice.');
  const rescued = doc('last', 'six. Only two names were legible.', 'Kael Varos', ' Someone had drawn a line through the other four names.');
  const at = (days, hour, minute) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(hour, minute, 0, 0);
    return date.toISOString();
  };
  db.prepare('DELETE FROM change_log WHERE entry_id = ?').run(id);
  db.prepare('DELETE FROM entry_revision WHERE entry_id = ?').run(id);
  const log = db.prepare('INSERT INTO change_log(entry_id, author_id, changed_at, kind, details, revision_id) VALUES (?,?,?,?,?,?)');
  const revision = (when, author, words, applied = 1, target = id) => {
    const row = db.prepare('INSERT INTO entry_revision(entry_id, author, started_at, saved_at, doc, applied) VALUES (?,?,?,?,?,?)')
      .run(target, author, when, when, words, applied);
    if (applied) log.run(target, author, when, 'text', null, row.lastInsertRowid);
  };
  log.run(id, tarin, at(8, 10, 25), 'field', null, null);
  revision(at(4, 18, 40), mara, initial);
  const relation = { certainty: 'confirmed', parentage: null, timeSpan: null };
  log.run(id, tarin, at(2, 21, 1), 'relation', JSON.stringify({
    type: 'relation', relationType: { key: 'member-of', name: null, side: 'forward' },
    entry: { name: 'Kethran Navy' }, old: { ...relation, role: 'Cadet' }, new: { ...relation, role: 'Pilot' },
  }), null);
  log.run(id, tarin, at(2, 21, 3), 'alias', JSON.stringify({ type: 'aliases', old: ['Courier'], new: ['The Courier'] }), null);
  revision(at(2, 21, 5), tarin, second);
  log.run(id, mara, at(1, 9, 8), 'field', JSON.stringify({
    type: 'field_value', field: { name: 'Occupation', kind: 'text' }, old: 'Navigator', new: 'Pilot',
  }), null);
  db.prepare("INSERT INTO change_log(entry_id, author_id, changed_at, kind, old_value, new_value) VALUES (?,?,?,'canon_status','idea','draft')")
    .run(id, mara, at(1, 9, 10));
  revision(at(1, 9, 12), mara, current);
  revision(at(1, 9, 14), tarin, rescued, 0);
  db.prepare("INSERT OR REPLACE INTO entry_text(entry_id, doc, plain) VALUES (?, ?, '')").run(id, current);
  const port = entry('Port Vale');
  for (let i = 0; i < 51; i++) log.run(port, mara, at(i + 3, 10, 30), 'field', null, null);
  const old = text('A quiet port.');
  for (const [days, node] of [[2, old], [1, { ...old, marks: [{ type: 'bold' }] }]]) {
    revision(at(days, 10, 30), mara, JSON.stringify({ type: 'doc', content: [p(node)] }), 1, port);
  }
  return id;
}

export async function changesScreenshots({ launch, quit, shot, check, openSettings, worldsDir }) {
  for (const theme of ['Graphite', 'Paper']) {
    const dir = join(worldsDir, 'changes-' + theme);
    execFileSync('unzip', ['-q', 'docs/abnahme/kethra-reach.zip', '-d', dir]);
    const world = { name: 'Kethra Reach', path: join(dir, 'Kethra Reach') };
    const fixture = new DatabaseSync(join(world.path, 'world.sqlite'));
    fixture.exec('DELETE FROM favorite');
    fixture.close();
    const profile = join(dir, 'profile');
    mkdirSync(profile);
    writeFileSync(join(profile, 'settings.json'), JSON.stringify({ authorName: 'Mara', recentWorlds: [world], lastWorldPath: world.path }));
    const { app, page } = await launch({ userDataOverride: profile, testUpdates: true });
    const button = name => page.getByRole('button', { name, exact: true });
    const capture = async (name, options) => {
      await page.mouse.move(0, 0);
      await shot(page, `m11-${theme.toLowerCase()}-${name}`, options);
    };
    const open = async name => {
      await page.locator('.title-search').click();
      await page.locator('.switcher input').fill(name);
      await page.getByRole('option', { name: new RegExp(name) }).first().click();
      await page.locator('.entry-title-button', { hasText: name }).waitFor();
    };
    const changes = async () => {
      await button('More actions').click();
      await page.getByRole('menuitem', { name: 'Changes' }).click();
    };
    const sidebar = page.locator('.wb-sidebar');
    try {
      page.setDefaultTimeout(8000);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
      const db = new DatabaseSync(join(world.path, 'world.sqlite'));
      const id = seed(db);
      const stored = () => db.prepare('SELECT doc FROM entry_text WHERE entry_id = ?').get(id).doc;
      const before = stored();
      if (theme === 'Paper') {
        await openSettings(page);
        await button(theme).click();
        await button(theme).and(page.locator('[aria-pressed=true]')).waitFor();
        await button('Close settings').click();
      }
      check(await sidebar.locator('.wb-side-favorites').count() === 0, 'sidebar without favorites');
      await capture('no-favorites', { clip: await sidebar.boundingBox() });
      for (const name of ['Kethra IV', 'Ilya Corrin']) {
        await open(name);
        await button('Add to favorites').click();
        await button('Remove from favorites').waitFor();
      }
      const collapse = async () => {
        for (const head of (await sidebar.locator('.wb-side-head[aria-expanded=true]').all()).reverse()) await head.click();
      };
      await collapse();
      await changes();
      const revisions = page.locator('.revision');
      const comparison = page.locator('.comparison');
      await revisions.nth(2).click();
      await comparison.locator('ins').getByText('Kael Corrin').waitFor();
      await comparison.locator('del').getByText('Kael Varos').waitFor();
      check((await page.locator('.change-values').allTextContents()).join('|') === 'Idea→Draft|Navigator→Pilot|Courier→The Courier|Cadet→Pilot',
        'Changes shows Canon Status, Field, Alias and Relation values in order');
      if (theme === 'Graphite') {
        const styled = await comparison.evaluate(element => {
          const root = document.documentElement;
          const original = root.dataset.theme;
          try {
            return ['graphite', 'zinc', 'ink', 'ember', 'paper', 'chalk'].every(theme => {
              root.dataset.theme = theme;
              const added = getComputedStyle(element.querySelector('ins'));
              const removed = getComputedStyle(element.querySelector('del'));
              return added.color !== removed.color && added.textDecorationLine === 'underline'
                && removed.textDecorationLine === 'line-through';
            });
          } finally { root.dataset.theme = original; }
        });
        check(styled, 'added and removed words use different colors and decorations in all six themes');
      }
      await capture('changes');
      await page.setViewportSize({ width: 900, height: 780 });
      const list = await page.locator('.change-list').boundingBox();
      const prose = await comparison.boundingBox();
      check(list.x + list.width <= prose.x && prose.x + prose.width <= 900 &&
        await page.locator('.change-list,.comparison').evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth)),
        'list and comparison fit side by side at 900px');
      if (theme === 'Graphite') await capture('narrow');
      await page.setViewportSize({ width: 1440, height: 1000 });
      await button('Back').click();
      await page.locator('.entry-title-button').waitFor();
      await button('Forward').click();
      await revisions.last().click();
      await comparison.getByText('First saved text').waitFor();
      check(stored() === before && await revisions.count() === 4, 'browsing history leaves all four Revisions untouched');
      await button('Restore').click();
      await page.locator('.revision-origin').first().waitFor();
      check(stored().includes('first shuttle'), 'Restore makes the first Revision current');
      await page.getByText('Not applied', { exact: true }).click();
      await page.getByLabel('Compare with current').check();
      await comparison.locator('del').getByText('first', { exact: true }).waitFor();
      await page.locator('.undo-toast').getByRole('button', { name: 'Dismiss' }).click();
      await collapse();
      await capture('revisions');
      await revisions.filter({ hasText: 'Current' }).click();
      await comparison.locator('.comparison-heading').waitFor();
      check(await button('Restore').count() === 0, 'the current Revision cannot be restored');
      await revisions.nth(2).click();
      await button('Restore').click();
      await page.locator('.revision-origin').nth(1).waitFor();
      check(stored() === before, 'restoring the former current Revision works');
      await page.locator('.undo-toast').getByRole('button', { name: 'Undo' }).click();
      await page.locator('.revision-origin').nth(2).waitFor();
      check(stored().includes('first shuttle'), 'Undo restores the previous text');
      await openSettings(page);
      await page.getByRole('group', { name: 'World', exact: true }).getByRole('tab', { name: 'General' }).click();
      await page.getByRole('switch', { name: 'Use Canon Status' }).click();
      await button('Save changes').click();
      await sidebar.locator('.canon-filter').waitFor({ state: 'hidden' });
      await button('Close settings').click();
      await open('Ilya Corrin');
      await collapse();
      await changes();
      await revisions.first().waitFor();
      check(await page.locator('.changes .canon-badge, .canon-filter').count() === 0, 'Canon Status off hides both filter and history rows');
      await capture('canon-off', { clip: await sidebar.boundingBox() });
      await open('Port Vale');
      await changes();
      await comparison.getByText('Only formatting, spacing or images changed.').waitFor();
      check(!await comparison.locator('ins, del').count(), 'formatting alone does not mark any changed words');
      await button('Load older changes').click();
      await page.locator('.change-list .change').nth(50).waitFor();
      check(true, 'older Changes load on demand');
      db.close();
    } finally { await quit(app); }
  }
}
