import { describe, expect, it } from 'vitest';
import type { NewRelationInput, Timeline, WorldRelationTypes, WorldTypes } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import type { DateBoundary, DatePrecision, TimeSpan } from '../src/shared/time-span';
import { worldServer } from './helpers';

function date(text: string, precision: Exclude<DatePrecision, 'between'> = 'exact'): DateBoundary {
  const parsed = parseWorldDate(text);
  if ('error' in parsed) throw new Error(`${text}: ${parsed.error}`);
  return { kind: 'date', date: parsed.value, precision };
}

async function setup() {
  const s = await worldServer();
  const dated = async (name: string, type: string, span: TimeSpan) => {
    const entry = await s.create(name, type);
    const result = await s.call('PUT', `${s.base}/entries/${entry.id}/time-span`, span);
    expect(result.status).toBe(200);
    return entry;
  };
  const timeline = async (highlight?: string): Promise<Timeline> => {
    const result = await s.call('GET', `${s.base}/timeline${highlight ? `?highlight=${highlight}` : ''}`);
    expect(result.status).toBe(200);
    return result.body;
  };
  const names = (t: Timeline) => Object.fromEntries(t.groups.map((g) => [
    g.id,
    g.rows.map((row) => (row.kind === 'entry' ? row.entry.name : `${row.relation.source.name} > ${row.relation.target.name}`)),
  ]));
  const catalog = async (): Promise<WorldRelationTypes> => (await s.call('GET', `${s.base}/relation-types`)).body;
  const connect = async (type: string, sourceId: string, targetId: string, options: Partial<NewRelationInput> = {}) => {
    const typeId = (await catalog()).types.find((ty) => ty.key === type)!.id;
    const result = await s.call('POST', `${s.base}/relations`, { typeId, sourceId, targetId, ...options });
    expect(result.status).toBe(201);
    return result.body as { id: string };
  };
  return { ...s, dated, timeline, names, catalog, connect };
}

