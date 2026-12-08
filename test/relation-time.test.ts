import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS } from '../src/server/db/migrations';
import { schemaVersion } from '../src/server/db/world-db';
import type { EntryConnections, EntryNeighborhood, RelationInfo } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import { relationAppliesAtPresent, relationHasEnded, relationSpansOverlap, relationStartsAfterPresent } from '../src/shared/relations';
import type { DateBoundary, TimeSpan } from '../src/shared/time-span';
import { testServer, worldServer, writeLegacyWorld } from './helpers';

function at(text: string | number): DateBoundary {
  const date = parseWorldDate(String(text));
  if ('error' in date) throw new Error(date.error);
  return { kind: 'date', date: date.value, precision: 'exact' };
}

const unknown = { kind: 'unknown' } as const;
const open = { kind: 'open' } as const;
const span = (start: number, end: number): TimeSpan => ({ start: at(start), end: at(end) });

async function setup() {
  const s = await worldServer();
  const relations = `${s.base}/relations`;
  const connect = (typeId: string, sourceId: string, targetId: string, timeSpan: TimeSpan | null, replace = false) =>
    s.call('POST', relations, { typeId, sourceId, targetId, timeSpan, replace });
  const update = (id: string, timeSpan: unknown, replace = false) => s.call('PATCH', `${relations}/${id}`, { timeSpan, replace });
  const list = async (id: string): Promise<RelationInfo[]> => (await s.call('GET', `${s.base}/entries/${id}/relations`)).body;
  const view = async (id: string): Promise<EntryConnections> => (await s.call('GET', `${s.base}/entries/${id}/connections`)).body;
  return { ...s, relations, connect, update, list, view };
}

