import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { NetworkView } from '../src/shared/api';
import { NETWORK_VIEWS_MAX, NetworkViewStore } from '../src/server/network-views';
import { tempDir, worldServer } from './helpers';

const view = (extra: Partial<NetworkView> = {}): NetworkView => ({
  unfolded: ['kira', 'rebellion'],
  filter: { hideUncertain: true, groupIds: ['family'], mentions: false },
  positions: { kira: { x: 0, y: 0, fixed: false }, rebellion: { x: 120.5, y: -40, fixed: true } },
  ...extra,
});

describe('Network view: remembered across restarts (Issue #53)', () => {
  it('gives nothing for a Network never left, then what was saved, also to a new server on the same installation', async () => {
    const s = await worldServer();
    const kira = await s.create('Kira');
    const url = `${s.base}/entries/${kira.id}/network-view`;
    expect((await s.call('GET', url)).body).toBeNull();

    const saved = view({ unfolded: [kira.id] });
    expect((await s.call('PUT', url, saved)).status).toBe(204);
    expect((await s.call('GET', url)).body).toEqual(saved);

    // A restart: a new store on the same folder reads the same file.
    const again = new NetworkViewStore(join(s.appDataDir, 'network-views'));
    expect(again.get(s.world.id, kira.id)).toEqual(saved);
  });

  it('refuses broken input and keeps the World file out of it', async () => {
    const s = await worldServer();
    const kira = await s.create('Kira');
    const url = `${s.base}/entries/${kira.id}/network-view`;
    for (const bad of [
      { ...view(), unfolded: 'kira' },
      { ...view(), filter: { hideUncertain: 'yes', groupIds: null, mentions: false } },
      { ...view(), filter: { hideUncertain: true, groupIds: 'family', mentions: false } },
      // The form up to M12: read from old files, but no program sends it anymore.
      { ...view(), filter: { hideUncertain: true, groupId: 'family', mentions: false } },
      { ...view(), positions: { kira: { x: Number.MAX_VALUE, y: 0, fixed: false } } },
      { ...view(), positions: { '../evil': { x: 0, y: 0, fixed: false } } },
    ]) {
      expect((await s.call('PUT', url, bad)).status).toBe(400);
    }
    expect((await s.call('GET', '/api/worlds/not-open/entries/x/network-view')).status).toBe(404);
  });

  it('converts Networks saved with one group (up to M12) when it reads them', () => {
    const dir = tempDir();
    const saved = (entryId: string, filter: object) => ({ entryId, view: { unfolded: [entryId], positions: {}, filter: { hideUncertain: false, mentions: true, ...filter } } });
    writeFileSync(join(dir, 'world-1.json'), JSON.stringify({ version: 1, views: [
      saved('one', { groupId: 'family' }), saved('all', { groupId: null }), saved('several', { groupIds: ['diplomacy', 'economy'] }), saved('broken', {}),
    ] }));
    const store = new NetworkViewStore(dir);
    const groups = (entryId: string) => store.get('world-1', entryId)?.filter;
    expect(groups('one')).toEqual({ hideUncertain: false, groupIds: ['family'], mentions: true });
    expect(groups('all')).toEqual({ hideUncertain: false, groupIds: null, mentions: true });
    expect(groups('several')).toEqual({ hideUncertain: false, groupIds: ['diplomacy', 'economy'], mentions: true });
    expect(store.get('world-1', 'broken')).toBeNull();
  });

  it('forgets the Network left longest ago once too many are kept', () => {
    const store = new NetworkViewStore(tempDir());
    for (let i = 0; i <= NETWORK_VIEWS_MAX; i++) store.set('world-1', `entry-${i}`, view());
    expect(store.get('world-1', 'entry-0')).toBeNull();
    expect(store.get('world-1', `entry-${NETWORK_VIEWS_MAX}`)).not.toBeNull();
    // Leaving a Network again makes it the newest.
    store.set('world-1', 'entry-1', view());
    store.set('world-1', 'entry-x', view());
    expect(store.get('world-1', 'entry-1')).not.toBeNull();
    expect(store.get('world-1', 'entry-2')).toBeNull();
  });

  it('starts empty from a damaged file and never writes outside its folder', () => {
    const dir = tempDir();
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'world-1.json'), '{ not json');
    const store = new NetworkViewStore(dir);
    expect(store.get('world-1', 'kira')).toBeNull();
    store.set('world-1', 'kira', view());
    expect(store.get('world-1', 'kira')).toEqual(view());
    store.set('../outside', 'kira', view());
    expect(store.get('../outside', 'kira')).toBeNull();
  });
});
