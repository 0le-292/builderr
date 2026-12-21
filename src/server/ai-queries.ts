// The same read-only projection runs locally and on the Server World host.
// Select output fields explicitly: store records also contain private author and image data.
import en from '../renderer/src/i18n/en.json';
import { CANON_STATUSES, type ConnectionEntry, type EntrySummary, type RelationInfo, type WorldInfo } from '../shared/api';
import { builtinName } from '../shared/builtin-names';
import { compareAtCommonGranularity, formatWorldDate, parseWorldDate, type WorldDate } from '../shared/calendar';
import { fold } from '../shared/find-entries';
import { datedBoundaryValue, relationAppliesAtPresent } from '../shared/relations';
import { plainText } from '../shared/text';
import { ageOf, dateRange, type TimeBoundary, type TimeSpan } from '../shared/time-span';
import type { WorldDb } from './db/world-db';
import { EntryStore } from './entry-store';
import { RelationStore } from './relation-store';
import { searchWorld } from './search';
import { TemplateStore } from './template-store';
import { timeline } from './timeline';

export type AiResult = { text: string; isError?: boolean };
export const problem = (text: string): AiResult => ({ text, isError: true });
const answer = (value: unknown): AiResult => ({ text: JSON.stringify(value) });

function possibleDate(boundary: TimeBoundary, side: 'start' | 'end'): WorldDate | null {
  if (boundary.kind !== 'date') return null;
  if (boundary.precision === 'between' && side === 'end') return boundary.date2;
  const value = dateRange(boundary)[side];
  return value === null ? null : { ...boundary.date, value };
}

function touchesRange(span: TimeSpan, from: WorldDate, to: WorldDate, present: WorldDate): boolean {
  const start = possibleDate(span.start, 'start');
  if (start && compareAtCommonGranularity(start, to) > 0) return false;
  let end = possibleDate(span.end ?? span.start, 'end');
  if (span.end?.kind === 'open') {
    // The Timeline ends an ongoing span at the Present, or at its start if it begins later.
    end = start && compareAtCommonGranularity(start, present) > 0 ? possibleDate(span.start, 'end') : present;
  }
  return !end || compareAtCommonGranularity(end, from) >= 0;
}

