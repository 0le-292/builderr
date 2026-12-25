import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SEARCH_LIMIT, type SearchResult } from '../src/shared/api';
import { INLINE_IMAGE_NODE, type TextDoc, type TextNode } from '../src/shared/text';
import { openWorldDb } from '../src/server/db/world-db';
import { excerptOf, searchWorld } from '../src/server/search';
import { tempDir, worldServer, writeLegacyWorld } from './helpers';

const p = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
const txt = (text: string): TextNode => ({ type: 'text', text });
const at = (id: string): TextNode => ({ type: 'mention', attrs: { id, mentionSuggestionChar: '@' } });
const doc = (...content: TextNode[]): TextDoc => ({ type: 'doc', content });

async function setup() {
  const s = await worldServer();
  const search = async (q: string) => (await s.call('GET', `${s.base}/search?q=${encodeURIComponent(q)}`)).body as SearchResult;
  const names = async (q: string) => (await search(q)).hits.map((h) => h.entry.name);
  const write = (id: string, d: TextDoc) => s.call('PUT', `${s.base}/entries/${id}/text`, { text: d });
  return { ...s, search, names, write };
}

describe('search', () => {
  it('finds an entry by its Inline Image caption and updates the result when it is removed', async () => {
    const s = await setup();
    const port = await s.create('Port Vale', 'place');
    const image = { type: INLINE_IMAGE_NODE, attrs: { imageId: 'image-id', size: 'full', caption: 'Cargo quays below the cliff road' } };
    expect((await s.write(port.id, doc(p(txt('The coastal route.')), image))).status).toBe(200);
    expect((await s.search('cargo quays')).hits.map((h) => [h.entry.id, h.excerpt]))
      .toEqual([[port.id, image.attrs.caption]]);
    await s.write(port.id, doc(p(txt('The coastal route.'))));
    expect(await s.names('cargo quays')).toEqual([]);
  });

  it('finds entries by name, alias and text, ignoring case, accents and word borders', async () => {
    const s = await setup();
    const kethra = await s.create('Kéthra IV', 'place');
    await s.call('PATCH', `${s.base}/entries/${kethra.id}`, { aliases: ['The Red World'] });
    const ship = await s.create('Varn Dawn', 'vehicle');
    await s.write(ship.id, doc(p(txt('Ein altes Raumschiff.')), p(txt('Es landet über den Wolken von Kethra.'))));

    expect(await s.names('KETHRA')).toEqual(['Kéthra IV', 'Varn Dawn']);
    expect(await s.names('red world')).toEqual(['Kéthra IV']);
    expect(await s.names('schiff')).toEqual(['Varn Dawn']);
    expect(await s.names('uber wolken')).toEqual(['Varn Dawn']);
    expect(await s.names('nothing like this')).toEqual([]);
  });

  it('says where it found something', async () => {
    const s = await setup();
    const a = await s.create('Tesh Varo');
    await s.call('PATCH', `${s.base}/entries/${a.id}`, { aliases: ['The Smuggler'] });
    const b = await s.create('Port Hallow', 'place');
    await s.write(b.id, doc(p(txt('Docks.')), p(txt('Every smuggler of the sector meets here.'))));

    const hits = (await s.search('smuggler')).hits;
    expect(hits.map((h) => [h.entry.name, h.alias, h.excerpt])).toEqual([
      ['Tesh Varo', 'The Smuggler', null],
      ['Port Hallow', null, 'Every smuggler of the sector meets here.'],
    ]);
  });

  it('puts names first, then aliases, then texts', async () => {
    const s = await setup();
    const text = await s.create('Archive', 'note');
    await s.write(text.id, doc(p(txt('Notes about the Iron Fleet.'))));
    const alias = await s.create('Navy of Varn', 'organization');
    await s.call('PATCH', `${s.base}/entries/${alias.id}`, { aliases: ['Iron Fleet'] });
    await s.create('Second Iron Fleet', 'organization');
    await s.create('Iron Fleet', 'organization');

    expect(await s.names('iron fleet')).toEqual(['Iron Fleet', 'Second Iron Fleet', 'Navy of Varn', 'Archive']);

    // A whole word at the start beats the start of a longer word.
    await s.create('Kethran Navy', 'organization');
    await s.create('Kethra Prime', 'place');
    await s.create('Old Kethran', 'place');
    expect(await s.names('kethra')).toEqual(['Kethra Prime', 'Kethran Navy', 'Old Kethran']);
  });

  it('needs every word, wherever it is', async () => {
    const s = await setup();
    const a = await s.create('Kethra IV', 'place');
    await s.write(a.id, doc(p(txt('A desert planet.'))));
    await s.create('Kethra Station', 'place');

    expect(await s.names('kethra desert')).toEqual(['Kethra IV']);
  });

  it('follows renames, alias changes, new texts and the trash', async () => {
    const s = await setup();
    const a = await s.create('Old Name');
    const b = await s.create('Logbook', 'note');
    await s.write(b.id, doc(p(txt('Met '), at(a.id), txt(' at dawn.'))));
    expect(await s.names('old name')).toEqual(['Old Name', 'Logbook']);

    await s.call('PATCH', `${s.base}/entries/${a.id}`, { name: 'Captain Ilsa', aliases: ['The Grey'] });
    expect(await s.names('old name')).toEqual([]);
    // The text of the Logbook now reads "Met Captain Ilsa at dawn."
    expect(await s.names('captain ilsa')).toEqual(['Captain Ilsa', 'Logbook']);
    expect(await s.names('grey')).toEqual(['Captain Ilsa']);

    await s.call('PATCH', `${s.base}/entries/${a.id}`, { aliases: [] });
    expect(await s.names('grey')).toEqual([]);

    await s.write(b.id, doc(p(txt('Rewritten.'))));
    expect(await s.names('dawn')).toEqual([]);
    expect(await s.names('rewritten')).toEqual(['Logbook']);

    await s.call('POST', `${s.base}/entries/${b.id}/trash`);
    expect(await s.names('rewritten')).toEqual([]);
    await s.call('POST', `${s.base}/entries/${b.id}/restore`);
    expect(await s.names('rewritten')).toEqual(['Logbook']);
  });

  it('searches only names and aliases for words shorter than 3 letters', async () => {
    const s = await setup();
    await s.create('Io', 'place');
    const a = await s.create('Lore', 'note');
    await s.write(a.id, doc(p(txt('Io is a moon. Nation of Ion.'))));

    const result = await s.search('io');
    expect(result.textSearched).toBe(false);
    expect(result.hits.map((h) => h.entry.name)).toEqual(['Io']);
    // A short word next to a long one is checked everywhere.
    expect(await s.names('io moon')).toEqual(['Lore']);
  });

  it('treats quotes and search operators as plain text', async () => {
    const s = await setup();
    await s.create('The "Red" Dawn');
    for (const q of ['"red"', 'red AND', 'NOT red', 'red*', '(red', 'red -dawn', 'NEAR(red dawn)', '"', '^red']) {
      const r = await s.call('GET', `${s.base}/search?q=${encodeURIComponent(q)}`);
      expect(r.status, q).toBe(200);
    }
    expect(await s.names('"red" dawn')).toEqual(['The "Red" Dawn']);
    expect(await s.names('   ')).toEqual([]);
  });

  it('checks projected text before ranking and excerpts only the visible text', async () => {
    const s = await setup();
    const note = await s.create('Logbook', 'note');
    await s.write(note.id, doc(p(txt('Hidden dockyard at Io.'))));
    const search = (text: string) => searchWorld(s.worlds.db(s.world.id), s.settings.author().id, 'dockyard io', () => text);
    expect(search('Dockyard.').hits).toEqual([]);
    expect(search('Io.').hits).toEqual([]);
    expect(search('Dockyard at Io.').hits).toMatchObject([{ excerpt: 'Dockyard at Io.' }]);
  });

  it('cuts long text to a piece around the match', () => {
    const long = `${'word '.repeat(60)}the hidden treasure lies ${'more '.repeat(60)}`.trim();
    const piece = excerptOf(`Short line.\n${long}`, ['treasure'])!;
    expect(piece.startsWith('…')).toBe(true);
    expect(piece.endsWith('…')).toBe(true);
    expect(piece).toContain('the hidden treasure lies');
    expect(piece.length).toBeLessThanOrEqual(165);
    expect(excerptOf('Kéthra rises.', ['kethra'])).toBe('Kéthra rises.');
    expect(excerptOf('nothing', ['other'])).toBeNull();
  });

  it('indexes worlds made before the search existed', () => {
    const file = join(tempDir(), 'world.sqlite');
    writeLegacyWorld(file, 4, (old) => {
      const t = '2026-01-01T00:00:00.000Z';
      old.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by) VALUES ('e1', 'place', 'Kethra', ?, 'M', ?, 'M')`).run(t, t);
      old.prepare(`INSERT INTO entry_alias (entry_id, position, name) VALUES ('e1', 0, 'Red World')`).run();
      old.prepare(`INSERT INTO entry_text (entry_id, doc, plain) VALUES ('e1', '{}', 'Dusty plains')`).run();
    });

    const db = openWorldDb(file, { create: false });
    try {
      expect(searchWorld(db, 'M', 'red world').hits.map((h) => h.alias)).toEqual(['Red World']);
      expect(searchWorld(db, 'M', 'dusty').hits.map((h) => h.excerpt)).toEqual(['Dusty plains']);
    } finally {
      db.close();
    }
  });

  it('indexes field values of worlds made before field search (version 5)', () => {
    const file = join(tempDir(), 'world.sqlite');
    writeLegacyWorld(file, 5, (old) => {
      const t = '2026-01-01T00:00:00.000Z';
      old.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by) VALUES ('e1', 'place', 'Kethra', ?, 'M', ?, 'M')`).run(t, t);
      old.prepare(`INSERT INTO field_value (entry_id, field_id, value) VALUES ('e1', 'place.climate', '"Cold desert"')`).run();
      old.prepare(`INSERT INTO field_value (entry_id, field_id, value) VALUES ('e1', 'place.place-kind', '["place-kind.planet"]')`).run();
    });

    const db = openWorldDb(file, { create: false });
    try {
      expect(searchWorld(db, 'M', 'cold desert').hits.map((h) => h.field)).toEqual(['Climate: Cold desert']);
      // The built-in option has no name in the file, only in the language file.
      expect(searchWorld(db, 'M', 'planet').hits.map((h) => h.field)).toEqual(['Kind: Planet']);
    } finally {
      db.close();
    }
  });

  it('stays fast with thousands of entries', () => {
    const db = openWorldDb(join(tempDir(), 'world.sqlite'), { create: true });
    try {
      const count = 5000;
      const t = '2026-01-01T00:00:00.000Z';
      const words = ['ship', 'planet', 'war', 'trade', 'guild', 'moon', 'river', 'empire', 'storm', 'archive'];
      db.exec("BEGIN; INSERT INTO author_list VALUES ('M', 'Mara')");
      const entry = db.prepare(`INSERT INTO entry (id, type_id, name, created_at, created_by, updated_at, updated_by) VALUES (?, 'note', ?, ?, 'M', ?, 'M')`);
      const text = db.prepare(`INSERT INTO entry_text (entry_id, doc, plain) VALUES (?, '{}', ?)`);
      for (let i = 0; i < count; i++) {
        entry.run(`e${i}`, `Entry ${i} ${words[i % 10]}`, t, t);
        const body = Array.from({ length: 120 }, (_, j) => words[(i * 7 + j) % 10]).join(' ');
        text.run(`e${i}`, `${body}\nNumber ${i} closes the story.`);
      }
      db.exec('COMMIT');

      const started = performance.now();
      const common = searchWorld(db, 'M', 'empire');
      const rare = searchWorld(db, 'M', 'number 4321');
      const elapsed = performance.now() - started;

      expect(common.hits).toHaveLength(SEARCH_LIMIT);
      expect(common.more).toBe(true);
      expect(rare.hits[0]!.entry.name).toBe('Entry 4321 planet');
      expect(elapsed).toBeLessThan(300);
    } finally {
      db.close();
    }
  });
});

