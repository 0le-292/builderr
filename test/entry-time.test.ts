import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS } from '../src/server/db/migrations';
import { parseWorldDate } from '../src/shared/calendar';
import type { DateBoundary, TimeSpan } from '../src/shared/time-span';
import { testServer, worldServer } from './helpers';

function exact(text: string): DateBoundary {
  const date = parseWorldDate(text);
  if ('error' in date) throw new Error(`${text}: ${date.error}`);
  return { kind: 'date', date: date.value, precision: 'exact' };
}

const lifespan: TimeSpan = { start: { ...exact('50161'), precision: 'circa' }, end: { kind: 'open' } };

describe('Entry Time Spans through the internal server', () => {
  it('sets, reads, changes and removes a Time Span, and records the Author of each change', async () => {
    const s = await worldServer('Mara');
    const entry = await s.create('Ilya');
    const path = `${s.base}/entries/${entry.id}`;
    expect(entry.timeSpan).toBeNull();

    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect(await s.call('PUT', `${path}/time-span`, lifespan)).toMatchObject({
      status: 200, body: { timeSpan: lifespan, updatedBy: 'Jonas' },
    });
    expect((await s.call('GET', path)).body.timeSpan).toEqual(lifespan);

    await s.call('PUT', '/api/app/author', { name: 'Mara' });
    expect((await s.call('PUT', `${path}/time-span`, lifespan)).body.updatedBy).toBe('Jonas');
    const changed = { start: lifespan.start, end: exact('12.3.50300 10:15') };
    expect((await s.call('PUT', `${path}/time-span`, changed)).body)
      .toMatchObject({ timeSpan: changed, updatedBy: 'Mara' });

    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect(await s.call('DELETE', `${path}/time-span`)).toMatchObject({
      status: 200, body: { timeSpan: null, updatedBy: 'Jonas' },
    });
    expect((await s.call('GET', path)).body).toMatchObject({ timeSpan: null, updatedBy: 'Jonas', createdBy: 'Mara' });
  });

  it.each(['character', 'organization', 'state'] as const)('requires an end for %s and accepts unknown boundaries', async (type) => {
    const s = await worldServer();
    const entry = await s.create('Unknown history', type);
    const path = `${s.base}/entries/${entry.id}/time-span`;
    expect((await s.call('PUT', path, { start: exact('1000') })).body.error.code).toBe('date_invalid');
    const span = { start: { kind: 'unknown' }, end: { kind: 'unknown' } };
    expect(await s.call('PUT', path, span)).toMatchObject({ status: 200, body: { timeSpan: span } });
  });

  it('lets an Event switch between a single date and a range with mixed granularity', async () => {
    const s = await worldServer();
    const entry = await s.create('Siege', 'event');
    const path = `${s.base}/entries/${entry.id}`;
    const single = { start: exact('50184') };
    const range = {
      start: { kind: 'date', precision: 'between', date: exact('3.50184').date, date2: exact('4.3.50184 11:15').date },
      end: { kind: 'unknown' },
    };
    expect((await s.call('PUT', `${path}/time-span`, single)).body.timeSpan).toEqual(single);
    expect((await s.call('PUT', `${path}/time-span`, range)).body.timeSpan).toEqual(range);
    expect((await s.call('GET', path)).body.timeSpan).toEqual(range);
    expect((await s.call('PUT', `${path}/time-span`, single)).body.timeSpan).toEqual(single);
  });

  it('decides eligibility by Base Type, including for own types', async () => {
    const s = await worldServer();
    const result = await s.call('POST', `${s.base}/types`, { baseType: 'character', name: 'Pilot' });
    const pilot = result.body.types.find((type: { name: string }) => type.name === 'Pilot');
    const allowed = await s.create('Ilya', pilot.id);
    expect((await s.call('PUT', `${s.base}/entries/${allowed.id}/time-span`, lifespan)).status).toBe(200);
    const denied = await s.create('Homeworld', 'place');
    const path = `${s.base}/entries/${denied.id}/time-span`;
    expect(await s.call('PUT', path, lifespan)).toEqual({ status: 400, body: { error: { code: 'time_not_allowed' } } });
    expect(await s.call('DELETE', path)).toEqual({ status: 400, body: { error: { code: 'time_not_allowed' } } });
  });

  it.each([
    ['3.50214', '50214'],
    ['12.3.50214', '3.50214'],
    ['31.12.-1 23:59', '31.12.-1'],
  ])('accepts a span from %s to %s in the same coarser period and saves both dates as given', async (start, end) => {
    const s = await worldServer();
    const entry = await s.create('Ilya');
    const span = { start: exact(start), end: exact(end) };
    expect(await s.call('PUT', `${s.base}/entries/${entry.id}/time-span`, span)).toMatchObject({
      status: 200, body: { timeSpan: span },
    });
  });

  it.each([
    [{ start: exact('12.3.50214'), end: exact('2.50214') }, 'time_span_end_before_start'],
    [{ start: exact('50214'), end: exact('50213') }, 'time_span_end_before_start'],
    [{ start: exact('12.3.50214 14:01'), end: exact('12.3.50214 14:00') }, 'time_span_end_before_start'],
    [{ start: { ...exact('50214'), precision: 'between', date2: exact('50213').date }, end: { kind: 'open' } }, 'date_invalid'],
    [{ start: { ...exact('50214'), precision: 'between', date2: exact('50214').date }, end: { kind: 'open' } }, 'date_invalid'],
    [{ start: { ...exact('50214'), precision: 'between' }, end: { kind: 'open' } }, 'date_invalid'],
    [{ start: { ...exact('50214'), date: '31.2.50214' }, end: { kind: 'open' } }, 'date_invalid'],
    [{ start: { ...exact('50214'), date: { ...exact('50214').date, value: exact('50214').date.value + 60 } }, end: { kind: 'open' } }, 'date_invalid'],
    [{ start: { ...exact('50214'), date: { granularity: 'year', value: 8e15 } }, end: { kind: 'open' } }, 'date_out_of_range'],
    [{ start: { kind: 'open' }, end: { kind: 'unknown' } }, 'date_invalid'],
  ])('rejects invalid Time Spans with %j → %s', async (invalid, code) => {
    const s = await worldServer();
    const entry = await s.create('Ilya');
    const path = `${s.base}/entries/${entry.id}`;
    await s.call('PUT', `${path}/time-span`, lifespan);
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    expect(await s.call('PUT', `${path}/time-span`, invalid)).toEqual({ status: 400, body: { error: { code } } });
    expect((await s.call('GET', path)).body).toMatchObject({ timeSpan: lifespan, updatedBy: 'Mara' });
  });
});