export function queryWorld(db: WorldDb, world: WorldInfo, author: string, args: Record<string, string>): AiResult {
  if (!world.allowAiAccess) return problem('AI Access is turned off for this world by its owner.');
  const entries = new EntryStore(db, author);
  const relations = new RelationStore(db, author);
  const { types, fields, lists } = new TemplateStore(db).all();
  const names = new Map(types.map(t => [t.id, t.name ?? en.types[t.baseType].one]));
  // Every Entry outside the Trash, Discarded ones included: the AI tells them apart by their Canon Status (spec M12).
  const active = entries.list();
  const canonStatusOf = new Map(world.canonStatusEnabled ? active.map(e => [e.id, e.canonStatus]) : []);
  const summary = ({ id, name, typeId }: Pick<EntrySummary, 'id' | 'name' | 'typeId'>) =>
    ({ id, name, type: names.get(typeId), canonStatus: canonStatusOf.get(id) });
  const connection = ({ id, name }: ConnectionEntry) => ({ id, name, canonStatus: canonStatusOf.get(id) });
  const date = (d: WorldDate) => [formatWorldDate(d), world.eraSuffix].filter(Boolean).join(' ');
  const boundary = (b?: TimeBoundary) => b?.kind === 'date'
    ? { precision: b.precision, date: date(b.date), date2: b.precision === 'between' ? date(b.date2) : undefined }
    : b?.kind;
  const period = (s: TimeSpan | null) => s && ({ start: boundary(s.start), end: boundary(s.end) });
  const textOf = (entry: ReturnType<EntryStore['get']>, formatImage?: (caption: string) => string) => {
    const mentions = new Map(entry.mentioned.map(m => [m.id, m.trashed ? '' : m.name]));
    // Missing targets can have a plain-text name saved in the document after Delete forever.
    return entry.text ? plainText(entry.text, id => mentions.get(id) ?? null, formatImage) : '';
  };

  if (args.tool === 'search_entries') {
    const wantedCanonStatus = CANON_STATUSES.find(canonStatus => canonStatus === args.canon_status);
    if (args.canon_status !== undefined && !world.canonStatusEnabled) return problem('This world does not use Canon Status.');
    if (args.canon_status !== undefined && !wantedCanonStatus) {
      return problem(`Unknown canon_status. Use ${CANON_STATUSES.join(', ')}.`);
    }
    // The normal search index includes Mentions of trashed Entries. Match against the visible text.
    const affected = new Set((db.prepare(`
      SELECT DISTINCT m.entry_id FROM mention m JOIN entry target ON target.id = m.target_id
      WHERE target.trashed_at IS NOT NULL
    `).all() as Array<{ entry_id: string }>).map(row => row.entry_id));
    const { hits } = searchWorld(db, author, args.query ?? '', (id, plain) =>
      affected.has(id) ? textOf(entries.get(id)) : plain, { canonStatus: wantedCanonStatus });
    return answer(hits.slice(0, 50).map(({ entry, alias, field, excerpt }) => ({
      ...summary(entry), alias, field, excerpt: excerpt ?? textOf(entries.get(entry.id)).slice(0, 160),
    })));
  }

  if (args.tool === 'list_entries') {
    const type = fold(args.type ?? '');
    const offset = Number(args.offset ?? 0);
    const selected = types.find(t => t.id === args.type || fold(names.get(t.id)!) === type
      || (!t.name && fold(en.types[t.baseType].many) === type));
    if (!selected) return problem('Unknown entry type. See world_overview.');
    return answer(active.filter(e => e.typeId === selected.id)
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
      .slice(offset, offset + 50).map(summary));
  }

  const catalog = relations.all();
  if (args.tool === 'world_overview') {
    const counts = new Map<string, number>();
    for (const e of active) counts.set(e.typeId, (counts.get(e.typeId) ?? 0) + 1);
    return answer({
      name: world.name, present: date(world.present), eraSuffix: world.eraSuffix,
      entryTypes: types.map(({ id }) => ({ id, name: names.get(id), count: counts.get(id) ?? 0 })),
      canonStatuses: world.canonStatusEnabled
        ? Object.fromEntries(CANON_STATUSES.map(canonStatus => [canonStatus, active.filter(e => e.canonStatus === canonStatus).length]))
        : undefined,
      relationGroups: catalog.groups.map(g => g.name ?? builtinName('relation-group', g.key)),
    });
  }

  const byId = new Map(active.map(e => [e.id, e]));
  const relationTypes = new Map(catalog.types.map(t => [t.id, t]));
  const relation = (r: RelationInfo) => {
    const type = relationTypes.get(r.typeId)!;
    return {
      source: summary(byId.get(r.sourceId)!), target: summary(byId.get(r.targetId)!),
      directed: type.directed, type: type.forwardName ?? builtinName('relation-forward', type.key),
      role: r.role, certainty: r.certainty, parentage: r.parentage, timeSpan: period(r.timeSpan),
    };
  };
  if (args.tool === 'get_entry') {
    if (!!args.id === !!args.name) return problem('Specify either id or name.');
    const matches = active.filter(e => args.id ? e.id === args.id : fold(e.name) === fold(args.name!));
    if (matches.length > 1) return problem('Several entries match. Use search_entries and specify an id.');
    if (!matches[0]) return problem('Entry not found.');
    const e = entries.get(matches[0].id);
    const connections = relations.connections(e.id, world.present);
    const options = new Map(lists.flatMap(l => l.options.map(o => [o.id, o.name ?? builtinName('option', o.key)] as const)));
    const definitions = [...fields.filter(f => f.typeId === e.typeId), ...e.extraFields];
    return answer({
      ...summary(e), aliases: e.aliases, timeSpan: period(e.timeSpan), text: textOf(e, caption => `[image: ${caption}]`),
      fields: definitions.map(f => {
        const value = e.values[f.id];
        return {
          name: f.name ?? builtinName('field', f.key), unit: f.unit || undefined,
          value: f.kind === 'reference' ? connections.references[f.id]?.current.map(c => connection(c.entry)) ?? []
            : Array.isArray(value) ? value.map(id => options.get(id)) : value ?? null,
        };
      }),
      relations: relations.forEntry(e.id).map(relation), mentionedIn: connections.mentionedIn.map(connection),
    });
  }

  const point = args.tool === 'at_date';
  if (!point && args.tool !== 'timeline_between') return problem('Unknown query.');
  const from = parseWorldDate((point ? args.date : args.from) ?? '', world.eraSuffix);
  const to = point ? from : parseWorldDate(args.to ?? '', world.eraSuffix);
  if ('error' in from || 'error' in to || compareAtCommonGranularity(from.value, to.value) > 0) {
    return problem('Invalid world date or range. Use year, month.year or day.month.year.');
  }
  const rows: { sort: number; data: unknown }[] = [];
  const include = (span: TimeSpan | null, data: unknown) => {
    if (!span) {
      if (point) rows.push({ sort: -Infinity, data });
      return;
    }
    const end = span.end ?? span.start;
    if (point ? !relationAppliesAtPresent({ start: span.start, end }, from.value)
      : !touchesRange(span, from.value, to.value, world.present)) return;
    rows.push({ sort: datedBoundaryValue(span.start) ?? datedBoundaryValue(end) ?? Infinity, data });
  };
  for (const group of timeline(db, world.present, null, { includeDiscarded: true }).groups) {
    for (const row of group.rows) {
      if (row.kind !== 'entry') continue;
      const lifespanEnd = row.timeSpan.end;
      if (point && group.id === 'lifespans' && lifespanEnd?.kind === 'date'
        && compareAtCommonGranularity(lifespanEnd.date, from.value) <= 0) continue;
      include(row.timeSpan, {
        ...summary(row.entry), group: group.id, timeSpan: period(row.timeSpan),
        age: point && group.id === 'lifespans' ? ageOf(row.timeSpan, from.value) : undefined,
      });
    }
  }
  for (const r of relations.activeRelations()) include(r.timeSpan, { group: 'relations', ...relation(r) });
  return answer(rows.sort((a, b) => a.sort - b.sort).map(r => r.data));
}