describe('search in field values', () => {
  const fields = async (s: Awaited<ReturnType<typeof setup>>, q: string) =>
    (await s.search(q)).hits.map((h) => [h.entry.name, h.field]);

  it('finds text fields and shows the field with its value', async () => {
    const s = await setup();
    const kethra = await s.create('Kethra IV', 'place');
    await s.call('PUT', `${s.base}/entries/${kethra.id}/fields/place.climate`, { value: 'Cold desert' });
    expect(await fields(s, 'desert')).toEqual([['Kethra IV', 'Climate: Cold desert']]);
    expect(await fields(s, 'kethra cold')).toEqual([['Kethra IV', 'Climate: Cold desert']]);

    await s.call('PUT', `${s.base}/entries/${kethra.id}/fields/place.climate`, { value: 'Jungle' });
    expect(await fields(s, 'desert')).toEqual([]);
  });

  it('finds the name of a chosen option, also after renaming it', async () => {
    const s = await setup();
    const kethra = await s.create('Kethra IV', 'place');
    await s.call('PUT', `${s.base}/entries/${kethra.id}/fields/place.place-kind`, { value: ['place-kind.planet'] });
    expect(await fields(s, 'planet')).toEqual([['Kethra IV', 'Kind: Planet']]);

    await s.call('PATCH', `${s.base}/lists/place-kind/options/place-kind.planet`, { name: 'Homeworld' });
    expect(await fields(s, 'planet')).toEqual([]);
    expect(await fields(s, 'homeworld')).toEqual([['Kethra IV', 'Kind: Homeworld']]);

    await s.call('DELETE', `${s.base}/lists/place-kind/options/place-kind.planet`);
    expect(await fields(s, 'homeworld')).toEqual([]);
  });

  it('follows renamed and deleted fields', async () => {
    const s = await setup();
    const kethra = await s.create('Kethra IV', 'place');
    await s.call('PUT', `${s.base}/entries/${kethra.id}/fields/place.climate`, { value: 'Cold desert' });
    await s.call('PATCH', `${s.base}/fields/place.climate`, { name: 'Weather' });
    expect(await fields(s, 'desert')).toEqual([['Kethra IV', 'Weather: Cold desert']]);

    // Deleting from the template keeps the value as Extra Field, so it is still found.
    await s.call('DELETE', `${s.base}/fields/place.climate`);
    expect(await fields(s, 'desert')).toEqual([['Kethra IV', 'Weather: Cold desert']]);
    const extra = (await s.call('GET', `${s.base}/entries/${kethra.id}`)).body.extraFields[0];
    await s.call('DELETE', `${s.base}/entries/${kethra.id}/fields/${extra.id}`);
    expect(await fields(s, 'desert')).toEqual([]);
  });

  it('leaves out numbers, yes/no and entries in the trash', async () => {
    const s = await setup();
    const ship = await s.create('Varn Dawn', 'vehicle');
    await s.call('PUT', `${s.base}/entries/${ship.id}/fields/vehicle.crew`, { value: 1200 });
    await s.call('PUT', `${s.base}/entries/${ship.id}/fields/vehicle.armed`, { value: true });
    await s.call('PUT', `${s.base}/entries/${ship.id}/fields/vehicle.class`, { value: 'Frigate' });
    expect(await fields(s, '1200')).toEqual([]);
    expect(await fields(s, 'armed')).toEqual([]);
    expect(await fields(s, 'frigate')).toEqual([['Varn Dawn', 'Class: Frigate']]);
    await s.call('POST', `${s.base}/entries/${ship.id}/trash`);
    expect(await fields(s, 'frigate')).toEqual([]);
  });

  it('ranks name > alias > field > text', async () => {
    const s = await setup();
    const text = await s.create('Archive', 'note');
    await s.write(text.id, doc(p(txt('A frigate was seen.'))));
    const field = await s.create('Varn Dawn', 'vehicle');
    await s.call('PUT', `${s.base}/entries/${field.id}/fields/vehicle.class`, { value: 'Frigate' });
    const alias = await s.create('Old Bell', 'vehicle');
    await s.call('PATCH', `${s.base}/entries/${alias.id}`, { aliases: ['The Frigate'] });
    await s.create('Frigate Nine', 'vehicle');
    expect(await s.names('frigate')).toEqual(['Frigate Nine', 'Old Bell', 'Varn Dawn', 'Archive']);
  });
});