it('opens an M2 world with its Entries, values, text and Relations intact and Undated', async () => {
  const s = testServer();
  const path = join(s.worldsDir, 'Old');
  mkdirSync(path);
  const old = new DatabaseSync(join(path, 'world.sqlite'), { enableForeignKeyConstraints: false });
  const time = '2026-12-01T10:00:00.000Z';
  const text = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Navy pilot' }] }] };
  try {
    MIGRATIONS.slice(0, 7).forEach((migrate) => migrate(old));
    old.exec('PRAGMA user_version = 7');
    old.exec('PRAGMA foreign_keys = ON');
    old.prepare(`INSERT INTO world VALUES (1, 'old', 'Old', 'GZ', 50214, 'Mara', ?, ?)`).run(time, time);
    const entry = old.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by)
                               VALUES (?, ?, ?, ?, 'Mara', ?, 'Mara')`);
    entry.run('ilya', 'character', 'Ilya', time, time);
    entry.run('navy', 'organization', 'Navy', time, time);
    old.prepare('INSERT INTO entry_alias VALUES (?, 0, ?)').run('ilya', 'Ashen Pilot');
    old.prepare('INSERT INTO entry_text VALUES (?, ?, ?)').run('ilya', JSON.stringify(text), 'Navy pilot');
    old.prepare('INSERT INTO field_value VALUES (?, ?, ?)').run('ilya', 'character.title', '"Captain"');
    old.prepare(`INSERT INTO relation (id, type_id, source_id, target_id, role, created_at, created_by, updated_at, updated_by)
                 VALUES ('membership', 'member-of', 'ilya', 'navy', 'Pilot', ?, 'Mara', ?, 'Mara')`).run(time, time);
  } finally {
    old.close();
  }

  await s.call('PUT', '/api/app/author', { name: 'Mara' });
  expect(await s.call('POST', '/api/worlds/open', { path })).toMatchObject({ status: 200, body: { id: 'old', presentYear: 50214, eraSuffix: 'GZ' } });
  const base = '/api/worlds/old/entries';
  expect((await s.call('GET', `${base}/ilya`)).body).toMatchObject({
    name: 'Ilya', aliases: ['Ashen Pilot'], text, values: { 'character.title': 'Captain' }, timeSpan: null, updatedAt: time,
  });
  expect((await s.call('GET', `${base}/navy`)).body).toMatchObject({ name: 'Navy', timeSpan: null });
  expect((await s.call('GET', `${base}/ilya/relations`)).body).toMatchObject([{ id: 'membership', targetId: 'navy', role: 'Pilot' }]);
  expect((await s.call('PUT', `${base}/ilya/time-span`, lifespan)).body.timeSpan).toEqual(lifespan);
});
