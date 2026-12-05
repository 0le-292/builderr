import { describe, expect, it } from 'vitest';
import type { FieldDef, WorldTypes } from '../src/shared/api';
import { normalizeFieldValue, parseNumber, readNumber } from '../src/shared/validation';
import { worldServer } from './helpers';

type S = Awaited<ReturnType<typeof worldServer>>;

const typesOf = async (s: S): Promise<WorldTypes> => (await s.call('GET', `${s.base}/types`)).body;
const template = (types: WorldTypes, typeId: string) => types.fields.filter((f) => f.typeId === typeId);
const labels = (fields: FieldDef[]) => fields.map((f) => f.name ?? f.key);

describe('start templates', () => {
  it('every new world comes with start Fields per Base Type', async () => {
    const s = await worldServer();
    const types = await typesOf(s);
    expect(labels(template(types, 'place'))).toEqual(['place-kind', 'climate', 'gravity', 'population', 'located-in']);
    expect(template(types, 'place').find((f) => f.key === 'gravity')).toMatchObject({ kind: 'number', unit: 'g' });
    expect(template(types, 'organization')[0]).toMatchObject({ key: 'categories', kind: 'choice', multiple: true, listId: 'organization-category' });
    expect(template(types, 'concept')).toEqual([]);
  });

  it('Place Kinds and Organization Categories are shared lists', async () => {
    const s = await worldServer();
    const lists = (await typesOf(s)).lists;
    expect(lists.find((l) => l.builtin === 'place-kind')!.options.map((o) => o.key)).toContain('planet');
    expect(lists.find((l) => l.builtin === 'organization-category')!.options.map((o) => o.key)).toContain('rebellion');
  });
});

describe('field values', () => {
  it('saves values of every kind and counts as an edit', async () => {
    const s = await worldServer('Mara');
    const planet = await s.create('Kethra IV', 'place');
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const set = (field: string, value: unknown) => s.call('PUT', `${s.base}/entries/${planet.id}/fields/${field}`, { value });
    await set('place.climate', '  cold desert ');
    await set('place.gravity', 0.8);
    await set('place.place-kind', ['place-kind.planet']);
    const res = await set('place.population', 1200000);
    expect(res.body.values).toEqual({
      'place.climate': 'cold desert',
      'place.gravity': 0.8,
      'place.place-kind': ['place-kind.planet'],
      'place.population': 1200000,
    });
    expect(res.body.updatedBy).toBe('Jonas');
  });

  it('empties a field with null or an empty text', async () => {
    const s = await worldServer();
    const p = await s.create('Kethra IV', 'place');
    await s.call('PUT', `${s.base}/entries/${p.id}/fields/place.climate`, { value: 'wet' });
    const res = await s.call('PUT', `${s.base}/entries/${p.id}/fields/place.climate`, { value: '  ' });
    expect(res.body.values).toEqual({});
  });

  it('saving the same value again does not claim the entry as edited', async () => {
    const s = await worldServer('Mara');
    const p = await s.create('Kethra IV', 'place');
    await s.call('PUT', `${s.base}/entries/${p.id}/fields/place.climate`, { value: 'wet' });
    await s.call('PUT', '/api/app/author', { name: 'Jonas' });
    const res = await s.call('PUT', `${s.base}/entries/${p.id}/fields/place.climate`, { value: 'wet' });
    expect(res.body.updatedBy).toBe('Mara');
  });

  it.each([
    ['place.gravity', 'heavy', 'number_invalid'],
    ['place.climate', 42, 'field_value_invalid'],
    ['place.place-kind', ['place-kind.planet', 'place-kind.moon'], 'field_value_invalid'],
    ['place.place-kind', ['nope'], 'option_not_found'],
    ['character.occupation', 'pilot', 'field_not_found'],
  ])('rejects %s = %o with %s', async (field, value, code) => {
    const s = await worldServer();
    const p = await s.create('Kethra IV', 'place');
    const res = await s.call('PUT', `${s.base}/entries/${p.id}/fields/${field}`, { value });
    expect(res.body.error.code).toBe(code);
  });
});

