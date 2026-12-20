import { createHash } from 'node:crypto';
import en from '../../renderer/src/i18n/en.json';
import { rootReadme, type MirrorWorld } from '../mirror-markdown';

const log = en.serverCli;
const marker = '.builderr-mirror';
const signature = 'World Mirror\n';
type Config = { repo: string; token: string; branch?: string };
type TreeItem = { path: string; type: string; mode: string; sha: string };
type Commit = { sha: string; tree: { sha: string } };

export class MirrorError extends Error {}

function blob(content: string) {
  return createHash('sha1').update('blob ' + Buffer.byteLength(content) + '\0').update(content).digest('hex');
}

function message(worlds: MirrorWorld[], old: Map<string, string>, files: Map<string, string>, removedNames: Map<string, string>) {
  // Match renames by the stable suffix, including when a whole world moved.
  const entries = (tree: Map<string, string>) => {
    const result = new Map<string, string>();
    for (const path of tree.keys()) {
      const [folder, , file] = path.split('/');
      if (folder && file?.endsWith('.md')) result.set(folder.slice(-8) + '/' + file.slice(-11), path);
    }
    return result;
  };
  const before = entries(old);
  const after = entries(files);
  const names = new Map(worlds.map(w => [w.folder.slice(-8), w.name]));
  for (const path of before.values()) {
    const folder = path.split('/')[0]!;
    if (!names.has(folder.slice(-8))) names.set(folder.slice(-8), removedNames.get(folder) ?? folder.slice(0, -10));
  }
  let total = 0;
  const lines = [...names].map(([id, name]) => {
    let changed = 0, added = 0, removed = 0;
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      if (!key.startsWith(id + '/')) continue;
      const path = after.get(key);
      if (!path) removed++;
      else if (!before.has(key)) added++;
      else if (before.get(key) !== path || old.get(path) !== blob(files.get(path)!)) changed++;
    }
    total += changed + added + removed;
    return name + ': ' + changed + ' changed, ' + added + ' added, ' + removed + ' removed';
  });
  return 'World Mirror: ' + total + ' entries changed\n\n' + lines.join('\n');
}

export async function publish(config: Config, render: () => MirrorWorld[], request = fetch) {
  if (!/^[\w-]+\/[\w.-]+$/.test(config.repo) || /\/\.{1,2}$/.test(config.repo)) throw new MirrorError(log.mirrorTarget);
  async function api<T>(path: string, method = 'GET', body?: unknown, allowed: number[] = []): Promise<T> {
    const response = await request('https://api.github.com/repos/' + config.repo + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => { throw new MirrorError(log.mirrorNetwork); });
    if (allowed.includes(response.status)) return null as T;
    if (response.status === 429 || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')) {
      throw new MirrorError(log.mirrorLimit);
    }
    if ([401, 403, 404].includes(response.status)) throw new MirrorError(log.mirrorAuth);
    if (!response.ok) throw new MirrorError(log.mirrorFailed);
    return await response.json() as T;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const repo = await api<{ private: boolean; visibility?: string; default_branch: string }>('');
    if (repo.private !== true || (repo.visibility && repo.visibility !== 'private')) throw new MirrorError(log.mirrorPrivate);
    const branch = config.branch || repo.default_branch;
    if (branch.split('/').some(part => !part || part === '.' || part === '..')) throw new MirrorError(log.mirrorTarget);
    const ref = branch.split('/').map(encodeURIComponent).join('/');
    const head = await api<{ object: { sha: string } } | null>('/git/ref/heads/' + ref, 'GET', undefined, [404, 409]);
    if (!head) {
      // Git Data cannot create the first ref in an empty repository. Only the
      // Contents endpoint can bootstrap it. Never initialize a missing branch blindly.
      const commits = await api<unknown[] | null>('/commits?per_page=1', 'GET', undefined, [409]);
      if (commits?.length) throw new MirrorError(log.mirrorTarget);
      const initial = await api<{ commit: Commit }>('/contents/' + marker, 'PUT', {
        message: 'World Mirror: 0 entries changed', content: Buffer.from(signature).toString('base64'),
      });
      if (branch !== repo.default_branch) {
        await api('/git/refs', 'POST', { ref: 'refs/heads/' + branch, sha: initial.commit.sha });
      }
      return 'initialized';
    }
    const parent = await api<Commit>('/git/commits/' + head.object.sha);
    const snapshot = await api<{ tree: TreeItem[]; truncated: boolean }>('/git/trees/' + parent.tree.sha + '?recursive=1');
    const items = snapshot.tree.filter(item => item.type !== 'tree');
    if (snapshot.truncated || (items.length && !items.some(i => i.path === marker && i.mode === '100644'))) {
      throw new MirrorError(log.mirrorTarget);
    }
    const old = new Map(items.map(item => [item.path, item.sha]));
    const worlds = render();
    const files = new Map([[marker, signature], ['README.md', rootReadme(worlds)]]);
    for (const w of worlds) {
      for (const [file, content] of w.files) {
        const path = w.folder + '/' + file;
        if (files.has(path)) throw new MirrorError(log.mirrorFailed);
        files.set(path, content);
      }
    }
    async function readBlob(sha: string) {
      const previous = await api<{ content: string }>('/git/blobs/' + sha);
      return Buffer.from(previous.content, 'base64').toString();
    }

    // Ignore only the clock line. Still repair edits to counts and world settings.
    const stable = (s: string) => s.split('\n').filter(line => !line.startsWith('- ' + en.mirror.updated + ': ')).join('\n');
    let changed = files.size !== old.size || items.some(i => i.mode !== '100644');
    for (const [path, content] of files) {
      if (changed) break;
      const sha = old.get(path);
      if (sha === blob(content)) continue;
      if (!sha || !path.endsWith('/README.md')) changed = true;
      else {
        changed = stable(await readBlob(sha)) !== stable(content);
      }
    }
    if (!changed) return 'unchanged';

    // For worlds no longer selected, use only names already published in the mirror.
    const removedNames = new Map<string, string>();
    for (const [path, sha] of old) {
      if (!files.has(path) && /^[^/]+\/README\.md$/.test(path)) {
        const heading = (await readBlob(sha)).split('\n')[0]!;
        if (heading.startsWith('# ')) removedNames.set(path.split('/')[0]!, heading.slice(2).replace(/\\(.)/g, '$1'));
      }
    }

    // A complete replacement tree drops stale paths and reuses unchanged blobs.
    const tree = [...files].map(([path, content]) => {
      const sha = old.get(path);
      return { path, type: 'blob', mode: '100644', ...(sha === blob(content) ? { sha } : { content }) };
    });
    const next = await api<{ sha: string }>('/git/trees', 'POST', { tree });
    const commit = await api<Commit>('/git/commits', 'POST', {
      message: message(worlds, old, files, removedNames), tree: next.sha, parents: [parent.sha],
    });
    const result = await api<object | null>('/git/refs/heads/' + ref, 'PATCH', { sha: commit.sha, force: false }, [409, 422]);
    if (result) return 'published';
  }
  throw new MirrorError(log.mirrorMoved);
}
