import type { EntryDetail, FieldValue, NewRelationInput, WorldInfo } from '../src/shared/api';
import { parseWorldDate } from '../src/shared/calendar';
import type { TextNode } from '../src/shared/text';
import type { TimeBoundary, TimeSpan } from '../src/shared/time-span';

type Request = (method: string, path: string, body?: unknown) => Promise<unknown>;

function date(year: number, precision: 'exact' | 'circa' = 'exact'): Extract<TimeBoundary, { kind: 'date' }> {
  const result = parseWorldDate(String(year));
  if ('error' in result) throw new Error(`Invalid fixture year ${year}`);
  return { kind: 'date', date: result.value, precision };
}

function span(start: number, end: number | 'open' | 'unknown' = 'open', precision?: 'circa'): TimeSpan {
  return { start: date(start, precision), end: typeof end === 'number' ? date(end) : { kind: end } };
}

/** Builds the acceptance world through the internal API. */
export async function seedKethraReach(request: Request, parentDir: string) {
  const world = await request('POST', '/api/worlds', { parentDir, name: 'Kethra Reach', eraSuffix: 'GZ', present: '50260' }) as WorldInfo;
  const base = `/api/worlds/${world.id}`;
  const ids = new Map<string, string>();
  const entryPath = (name: string) => `${base}/entries/${ids.get(name)}`;
  const entry = async (name: string, typeId: string, time?: TimeSpan) => {
    const { id } = await request('POST', `${base}/entries`, { name, typeId }) as EntryDetail;
    ids.set(name, id);
    if (time) await request('PUT', `${entryPath(name)}/time-span`, time);
  };
  const relate = async (typeId: string, source: string, target: string, options: Omit<NewRelationInput, 'typeId' | 'sourceId' | 'targetId'> = {}) => {
    const sourceId = ids.get(source);
    const targetId = ids.get(target);
    if (!sourceId || !targetId) throw new Error(`Missing fixture entry in ${source} → ${target}`);
    await request('POST', `${base}/relations`, { typeId, sourceId, targetId, ...options });
  };
  const field = (name: string, fieldId: string, value: FieldValue) =>
    request('PUT', `${entryPath(name)}/fields/${fieldId}`, { value });

  // Nilo is reachable from Kael only through Mira, who kept her own name.
  for (const [name, year] of [
    ['Elda Varos', 50150], ['Kael Varos', 50178], ['Mira Tannen', 50179],
    ['Jaro Pell', 50176], ['Nilo Varos', 50201], ['Rina Varos', 50212], ['Siv Varos', 50215],
  ] as const) await entry(name, 'character', span(year));
  await relate('married-to', 'Mira Tannen', 'Jaro Pell', { timeSpan: span(50199, 50205) });
  await relate('married-to', 'Mira Tannen', 'Kael Varos', { timeSpan: span(50209) });
  await relate('parent-of', 'Elda Varos', 'Kael Varos');
  for (const parent of ['Mira Tannen', 'Jaro Pell']) await relate('parent-of', parent, 'Nilo Varos');
  for (const parent of ['Mira Tannen', 'Kael Varos']) {
    await relate('parent-of', parent, 'Rina Varos');
    await relate('parent-of', parent, 'Siv Varos');
  }
  await request('POST', `${entryPath('Siv Varos')}/trash`);

  for (const [name, time] of [
    ['Harlan Corrin', span(50098)], ['Vesna Corrin', span(50102, 50175, 'circa')], ['Mira Corrin', span(50106)],
    ['Tomas Ombra', span(50105, 50168)], ['Lise Ombra', span(50110, 50181)],
    ['Jory Vance', span(50141, 50190)], ['Aren Corrin', span(50128, 50179)], ['Sel Ombra', span(50134, 50197)], ['Orla Ombra'],
    ['Dace Halvorn', span(50136, 50192, 'circa')],
    ['Ilya Corrin', span(50161, 'open', 'circa')], ['Kael Corrin', span(50164, 'unknown')],
    ['Neri Asko', span(50166)], ['Tesh Varo', span(50168)],
    ['Tam Asko-Corrin', span(50199)], ['Rian Asko-Corrin', span(50196)],
    ['Lia Asko-Corrin', span(50222)], ['Orin Asko-Corrin', span(50220)],
    ['Alys Venn'], ['Oren Tal'], ['Tessaly Venn'], ['Mara Venn'], ['Sera Venn'],
  ] as const) await entry(name, 'character', time);

  for (const [a, b, time] of [
    ['Harlan Corrin', 'Vesna Corrin', span(50120, 50139)],
    ['Harlan Corrin', 'Mira Corrin', span(50142)],
    ['Tomas Ombra', 'Lise Ombra', span(50126, 50168)],
    ['Aren Corrin', 'Sel Ombra', span(50158, 50179)],
    ['Lia Asko-Corrin', 'Orin Asko-Corrin', span(50245)],
  ] as const) await relate('married-to', a, b, { timeSpan: time });
  await relate('partner-of', 'Ilya Corrin', 'Neri Asko', { timeSpan: span(50193) });
  await relate('sibling-of', 'Neri Asko', 'Tesh Varo');
  await relate('parent-of', 'Dace Halvorn', 'Ilya Corrin', { certainty: 'rumor' });
  for (const [parents, children] of [
    [['Harlan Corrin'], ['Jory Vance']],
    [['Harlan Corrin', 'Vesna Corrin'], ['Aren Corrin']],
    [['Tomas Ombra', 'Lise Ombra'], ['Sel Ombra', 'Orla Ombra']],
    [['Aren Corrin', 'Sel Ombra'], ['Kael Corrin', 'Ilya Corrin']],
    [['Ilya Corrin', 'Neri Asko'], ['Tam Asko-Corrin', 'Rian Asko-Corrin']],
    [['Tam Asko-Corrin'], ['Lia Asko-Corrin']],
    [['Rian Asko-Corrin'], ['Orin Asko-Corrin']],
  ] as const) for (const parent of parents) for (const child of children) {
    await relate('parent-of', parent, child, child === 'Orla Ombra' ? { parentage: 'adopted' } : {});
  }

  for (const [name, kind, inside] of [
    ['Andara Galaxy', 'galaxy'],
    ['Kethra System', 'system', 'Andara Galaxy'],
    ['Kethra IV', 'planet', 'Kethra System'],
    ['Ashfall Region', 'region', 'Kethra IV'],
    ['Blackglass Reach', 'region', 'Kethra IV'],
    ['Halcyon Gate', 'station'],
    ['Varn Station', 'station'],
    ...['Ashgate', 'Cinderbank', 'Ember Quay', 'Port Vale', 'Sable Crossing', 'West Lantern'].map((name) => [name, 'city', 'Ashfall Region']),
    ...['Blackglass', 'Bracken', 'Glasswater', 'Redbank', 'Saltwatch', 'White Cairn'].map((name) => [name, 'city', 'Blackglass Reach']),
    ['Harbor District', 'district', 'Port Vale'],
    ['Vale Dockworks', 'building', 'Harbor District'],
  ]) {
    await entry(name!, 'place');
    await field(name!, 'place.place-kind', [`place-kind.${kind}`]);
    if (inside) await relate('located-in', name!, inside);
  }
  await relate('located-in', 'Halcyon Gate', 'Kethra System', { timeSpan: span(50189, 50232) });
  await relate('located-in', 'Halcyon Gate', 'Kethra IV', { timeSpan: span(50232) });
  const text = (value: string): TextNode => ({ type: 'text', text: value });
  const mention = (name: string): TextNode => ({ type: 'mention', attrs: { id: ids.get(name) } });
  const paragraph = (...content: TextNode[]): TextNode => ({ type: 'paragraph', content });
  for (const [name, alias, climate, population, content] of [
    ['Kethra IV', 'Kethra Prime', 'Cold desert', 1900000, [
      paragraph(text('Kethra IV is a cold desert world in the Kethra System. Most arrivals pass through '), mention('Port Vale'),
        text(', where the cliff road links the docks to the settlements of Ashfall Region. '), mention('Ilya Corrin'), text(' grew up in the shipyards there.')),
      { type: 'heading', attrs: { level: 2 }, content: [text('Ports and settlements')] },
      paragraph(text('The settlements of Blackglass Reach trade through Port Vale. Halcyon Gate moved from Kethra System to orbit Kethra IV in 50232 GZ.')),
    ]],
    ['Port Vale', 'The Vale', 'Cool coastal', 82000, [
      paragraph(text('Port Vale is the main port of Ashfall Region, on '), mention('Kethra IV'),
        text('. Its dockworkers run the yards in the Harbor District.')),
    ]],
  ] as const) {
    await request('PATCH', entryPath(name), { aliases: [alias] });
    await request('PUT', `${entryPath(name)}/text`, { text: { type: 'doc', content } });
    await field(name, 'place.climate', climate);
    await field(name, 'place.gravity', 0.91);
    await field(name, 'place.population', population);
  }
  await entry('Human', 'life-form');
  await entry('Ash glasswing', 'life-form');
  await relate('comes-from', 'Human', 'Kethra IV');
  await relate('comes-from', 'Ash glasswing', 'Ashfall Region');
  await relate('comes-from', 'Ilya Corrin', 'Kethra IV');

  for (const [name, type, time, categories] of [
    ['Andara Prime', 'state', span(49970)],
    ['Kethran Republic', 'state', span(50179)],
    ['Ashfall Commonwealth', 'state', span(50185)],
    ['Varn Protectorate', 'state', span(50078)],
    ['Free Vale Front', 'organization', span(50252), ['rebellion']],
    ['Kethran Navy', 'organization', span(50155), ['military']],
    ['Harbor Commission', 'organization', span(50187, 50203), ['government']],
    ['Joint Border Authority', 'organization', span(50190), ['government', 'producer']],
  ] as const) {
    await entry(name, type, time);
    if (categories) await field(name, 'organization.categories', categories.map((category) => `organization-category.${category}`));
  }
  await entry('Picket cutter', 'vehicle');
  await entry('Border transponder', 'technology');

  for (const [part, whole] of [
    ['Kethran Republic', 'Andara Prime'],
    ['Ashfall Commonwealth', 'Kethran Republic'],
    ['Kethran Navy', 'Kethran Republic'],
    ['Harbor Commission', 'Ashfall Commonwealth'],
    ['Joint Border Authority', 'Kethran Republic'],
    ['Joint Border Authority', 'Varn Protectorate'],
  ] as const) await relate('part-of', part, whole);
  await relate('vassal-of', 'Varn Protectorate', 'Kethran Republic');
  for (const [person, group, time, role] of [
    ['Sera Venn', 'Andara Prime', span(50220), 'President'],
    ['Mara Venn', 'Kethran Republic', span(50218), 'President'],
    ['Neri Asko', 'Ashfall Commonwealth', span(50240), 'Governor'],
    ['Oren Tal', 'Varn Protectorate', span(50225), 'Protector'],
    ['Alys Venn', 'Kethran Navy', span(50222), 'Admiral'],
    ['Oren Tal', 'Kethran Navy', span(50222), 'Admiral'],
    ['Tessaly Venn', 'Kethran Navy', span(50228), 'Admiral'],
    ['Aren Corrin', 'Kethran Navy', span(50162, 50179), 'Admiral'],
    ['Tesh Varo', 'Joint Border Authority', span(50221), 'Director'],
  ] as const) await relate('leads', person, group, { timeSpan: time, role });
  await relate('member-of', 'Ilya Corrin', 'Kethran Navy', { timeSpan: span(50179, 50184), role: 'Pilot' });
  await relate('works-for', 'Orla Ombra', 'Joint Border Authority', { role: 'Navigator' });
  await relate('controls', 'Kethran Republic', 'Kethra IV', { timeSpan: span(50179) });
  await relate('controls', 'Varn Protectorate', 'Kethra IV', { timeSpan: span(50130, 50178) });
  await relate('controls', 'Free Vale Front', 'Port Vale', { timeSpan: span(50252), certainty: 'rumor' });
  await relate('controls', 'Kethran Navy', 'Halcyon Gate', { timeSpan: span(50189) });
  await relate('controls', 'Kethran Navy', 'Varn Station', { timeSpan: span(50231), certainty: 'rumor' });
  await relate('produces', 'Kethran Navy', 'Picket cutter', { timeSpan: span(50201) });
  await relate('allied-with', 'Kethran Navy', 'Joint Border Authority');
  await relate('produces', 'Joint Border Authority', 'Border transponder');

  await entry('Act II: the betrayal', 'note');
  for (const name of ['Ilya Corrin', 'Kethra IV', 'Act II: the betrayal']) await request('PUT', `${entryPath(name)}/favorite`);
  return { world, ids };
}