describe('Time Spans on Relations', () => {
  it.each([
    { present: '50214', start: '6.50214', end: null, future: false, ended: false, applies: true },
    { present: '3.50214', start: '6.50214', end: null, future: true, ended: false, applies: false },
    { present: '3.50214', start: '50213', end: '2.50214', future: false, ended: true, applies: false },
    { present: '3.50214', start: '50213', end: '50214', future: false, ended: false, applies: true },
    { present: '50214', start: '50212', end: '50213', future: false, ended: true, applies: false },
  ])('compares $start–$end with Present $present at the common granularity', ({ present, start, end, future, ended, applies }) => {
    const timeSpan: TimeSpan = { start: at(start), end: end ? at(end) : open };
    const date = at(present).date;
    expect(relationStartsAfterPresent(timeSpan, date)).toBe(future);
    expect(relationHasEnded(timeSpan, date)).toBe(ended);
    expect(relationAppliesAtPresent(timeSpan, date)).toBe(applies);
  });

  const sinceUnknown = { start: unknown, end: open };
  const until50160 = { start: unknown, end: at(50160) };
  const whollyUnknown = { start: unknown, end: unknown };

  it.each([
    { a: sinceUnknown, b: span(50100, 50120), overlaps: true },
    { a: sinceUnknown, b: span(50300, 50310), overlaps: true },
    { a: until50160, b: { start: at(50160), end: open }, overlaps: false },
    { a: until50160, b: span(50100, 50120), overlaps: true },
    ...[null, sinceUnknown, until50160, span(50100, 50120), whollyUnknown].map((b) =>
      ({ a: whollyUnknown, b, overlaps: false })),
  ])('reports overlap $overlaps between $a and $b in both directions', ({ a, b, overlaps }) => {
    expect(relationSpansOverlap(a, b)).toBe(overlaps);
    expect(relationSpansOverlap(b, a)).toBe(overlaps);
  });

  it('sets, changes and clears a span, touches both Entries, and restores a deleted span', async () => {
    const s = await setup();
    const source = await s.create('Mara');
    const target = await s.create('Navy', 'organization');
    const relation = (await s.connect('member-of', source.id, target.id, null)).body;
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const timeSpan: TimeSpan = { start: { ...at('3.50170'), precision: 'between', date2: at(50174).date }, end: open };
    expect(await s.update(relation.id, timeSpan)).toMatchObject({ status: 200, body: { timeSpan, updatedBy: 'Jonas' } });
    for (const id of [source.id, target.id]) {
      expect((await s.call('GET', `${s.base}/entries/${id}`)).body.updatedBy).toBe('Jonas');
      expect(await s.list(id)).toMatchObject([{ id: relation.id, timeSpan }]);
    }

    expect((await s.update(relation.id, { start: at(50172) })).body.error.code).toBe('date_invalid');
    expect((await s.update(relation.id, span(50172, 50171))).body.error.code).toBe('time_span_end_before_start');
    const changed = { start: at(50172), end: unknown };
    expect((await s.update(relation.id, changed)).body.timeSpan).toEqual(changed);
    const deleted = (await s.call('DELETE', `${s.relations}/${relation.id}`)).body;
    expect(deleted.timeSpan).toEqual(changed);
    expect(await s.list(source.id)).toEqual([]);
    expect(await s.call('POST', `${s.relations}/restore`, { relation: deleted })).toMatchObject({
      status: 201, body: { id: relation.id, timeSpan: changed, createdAt: relation.createdAt, createdBy: 'Mara' },
    });
    expect((await s.update(relation.id, null)).body.timeSpan).toBeNull();
    expect((await s.list(source.id))[0]?.timeSpan).toBeNull();
  });

  it('accepts recurring two-way Relations, orders them by start and rejects overlap in either direction', async () => {
    const s = await setup();
    const a = await s.create('Andara', 'state');
    const b = await s.create('Velmar', 'state');
    const later = await s.connect('allied-with', a.id, b.id, span(50170, 50180));
    const earlier = await s.connect('allied-with', b.id, a.id, span(50150, 50160));
    expect([later.status, earlier.status]).toEqual([201, 201]);
    expect(earlier.body).toMatchObject({ sourceId: later.body.sourceId, targetId: later.body.targetId });
    expect((await s.view(a.id)).groups[0]?.sections[0]?.connections).toMatchObject([
      { relation: { id: earlier.body.id } }, { relation: { id: later.body.id } },
    ]);
    expect((await s.connect('allied-with', b.id, a.id, span(50160, 50165))).status).toBe(201);
    expect(await s.connect('allied-with', b.id, a.id, span(50159, 50160))).toMatchObject({
      status: 409, body: { error: { code: 'relation_overlap', existing: { id: earlier.body.id } } },
    });
    expect((await s.update(later.body.id, span(50155, 50175))).body.error.code).toBe('relation_overlap');
    expect((await s.update(later.body.id, null)).body.error.code).toBe('relation_overlap');
    expect((await s.list(a.id)).find((relation) => relation.id === later.body.id)?.timeSpan).toEqual(span(50170, 50180));
  });

  it.each([
    ['finite end, chronological order', span(50150, 50160), span(50160, 50170)],
    ['finite end, reverse order', span(50160, 50170), span(50150, 50160)],
    ['open end, chronological order', span(50150, 50160), { start: at(50160), end: open }],
    ['open end, reverse order', { start: at(50160), end: open }, span(50150, 50160)],
  ])('allows a shared boundary with %s', async (_title, first, second) => {
    const s = await setup();
    const a = await s.create('Andara', 'state');
    const b = await s.create('Velmar', 'state');
    expect((await s.connect('allied-with', a.id, b.id, first)).status).toBe(201);
    expect((await s.connect('allied-with', b.id, a.id, second)).status).toBe(201);
  });

  it('rejects a one-minute overlap and a repeated point at the same value', async () => {
    const s = await setup();
    const source = await s.create('Mara');
    const fleet = await s.create('Fleet', 'organization');
    const academy = await s.create('Academy', 'organization');
    const midnight = at('1.1.50160 00:00');
    const minuteBefore = at('31.12.50159 23:59');
    const add = (target: string, timeSpan: TimeSpan) => s.connect('member-of', source.id, target, timeSpan);
    expect((await add(fleet.id, { start: at(50150), end: midnight })).status).toBe(201);
    expect((await add(fleet.id, { start: minuteBefore, end: open })).body.error.code).toBe('relation_overlap');
    expect((await add(academy.id, { start: midnight, end: midnight })).status).toBe(201);
    expect((await add(academy.id, { start: midnight, end: midnight })).body.error.code).toBe('relation_overlap');
  });

  it('uses reference values and treats an unknown start and an open end as unlimited', async () => {
    const s = await setup();
    const source = await s.create('Mara');
    const target = await s.create('Navy', 'organization');
    const add = (timeSpan: TimeSpan | null) => s.connect('member-of', source.id, target.id, timeSpan);
    expect((await add({ start: unknown, end: at(50155) })).status).toBe(201);
    expect((await add({ start: at(50160), end: unknown })).status).toBe(201);
    expect((await add({ start: unknown, end: unknown })).status).toBe(201);
    expect((await add({ start: at(50170), end: open })).status).toBe(201);
    expect((await add({ start: { ...at(50168), precision: 'circa' }, end: at(50169) })).status).toBe(201);
    expect((await add({ start: unknown, end: open })).body.error.code).toBe('relation_overlap');
    expect((await add(span(50100, 50120))).body.error.code).toBe('relation_overlap');
    expect((await add(span(50154, 50156))).body.error.code).toBe('relation_overlap');
    expect((await add(span(50159, 50161))).body.error.code).toBe('relation_overlap');
    expect((await add(span(50220, 50221))).body.error.code).toBe('relation_overlap');
    expect((await add(null)).body.error.code).toBe('relation_overlap');
    const other = await s.create('Free Lanes', 'organization');
    expect((await s.connect('member-of', source.id, other.id, null)).status).toBe(201);
    expect((await s.connect('member-of', source.id, other.id, span(50101, 50102))).body.error.code).toBe('relation_overlap');
    expect((await s.connect('member-of', source.id, other.id, null)).body.error.code).toBe('relation_duplicate');
  });

  it('allows a known handover when the outside boundaries are unknown', async () => {
    const s = await setup();
    const source = await s.create('Mara');
    const fleet = await s.create('Fleet', 'organization');
    const boundary = at(50160);
    expect((await s.connect('member-of', source.id, fleet.id, { start: unknown, end: boundary })).status).toBe(201);
    expect((await s.connect('member-of', source.id, fleet.id, { start: boundary, end: unknown })).status).toBe(201);
  });

  it('checks one target at a time in settings and replaces only the overlapping targets', async () => {
    const s = await setup();
    const source = await s.create('Mara');
    const [a, b, c, d, e] = await Promise.all(['Navy', 'Fleet', 'Academy', 'Guild', 'Guard'].map((name) => s.create(name, 'organization')));
    const save = (target: string, timeSpan: TimeSpan) => s.connect('member-of', source.id, target, timeSpan);
    const rule = (singleTarget: boolean) => s.call('PATCH', `${s.base}/relation-types/member-of`, { singleTarget });
    const first = await save(a.id, { start: unknown, end: at(50160) });
    const second = await save(b.id, span(50160, 50170));
    const third = await save(c.id, span(50180, 50190));
    const clashes = await save(d.id, span(50158, 50166));
    const earlierClash = await save(e.id, span(50120, 50130));
    const refused = await rule(true);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('relation_rule_violated');
    expect(refused.body.error.conflicts.map(({ id }: RelationInfo) => id).sort()).toEqual([first.body.id, second.body.id, clashes.body.id, earlierClash.body.id].sort());
    await s.call('DELETE', `${s.relations}/${clashes.body.id}`);
    await s.call('DELETE', `${s.relations}/${earlierClash.body.id}`);
    expect((await rule(true)).status).toBe(200);
    expect((await save(d.id, span(50158, 50166))).body.error.code).toBe('relation_single_target');
    const fourth = await save(d.id, span(50172, 50175));
    expect(fourth.status).toBe(201);
    const newSpan = span(50158, 50175);
    expect(await s.update(fourth.body.id, newSpan)).toMatchObject({ status: 409, body: { error: { code: 'relation_single_target' } } });
    const replaced = await s.update(fourth.body.id, newSpan, true);
    expect(replaced.status).toBe(200);
    expect((await s.list(source.id)).map(({ id }) => id).sort()).toEqual([third.body.id, fourth.body.id].sort());
  });

  it('accepts a capital handover in the same year and shows all other capitals below the main value', async () => {
    const s = await setup();
    const state = await s.create('Andara', 'state');
    const [varn, vesper, haven] = await Promise.all(['Varn', 'Vesper', 'Haven'].map((name) => s.create(name, 'place')));
    const capital = (otherEntryId: string, timeSpan: TimeSpan) => s.call('POST',
      `${s.base}/entries/${state.id}/fields/state.capital/references`, { otherEntryId, timeSpan });
    const first = { start: unknown, end: at(50160) };
    const second = { start: at(50160), end: at('10.50214') };
    const third = { start: at(50220), end: open };
    expect((await capital(varn.id, first)).status).toBe(201);
    expect((await capital(vesper.id, second)).status).toBe(201);
    expect((await capital(haven.id, third)).status).toBe(201);
    const capitals = async () => (await s.view(state.id)).references['state.capital'];
    const target = (name: string, timeSpan: TimeSpan) => expect.objectContaining({
      entry: expect.objectContaining({ name }),
      relation: expect.objectContaining({ timeSpan }),
    });
    expect(await capitals()).toEqual({
      current: [target('Vesper', second)],
      others: [target('Varn', first), target('Haven', third)],
    });
    expect((await s.call('PATCH', s.base, { present: '50218' })).status).toBe(200);
    expect(await capitals()).toEqual({
      current: [target('Vesper', second)],
      others: [target('Varn', first), target('Haven', third)],
    });
    expect((await s.call('PATCH', s.base, { present: '50220' })).status).toBe(200);
    expect((await capitals())?.current).toMatchObject([{ entry: { name: 'Haven' } }]);
    expect((await capitals())?.others).toMatchObject([{ entry: { name: 'Vesper' } }, { entry: { name: 'Varn' } }]);
  });

  it('shows only the new capital at the handover and still shows all current states on the reverse side', async () => {
    const s = await setup();
    const state = await s.create('Andara', 'state');
    const other = await s.create('Kethra', 'state');
    const varn = await s.create('Varn', 'place');
    const haven = await s.create('Haven', 'place');
    const capital = (sourceId: string, targetId: string, timeSpan: TimeSpan) =>
      s.connect('has-capital', sourceId, targetId, timeSpan);
    expect((await capital(state.id, varn.id, { start: unknown, end: at(50150) })).status).toBe(201);
    expect((await capital(state.id, haven.id, { start: at(50150), end: open })).status).toBe(201);
    expect((await capital(other.id, haven.id, { start: at(50140), end: open })).status).toBe(201);
    const reverse = await s.call('POST', `${s.base}/types/place/fields`, {
      kind: 'reference', name: 'Capital of', relationTypeId: 'has-capital', direction: 'target',
    });
    expect(reverse.status).toBe(201);
    const reverseId = reverse.body.fields.find((f: { name: string | null }) => f.name === 'Capital of').id;

    for (const present of ['50150', '50151']) {
      expect((await s.call('PATCH', s.base, { present })).status).toBe(200);
      expect((await s.view(state.id)).references['state.capital']).toMatchObject({
        current: [{ entry: { name: 'Haven' } }],
        others: [{ entry: { name: 'Varn' } }],
      });
      expect((await s.view(haven.id)).references[reverseId]?.current).toMatchObject([
        { entry: { name: 'Andara' } }, { entry: { name: 'Kethra' } },
      ]);
    }
  });

  it('shows a future-only target in the secondary list', async () => {
    const s = await setup();
    const state = await s.create('Andara', 'state');
    const capital = await s.create('Haven', 'place');
    expect((await s.connect('has-capital', state.id, capital.id, { start: at(50220), end: open })).status).toBe(201);
    expect((await s.view(state.id)).references['state.capital']).toMatchObject({
      current: [],
      others: [{ entry: { name: 'Haven' } }],
    });
  });

  it('selects the capital at the Present month', async () => {
    const s = await setup();
    const state = await s.create('Andara', 'state');
    const varn = await s.create('Varn', 'place');
    const vesper = await s.create('Vesper', 'place');
    const haven = await s.create('Haven', 'place');
    const capital = (target: string, timeSpan: TimeSpan) => s.connect('has-capital', state.id, target, timeSpan);
    expect((await capital(varn.id, { start: unknown, end: at('2.50214') })).status).toBe(201);
    expect((await capital(vesper.id, { start: at('2.50214'), end: at('6.50214') })).status).toBe(201);
    expect((await capital(haven.id, { start: at('6.50214'), end: open })).status).toBe(201);
    expect((await s.call('PATCH', s.base, { present: '3.50214' })).status).toBe(200);
    expect((await s.view(state.id)).references['state.capital']).toMatchObject({
      current: [{ entry: { name: 'Vesper' } }],
      others: [{ entry: { name: 'Varn' } }, { entry: { name: 'Haven' } }],
    });
  });

  it('updates Network lines when the Present moves to another month in the same year', async () => {
    const s = await setup();
    const source = await s.create('Mara');
    const fleet = await s.create('Fleet', 'organization');
    const member = await s.connect('member-of', source.id, fleet.id, { start: unknown, end: at('2.50214') });
    expect(member.status).toBe(201);
    const lines = async () => {
      const { status, body } = await s.call('GET', `${s.base}/entries/${source.id}/network`);
      expect(status).toBe(200);
      return (body as EntryNeighborhood).lines;
    };
    expect((await s.call('PATCH', s.base, { present: '2.50214' })).status).toBe(200);
    expect(await lines()).toMatchObject([{ id: member.body.id, appliesAtPresent: true }]);
    expect((await s.call('PATCH', s.base, { present: '3.50214' })).status).toBe(200);
    expect(await lines()).toMatchObject([{ id: member.body.id, appliesAtPresent: false }]);
  });
});

