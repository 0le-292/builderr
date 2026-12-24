import en from '../renderer/src/i18n/en.json';
import { fieldLabel, formatNumber, formatWorldDateWithEra, optionLabel, t, typeLabel } from '../renderer/src/i18n/i18n';
import { formatTimeBoundary, formatTimeSpan } from '../renderer/src/i18n/time-span';
import { CANON_STATUSES, type Connection, type ConnectionEntry, type WorldInfo } from '../shared/api';
import { isWebAddress } from '../shared/web-address';
import { relationHasEnded, relationStartsAfterPresent } from '../shared/relations';
import { deletedNameOf, mentionTextOf, type TextNode } from '../shared/text';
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

/** `mention` answers with the link to an Entry that still exists; `text` is the Mention Text to show for it. */
export function markdown(node: TextNode, mention: (id: string, text: string | null) => string | undefined): string {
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
        if (mark.type === 'strike') value = '~~' + value + '~~';
        if (mark.type === 'underline') value = '<ins>' + value + '</ins>';
        if (mark.type === 'link' && isWebAddress(url) && !/[\s<>\\]/.test(url)) {
          value = '[' + value + '](<' + url.replaceAll('|', '%7C') + '>)';
        }
      }
      return value;
    }
    case 'mention': {
      const text = mentionTextOf(node);
      return mention(String(attrs?.id), text) ?? escape(text ?? deletedNameOf(node) ?? en.editor.deletedEntry);
    }
    case 'inlineImage': return '_' + labels.image + (attrs?.caption ? ': ' + escape(String(attrs.caption)) : '') + '_';
    case 'hardBreak': return '  \n';
    // The editor starts at level 2, the file's own sections too. Text headings sit one level below "## Text".
    case 'heading': return '#'.repeat(Math.min(6, Math.max(2, Number(attrs?.level) || 2) + 1)) + ' ' + inline;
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
    // A sentence starting with "- " or "1. " must stay a sentence, not turn into a list.
    case 'paragraph': return inline.replace(/^([-+])(?= |$)/, '\\$1').replace(/^(\d+)([.)])(?= |$)/, '$1\\$2');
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
  const options = new Map(lists.map(l => [l.id, l.options]));
  const active = entries.list();
  const byType = new Map(types.map(t => [t.id, t]));
  const paths = new Map(active.map(e => {
    const base = byType.get(e.typeId)!.baseType;
    return [e.id, slug(en.types[base].many) + '/' + stem(e) + '.md'];
  }));
  const files = new Map<string, string>();
  const link = (e: ConnectionEntry, text: string | null = null) => {
    const shown = escape(text ?? e.name);
    return paths.has(e.id) ? '[' + shown + '](../' + paths.get(e.id) + ')' : shown;
  };
  const span = (s: Parameters<typeof formatTimeSpan>[0]) => formatTimeSpan(s, world.eraSuffix);
  const describe = (c: Connection) => {
    if (c.kind === 'sibling') return link(c.entry) + ' (' + (c.half ? en.connections.half + ', ' : '') + en.connections.viaParents + ')';
    const r = c.relation;
    return [link(c.entry), r.timeSpan && escape(span(r.timeSpan)), relationHasEnded(r.timeSpan, world.present) && en.placeOverview.ended,
      r.certainty !== 'confirmed' && en.certainty[r.certainty], escape(r.role), r.parentage && en.parentage[r.parentage]]
      .filter(Boolean).join(' · ');
  };
  for (const entry of active) {
    const e = entries.get(entry.id);
    const type = byType.get(e.typeId)!;
    const base = type.baseType;
    const timeKey = base === 'character' ? 'lifespan' : base === 'event' ? 'date' : 'existence';
    // The Canon Status tells the AI which Entries are only ideas or Discarded (spec M12). Discarded ones stay in the mirror.
    const metadata = { id: e.id, name: e.name, type: typeLabel(type), base_type: en.types[base].one,
      ...(world.canonStatusEnabled && { canon_status: e.canonStatus }), aliases: e.aliases, ...(e.timeSpan && { [timeKey]: span(e.timeSpan) }), last_edited: e.updatedAt, last_edited_by: e.updatedBy };
    const lines = ['---', ...Object.entries(metadata).map(([k, v]) => k + ': ' + JSON.stringify(v)), '---'];
    const connections = relations.connections(e.id, world.present);
    const values: string[] = [];
    for (const f of [...fields.filter(f => f.typeId === e.typeId), ...e.extraFields]) {
      const v = e.values[f.id];
      const ref = connections.references[f.id];
      let value = '';
      if (ref) {
        const history = ref.others.map(c => {
          const period = c.relation.timeSpan;
          const earlier = !relationStartsAfterPresent(period, world.present);
          const dates = earlier && period?.start.kind === 'unknown' && period.end?.kind === 'date'
            ? t('timeSpan.until', { end: formatTimeBoundary(period.end, world.eraSuffix) })
            : period && span(period);
          return (earlier ? en.fieldValue.earlier + ' ' : '') + link(c.entry)
            + (dates ? ' ' + t('fieldValue.referencePeriod', { period: escape(dates) }) : '');
        });
        value = [...ref.current.map(describe), ...history].join(', ');
      } else if (Array.isArray(v)) {
        value = (options.get(f.listId ?? '') ?? []).filter(o => v.includes(o.id)).map(o => escape(optionLabel(o))).join(', ');
      } else if (typeof v === 'number') value = formatNumber(v) + (f.unit ? ' ' + escape(f.unit) : '');
      else if (typeof v === 'boolean') value = v ? labels.yes : labels.no;
      else if (v != null && v !== '') value = escape(v);
      if (value) values.push('- ' + escape(fieldLabel(f)) + ': ' + value);
    }
    function section(title: string, body: string) {
      if (body) lines.push('', '## ' + title, '', body);
    }
    section(labels.fields, values.join('\n'));
    section(labels.relations, connections.groups.map(g => '### ' + escape(g.label) + '\n\n' +
      g.sections.flatMap(s => s.connections.map(c => '- ' + escape(s.label) + ': ' + describe(c))).join('\n')).join('\n\n'));
    const mentions = new Map(e.mentioned.map(m => [m.id, m]));
    if (e.text) section(labels.text, markdown(e.text, (id, text) => mentions.has(id) ? link(mentions.get(id)!, text) : undefined));
    const incoming = connections.mentionedIn;
    section(en.connections.mentionedIn.replace('{count}', String(incoming.length)), incoming.map(m => '- ' + link(m)).join('\n'));
    files.set(paths.get(e.id)!, lines.join('\n') + '\n');
  }
  if (files.size !== active.length) throw new Error(en.serverCli.mirrorFailed);
  files.set('README.md', ['# ' + escape(world.name), '', '- ' + en.worldForm.presentLabel + ': ' + escape(formatWorldDateWithEra(world.present, world.eraSuffix)),
    '- ' + en.worldForm.eraSuffixLabel + ': ' + escape(world.eraSuffix), '- ' + labels.calendar, '- ' + labels.updated + ': ' + timestamp, '',
    ...types.map(t => '- ' + escape(typeLabel(t)) + ': ' + active.filter(e => e.typeId === t.id).length),
    ...(world.canonStatusEnabled ? ['- ' + en.canonStatus.label + ': ' + CANON_STATUSES.map(canonStatus =>
      en.canonStatus[canonStatus] + ' ' + active.filter(e => e.canonStatus === canonStatus).length).join(' · '), '', labels.canonStatusNotice] : []),
    ''].join('\n'));
  return { name: world.name, folder: stem(world), files };
}

export function rootReadme(worlds: MirrorWorld[]) {
  return ['# ' + labels.title, '', labels.notice, '', ...worlds.map(w => '- [' + escape(w.name) + '](' + w.folder + '/)'), ''].join('\n');
}