describe('the "+" on an entry', () => {
  it('adds an Extra Field only to this entry', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Aren');
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'Ship', kind: 'text', onAllOfType: false });
    expect(res.status).toBe(201);
    expect(labels(res.body.entry.extraFields)).toEqual(['Ship']);
    expect((await s.call('GET', `${s.base}/entries/${b.id}`)).body.extraFields).toEqual([]);
    expect(labels(template(res.body.types, 'character'))).not.toContain('Ship');
  });

  it('with "show on all" the field goes into the template and same-named Extra Fields join it', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Aren');
    const extra = (await s.call('POST', `${s.base}/entries/${b.id}/fields`, { name: 'Rank', kind: 'text', onAllOfType: false })).body.entry
      .extraFields[0];
    await s.call('PUT', `${s.base}/entries/${b.id}/fields/${extra.id}`, { value: 'Captain' });

    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'rank', kind: 'text', onAllOfType: true });
    const rank = template(res.body.types, 'character').find((f: FieldDef) => f.name === 'rank')!;
    expect(rank).toBeDefined();
    const aren = (await s.call('GET', `${s.base}/entries/${b.id}`)).body;
    expect(aren.extraFields).toEqual([]);
    expect(aren.values[rank.id]).toBe('Captain');
  });

  it('creates a choice field with its own options', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, {
      name: 'Blood type',
      kind: 'choice',
      options: ['A', 'B', '0'],
      onAllOfType: false,
    });
    const f = res.body.entry.extraFields[0];
    const list = res.body.types.lists.find((l: { id: string }) => l.id === f.listId);
    expect(list.options.map((o: { name: string }) => o.name)).toEqual(['A', 'B', '0']);
    const set = await s.call('PUT', `${s.base}/entries/${a.id}/fields/${f.id}`, { value: [list.options[1].id] });
    expect(set.body.values[f.id]).toEqual([list.options[1].id]);
  });

  it.each([
    [{ name: 'Occupation', kind: 'text' }, 'field_name_duplicate', false],
    [{ name: '  ', kind: 'text' }, 'name_required', false],
    [{ name: 'Mood', kind: 'colour' }, 'invalid_input', false],
    [{ name: 'Mood', kind: 'choice', options: ['happy', 'Happy'] }, 'option_duplicate', false],
    [{ name: 'Mood', kind: 'choice', options: [' '] }, 'option_required', false],
  ])('rejects %o with %s', async (body, code, onAllOfType) => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    // "occupation" is a start field: its own name is not set, so a duplicate check by name needs a renamed one.
    const types = await typesOf(s);
    await s.call('PATCH', `${s.base}/fields/${template(types, 'character')[1]!.id}`, { name: 'Occupation' });
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, { ...body, onAllOfType });
    expect(res.body.error.code).toBe(code);
  });

  it('renames, promotes and deletes Extra Fields', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const f = (await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'Ship', kind: 'text', onAllOfType: false })).body.entry
      .extraFields[0];
    const renamed = await s.call('PATCH', `${s.base}/entries/${a.id}/fields/${f.id}`, { name: 'Flagship' });
    expect(renamed.body.extraFields[0].name).toBe('Flagship');
    await s.call('PUT', `${s.base}/entries/${a.id}/fields/${f.id}`, { value: 'Vigil' });

    const promoted = await s.call('POST', `${s.base}/entries/${a.id}/fields/${f.id}/promote`);
    const tf = template(promoted.body.types, 'character').find((x: FieldDef) => x.name === 'Flagship')!;
    expect(promoted.body.entry.extraFields).toEqual([]);
    expect(promoted.body.entry.values[tf.id]).toBe('Vigil');

    const g = (await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'Pet', kind: 'text', onAllOfType: false })).body.entry
      .extraFields[0];
    const gone = await s.call('DELETE', `${s.base}/entries/${a.id}/fields/${g.id}`);
    expect(gone.body.extraFields).toEqual([]);
  });
});

