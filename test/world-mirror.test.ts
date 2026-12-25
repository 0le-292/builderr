import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { inflateRawSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { markdown, renderWorld, slug } from '../src/server/mirror-markdown';
import { MIGRATIONS } from '../src/server/db/migrations';
import { openWorldDb } from '../src/server/db/world-db';
import { openServerDb } from '../src/server/standalone/db';
import { MirrorSchedule, scheduleMirror } from '../src/server/standalone/world-mirror';
import { publish } from '../src/server/standalone/mirror-github';
import { tempDir, writeLegacyWorld } from './helpers';

const id = '390cb655-6ed8-4edd-8ec3-b321466ed29b';
const config = { repo: 'test/mirror', token: 'secret-token' };
const env = { MIRROR_REPO: config.repo, MIRROR_TOKEN: config.token, MIRROR_WORLDS: id };

function mirrorWorld() {
  const dir = tempDir();
  const server = openServerDb(join(dir, 'server.sqlite'));
  server.exec("INSERT INTO account (id, writer_name, email, password_hash, is_server_admin, created_at) VALUES ('a','Writer','fixture','',1,'')");
  server.prepare("INSERT INTO world (id, folder, owner_id, created_at) VALUES (?,?, 'a','')").run(id, id);
  server.close();
  const folder = join(dir, 'worlds', id);
  mkdirSync(folder, { recursive: true });
  return { dir, path: join(folder, 'world.sqlite') };
}

function kethra() {
  const { dir, path } = mirrorWorld();
  // The first member of this fixture is the deflated database.
  const zip = readFileSync('docs/abnahme/kethra-reach.zip');
  expect(zip.toString('utf8', 30, 30 + zip.readUInt16LE(26))).toBe('Kethra Reach/world.sqlite');
  writeFileSync(path, inflateRawSync(zip.subarray(30 + zip.readUInt16LE(26) + zip.readUInt16LE(28))));
  return { dir, path };
}

function github() {
  const files = new Map<string, string>();
  const writes: string[] = [];
  const messages: string[] = [];
  const sha = (s: string) => createHash('sha1').update('blob ' + Buffer.byteLength(s) + '\0' + s).digest('hex');
  let pending = new Map<string, string>();
  const state = { private: true, conflicts: 0, customBranch: false, failBranchCreation: false };
  const request: typeof fetch = async (input, init) => {
    const path = String(input).split(config.repo)[1]!;
    if (init?.method !== 'GET') writes.push(path);
    const body = JSON.parse(String(init?.body ?? '{}'));
    const json = (data: unknown, status = 200) => Response.json(data, { status });
    if (!path) return json({ private: state.private, default_branch: 'main' });
    if (path === '/git/ref/heads/test/data' && !state.customBranch) return json({}, 404);
    if (path === '/git/ref/heads/main' || path === '/git/ref/heads/test/data') return files.size ? json({ object: { sha: 'head' } }) : json({}, 409);
    if (path === '/commits?per_page=1') {
      return files.size ? json([{ sha: 'initial', commit: { tree: { sha: 'old' } } }]) : json({}, 409);
    }
    if (path === '/contents/.builderr-mirror') {
      files.set('.builderr-mirror', Buffer.from(body.content, 'base64').toString());
      return json({ commit: { sha: 'initial' } });
    }
    if (path === '/git/refs' && body.ref === 'refs/heads/test/data' && body.sha === 'initial') {
      if (state.failBranchCreation) return json({}, 500);
      state.customBranch = true;
      return json({});
    }
    if (path === '/git/commits/head') return json({ sha: 'head', tree: { sha: 'old' } });
    if (path === '/git/trees/old' || path === '/git/trees/old?recursive=1') return json({
      tree: [...files].map(([path, text]) => ({ path, sha: sha(text), type: 'blob', mode: '100644' })),
    });
    if (path.startsWith('/git/blobs/')) {
      const content = [...files.values()].find(s => path.endsWith(sha(s)))!;
      return json({ content: Buffer.from(content).toString('base64') });
    }
    if (path === '/git/trees') {
      pending = new Map();
      for (const item of body.tree) pending.set(item.path, item.content ?? files.get(item.path)!);
      return json({ sha: 'next' });
    }
    if (path === '/git/commits') {
      messages.push(body.message);
      return json({ sha: 'commit' });
    }
    if ((path === '/git/refs/heads/main' || path === '/git/refs/heads/test/data') && body.force === false) {
      if (state.conflicts-- > 0) return json({}, 422);
      files.clear();
      for (const [key, value] of pending) files.set(key, value);
      return json({});
    }
    return json({}, 500);
  };
  return { files, messages, writes, state, request };
}

it('renders all active Kethra entries in under a second, including page details', () => {
  const { path } = kethra();
  openWorldDb(path, { create: false }).close();
  const db = new DatabaseSync(path);
  try {
    const world = { id, path, name: 'Kethra Reach', present: { value: 1586052403200, granularity: 'year' as const },
      eraSuffix: 'GZ', allowAiAccess: true, canonStatusEnabled: true, newEntryCanonStatus: 'draft' as const };
    const start = performance.now();
    const { files } = renderWorld(db, world, 'now');
    expect(performance.now() - start).toBeLessThan(1000);
    expect(files.size).toBe(73);
    expect(files.get('README.md')).toContain('Character: 29');
    expect(files.get('README.md')).toMatch(/Present: \d+ GZ/);
    const past = renderWorld(db, { ...world, present: { value: 1584000000000, granularity: 'year' } }, 'now');
    const gate = [...past.files].find(([path]) => path.includes('halcyon-gate--'))![1];
    expect(gate).toContain('[Kethra IV](../places/');
    expect(gate).not.toContain('earlier: [Kethra IV]');
    db.exec("UPDATE entry SET name='Twin' WHERE name IN ('Kethra IV','Halcyon Gate')");
    const all = [...files.values()].join('\n');
    for (const s of ['Admiral', 'rumor', 'adopted', 'Ended', 'via parents', 'earlier:', 'GZ', 'Mentioned in', '](../places/']) {
      expect(all.includes(s), s).toBe(true);
    }
    db.exec("INSERT INTO entry_type VALUES ('custom','note','Memo',99); UPDATE entry SET type_id='custom' WHERE type_id='note'");
    for (const [type, field, value] of [['life-form','sapient',false],['place','gravity',1.25],['character','occupation','Sailor']] as const) {
      db.prepare('INSERT OR REPLACE INTO field_value SELECT id, ?, ? FROM entry WHERE type_id=? AND trashed_at IS NULL LIMIT 1')
        .run(type + '.' + field, JSON.stringify(value), type);
    }
    const updated = renderWorld(db, world, 'later').files;
    expect([...updated.keys()].filter(p => p.startsWith('places/twin--'))).toHaveLength(2);
    expect([...updated].some(([p,s]) => p.startsWith('notes/') && s.includes('type: "Memo"'))).toBe(true);
    for (const s of [': no', '1,25 g', 'Sailor', 'Galaxy']) expect([...updated.values()].some(v => v.includes(s)), s).toBe(true);
  } finally { db.close(); }
});

it('formats editor nodes, missing targets and file names', () => {
  expect(slug(' ÄÖÜ / ß!')).toBe('aeoeue-ss');
  expect(slug('x'.repeat(90))).toHaveLength(60);
  const text = { type: 'text', text: 'value', marks: [{ type: 'bold' }] };
  expect(markdown({ type: 'doc', content: [
    { type: 'table', content: [{ type: 'tableRow', content: [{ type: 'tableCell', content: [text] }] }] },
    { type: 'mention', attrs: { id: 'gone', deletedName: 'Old' } },
    { type: 'inlineImage', attrs: { caption: 'Sky' } }, { type: 'inlineImage' },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Ports' }] },
    { type: 'paragraph', content: [{ type: 'text', text: '- not a list' }] },
    { type: 'paragraph', content: [{ type: 'text', text: '1. not a list either' }] },
  ] }, () => undefined)).toBe('| **value** |\n| --- |\n\nOld\n\n_Image: Sky_\n\n_Image_\n\n### Ports\n\n\\- not a list\n\n1\\. not a list either');
});

it('refuses public and unrelated targets before reading entries or writing', async () => {
  const git = github();
  git.state.private = false;
  const render = () => { throw new Error('unexpected'); };
  await expect(publish(config, render, git.request)).rejects.toThrow('private');
  git.state.private = true;
  git.files.set('README.md', 'other');
  await expect(publish(config, render, git.request)).rejects.toThrow('not a World Mirror');
  expect(git.writes).toEqual([]);
});

it('initializes, retries a moved branch once, skips unchanged runs and removes stale files', async () => {
  const git = github();
  const { dir, path } = kethra();
  const lines: string[] = [];
  const run = (worlds = id) => scheduleMirror(dir, { ...env, MIRROR_WORLDS: worlds }, s => lines.push(s), git.request)();
  git.state.conflicts = 1;
  await run();
  expect(lines.join(' ')).toContain('Kethra Reach · ' + id + ' · mirrored');
  expect(git.files.has('.builderr-mirror')).toBe(true);
  expect(git.messages).toHaveLength(2);
  expect(git.messages[1]).toContain('Kethra Reach: 0 changed, 72 added, 0 removed');
  await run();
  expect(git.messages).toHaveLength(2);
  const edit = (sql: string) => {
    const db = new DatabaseSync(path);
    try { db.exec(sql); } finally { db.close(); }
  };
  const has = (part: string) => [...git.files.keys()].some(p => p.includes(part));
  edit("UPDATE entry SET name='New Name' WHERE name='Kethra IV'");
  await run();
  expect(has('kethra-iv--')).toBe(false);
  const port = () => [...git.files].find(([p]) => p.includes('port-vale--'))![1];
  expect(port()).toContain('[New Name](../places/new-name--');
  edit("UPDATE entry SET trashed_at='now', trashed_by='legacy:kethra-mara' WHERE name='New Name'");
  await run();
  expect(has('new-name--')).toBe(false);
  expect(port()).toContain('on New Name.');
  edit("UPDATE entry SET trashed_at=NULL, trashed_by=NULL WHERE name='New Name'");
  await run();
  expect(has('new-name--')).toBe(true);
  await run('missing');
  expect(git.files.size).toBe(2);
  expect(lines.join(' ')).toContain('unknown world missing');
  await run();
  edit('UPDATE world SET allow_ai_access=0');
  await run();
  expect(git.files.size).toBe(2);
  expect(lines.join(' ')).toContain('AI Access off');
  expect(git.messages.at(-1)).toContain('Kethra Reach: 0 changed, 0 added, 72 removed');
});

it('ignores only the timestamp, honors a custom branch and stops after two conflicts', async () => {
  const git = github();

  const run = (time: string, count = 1) => publish({ ...config, branch: 'test/data' }, () => [{
    name: 'Test', folder: 'test--12345678',
    files: new Map([['README.md', '- Last mirrored: ' + time + '\n- Character: ' + count]]),
  }], git.request);
  expect(await run('today')).toBe('initialized');
  expect(git.writes).toContain('/git/refs');
  expect(await run('today')).toBe('published');
  expect(git.writes).toContain('/git/refs/heads/test/data');
  expect(await run('tomorrow')).toBe('unchanged');
  git.state.conflicts = 2;
  await expect(run('tomorrow', 2)).rejects.toThrow('branch changed again');
  expect(git.messages).toHaveLength(3);
});

it.each([401, 403, 404, 429])('reports HTTP %i without echoing the response', async status => {
  const request = async () => new Response(config.token, { status });
  await expect(publish(config, () => [], request)).rejects.toThrow(status === 429 ? 'rate limit' : 'permission');
});

it('logs network errors without leaking credentials', async () => {
  const lines: string[] = [];
  const mistakenId = { ...env, MIRROR_WORLDS: id + ',' + config.token };
  await scheduleMirror(kethra().dir, mistakenId, s => lines.push(s), async () => { throw new Error(config.token); })();
  expect(lines.join(' ')).toContain('unknown world [redacted]');
  expect(lines.join(' ')).toContain('unreachable');
  expect(lines.join(' ')).not.toContain(config.token);
});

it('waits five quiet minutes, at most thirty busy minutes, and retries failures', () => {
  const clock = new MirrorSchedule();
  const due = (version: number, minute: number) => clock.due(String(version), minute * 60000);
  expect(due(0, 0)).toBe(true);
  clock.finished(true,0);
  expect(due(1, 1)).toBe(false);
  expect(due(2, 5)).toBe(false);
  expect(due(2, 9)).toBe(false);
  expect(due(2, 10)).toBe(true);
  clock.finished(true,600000);
  for (let n = 11; n < 41; n++) expect(due(n, n)).toBe(false);
  expect(due(41, 41)).toBe(true);
  clock.finished(false,41 * 60000);
  expect(due(41, 70)).toBe(false);
  expect(due(41, 71)).toBe(true);
  clock.finished(false, 71 * 60000);
  // After a failure a change still waits five quiet minutes, so typing never commits every minute.
  expect(due(42, 72)).toBe(false);
  expect(due(43, 73)).toBe(false);
  expect(due(43, 78)).toBe(true);
});

it('keeps allowed web links and a visible fallback for lost mentions', () => {
  const link = (href: string) => markdown({ type: 'text', text: 'Contact', marks: [{ type: 'link', attrs: { href } }] }, () => undefined);
  expect(link('mailto:editor')).toBe('[Contact](<mailto:editor>)');
  expect(link('https://example.org/a(b)')).toBe('[Contact](<https://example.org/a(b)>)');
  expect(link('file:///example')).toBe('Contact');
  expect(markdown({ type: 'mention' }, () => undefined)).toBe('Deleted entry');
});

it('resumes interrupted branch creation only from the bootstrap marker', async () => {
  const git = github();
  const run = () => publish({ ...config, branch: 'test/data' }, () => [], git.request);
  git.state.failBranchCreation = true;
  await expect(run()).rejects.toThrow('failed');
  git.state.failBranchCreation = false;
  git.files.set('README.md', 'other');
  await expect(run()).rejects.toThrow('not a World Mirror');
  git.files.delete('README.md');
  expect(await run()).toBe('initialized');
  expect(await run()).toBe('published');
  expect(git.writes.filter(p => p === '/contents/.builderr-mirror')).toHaveLength(1);
});

it('keeps the previous snapshot of a newer schema while removing a revoked world', async () => {
  const git = github();
  const { dir, path } = kethra();
  const lines: string[] = [];
  const run = () => scheduleMirror(dir, env, line => lines.push(line), git.request)();
  await run();
  const previous = new Map(git.files);
  const db = new DatabaseSync(path);
  try {
    db.exec("UPDATE entry SET name='Do not publish'; PRAGMA user_version=9999");
  } finally { db.close(); }
  git.files.set('revoked--87654321/README.md', '# Revoked');
  git.files.set('revoked--87654321/places/port--12345678.md', 'private');
  await run();
  expect(lines.join(' ')).toContain('World Mirror failed');
  expect(git.files).toEqual(previous);
  expect(git.messages.at(-1)).toContain('Revoked: 0 changed, 0 added, 1 removed');
});

it('publishes a writer rename even without a new change log row', async () => {
  const git = github();
  const { dir, path } = kethra();
  vi.useFakeTimers();
  const stop = scheduleMirror(dir, env, () => {}, git.request);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(git.messages).toHaveLength(1);
    const db = new DatabaseSync(path);
    try { db.exec("UPDATE author_list SET name='Writer' WHERE id='legacy:kethra-mara'"); }
    finally { db.close(); }
    await vi.advanceTimersByTimeAsync(6 * 60000);
    expect(git.messages).toHaveLength(2);
    expect([...git.files.values()].join('\n')).toContain('last_edited_by: "Writer"');
  } finally {
    await stop();
    vi.useRealTimers();
  }
});

