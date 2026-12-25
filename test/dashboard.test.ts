import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { activityCalendar, activityDateFormat } from '../src/server/dashboard';
import { recordChange } from '../src/server/change-log';
import { DASHBOARD_DEFAULTS, type NeedsWork, type RecentlyEdited } from '../src/shared/dashboard';
import { testServer, worldServer } from './helpers';

async function dashboardWorld() {
  const s = await worldServer('Mara');
  return {
    ...s,
    getDashboard: (path: string) => s.call('GET', `${s.base}/dashboard/${path}`),
    trash: (id: string) => s.call('POST', `${s.base}/entries/${id}/trash`),
    setText: (id: string, ...content: unknown[]) => s.call('PUT', `${s.base}/entries/${id}/text`, {
      text: { type: 'doc', content: [{ type: 'paragraph', content }] },
    }),
    db: s.worlds.db(s.world.id),
    mara: s.settings.author().id,
  };
}

describe('Dashboard data', () => {
  it('keeps local day keys across daylight saving and pads years to four digits', () => {
    const berlin = activityDateFormat('Europe/Berlin');
    expect(berlin(new Date('2026-03-28T22:30:00Z'))).toBe('2026-03-28');
    expect(berlin(new Date('2026-03-29T22:30:00Z'))).toBe('2026-03-30');
    expect(activityDateFormat('UTC')(new Date('0099-02-03T00:00:00Z'))).toBe('0099-02-03');
  });

  it('groups consecutive visible edits, uses current names and pages by groups', async () => {
    const s = await dashboardWorld();
    await s.switchAuthor('Ilya');
    const station = await s.create('Station');
    const moon = await s.create('Moon');
    const wreck = await s.create('Wreck');
    const ruins = await s.create('Ruins');
    await s.trash(wreck.id);
    await s.trash(ruins.id);
    await s.call('DELETE', `${s.base}/trash/${ruins.id}`);
    const ilya = (s.db.prepare("SELECT id FROM author_list WHERE name = 'Ilya'").get()!.id) as string;
    await s.call('PUT', '/api/app/author', { name: 'Avery' });
    s.db.exec('DELETE FROM change_log');

    const at = (second: number) => new Date(Date.UTC(2026, 11, 12, 12, 0, second)).toISOString();
    recordChange(s.db, ilya, 'rename', station.id, at(1));
    recordChange(s.db, s.mara, 'text', station.id, at(2));
    recordChange(s.db, ilya, 'text', station.id, at(3));
    recordChange(s.db, ilya, 'settings', null, at(4));
    recordChange(s.db, ilya, 'trash', station.id, at(5));
    recordChange(s.db, ilya, 'relation', station.id, at(6));
    recordChange(s.db, ilya, 'text', station.id, at(6));
    recordChange(s.db, ilya, 'delete_forever', station.id, at(7));
    recordChange(s.db, ilya, 'text', wreck.id, at(8));
    recordChange(s.db, ilya, 'text', ruins.id, at(9));

    expect((await s.getDashboard('recently-edited')).body).toMatchObject({
      rows: [
        { entryId: station.id, entryName: 'Station', authorId: ilya, authorName: 'Avery', changedAt: at(6), kinds: ['text', 'relation'] },
        { entryId: station.id, authorId: s.mara, changedAt: at(2), kinds: ['text'] },
        { entryId: station.id, authorId: ilya, changedAt: at(1), kinds: ['rename'] },
      ],
      nextCursor: null,
    });

    for (let second = 10; second < 31; second++) {
      recordChange(s.db, ilya, 'field', second % 2 ? station.id : moon.id, at(second));
    }
    const first = (await s.getDashboard('recently-edited')).body;
    recordChange(s.db, ilya, 'rename', station.id, at(31));
    const second = (await s.getDashboard(`recently-edited?after=${encodeURIComponent(first.nextCursor)}`)).body;
    expect(first.rows).toHaveLength(20);
    expect(first.rows.at(-1)).toMatchObject({ entryId: station.id, changedAt: at(11) });
    expect(second.rows.map(({ changedAt }: RecentlyEdited) => changedAt)).toEqual([at(10), at(6), at(2), at(1)]);
    expect(second.nextCursor).toBeNull();
    expect((await s.getDashboard('recently-edited?after=invalid')).status).toBe(400);
  });

  it('counts distinct Entries per author and day in the program time zone, including deleted Entries', async () => {
    const s = await dashboardWorld();
    await s.switchAuthor('Ilya');
    const station = await s.create('Station');
    const ruins = await s.create('Ruins');
    await s.trash(ruins.id);
    await s.call('DELETE', `${s.base}/trash/${ruins.id}`);
    const ilya = s.db.prepare("SELECT id FROM author_list WHERE name = 'Ilya'").get()!.id as string;
    s.db.exec('DELETE FROM change_log');

    recordChange(s.db, ilya, 'text', station.id, '2026-03-01T06:59:00.000Z'); // Feb 28 in Los Angeles
    recordChange(s.db, ilya, 'field', station.id, '2026-03-01T07:59:00.000Z');
    recordChange(s.db, s.mara, 'text', station.id, '2026-03-01T07:59:00.000Z');
    recordChange(s.db, ilya, 'delete_forever', ruins.id, '2026-03-01T07:59:00.000Z');
    recordChange(s.db, s.mara, 'settings', 'ignored', '2026-03-01T07:59:00.000Z');
    recordChange(s.db, s.mara, 'text', null, '2026-03-01T07:59:00.000Z');
    recordChange(s.db, s.mara, 'text', station.id, '2026-03-01T08:00:00.000Z'); // March 1

    const now = new Date('2026-05-31T12:00:00.000Z');
    const format = activityDateFormat('America/Los_Angeles');
    expect(activityCalendar(s.db, 3, format, now)).toEqual({
      from: '2026-02-23', // whole weeks: the Monday before February 28
      through: '2026-05-31',
      days: [
        { date: '2026-02-28', entryCount: 2, authors: [
          { authorId: ilya, authorName: 'Ilya', entryCount: 2 },
          { authorId: s.mara, authorName: 'Mara', entryCount: 1 },
        ] },
        { date: '2026-03-01', entryCount: 1, authors: [{ authorId: s.mara, authorName: 'Mara', entryCount: 1 }] },
      ],
    });
    expect(activityCalendar(s.db, 6, format, now).from).toBe('2025-11-24');
    expect(activityCalendar(s.db, 12, format, now).from).toBe('2025-05-26');
    expect(activityCalendar(s.db, 3, activityDateFormat('UTC'), now).days).toHaveLength(1);
    expect((await s.getDashboard('activity-calendar?months=4')).status).toBe(400);
    expect((await s.getDashboard('activity-calendar?timeZone=not-a-zone')).status).toBe(400);
  });

  it('counts active Entries, Relations and Events and reports both Needs Work reasons', async () => {
    const s = await dashboardWorld();
    const source = await s.create('Source');
    const target = await s.create('Target');
    const related = await s.create('Related');
    const trashed = await s.create('Trashed', 'event');
    const note = await s.create('Note', 'note');
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Battle', baseType: 'event' })).body;
    const battle = types.types.find((type: { name: string }) => type.name === 'Battle');
    const unconnected = await s.create('Unconnected', battle.id);

    expect((await s.setText(source.id, { type: 'mention', attrs: { id: target.id, mentionSuggestionChar: '@' } })).status).toBe(200);
    expect((await s.setText(unconnected.id, { type: 'text', text: '   ' })).status).toBe(200);
    const relationTypes = (await s.call('GET', `${s.base}/relation-types`)).body.types;
    const relation = relationTypes.find((type: { key: string }) => type.key === 'successor-of');
    for (const [sourceId, targetId] of [[related.id, target.id], [related.id, trashed.id]]) {
      expect((await s.call('POST', `${s.base}/relations`, { typeId: relation.id, sourceId, targetId })).status).toBe(201);
    }
    await s.trash(trashed.id);
    expect((await s.getDashboard('counts')).body).toEqual({ entries: 5, relations: 1, events: 1 });

    s.db.prepare("UPDATE entry SET updated_at = '2026-12-31T00:00:00.000Z' WHERE id = ?").run(unconnected.id);
    const needs = (await s.getDashboard('needs-work')).body;
    expect(needs.rows[0]).toMatchObject({ entryId: unconnected.id, reasons: ['no_text', 'not_connected'] });
    expect(Object.fromEntries(needs.rows.map(({ entryId, reasons }: NeedsWork) => [entryId, reasons]))).toEqual({
      [unconnected.id]: ['no_text', 'not_connected'],
      [related.id]: ['no_text'],
      [target.id]: ['no_text'],
      [note.id]: ['no_text'],
    });
    // The incoming Mention is now the sole connection at its target.
    const relationId = s.db.prepare('SELECT id FROM relation WHERE target_id = ?').get(target.id)!.id!;
    await s.call('DELETE', `${s.base}/relations/${relationId}`);
    expect((await s.getDashboard('needs-work')).body.rows).toContainEqual(
      expect.objectContaining({ entryId: target.id, reasons: ['no_text'] }),
    );

    for (let i = 0; i < 20; i++) await s.create(`Entry ${i}`);
    const first = (await s.getDashboard('needs-work')).body;
    await s.trash(first.rows[1].entryId);
    const second = (await s.getDashboard(`needs-work?after=${encodeURIComponent(first.nextCursor)}`)).body;
    expect(first.rows).toHaveLength(20);
    expect(second.rows).toHaveLength(4);
    expect(second.nextCursor).toBeNull();
    expect(new Set([...first.rows, ...second.rows].map(({ entryId }: NeedsWork) => entryId)).size).toBe(24);

    await s.call('POST', `${s.base}/entries/${trashed.id}/restore`);
    // Give the restore a unique timestamp without depending on the clock resolution of the test runner.
    s.db.prepare("UPDATE change_log SET changed_at = '2027-01-01T00:00:00.000Z' WHERE entry_id = ? AND kind = 'restore'").run(trashed.id);
    expect((await s.getDashboard('needs-work')).body.rows[0]).toMatchObject({ entryId: trashed.id, updatedAt: '2027-01-01T00:00:00.000Z' });
  });
});

describe('Dashboard preferences', () => {
  it('loads older settings, falls back per field and persists valid choices', async () => {
    const s = testServer();
    expect((await s.call('GET', '/api/app')).body.dashboard).toEqual(DASHBOARD_DEFAULTS);
    const file = join(s.appDataDir, 'settings.json');
    writeFileSync(file, JSON.stringify({ theme: 'ink', dashboard: { hidden: ['unknown'], calendarMonths: 3 } }));
    const reopened = testServer(s.appDataDir);
    expect((await reopened.call('GET', '/api/app')).body).toMatchObject({
      theme: 'ink', dashboard: { hidden: ['needsWork'], calendarMonths: 3 },
    });
    const set = await reopened.call('PUT', '/api/app/dashboard', { hidden: ['counts'], calendarMonths: 5 });
    expect(set.body.dashboard).toEqual({ hidden: ['counts'], calendarMonths: 6 });
    await reopened.call('PUT', '/api/app/dashboard', { hidden: [], calendarMonths: 12 });
    expect((await testServer(s.appDataDir).call('GET', '/api/app')).body.dashboard).toEqual({ hidden: [], calendarMonths: 12 });
  });
});