describe('templates in the settings', () => {
  it('adds, renames, reorders and deletes template fields', async () => {
    const s = await worldServer();
    let types = (await s.call('POST', `${s.base}/types/vehicle/fields`, { name: 'Top speed', kind: 'number', unit: 'km/s' })).body;
    expect(labels(template(types, 'vehicle'))).toEqual(['class', 'crew', 'length', 'armed', 'Top speed']);
    const ids = template(types, 'vehicle').map((f) => f.id);
    types = (await s.call('PUT', `${s.base}/types/vehicle/field-order`, { ids: [...ids].reverse() })).body;
    expect(labels(template(types, 'vehicle'))).toEqual(['Top speed', 'armed', 'length', 'crew', 'class']);
    types = (await s.call('PATCH', `${s.base}/fields/vehicle.crew`, { name: 'Crew size' })).body;
    expect(template(types, 'vehicle').find((f) => f.id === 'vehicle.crew')).toMatchObject({ key: 'crew', name: 'Crew size' });
    const bad = await s.call('PUT', `${s.base}/types/vehicle/field-order`, { ids: ids.slice(1) });
    expect(bad.body.error.code).toBe('invalid_input');
  });

  it('deleting a template field keeps existing values as Extra Fields', async () => {
    const s = await worldServer();
    const filled = await s.create('Kethra IV', 'place');
    const empty = await s.create('Halcyon', 'place');
    await s.call('PUT', `${s.base}/entries/${filled.id}/fields/place.gravity`, { value: 0.8 });

    const types = (await s.call('DELETE', `${s.base}/fields/place.gravity`)).body;
    expect(labels(template(types, 'place'))).not.toContain('gravity');
    const after = (await s.call('GET', `${s.base}/entries/${filled.id}`)).body;
    expect(after.extraFields).toHaveLength(1);
    expect(after.extraFields[0]).toMatchObject({ key: 'gravity', kind: 'number', unit: 'g', entryId: filled.id });
    expect(after.values[after.extraFields[0].id]).toBe(0.8);
    expect((await s.call('GET', `${s.base}/entries/${empty.id}`)).body.extraFields).toEqual([]);
  });

  it('a deleted start field can be brought back with "show on all" and gathers its values again', async () => {
    const s = await worldServer();
    const a = await s.create('Kethra IV', 'place');
    const b = await s.create('Halcyon', 'place');
    await s.call('PUT', `${s.base}/entries/${a.id}/fields/place.gravity`, { value: 0.8 });
    await s.call('PUT', `${s.base}/entries/${b.id}/fields/place.gravity`, { value: 1.1 });
    await s.call('DELETE', `${s.base}/fields/place.gravity`);
    const extraA = (await s.call('GET', `${s.base}/entries/${a.id}`)).body.extraFields[0];
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields/${extraA.id}/promote`);
    const gravity = template(res.body.types, 'place').find((f: FieldDef) => f.key === 'gravity')!;
    const halcyon = (await s.call('GET', `${s.base}/entries/${b.id}`)).body;
    expect(halcyon.extraFields).toEqual([]);
    expect(halcyon.values[gravity.id]).toBe(1.1);
  });
});

describe('own types', () => {
  it('builds on a Base Type, copies its template and sorts right after it', async () => {
    const s = await worldServer();
    const res = await s.call('POST', `${s.base}/types`, { name: 'Starship class', baseType: 'vehicle' });
    expect(res.status).toBe(201);
    const own = res.body.types.find((t: { name: string | null }) => t.name === 'Starship class');
    const order = res.body.types.map((t: { id: string }) => t.id);
    expect(order.indexOf(own.id)).toBe(order.indexOf('vehicle') + 1);
    expect(labels(template(res.body, own.id))).toEqual(['class', 'crew', 'length', 'armed']);
    // Its template is its own: changing it leaves the Base Type alone.
    await s.call('DELETE', `${s.base}/fields/${template(res.body, own.id)[0]!.id}`);
    expect(labels(template(await typesOf(s), 'vehicle'))).toContain('class');
  });

  it('an own Place type shares the Place Kinds list; private lists are copied', async () => {
    const s = await worldServer();
    let types = (await s.call('POST', `${s.base}/types`, { name: 'Moon base', baseType: 'place' })).body;
    const own = types.types.find((t: { name: string | null }) => t.name === 'Moon base')!;
    expect(template(types, own.id)[0]!.listId).toBe('place-kind');
    types = (await s.call('POST', `${s.base}/types`, { name: 'Plot thread', baseType: 'note' })).body;
    const thread = types.types.find((t: { name: string | null }) => t.name === 'Plot thread')!;
    expect(template(types, thread.id)[0]!.listId).not.toBe('note-status');
  });

  it('can be used for entries, renamed, and deleted only while it has no entries', async () => {
    const s = await worldServer();
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Starship class', baseType: 'vehicle' })).body;
    const own = types.types.find((t: { name: string | null }) => t.name === 'Starship class')!;
    const e = await s.create('Vigilant', own.id);
    expect(e.typeId).toBe(own.id);
    expect((await s.call('PATCH', `${s.base}/types/${own.id}`, { name: 'Ship class' })).status).toBe(200);
    expect((await s.call('DELETE', `${s.base}/types/${own.id}`)).body.error.code).toBe('type_in_use');
    await s.call('POST', `${s.base}/entries/${e.id}/trash`);
    expect((await s.call('DELETE', `${s.base}/types/${own.id}`)).body.error.code).toBe('type_in_use');
  });

  it.each([
    [{ name: 'Starship class', baseType: 'vehicle' }, 'type_name_duplicate'],
    [{ name: ' ', baseType: 'vehicle' }, 'name_required'],
    [{ name: 'Dragon', baseType: 'dragon' }, 'invalid_input'],
  ])('rejects %o with %s', async (body, code) => {
    const s = await worldServer();
    await s.call('POST', `${s.base}/types`, { name: 'starship class', baseType: 'vehicle' });
    expect((await s.call('POST', `${s.base}/types`, body)).body.error.code).toBe(code);
  });

  it('Base Types cannot be renamed or deleted', async () => {
    const s = await worldServer();
    expect((await s.call('PATCH', `${s.base}/types/character`, { name: 'Person' })).body.error.code).toBe('type_not_own');
    expect((await s.call('DELETE', `${s.base}/types/character`)).body.error.code).toBe('type_not_own');
  });
});

describe('choice lists', () => {
  it('adds, renames and reorders Place Kinds', async () => {
    const s = await worldServer();
    let types = (await s.call('POST', `${s.base}/lists/place-kind/options`, { name: 'Asteroid belt' })).body;
    let list = types.lists.find((l: { id: string }) => l.id === 'place-kind')!;
    expect(list.options.at(-1).name).toBe('Asteroid belt');
    types = (await s.call('PATCH', `${s.base}/lists/place-kind/options/place-kind.station`, { name: 'Space station' })).body;
    list = types.lists.find((l: { id: string }) => l.id === 'place-kind')!;
    expect(list.options.find((o: { id: string }) => o.id === 'place-kind.station')).toMatchObject({ key: 'station', name: 'Space station' });
    const ids = list.options.map((o: { id: string }) => o.id);
    types = (await s.call('PUT', `${s.base}/lists/place-kind/order`, { ids: [ids.at(-1), ...ids.slice(0, -1)] })).body;
    expect(types.lists.find((l: { id: string }) => l.id === 'place-kind')!.options[0].name).toBe('Asteroid belt');
    expect((await s.call('POST', `${s.base}/lists/place-kind/options`, { name: 'asteroid belt' })).body.error.code).toBe('option_duplicate');
  });

  it('deleting an option removes it from entries that had it', async () => {
    const s = await worldServer();
    const org = await s.create('Kethran Navy', 'organization');
    const field = `${s.base}/entries/${org.id}/fields/organization.categories`;
    await s.call('PUT', field, { value: ['organization-category.military', 'organization-category.government'] });
    await s.call('DELETE', `${s.base}/lists/organization-category/options/organization-category.military`);
    expect((await s.call('GET', `${s.base}/entries/${org.id}`)).body.values['organization.categories']).toEqual([
      'organization-category.government',
    ]);
    await s.call('DELETE', `${s.base}/lists/organization-category/options/organization-category.government`);
    expect((await s.call('GET', `${s.base}/entries/${org.id}`)).body.values).toEqual({});
  });
});

describe('reading numbers and values', () => {
  // German style since M1.6 (Issue #23): dot between thousands, comma before decimals.
  it.each([
    ['1200', 1200],
    ['1.200.000', 1200000],
    ['1.200', 1200], // was 1.2 until M1.6, without any warning
    ['1 200 000', 1200000],
    ['1 200', 1200],
    ['0,8', 0.8],
    ['-3,5', -3.5],
    ['1.200,5', 1200.5],
    ['−12', -12],
    [',5', 0.5],
    ['-0', 0],
    ['1,200', 1.2], // German reading; the preview under the field shows "= 1,2"
  ])('reads %s as %d', (text, n) => expect(parseNumber(text)).toBe(n));

  it.each(['', 'abc', '1.2.3', '1,2,3', '1,200,000', '12e3', '1e99', '1.200 000', '12.00.000', '-', '1200,'])(
    'rejects %s',
    (text) => expect(readNumber(text)).toEqual({ error: 'number_invalid' }),
  );

  // Used to be read as English decimals. Refused with a hint instead of guessing.
  it.each(['0.8', '-3.5', '.5', '12.5', '1.20', '1.2345', '1.200.5'])('refuses the decimal point in %s', (text) =>
    expect(readNumber(text)).toEqual({ error: 'number_decimal_point' }),
  );

  it('reads back what it shows', () => {
    const de = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 6 });
    for (const n of [0, 0.8, -3.5, 1200, 1200000, 1234567.125, -50214]) expect(parseNumber(de.format(n))).toBe(n);
  });

  it('a single-choice field takes at most one option', () => {
    const ids = new Set(['a', 'b']);
    expect(normalizeFieldValue({ kind: 'choice', multiple: false }, ['a', 'b'], ids)).toEqual({ error: 'field_value_invalid' });
    expect(normalizeFieldValue({ kind: 'choice', multiple: true }, ['a', 'b', 'a'], ids)).toEqual({ value: ['a', 'b'] });
    expect(normalizeFieldValue({ kind: 'choice', multiple: true }, [], ids)).toEqual({ value: null });
  });
});