it('counts entries with matching ID prefixes separately, including a rename', async () => {
  const git = github();
  git.files.set('.builderr-mirror', 'World Mirror\n');
  const run = (name: string) => publish(config, () => [{
    name: 'Test', folder: 'test--12345678',
    files: new Map([['notes/' + name + '--abcd1234.md', 'A'], ['notes/second--abcd1234.md', 'B']]),
  }], git.request);
  await run('first');
  expect(git.messages.at(-1)).toContain('Test: 0 changed, 2 added, 0 removed');
  await run('renamed');
  expect(git.messages.at(-1)).toContain('Test: 1 changed, 0 added, 0 removed');
});

it('leaves World files it does not mirror untouched, and brings a mirrored one up to date first (M12)', async () => {
  const git = github();
  const { dir, path } = mirrorWorld();
  writeLegacyWorld(path, 14, (db) => {
    db.prepare(`INSERT INTO author_list (id, name) VALUES ('mara', 'Mara')`).run();
    db.prepare(`INSERT INTO world (singleton, id, name, created_by, created_at, updated_at, present_value)
      VALUES (1, ?, 'Kethra Reach', 'mara', '', '', 0)`).run(id);
    db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
      VALUES ('note', 'note', 'Old survey', '', 'mara', '', 'mara')`).run();
  });
  const version = () => {
    const db = new DatabaseSync(path, { readOnly: true });
    try { return (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version; } finally { db.close(); }
  };
  const before = version();
  expect(before).toBeLessThan(MIGRATIONS.length);
  const lines: string[] = [];
  await scheduleMirror(dir, {}, s => lines.push(s), git.request)();
  expect(lines.join(' ')).toContain('Kethra Reach · ' + id);
  expect(version()).toBe(before);

  await scheduleMirror(dir, env, s => lines.push(s), git.request)();
  expect(version()).toBe(MIGRATIONS.length);
  expect([...git.files.values()].some(file => file.includes('canon_status: "canon"'))).toBe(true);
});

it('drops a Deleted World with the next run and brings it back once it is restored (M13)', async () => {
  const git = github();
  const { dir } = kethra();
  const lines: string[] = [];
  const setDeleted = (at: string | null) => {
    const db = openServerDb(join(dir, 'server.sqlite'));
    try { db.prepare('UPDATE world SET deleted_at = ?').run(at); } finally { db.close(); }
  };
  const has = (part: string) => [...git.files.keys()].some(p => p.includes(part));
  vi.useFakeTimers();
  const stop = scheduleMirror(dir, env, line => lines.push(line), git.request);
  try {
    await vi.advanceTimersByTimeAsync(0);
    expect(has('kethra-iv--')).toBe(true);
    setDeleted('2026-12-25T12:00:00.000Z');
    await vi.advanceTimersByTimeAsync(7 * 60000);
    expect(git.files.size).toBe(2);
    expect(git.messages.at(-1)).toContain('Kethra Reach: 0 changed, 0 added, 72 removed');
    setDeleted(null);
    await vi.advanceTimersByTimeAsync(7 * 60000);
    expect(has('kethra-iv--')).toBe(true);
  } finally {
    await stop();
    vi.useRealTimers();
  }
  setDeleted('2026-12-25T12:00:00.000Z');
  lines.length = 0;
  await scheduleMirror(dir, env, line => lines.push(line), git.request)();
  expect(lines.join(' ')).toContain('Kethra Reach · ' + id + ' · deleted');
  expect(lines.join(' ')).not.toContain('unknown world');
  expect(git.files.size).toBe(2);
});
