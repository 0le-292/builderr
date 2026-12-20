import en from '../renderer/src/i18n/en.json';
import { formatTimeSpan } from '../renderer/src/i18n/time-span';
import type { Connection, ConnectionEntry, WorldInfo } from '../shared/api';
import { builtinName } from '../shared/builtin-names';
import { formatWorldDate } from '../shared/calendar';
import { relationHasEnded } from '../shared/relations';
import { deletedNameOf, type TextNode } from '../shared/text';
import type { WorldDb } from './db/world-db';
import { EntryStore } from './entry-store';
import { RelationStore } from './relation-store';
import { TemplateStore } from './template-store';

const labels = en.mirror;
export function slug(name: string) {
  return name.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss').replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '') || 'entry';
}

function stem({ name, id }: ConnectionEntry) {
  const suffix = id.slice(0, 8);
  if (!/^[\w-]+$/.test(suffix)) throw new Error(en.serverCli.mirrorFailed);
  return slug(name) + '--' + suffix;
}
const escape = (s: string) => s.replace(/[\\*_<>[\]#|!~\x60]/g, '\\$&');

export function markdown(node: TextNode, mention: (id: string) => string | undefined): string {
  const children = node.content ?? [];
  const parts = children.map(child => markdown(child, mention));
  const inline = parts.join('');
  const blocks = parts.join('\n\n');
  const attrs = node.attrs;
  switch (node.type) {
    case 'text': {
      let value = escape(node.text ?? '');
      for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') value = '**' + value + '**';
        if (mark.type === 'italic') value = '*' + value + '*';
        const url = String(mark.attrs?.href);
        if (mark.type === 'link' && /^https?:\/\/[^\s<>]+$/i.test(url)) value = '[' + value + '](<' + url + '>)';
      }
      return value;
    }
    case 'mention': return mention(String(attrs?.id)) ?? escape(deletedNameOf(node) ?? '');
    case 'inlineImage': return '_' + labels.image + (attrs?.caption ? ': ' + escape(String(attrs.caption)) : '') + '_';
    case 'hardBreak': return '  \n';
    case 'heading': return '#'.repeat(Math.min(6, Math.max(1, Number(attrs?.level) || 1))) + ' ' + inline;
    case 'horizontalRule': return '---';
    case 'blockquote': return blocks.replace(/^/gm, '> ');
    case 'bulletList':
    case 'orderedList': return parts.map((part, i) => {
      const prefix = node.type === 'bulletList' ? '- ' : Number(attrs?.start ?? 1) + i + '. ';
      return prefix + part.replaceAll('\n', '\n' + ' '.repeat(prefix.length));
    }).join('\n');
    case 'tableRow': return '| ' + parts.map(s => s.replace(/\n+/g, '<br>')).join(' | ') + ' |';
    case 'table':
      parts.splice(1, 0, '|' + ' --- |'.repeat(children[0]?.content?.length ?? 0));
      return parts.join('\n');
    case 'paragraph': return inline;
    default: return blocks;
  }
}

export interface MirrorWorld {
  name: string;
  folder: string;
  files: Map<string, string>;
}

export function renderWorld(db: WorldDb, world: WorldInfo, timestamp: string): MirrorWorld {
  const entries = new EntryStore(db, '');
  const relations = new RelationStore(db, '');
  const { types, fields, lists } = new TemplateStore(db).all();
  const options = new Map(lists.flatMap(l => l.options.map(o => [o.id, o.name ?? builtinName('option', o.key)] as const)));
  const active = entries.list();
  const byType = new Map(types.map(t => [t.id, t]));
  const names = new Map(types.map(t => [t.id, t.name ?? en.types[t.baseType].one]));
  const paths = new Map(active.map(e => {
    const base = byType.get(e.typeId)!.baseType;
    return [e.id, slug(en.types[base].many) + '/' + stem(e) + '.md'];
  }));
  const files = new Map<string, string>();
  const link = (e: ConnectionEntry) => paths.has(e.id) ? '[' + escape(e.name) + '](../' + paths.get(e.id) + ')' : escape(e.name);
  const span = (s: Parameters<typeof formatTimeSpan>[0]) => formatTimeSpan(s, world.eraSuffix);
  const describe = (c: Connection) => {
    if (c.kind === 'sibling') return link(c.entry) + ' (' + (c.half ? en.connections.half + ', ' : '') + en.connections.viaParents + ')';
    const r = c.relation;
    return [link(c.entry), r.timeSpan && span(r.timeSpan), relationHasEnded(r.timeSpan, world.present) && en.placeOverview.ended,
      r.certainty !== 'confirmed' && en.certainty[r.certainty], escape(r.role), r.parentage && en.parentage[r.parentage]]
      .filter(Boolean).join(' · ');
  };
  for (const entry of active) {
    const e = entries.get(entry.id);
    const base = byType.get(e.typeId)!.baseType;
    const timeKey = base === 'character' ? 'lifespan' : base === 'event' ? 'date' : 'existence';
    const metadata = { id: e.id, name: e.name, type: names.get(e.typeId), base_type: en.types[base].one,
      aliases: e.aliases, ...(e.timeSpan && { [timeKey]: span(e.timeSpan) }), last_edited: e.updatedAt, last_edited_by: e.updatedBy };
    const lines = ['---', ...Object.entries(metadata).map(([k, v]) => k + ': ' + JSON.stringify(v)), '---'];
    const connections = relations.connections(e.id, world.present);
    const values: string[] = [];
    for (const f of [...fields.filter(f => f.typeId === e.typeId), ...e.extraFields]) {
      const v = e.values[f.id];
      const ref = connections.references[f.id];
      let value = '';
      if (ref) {
        value = ref.current.map(describe).join(', ');
        if (ref.others.length) value += ' (' + en.fieldValue.earlier + ' ' + ref.others.map(describe).join(', ') + ')';
      } else if (Array.isArray(v)) value = v.map(id => escape(options.get(id) ?? '')).join(', ');
      else if (typeof v === 'boolean') value = v ? labels.yes : labels.no;
      else if (v != null && v !== '') value = escape(String(v) + (f.unit ? ' ' + f.unit : ''));
      if (value) values.push('- ' + escape(f.name ?? builtinName('field', f.key) ?? '') + ': ' + value);
    }
    function section(title: string, body: string) {
      if (body) lines.push('', '## ' + title, '', body);
    }
    section(labels.fields, values.join('\n'));
    section(labels.relations, connections.groups.map(g => '### ' + escape(g.label) + '\n\n' +
      g.sections.flatMap(s => s.connections.map(c => '- ' + escape(s.label) + ': ' + describe(c))).join('\n')).join('\n\n'));
    const mentions = new Map(e.mentioned.map(m => [m.id, link(m)]));
    if (e.text) section(labels.text, markdown(e.text, id => mentions.get(id)));
    const incoming = connections.mentionedIn;
    section(en.connections.mentionedIn.replace('{count}', String(incoming.length)), incoming.map(m => '- ' + link(m)).join('\n'));
    files.set(paths.get(e.id)!, lines.join('\n') + '\n');
  }
  if (files.size !== active.length) throw new Error(en.serverCli.mirrorFailed);
  files.set('README.md', ['# ' + escape(world.name), '', '- ' + labels.present + ': ' + formatWorldDate(world.present),
    '- ' + labels.era + ': ' + escape(world.eraSuffix), '- ' + labels.calendar, '- ' + labels.updated + ': ' + timestamp, '',
    ...types.map(t => '- ' + escape(names.get(t.id)!) + ': ' + active.filter(e => e.typeId === t.id).length), ''].join('\n'));
  return { name: world.name, folder: stem(world), files };
}

export function rootReadme(worlds: MirrorWorld[]) {
  return ['# World Mirror', '', labels.notice, '', ...worlds.map(w => '- [' + escape(w.name) + '](' + w.folder + '/)'), ''].join('\n');
}