it('migrates an M2 World to the current version with its Present and Relations intact', async () => {
  const s = testServer();
  const path = join(s.worldsDir, 'M2');
  mkdirSync(path);
  const original = '2026-12-01T10:00:00.000Z';
  const edited = '2026-12-02T10:00:00.000Z';
  writeLegacyWorld(join(path, 'world.sqlite'), 7, (db) => {
    db.prepare(`INSERT INTO world VALUES (1, 'legacy', 'M2', 'GZ', 50214, 'Mara', ?, ?)`).run(original, edited);
    const entry = db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
      VALUES (?, ?, ?, ?, 'Mara', ?, 'Jonas')`);
    entry.run('state', 'state', 'Andara', original, edited);
    entry.run('city', 'place', 'Varn', original, edited);
    entry.run('mother', 'character', 'Mara', original, edited);
    entry.run('child', 'character', 'Kira', original, edited);
    const relation = db.prepare(`INSERT INTO relation (id, type_id, source_id, target_id, certainty, role, parentage, created_at, created_by, updated_at, updated_by)
      VALUES (?, ?, ?, ?, 'rumor', ?, ?, ?, 'Mara', ?, 'Jonas')`);
    relation.run('old-capital', 'has-capital', 'state', 'city', '', null, original, edited);
    relation.run('old-parent', 'parent-of', 'mother', 'child', 'Guardian', 'adopted', original, edited);
  });
  await s.call('PUT', '/api/app/author', { name: 'Jonas' });
  expect(await s.call('POST', '/api/worlds/open', { path })).toMatchObject({
    status: 200, body: { present: at(50214).date },
  });
  expect(schemaVersion(s.worlds.db('legacy'))).toBe(MIGRATIONS.length);
  const base = '/api/worlds/legacy';
  const metadata = { certainty: 'rumor', timeSpan: null, createdAt: original, createdBy: 'Mara', updatedAt: edited, updatedBy: 'Jonas' };
  const capital = await s.call('GET', `${base}/entries/state/connections`);
  expect(capital.body.references['state.capital']).toMatchObject({
    current: [{ relation: { ...metadata, id: 'old-capital' }, entry: { id: 'city', name: 'Varn' } }], others: [],
  });
  expect((await s.call('GET', `${base}/entries/child/relations`)).body).toMatchObject([
    { ...metadata, id: 'old-parent', role: 'Guardian', parentage: 'adopted' },
  ]);
  const types = (await s.call('GET', `${base}/relation-types`)).body.types;
  expect(types).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'has-capital', singleTarget: true, relationCount: 1 }),
    expect.objectContaining({ id: 'parent-of', noCycles: true, relationCount: 1 }),
  ]));
});
