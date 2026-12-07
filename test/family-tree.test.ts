import { describe, expect, it } from 'vitest';
import type { FamilyTree, FamilyTreeView, NewRelationInput } from '../src/shared/api';
import { FAMILY_TREE_DEFAULT_VIEW } from '../src/shared/api';
import { createApp } from '../src/server/app';
import { parseWorldDate } from '../src/shared/calendar';
import { layoutTree, treeMeasures } from '../src/renderer/src/family-tree/layout';
import { TOKEN, track, worldServer } from './helpers';

type TestWorld = Awaited<ReturnType<typeof worldServer>>;
const treeUrl = (base: string, id: string) => `${base}/entries/${id}/family-tree`;
const names = (tree: FamilyTree) => tree.entries.map((entry) => entry.name);
const date = (year: number) => {
  const parsed = parseWorldDate(String(year));
  if ('error' in parsed) throw new Error(`Invalid test year ${year}`);
  return { kind: 'date', date: parsed.value, precision: 'exact' } as const;
};

async function relate(s: TestWorld, typeId: string, sourceId: string, targetId: string, extra?: Partial<NewRelationInput>) {
  const result = await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, ...extra });
  expect(result.status).toBe(201);
  return result.body.id as string;
}

describe('Family Tree (M4.2)', () => {
  it('limits ancestors and descendants independently at 0 and 20', async () => {
    const s = await worldServer();
    const root = await s.create('Root');
    let ancestor = root;
    let descendant = root;
    for (let i = 1; i <= 21; i++) {
      const parent = await s.create(`Ancestor ${i}`);
      const child = await s.create(`Descendant ${i}`);
      await relate(s, 'parent-of', parent.id, ancestor.id);
      await relate(s, 'parent-of', descendant.id, child.id);
      ancestor = parent;
      descendant = child;
    }
    const url = treeUrl(s.base, root.id);
    const read = async (depths: Partial<FamilyTreeView>) =>
      (await s.call('PUT', url, { ...FAMILY_TREE_DEFAULT_VIEW, ...depths })).body as FamilyTree;
    expect((await s.call('GET', url)).body.view).toEqual(FAMILY_TREE_DEFAULT_VIEW);
    expect(names(await read({ ancestors: 0, descendants: 0 }))).toEqual(['Root']);
    const above = await read({ ancestors: 20, descendants: 0 });
    expect(names(above)).toHaveLength(21);
    expect(above.entries.find(({ name }) => name === 'Ancestor 20')?.generation).toBe(-20);
    const below = await read({ ancestors: 0, descendants: 20 });
    expect(names(below)).toHaveLength(21);
    expect(below.entries.find(({ name }) => name === 'Descendant 20')?.generation).toBe(20);
    for (const bad of [{ ancestors: -1 }, { descendants: 21 }, { ancestors: 1.5 }, { hideUncertain: 'true' }]) {
      expect((await s.call('PUT', url, { ...FAMILY_TREE_DEFAULT_VIEW, ...bad })).status).toBe(400);
    }
    expect((await s.call('GET', url)).body.view).toEqual({ ancestors: 0, descendants: 20, hideUncertain: false });
  });

  it('shows both parents of a descendant without extending the tree through the other parent', async () => {
    const s = await worldServer();
    const a = await s.create('A');
    const b = await s.create('B');
    const c = await s.create('C');
    const fromA = await relate(s, 'parent-of', a.id, c.id);
    const fromB = await relate(s, 'parent-of', b.id, c.id);
    const fromChild = await s.call('PUT', treeUrl(s.base, c.id), { ancestors: 1, descendants: 0, hideUncertain: false });

    const grandparent = await s.create('Parent of B');
    const partner = await s.create('Partner of B');
    const otherChild = await s.create('Other child of B');
    await relate(s, 'parent-of', grandparent.id, b.id);
    await relate(s, 'partner-of', b.id, partner.id);
    await relate(s, 'parent-of', b.id, otherChild.id);
    const fromParent = await s.call('PUT', treeUrl(s.base, a.id), { ancestors: 2, descendants: 1, hideUncertain: false });

    for (const [{ body }, childGeneration] of [[fromChild, 0], [fromParent, 1]] as const) {
      const tree = body as FamilyTree;
      expect(tree.entries.map(({ name, generation }) => [name, generation])).toEqual([
        ['A', childGeneration - 1], ['B', childGeneration - 1], ['C', childGeneration],
      ]);
      expect(tree.lines).toHaveLength(2);
      expect(tree.lines).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: fromA, sourceId: a.id, targetId: c.id, otherParentUnknown: false }),
        expect.objectContaining({ id: fromB, sourceId: b.id, targetId: c.id, otherParentUnknown: false }),
      ]));
      expect(tree.pairs).toEqual([]);
    }

    const collapsed = await s.call('PUT', treeUrl(s.base, a.id), { ancestors: 2, descendants: 0, hideUncertain: false });
    expect(names(collapsed.body)).toEqual(['A']);
  });

  it('includes the other parent of a half-sibling reached through an ancestor', async () => {
    const s = await worldServer();
    const root = await s.create('Root');
    const parent = await s.create('Parent');
    const sibling = await s.create('Half-sibling');
    const other = await s.create('Other parent');
    await relate(s, 'parent-of', parent.id, root.id);
    await relate(s, 'parent-of', parent.id, sibling.id);
    const shared = await relate(s, 'parent-of', other.id, sibling.id);

    const { body } = await s.call('PUT', treeUrl(s.base, root.id), { ancestors: 1, descendants: 0, hideUncertain: false });
    const tree = body as FamilyTree;
    expect(names(tree)).toEqual(['Half-sibling', 'Other parent', 'Parent', 'Root']);
    expect(tree.entries.find(({ id }) => id === other.id)?.generation).toBe(-1);
    expect(tree.lines).toContainEqual(expect.objectContaining({ id: shared, otherParentUnknown: false }));
  });

  it('marks the remaining parent when Hide uncertain removes a descendant’s other parent', async () => {
    const s = await worldServer();
    const a = await s.create('A');
    const b = await s.create('B');
    const c = await s.create('C');
    const confirmed = await relate(s, 'parent-of', a.id, c.id);
    const rumor = await relate(s, 'parent-of', b.id, c.id, { certainty: 'rumor' });

    const url = treeUrl(s.base, a.id);
    const shown = (await s.call('GET', url)).body as FamilyTree;
    expect(names(shown)).toEqual(['A', 'B', 'C']);
    expect(shown.lines).toContainEqual(expect.objectContaining({ id: rumor, otherParentUnknown: false }));

    const hidden = (await s.call('PUT', url, { ...shown.view, hideUncertain: true })).body as FamilyTree;
    expect(names(hidden)).toEqual(['A', 'C']);
    expect(hidden.lines).toEqual([expect.objectContaining({ id: confirmed, otherParentUnknown: true })]);
  });

  it('finds the complete family around Ilya and excludes collateral descendants', async () => {
    const s = await worldServer();
    const ids = new Map<string, string>();
    for (const name of [
      'Ilya Corrin', 'Aren Corrin', 'Sel Ombra', 'Dace Halvorn', 'Kael Corrin', 'Harlan Corrin',
      'Vesna Corrin', 'Mira Corrin', 'Jory Vance', 'Tomas Ombra', 'Orla Ombra', 'Child of Orla',
      'Neri Asko', 'Tesh Varo', 'Tam Asko-Corrin', 'Rian Asko-Corrin', 'Lia Asko-Corrin', 'Orin Asko-Corrin',
    ]) ids.set(name, (await s.create(name)).id);
    const id = (name: string) => ids.get(name)!;
    for (const [parent, children] of [
      ['Harlan Corrin', ['Aren Corrin', 'Jory Vance']],
      ['Vesna Corrin', ['Aren Corrin']],
      ['Aren Corrin', ['Ilya Corrin', 'Kael Corrin']],
      ['Sel Ombra', ['Ilya Corrin']],
      ['Tomas Ombra', ['Sel Ombra']],
      ['Orla Ombra', ['Child of Orla']],
      ['Ilya Corrin', ['Tam Asko-Corrin', 'Rian Asko-Corrin']],
      ['Tam Asko-Corrin', ['Lia Asko-Corrin']],
      ['Rian Asko-Corrin', ['Orin Asko-Corrin']],
    ] as const) {
      for (const child of children) await relate(s, 'parent-of', id(parent), id(child));
    }
    await relate(s, 'parent-of', id('Tomas Ombra'), id('Orla Ombra'), { parentage: 'adopted' });
    await relate(s, 'parent-of', id('Dace Halvorn'), id('Ilya Corrin'), { certainty: 'rumor' });
    await relate(s, 'married-to', id('Harlan Corrin'), id('Vesna Corrin'), { timeSpan: { start: date(50120), end: date(50139) } });
    await relate(s, 'married-to', id('Harlan Corrin'), id('Mira Corrin'), { timeSpan: { start: date(50142), end: { kind: 'open' } } });
    await relate(s, 'married-to', id('Lia Asko-Corrin'), id('Orin Asko-Corrin'));
    await relate(s, 'partner-of', id('Ilya Corrin'), id('Neri Asko'));
    await relate(s, 'sibling-of', id('Neri Asko'), id('Tesh Varo'));

    const url = treeUrl(s.base, id('Ilya Corrin'));
    const tree = (await s.call('GET', url)).body as FamilyTree;
    expect(names(tree)).toEqual(expect.arrayContaining(['Dace Halvorn', 'Kael Corrin', 'Jory Vance', 'Orla Ombra', 'Tesh Varo', 'Lia Asko-Corrin', 'Orin Asko-Corrin']));
    expect(names(tree)).not.toContain('Child of Orla');
    expect(tree.entries.filter(({ id: entryId }) => entryId === id('Lia Asko-Corrin'))).toHaveLength(1);
    expect(tree.lines).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'parent-of', sourceId: id('Tam Asko-Corrin'), targetId: id('Lia Asko-Corrin'), otherParentUnknown: true }),
      expect.objectContaining({ kind: 'parent-of', targetId: id('Orla Ombra'), parentage: 'adopted' }),
    ]));
    const between = (a: string, b: string) => {
      const [sourceId, targetId] = [id(a), id(b)].sort();
      return { sourceId, targetId };
    };
    expect(tree.lines).toContainEqual(expect.objectContaining({ kind: 'sibling-of', ...between('Neri Asko', 'Tesh Varo') }));
    expect(tree.pairs).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'married-to', ...between('Harlan Corrin', 'Vesna Corrin'), ended: true }),
      expect.objectContaining({ kind: 'married-to', ...between('Harlan Corrin', 'Mira Corrin'), ended: false }),
      expect.objectContaining({ kind: 'married-to', ...between('Lia Asko-Corrin', 'Orin Asko-Corrin') }),
      expect.objectContaining({ kind: 'partner-of', ...between('Ilya Corrin', 'Neri Asko'), ended: false }),
    ]));
    for (const line of tree.lines.filter((line) => line.kind === 'parent-of')) {
      const generation = (id: string) => tree.entries.find((entry) => entry.id === id)!.generation;
      expect(generation(line.sourceId)).toBeLessThan(generation(line.targetId));
    }

    const hidden = (await s.call('PUT', url, { ...tree.view, hideUncertain: true })).body as FamilyTree;
    expect(names(hidden)).toEqual(names(tree).filter((name) => name !== 'Dace Halvorn'));
    expect(hidden.lines.some((line) => line.certainty !== 'confirmed')).toBe(false);
  });

  it('keeps separate dated lines for repeated marriages between the same two people', async () => {
    const s = await worldServer();
    const root = await s.create('Root');
    const partner = await s.create('Partner');
    for (let year = 50100; year < 50110; year += 2) {
      await relate(s, 'married-to', root.id, partner.id, { timeSpan: { start: date(year), end: date(year + 1) } });
    }
    const tree = (await s.call('GET', treeUrl(s.base, root.id))).body as FamilyTree;
    expect(names(tree)).toEqual(['Partner', 'Root']);
    expect(tree.pairs).toHaveLength(5);
    expect(tree.pairs.every(({ ended }) => ended)).toBe(true);
    const measures = treeMeasures({ getPropertyValue: (key) => String(Number(key.split('-').at(-1)) * 4) });
    const drawing = layoutTree(tree, measures);
    const years = drawing.strokes.map(({ label }) => label.y);
    expect(new Set(years).size).toBe(5);
    expect(Math.min(...years)).toBeGreaterThan(0);
  });

  it('keeps only the connected component after hiding uncertainty, and ignores the Trash and other relation types', async () => {
    const s = await worldServer();
    const root = await s.create('Root');
    const parent = await s.create('Parent');
    const sibling = await s.create('Sibling');
    const suspect = await s.create('Suspected parent');
    const spouse = await s.create('Suspected parent’s spouse');
    const contested = await s.create('Disputed partner');
    const trashed = await s.create('Trashed');
    const friend = await s.create('Friend');
    const place = await s.create('Place', 'place');
    const rumor = await relate(s, 'parent-of', suspect.id, root.id, { certainty: 'rumor' });
    const disputed = await relate(s, 'partner-of', root.id, contested.id, { certainty: 'disputed' });
    await relate(s, 'parent-of', parent.id, root.id);
    await relate(s, 'parent-of', parent.id, sibling.id);
    await relate(s, 'sibling-of', root.id, sibling.id);
    await relate(s, 'married-to', suspect.id, spouse.id);
    await relate(s, 'parent-of', trashed.id, root.id);
    await relate(s, 'friend-of', root.id, friend.id);
    await s.call('POST', `${s.base}/entries/${trashed.id}/trash`);

    const url = treeUrl(s.base, root.id);
    const shown = (await s.call('GET', url)).body as FamilyTree;
    expect(names(shown)).toEqual(['Disputed partner', 'Parent', 'Root', 'Sibling', 'Suspected parent', 'Suspected parent’s spouse']);
    expect(shown.lines.some((line) => line.kind === 'sibling-of')).toBe(false);
    expect(shown.pairs.find((line) => line.id === disputed)).toMatchObject({ certainty: 'disputed' });
    expect(shown.lines.find((line) => line.id === rumor)).toMatchObject({ certainty: 'rumor', otherParentUnknown: false });
    expect((await s.call('GET', treeUrl(s.base, trashed.id))).status).toBe(404);
    expect((await s.call('GET', treeUrl(s.base, place.id))).status).toBe(404);
    const hidden = (await s.call('PUT', url, { ...shown.view, hideUncertain: true })).body as FamilyTree;
    expect(names(hidden)).toEqual(['Parent', 'Root', 'Sibling']);
    expect(hidden.lines).toHaveLength(2);
    expect(hidden.lines.every((line) => line.kind === 'parent-of' && line.otherParentUnknown)).toBe(true);
    expect(hidden.pairs).toEqual([]);
  });

  it('remembers each Character’s settings across a restart, including an own Character type', async () => {
    const s = await worldServer();
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Pilot', baseType: 'character' })).body;
    const first = await s.create('First', types.types.find((type: { name: string }) => type.name === 'Pilot').id);
    const second = await s.create('Second');
    const a = { ancestors: 0, descendants: 20, hideUncertain: true };
    const b = { ancestors: 4, descendants: 1, hideUncertain: false };
    for (const [id, view] of [[first.id, a], [second.id, b]]) {
      const result = await s.call('PUT', treeUrl(s.base, id), view);
      expect(result.body).toMatchObject({ view, hasFamilyRelations: false });
    }
    s.worlds.closeAll();

    const restarted = track(createApp({ appDataDir: s.appDataDir, defaultWorldsDir: s.worldsDir, token: TOKEN }));
    const headers = { host: '127.0.0.1', authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' };
    const open = await restarted.app.request('/api/worlds/open', { method: 'POST', headers, body: JSON.stringify({ path: s.world.path }) });
    expect(open.status).toBe(200);
    for (const [id, view] of [[first.id, a], [second.id, b]]) {
      const result = await restarted.app.request(treeUrl(s.base, id), { headers });
      expect(await result.json()).toMatchObject({ entryId: id, view });
    }
  });
});
