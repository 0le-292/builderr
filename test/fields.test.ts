import { describe, expect, it } from 'vitest';
import type { EntryConnections, FieldDef, SearchResult, WorldRelationTypes, WorldTypes } from '../src/shared/api';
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

  it.each([1e-101, 1e15, -1e15, Number.MIN_VALUE])('stores the number %d exactly', async (value) => {
    const s = await worldServer();
    const planet = await s.create('Kethra IV', 'place');
    const result = await s.call('PUT', `${s.base}/entries/${planet.id}/fields/place.gravity`, { value });
    expect(result.status).toBe(200);
    expect(result.body.values['place.gravity']).toBe(value);
  });

  it('refuses numbers beyond ±1e15, which JavaScript cannot keep exact (#65)', async () => {
    const s = await worldServer();
    const planet = await s.create('Kethra IV', 'place');
    const result = await s.call('PUT', `${s.base}/entries/${planet.id}/fields/place.gravity`, { value: 1e16 });
    expect(result.body.error.code).toBe('number_invalid');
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

describe('restoring Entries after Template changes', () => {
  it.each([
    { kind: 'number', existingSuffix: false, restoredName: 'Rank (restored)' },
    { kind: 'number', existingSuffix: true, restoredName: 'Rank (restored 2)' },
    { kind: 'text', existingSuffix: false, restoredName: null },
  ])('keeps Rank when the Template adds a $kind field (occupied suffix: $existingSuffix)', async ({
    kind, existingSuffix, restoredName,
  }) => {
    const s = await worldServer();
    const entry = await s.create('A');
    const path = `${s.base}/entries/${entry.id}`;
    const addExtra = (name: string) => s.call('POST', `${path}/fields`, { name, kind: 'text', onAllOfType: false });
    const extra = await addExtra('Rank');
    expect(extra.status).toBe(201);
    const extraId = extra.body.entry.extraFields[0].id;
    expect((await s.call('PUT', `${path}/fields/${extraId}`, { value: 'Captain' })).status).toBe(200);
    if (existingSuffix) expect((await addExtra('Rank (restored)')).status).toBe(201);

    expect((await s.call('POST', `${path}/trash`)).status).toBe(200);
    const added = await s.call('POST', `${s.base}/types/character/fields`, { name: 'Rank', kind });
    expect(added.status).toBe(201);
    const restored = await s.call('POST', `${path}/restore`);

    expect(restored.status).toBe(200);
    expect(restored.body.trashedAt).toBeNull();
    const fields = [...template(added.body, 'character'), ...restored.body.extraFields] as FieldDef[];
    const rank = fields.filter((field) => field.name === 'Rank');
    expect(rank).toMatchObject([{ kind, typeId: 'character' }]);
    if (restoredName) expect(restored.body.extraFields).toContainEqual(
      expect.objectContaining({ id: extraId, name: restoredName, kind: 'text' }),
    );
    else expect(restored.body.extraFields).toEqual([]);
    expect(restored.body.values).toEqual({ [restoredName ? extraId : rank[0]!.id]: 'Captain' });
  });

  it.each([true, false])('checks choice options when a Template Field was renamed during Trash (matching: %s)', async (compatible) => {
    const s = await worldServer();
    const entry = await s.create('A');
    const path = `${s.base}/entries/${entry.id}`;
    const extra = await s.call('POST', `${path}/fields`, {
      name: 'Rank', kind: 'choice', onAllOfType: false, options: ['Captain'],
    });
    expect(extra.status).toBe(201);
    const field = extra.body.entry.extraFields[0] as FieldDef;
    const captain = extra.body.types.lists.find((l: { id: string }) => l.id === field.listId).options[0].id;
    expect((await s.call('PUT', `${path}/fields/${field.id}`, { value: [captain] })).status).toBe(200);
    expect((await s.call('POST', `${path}/trash`)).status).toBe(200);

    const added = await s.call('POST', `${s.base}/types/character/fields`, {
      name: 'Title in the fleet', kind: 'choice', options: [compatible ? 'Captain' : 'Admiral'],
    });
    expect(added.status).toBe(201);
    const target = template(added.body, 'character').find((f) => f.name === 'Title in the fleet')!;
    const option = (added.body as WorldTypes).lists.find((l) => l.id === target.listId)!.options[0]!.id;
    expect((await s.call('PATCH', `${s.base}/fields/${target.id}`, { name: 'Rank' })).status).toBe(200);

    const restored = await s.call('POST', `${path}/restore`);
    expect(restored.status).toBe(200);
    if (compatible) {
      expect(restored.body.extraFields).toEqual([]);
      expect(restored.body.values).toEqual({ [target.id]: [option] });
    } else {
      expect(restored.body.extraFields).toMatchObject([{ id: field.id, name: 'Rank (restored)' }]);
      expect(restored.body.values).toEqual({ [field.id]: [captain] });
    }
  });
});

describe('reference fields', () => {
  async function setup() {
    const s = await worldServer();
    const catalog: WorldRelationTypes = (await s.call('GET', `${s.base}/relation-types`)).body;
    const relationType = (key: string) => catalog.types.find((type) => type.key === key)!.id;
    const entry = (id: string) => `${s.base}/entries/${id}`;
    const view = async (id: string): Promise<EntryConnections> => (await s.call('GET', `${entry(id)}/connections`)).body;
    const fill = (id: string, field: string, otherEntryId: string, replace = false) =>
      s.call('POST', `${entry(id)}/fields/${field}/references`, { otherEntryId, replace });
    return { ...s, relationType, entry, view, fill };
  }

  it('rejects a second Reference Field for the same relation and direction on the template or entry', async () => {
    const s = await setup();
    const state = await s.create('Andara', 'state');
    const body = { kind: 'reference', relationTypeId: s.relationType('owns'), direction: 'source' };
    const templatePath = `${s.base}/types/state/fields`;
    const entryPath = `${s.entry(state.id)}/fields`;
    expect((await s.call('POST', templatePath, { ...body, name: 'Flagship' })).status).toBe(201);
    for (const [path, onAllOfType] of [[templatePath, false], [entryPath, false], [entryPath, true]] as const) {
      const error = (await s.call('POST', path, { ...body, name: 'Other ship', onAllOfType })).body.error;
      expect(error.code).toBe('field_reference_duplicate');
    }

    await s.call('DELETE', `${s.base}/fields/${template(await typesOf(s), 'state').find((f) => f.name === 'Flagship')!.id}`);
    expect((await s.call('POST', entryPath, { ...body, name: 'Flagship', onAllOfType: false })).status).toBe(201);
    const duplicate = await s.call('POST', entryPath, { ...body, name: 'Other ship', onAllOfType: false });
    expect(duplicate.body.error.code).toBe('field_reference_duplicate');
  });

  it('protects differently named Extra Fields when adding to the template or using Show on all', async () => {
    const s = await setup();
    const andara = await s.create('Andara', 'state');
    const vesper = await s.create('Vesper', 'state');
    const body = { kind: 'reference', relationTypeId: s.relationType('owns'), direction: 'source' };
    const andaraFields = `${s.entry(andara.id)}/fields`;
    const vesperFields = `${s.entry(vesper.id)}/fields`;
    const first = await s.call('POST', andaraFields, { ...body, name: 'Flagship', onAllOfType: false });
    const second = await s.call('POST', vesperFields, { ...body, name: 'Fleet', onAllOfType: false });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const id = first.body.entry.extraFields[0].id;

    const direct = await s.call('POST', `${s.base}/types/state/fields`, { ...body, name: 'Flagship' });
    const addedOnAll = await s.call('POST', andaraFields, { ...body, name: 'Flagship', onAllOfType: true });
    const promoted = await s.call('POST', `${andaraFields}/${id}/promote`);
    for (const result of [direct, addedOnAll, promoted]) expect(result.body.error.code).toBe('field_reference_duplicate');
    expect(template(await typesOf(s), 'state').some((f) => f.relationTypeId === body.relationTypeId)).toBe(false);
    expect((await s.call('GET', s.entry(andara.id))).body.extraFields).toMatchObject([{ id, name: 'Flagship' }]);
    expect((await s.call('GET', s.entry(vesper.id))).body.extraFields).toMatchObject([{ name: 'Fleet' }]);

    await s.call('PATCH', `${vesperFields}/${second.body.entry.extraFields[0].id}`, { name: 'Flagship' });
    const accepted = await s.call('POST', `${andaraFields}/${id}/promote`);
    expect(accepted.status).toBe(200);
    expect(template(accepted.body.types, 'state').filter((f) => f.relationTypeId === body.relationTypeId)).toHaveLength(1);
    expect((await s.call('GET', s.entry(vesper.id))).body.extraFields).toEqual([]);
  });

  it('permits a Reference Field of the same type in the opposite direction', async () => {
    const s = await setup();
    const relationTypeId = s.relationType('located-in');
    const result = await s.call('POST', `${s.base}/types/place/fields`, {
      kind: 'reference', name: 'Parts', relationTypeId, direction: 'target',
    });
    expect(result.status).toBe(201);
    expect(template(result.body, 'place').filter((f) => f.relationTypeId === relationTypeId).map((f) => f.direction))
      .toEqual(['source', 'target']);
  });

  it('lists incompatible template and extra Reference Fields when restricting allowed Base Types', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const typeId = s.relationType('comes-from');
    const lifeForm = await s.create('Human', 'life-form');
    const extra = (await s.call('POST', `${s.entry(lifeForm.id)}/fields`, {
      kind: 'reference', name: 'Origins', direction: 'source', relationTypeId: typeId, onAllOfType: false,
    })).body.entry.extraFields[0];
    const res = await s.call('PATCH', `${s.base}/relation-types/${typeId}`, {
      sourceTypes: ['state'], forwardName: 'originates on',
    });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'relation_rule_violated',
      conflicts: [],
      fieldConflicts: [
        { id: 'character.homeworld', key: 'homeworld', name: null, entryType: { id: 'character', baseType: 'character' } },
        { id: extra.id, name: 'Origins', entryType: { id: 'life-form', baseType: 'life-form' } },
      ],
    });
    const types: WorldRelationTypes = (await s.call('GET', `${s.base}/relation-types`)).body;
    expect(types.types.find((type) => type.id === typeId)).toMatchObject({
      sourceTypes: ['character', 'life-form'], forwardName: null,
    });
    expect((await s.view(kira.id)).references['character.homeworld']!.current).toEqual([]);
  });

  it('fills and clears Species through Relations, with no second value or search hit', async () => {
    const s = await setup();
    const kira = await s.create('Kira');
    const human = await s.create('Human', 'life-form');
    const hybrid = await s.create('Hybrid', 'life-form');
    const field = 'character.species';
    const created = await s.fill(kira.id, field, human.id);
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ typeId: s.relationType('is-a'), sourceId: kira.id, targetId: human.id });
    expect((await s.fill(kira.id, field, hybrid.id)).status).toBe(201);
    expect((await s.fill(kira.id, field, kira.id)).body.error.code).toBe('relation_self');
    expect((await s.call('PUT', `${s.entry(kira.id)}/fields/${field}`, { value: null })).body.error.code).toBe('field_value_invalid');

    await s.call('PATCH', `${s.base}/relations/${created.body.id}`, { certainty: 'rumor', role: 'Ancestor' });
    const kiraView = await s.view(kira.id);
    expect(kiraView.groups).toEqual([]);
    expect(kiraView.references[field]!.current).toMatchObject([
      { entry: { name: 'Human' }, relation: { id: created.body.id, certainty: 'rumor', role: 'Ancestor' } },
      { entry: { name: 'Hybrid' } },
    ]);
    expect((await s.view(human.id)).groups[0]!.sections[0]).toMatchObject({
      label: 'Includes', connections: [{ entry: { name: 'Kira' }, relation: { id: created.body.id } }],
    });
    expect((await s.call('GET', `${s.entry(kira.id)}/relations`)).body).toContainEqual(
      expect.objectContaining({ id: created.body.id, targetId: human.id }),
    );
    expect((await s.call('GET', s.entry(kira.id))).body.values).toEqual({});
    const search: SearchResult = (await s.call('GET', `${s.base}/search?q=Human`)).body;
    expect(search.hits.map((hit) => hit.entry.id)).toEqual([human.id]);

    expect((await s.call('DELETE', `${s.base}/relations/${created.body.id}`)).status).toBe(200);
    expect((await s.view(kira.id)).references[field]!.current).toMatchObject([{ entry: { name: 'Hybrid' } }]);
    expect((await s.view(human.id)).groups).toEqual([]);
  });

  it('creates a State reference locally and on the template, keeping the Relation when either field is deleted', async () => {
    const s = await setup();
    const state = await s.create('Andara Prime', 'state');
    const ship = await s.create('Vigilant', 'vehicle');
    const body = { name: 'Flagship', kind: 'reference', relationTypeId: s.relationType('owns'), direction: 'source' };
    const fieldsPath = `${s.entry(state.id)}/fields`;
    const added = await s.call('POST', fieldsPath, { ...body, onAllOfType: false });
    expect(added.status).toBe(201);
    const extra: FieldDef = added.body.entry.extraFields[0];
    expect(extra).toMatchObject(body);
    const connection = await s.fill(state.id, extra.id, ship.id);
    expect(connection.status).toBe(201);
    expect((await s.call('DELETE', `${fieldsPath}/${extra.id}`)).status).toBe(200);
    expect((await s.fill(state.id, extra.id, ship.id)).body.error.code).toBe('field_not_found');
    expect((await s.view(state.id)).groups[0]!.sections[0]).toMatchObject({
      label: 'Owns', connections: [{ relation: { id: connection.body.id } }],
    });

    const shownOnAll = await s.call('POST', fieldsPath, { ...body, onAllOfType: true });
    const field = template(shownOnAll.body.types, 'state').find((f) => f.name === 'Flagship')!;
    expect(field).toMatchObject(body);
    expect((await s.view(state.id)).references[field.id]!.current).toMatchObject([{ relation: { id: connection.body.id } }]);
    expect((await s.view(state.id)).groups).toEqual([]);
    expect((await s.call('DELETE', `${s.base}/fields/${field.id}`)).status).toBe(200);
    expect((await s.call('GET', s.entry(state.id))).body.extraFields).toEqual([]);
    expect((await s.view(state.id)).groups[0]!.sections[0]!.connections[0]).toMatchObject({ relation: { id: connection.body.id } });
  });

  it('checks the relation type and direction against the Base Type', async () => {
    const s = await setup();
    const types = (await s.call('POST', `${s.base}/types`, { name: 'Starship class', baseType: 'vehicle' })).body as WorldTypes;
    const vehicleType = types.types.find((type) => type.name === 'Starship class')!;
    const path = `${s.base}/types/${vehicleType.id}/fields`;
    const body = { name: 'Owner', kind: 'reference', relationTypeId: s.relationType('owns'), direction: 'target' };
    expect((await s.call('POST', path, { ...body, relationTypeId: 'missing' })).body.error.code).toBe('relation_type_not_found');
    expect((await s.call('POST', path, { ...body, direction: 'source' })).body.error.code).toBe('relation_type_not_allowed');
    expect((await s.call('POST', path, { ...body, direction: undefined })).body.error.code).toBe('invalid_input');
    const added = await s.call('POST', path, body);
    expect(added.status).toBe(201);
    const owner = template(added.body, vehicleType.id).find((field) => field.name === 'Owner')!;
    expect(owner).toMatchObject(body);
    const typePath = `${s.base}/relation-types/${body.relationTypeId}`;
    expect((await s.call('PATCH', typePath, { sourceTypes: ['state'] })).status).toBe(200);
    const blocked = await s.call('PATCH', typePath, { targetTypes: ['place'] });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.fieldConflicts).toMatchObject([{ id: owner.id, name: 'Owner', entryType: vehicleType }]);
    const ship = await s.create('Vigilant', vehicleType.id);
    const state = await s.create('Andara Prime', 'state');
    const home = await s.create('Kethra IV', 'place');
    expect((await s.fill(ship.id, owner.id, home.id)).body.error.code).toBe('relation_type_not_allowed');
    expect((await s.fill(ship.id, owner.id, state.id)).body).toMatchObject({ sourceId: state.id, targetId: ship.id });
  });

  it('asks before replacing Located in and leaves only the new Relation', async () => {
    const s = await setup();
    const colony = await s.create('Colony', 'place');
    const andara = await s.create('Andara', 'place');
    const vesper = await s.create('Vesper', 'place');
    const field = 'place.located-in';
    const first = await s.fill(colony.id, field, andara.id);
    expect(first.status).toBe(201);
    const conflict = await s.fill(colony.id, field, vesper.id);
    expect(conflict.status).toBe(409);
    expect(conflict.body.error).toMatchObject({ code: 'relation_single_target', existing: { id: first.body.id } });
    expect((await s.fill(colony.id, field, vesper.id, true)).status).toBe(201);
    expect((await s.view(colony.id)).references[field]!.current).toMatchObject([{ entry: { id: vesper.id } }]);
    expect((await s.view(andara.id)).groups).toEqual([]);
  });

  it('shows two-way Relations from either stored end', async () => {
    const s = await setup();
    const a = await s.create('Andara', 'state');
    const b = await s.create('Vesper', 'state');
    const [source, target] = a.id < b.id ? [a, b] : [b, a];
    const result = await s.call('POST', `${s.entry(target.id)}/fields`, {
      name: 'Allies', kind: 'reference', relationTypeId: s.relationType('allied-with'), direction: 'source', onAllOfType: false,
    });
    expect(result.status).toBe(201);
    const field = result.body.entry.extraFields[0].id;
    expect((await s.fill(target.id, field, source.id)).body).toMatchObject({ sourceId: source.id, targetId: target.id });
    const view = await s.view(target.id);
    expect(view.groups).toEqual([]);
    expect(view.references[field]!.current).toMatchObject([{ entry: { id: source.id } }]);
    expect((await s.view(source.id)).groups[0]!.sections[0]).toMatchObject({
      label: 'Allied with', connections: [{ entry: { id: target.id } }],
    });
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

describe('Extra Fields with the same name as a new Template Field (#52)', () => {
  const extra = async (s: S, entryId: string, body: Record<string, unknown>) => {
    const res = await s.call('POST', `${s.base}/entries/${entryId}/fields`, { ...body, onAllOfType: false });
    const field = res.body.entry.extraFields.at(-1);
    const list = res.body.types.lists.find((l: { id: string }) => l.id === field.listId);
    const option = (name: string) => list.options.find((o: { name: string }) => o.name === name).id;
    return { field, option };
  };
  const entry = async (s: S, id: string) => (await s.call('GET', `${s.base}/entries/${id}`)).body;
  const optionNames = (types: WorldTypes, listId: string, ids: string[]) =>
    ids.map((id) => types.lists.find((l) => l.id === listId)!.options.find((o) => o.id === id)!.name);

  it.each([false, true])('takes over a choice field with matching option names (several at once: %s)', async (multiple) => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Mara');
    const rankA = await extra(s, a.id, { name: 'Rank', kind: 'choice', multiple, options: ['Captain', 'Admiral'] });
    const rankB = await extra(s, b.id, { name: 'rank', kind: 'choice', multiple, options: ['admiral', 'Captain', 'Ensign'] });
    await s.call('PUT', `${s.base}/entries/${a.id}/fields/${rankA.field.id}`, { value: [rankA.option('Captain')] });
    const chosen = multiple ? [rankB.option('admiral'), rankB.option('Captain')] : [rankB.option('admiral')];
    await s.call('PUT', `${s.base}/entries/${b.id}/fields/${rankB.field.id}`, { value: chosen });

    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields/${rankA.field.id}/promote`);
    expect(res.status).toBe(200);
    const tf = template(res.body.types, 'character').find((f: FieldDef) => f.name === 'Rank')!;
    const mara = await entry(s, b.id);
    expect(mara.extraFields).toEqual([]);
    expect(optionNames(res.body.types, tf.listId!, mara.values[tf.id])).toEqual(multiple ? ['Admiral', 'Captain'] : ['Admiral']);
    // B's own list is gone with its field.
    expect(res.body.types.lists.some((l: { id: string }) => l.id === rankB.field.listId)).toBe(false);
  });

  it('takes over into a new choice Template Field added with "show on all"', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Mara');
    const rankB = await extra(s, b.id, { name: 'Rank', kind: 'choice', options: ['Admiral'] });
    await s.call('PUT', `${s.base}/entries/${b.id}/fields/${rankB.field.id}`, { value: [rankB.option('Admiral')] });
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'Rank', kind: 'choice', options: ['Captain', 'Admiral'], onAllOfType: true });
    expect(res.status).toBe(201);
    const tf = template(res.body.types, 'character').find((f: FieldDef) => f.name === 'Rank')!;
    const mara = await entry(s, b.id);
    expect(mara.extraFields).toEqual([]);
    expect(optionNames(res.body.types, tf.listId!, mara.values[tf.id])).toEqual(['Admiral']);
  });

  it.each([
    ['a chosen option the template does not have', { name: 'Rank', kind: 'choice', options: ['Ensign'] }],
    ['a different kind', { name: 'Rank', kind: 'text' }],
    ['a single choice against several at once', { name: 'Rank', kind: 'choice', multiple: true, options: ['Captain'] }],
  ] as Array<[string, { name: string; kind: string; multiple?: boolean; options?: string[] }]>)('refuses and changes nothing for %s', async (_, other) => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Mara');
    const rankA = await extra(s, a.id, { name: 'Rank', kind: 'choice', options: ['Captain'] });
    const rankB = await extra(s, b.id, other);
    const value = other.kind === 'text' ? 'Commodore' : [rankB.option(other.options![0]!)];
    await s.call('PUT', `${s.base}/entries/${b.id}/fields/${rankB.field.id}`, { value });
    const before = { a: await entry(s, a.id), b: await entry(s, b.id), types: await typesOf(s) };

    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields/${rankA.field.id}/promote`);
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'field_name_conflict', entries: ['Mara'] });
    expect({ a: await entry(s, a.id), b: await entry(s, b.id), types: await typesOf(s) }).toEqual(before);
  });

  it('leaves a same-named Extra Field on an Entry in the Trash alone instead of refusing', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Mara');
    const ageB = await extra(s, b.id, { name: 'Age', kind: 'text' });
    await s.call('POST', `${s.base}/entries/${b.id}/trash`);
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'Age', kind: 'number', onAllOfType: true });
    expect(res.status).toBe(201);
    expect((await entry(s, b.id)).extraFields.map((f: FieldDef) => f.id)).toEqual([ageB.field.id]);
  });

  it('refuses a new Template Field when an Entry has an Extra Field of another kind with that name', async () => {
    const s = await worldServer();
    const a = await s.create('Ilya');
    const b = await s.create('Mara');
    await extra(s, b.id, { name: 'Age', kind: 'text' });
    const res = await s.call('POST', `${s.base}/entries/${a.id}/fields`, { name: 'Age', kind: 'number', onAllOfType: true });
    expect(res.body.error).toEqual({ code: 'field_name_conflict', entries: ['Mara'] });
    const viaSettings = await s.call('POST', `${s.base}/types/character/fields`, { name: 'age', kind: 'number' });
    expect(viaSettings.body.error.code).toBe('field_name_conflict');
    expect(template(await typesOf(s), 'character').some((f) => f.name === 'Age')).toBe(false);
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