describe('Timeline from the internal server', () => {
  it('groups dated Entries by Base Type, own types included, and sorts them by their start', async () => {
    const s = await setup();
    const types: WorldTypes = (await s.call('POST', `${s.base}/types`, { name: 'Battle', baseType: 'event' })).body;
    const battle = types.types.find((ty) => ty.name === 'Battle')!;

    const harlan = await s.dated('Harlan', 'character', { start: date('50098'), end: date('50170') });
    await s.dated('Ilya', 'character', { start: date('50161', 'circa'), end: { kind: 'open' } });
    // Unknown start: placed by its known end.
    await s.dated('Dace', 'character', { start: { kind: 'unknown' }, end: date('50150') });
    // Nothing known: last in its group.
    await s.dated('Orla', 'character', { start: { kind: 'unknown' }, end: { kind: 'unknown' } });
    await s.dated('Aren', 'character', { start: date('50128'), end: date('50179') });
    await s.dated('Lane Wars', 'event', {
      start: { kind: 'date', precision: 'between', date: date('50175').date, date2: date('50177').date },
      end: date('50189'),
    });
    await s.dated('Siege of Halcyon Gate', battle.id, { start: date('50184') });
    await s.dated('Free Lanes Compact', 'organization', { start: date('50171'), end: { kind: 'open' } });
    await s.dated('Kethran Empire', 'state', { start: date('49800'), end: { kind: 'unknown' } });

    const present = date('12.3.50214').date;
    expect((await s.call('PATCH', s.base, { present: '12.3.50214' })).status).toBe(200);
    const t = await s.timeline();
    expect(t.present).toEqual(present);
    expect(t.groups.map((g) => g.id)).toEqual(['events', 'lifespans', 'organizations-states', 'relations']);
    expect(s.names(t)).toEqual({
      events: ['Lane Wars', 'Siege of Halcyon Gate'],
      lifespans: ['Harlan', 'Aren', 'Dace', 'Ilya', 'Orla'],
      'organizations-states': ['Kethran Empire', 'Free Lanes Compact'],
      relations: [],
    });
    expect(t.groups[1]!.rows[0]).toEqual({
      kind: 'entry',
      entry: { id: harlan.id, typeId: 'character', name: 'Harlan' },
      timeSpan: { start: date('50098'), end: date('50170') },
    });
    const siege = t.groups[0]!.rows[1]!;
    expect(siege.kind === 'entry' && siege.entry.typeId).toBe(battle.id);
  });

  it('lists Undated Characters, Events, Organizations and States by name, and leaves out the Trash', async () => {
    const s = await setup();
    await s.create('Orla', 'character');
    await s.create('The Drowned Fleet', 'event');
    await s.create('Ashen Choir', 'organization');
    await s.create('Kethra IV', 'place');
    await s.create('Note on the war', 'note');
    const gone = await s.create('Forgotten', 'state');
    const goneDated = await s.dated('Old war', 'event', { start: date('50000') });
    await s.call('POST', `${s.base}/entries/${gone.id}/trash`);
    await s.call('POST', `${s.base}/entries/${goneDated.id}/trash`);

    const t = await s.timeline();
    expect(t.undated.map((entry) => entry.name)).toEqual(['Ashen Choir', 'Orla', 'The Drowned Fleet']);
    expect(t.undated[0]).toEqual({ id: expect.any(String), typeId: 'organization', name: 'Ashen Choir' });
    expect(s.names(t)).toEqual({ events: [], lifespans: [], 'organizations-states': [], relations: [] });
  });

  it('says which Events an Entry took part in, for highlighting it', async () => {
    const s = await setup();
    const { connect } = s;
    const ilya = await s.dated('Ilya', 'character', { start: date('50161'), end: { kind: 'open' } });
    const kael = await s.create('Kael');
    const siege = await s.dated('Siege', 'event', { start: date('50184') });
    const treaty = await s.create('Treaty', 'event');
    const raid = await s.dated('Raid', 'event', { start: date('50190') });
    const burned = await s.dated('Burning', 'event', { start: date('50150') });
    const home = await s.create('Kethra IV', 'place');
    await connect('took-part-in', ilya.id, siege.id, { certainty: 'rumor' });
    await connect('took-part-in', ilya.id, treaty.id);
    await connect('took-part-in', ilya.id, burned.id);
    await connect('took-part-in', kael.id, raid.id);
    await connect('comes-from', ilya.id, home.id);
    await s.call('POST', `${s.base}/entries/${burned.id}/trash`);

    const t = await s.timeline(ilya.id);
    expect(t.highlight).toEqual({ entryId: ilya.id, name: 'Ilya', eventIds: expect.arrayContaining([siege.id, treaty.id]), relationIds: [] });
    expect(t.highlight!.eventIds).toHaveLength(2);
    expect((await s.timeline(siege.id)).highlight).toEqual({ entryId: siege.id, name: 'Siege', eventIds: [], relationIds: [] });
    // An Entry without a time of its own can be highlighted too; its name comes along (#62).
    expect((await s.timeline(home.id)).highlight).toEqual({ entryId: home.id, name: 'Kethra IV', eventIds: [], relationIds: [] });

    await s.call('POST', `${s.base}/entries/${kael.id}/trash`);
    expect((await s.timeline(kael.id)).highlight).toBeNull();
    expect((await s.timeline('no-such-entry')).highlight).toBeNull();
    expect((await s.timeline()).highlight).toBeNull();
  });

  it('shows Relations with a Time Span as their own group, sorted like the others, with their Certainty', async () => {
    const s = await setup();
    const ilya = await s.create('Ilya Corrin');
    const neri = await s.create('Neri Asko');
    const aren = await s.create('Aren Corrin');
    const navy = await s.create('Kethran Navy', 'organization');
    const compact = await s.create('Free Lanes Compact', 'organization');
    const choir = await s.create('Ashen Choir', 'organization');
    const gone = await s.create('Forgotten Guild', 'organization');

    const navySpan: TimeSpan = { start: date('50179'), end: date('50184') };
    const membership = await s.connect('member-of', ilya.id, navy.id, { timeSpan: navySpan });
    await s.connect('member-of', ilya.id, compact.id, { timeSpan: { start: date('50185'), end: { kind: 'open' } }, certainty: 'rumor' });
    // Left and joined again: two rows.
    await s.connect('member-of', ilya.id, navy.id, { timeSpan: { start: date('50190'), end: { kind: 'open' } } });
    // Unknown start sorts by its known end.
    await s.connect('member-of', aren.id, navy.id, { timeSpan: { start: { kind: 'unknown' }, end: date('50180') } });
    // Nothing known: last.
    await s.connect('married-to', ilya.id, neri.id, { timeSpan: { start: { kind: 'unknown' }, end: { kind: 'unknown' } }, certainty: 'disputed' });
    // Timeless: not on the Timeline.
    await s.connect('member-of', aren.id, choir.id);
    // To an Entry in the Trash: not on the Timeline.
    await s.connect('member-of', aren.id, gone.id, { timeSpan: { start: date('50100'), end: date('50110') } });
    await s.call('POST', `${s.base}/entries/${gone.id}/trash`);
    // From an Entry in the Trash: not on the Timeline either.
    const ghost = await s.create('Ghost');
    await s.connect('member-of', ghost.id, navy.id, { timeSpan: { start: date('50100'), end: date('50110') } });
    await s.call('POST', `${s.base}/entries/${ghost.id}/trash`);

    const t = await s.timeline();
    expect(s.names(t).relations).toEqual([
      'Ilya Corrin > Kethran Navy',
      'Aren Corrin > Kethran Navy',
      'Ilya Corrin > Free Lanes Compact',
      'Ilya Corrin > Kethran Navy',
      // Two-way Relations keep their stored order; the interface writes them as they come.
      expect.stringMatching(/^(Ilya Corrin > Neri Asko|Neri Asko > Ilya Corrin)$/),
    ]);
    const relations = t.groups.find((g) => g.id === 'relations')!.rows;
    const memberOf = (await s.catalog()).types.find((ty) => ty.key === 'member-of')!;
    expect(relations[0]).toEqual({
      kind: 'relation',
      relation: {
        id: membership.id,
        type: { id: memberOf.id, key: 'member-of', forwardName: null, backwardName: null },
        source: { id: ilya.id, typeId: 'character', name: 'Ilya Corrin' },
        target: { id: navy.id, typeId: 'organization', name: 'Kethran Navy' },
        certainty: 'confirmed',
      },
      timeSpan: navySpan,
    });
    expect(relations.map((row) => row.kind === 'relation' && row.relation.certainty)).toEqual(['confirmed', 'confirmed', 'rumor', 'confirmed', 'disputed']);
    // Relations alone do not make anyone dated.
    expect(t.undated.map((entry) => entry.name)).toContain('Ilya Corrin');
  });

  it('highlights the Relations with a Time Span of an Entry, on either side', async () => {
    const s = await setup();
    const ilya = await s.create('Ilya Corrin');
    const neri = await s.create('Neri Asko');
    const navy = await s.create('Kethran Navy', 'organization');
    const gone = await s.create('Forgotten Guild', 'organization');
    const span: TimeSpan = { start: date('50185'), end: { kind: 'open' } };
    const member = await s.connect('member-of', ilya.id, navy.id, { timeSpan: span });
    const partner = await s.connect('partner-of', neri.id, ilya.id, { timeSpan: span });
    await s.connect('member-of', neri.id, navy.id, { timeSpan: span });
    await s.connect('comes-from', ilya.id, (await s.create('Kethra IV', 'place')).id);
    await s.connect('member-of', ilya.id, gone.id, { timeSpan: { start: date('50100'), end: date('50110') } });
    await s.call('POST', `${s.base}/entries/${gone.id}/trash`);

    const highlight = (await s.timeline(ilya.id)).highlight!;
    expect([...highlight.relationIds].sort()).toEqual([member.id, partner.id].sort());
    expect((await s.timeline(navy.id)).highlight!.relationIds).toHaveLength(2);
  });
});
