// Takes a picture of a draft page (docs/entwuerfe/*.html) with Electron, like the app's screenshots.
// Usage: bash scripts/xvfb.sh node scripts/draft-shot.mjs docs/entwuerfe/<name>.html [height]
// Writes <name>.png next to the page, 1440 px wide (default height 1000 px). Theme comes from
// data-theme on the page's <html> element (Graphite for all approved drafts).
import { _electron as electron } from 'playwright-core';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [file, heightArg] = process.argv.slice(2);
if (!file || !file.endsWith('.html') || !existsSync(file)) {
  console.error('Usage: node scripts/draft-shot.mjs docs/entwuerfe/<name>.html [height]');
  process.exit(1);
}
const page = resolve(file);
const height = Number(heightArg ?? 1000);
const main = fileURLToPath(new URL('./draft-shot-main.cjs', import.meta.url));

const app = await electron.launch({ args: ['--no-sandbox', main], env: { ...process.env, WB_DRAFT: page } });
try {
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (err) => errors.push(err.message));
  win.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await win.setViewportSize({ width: 1440, height });
  await win.waitForLoadState('load');
  await win.evaluate(() => document.fonts.ready);
  await win.waitForTimeout(300);
  const out = page.replace(/\.html$/, '.png');
  await win.screenshot({ path: out });
  console.log('saved', out);
  if (errors.length) {
    console.error('Errors on the page:\n' + errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await app.close();
}
