import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import type { EntrySummary, EntryTypeInfo, MentionedEntry, WorldInfo } from '../../../shared/api';
import type { EntryRevision } from '../../../shared/changes';
import { EMPTY_TEXT, shownMention, type TextDoc } from '../../../shared/text';
import { api, codeOf } from '../api/client';
import { usePages } from '../api/pages';
import { ChangedValues } from '../changes/ChangedValues';
import { writingSessions } from '../changes/sessions';
import { wordDiff } from '../changes/word-diff';
import { whenSaved } from '../editor/text-saves';
import { errorText, t } from '../i18n/i18n';
import { Button, Icon, TypeIcon, useScrollingClass } from '../ui/components';

type Target = Pick<EntrySummary, 'id' | 'typeId' | 'name'>;
interface Links {
  types: Map<string, EntryTypeInfo>;
  onOpen: (id: string) => void;
}

interface Props extends Links {
  world: WorldInfo;
  entry: Target;
  revision: number;
  initialRevisionId?: number;
  reader: boolean;
  disabled: boolean;
  onRestore: (id: number) => Promise<void>;
}

const locale = t('app.dateLocale');
const shortDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
const longDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function timestamp(iso: string) {
  const date = new Date(iso);
  const day = date.getFullYear() === new Date().getFullYear() ? shortDate : longDate;
  return t('changes.timestamp', { date: day.format(date), time: clock.format(date) });
}

function byline(author: string, savedAt: string) {
  return t('changes.byline', { author, when: timestamp(savedAt) });
}

function EntryLink({ entry, types, onOpen, label }: Links & { entry: Target; label?: string }) {
  const type = types.get(entry.typeId);
  return <button className="wb-entry-link" type="button" data-entry-id={entry.id}
    title={entry.name} onClick={() => onOpen(entry.id)}>
    {type && <TypeIcon type={type.baseType} />}
    <span className="wb-entry-link-name">{label ?? entry.name}</span>
  </button>;
}

export function ChangesPage({ world, entry, revision, initialRevisionId, disabled, onRestore, ...links }: Props) {
  const [selected, select] = useState(initialRevisionId);
  const load = useCallback(async (after?: string) => {
    await whenSaved(world.id, entry.id);
    return api.changes(world.id, entry.id, after);
  }, [world.id, entry.id]);
  const { data, busy, showMore, error } = usePages(load, revision);
  const list = useScrollingClass<HTMLDivElement>();
  const rows = data?.rows ?? [];
  const first = rows.find(row => row.revision)?.revision;
  const current = rows.find(row => row.revision?.current)?.revision;
  const id = selected ?? first?.id;
  return <section className="entry-page changes text-ui wb-number">
    <header><h1 className="text-title">{t('changes.title')}</h1><EntryLink entry={entry} {...links} /></header>
    <div className="changes-columns">
      <div className="change-list wb-scroll" ref={list}>
        {error && <p className="form-error" role="alert">{error}</p>}
        {data && !rows.length && <p className="changes-muted">{t('changes.empty')}</p>}
        {writingSessions(rows).map(group => {
          const latest = group[0]!;
          return <section key={latest.id} className="writing-session">
            <div className="session-heading">
              <span className="text-ui-strong">{latest.authorName}</span>
              <time className="text-label changes-muted" dateTime={latest.changedAt}>{timestamp(latest.changedAt)}</time>
            </div>
            {group.map(row => {
              const r = row.revision;
              if (!r) return row.details ? <ChangedValues key={row.id} details={row.details} era={world.eraSuffix} />
                : <div key={row.id} className="change">{t(`changes.kind.${row.kind}`)}</div>;
              return <Fragment key={row.id}>
                <Button variant="ghost" className="revision" aria-current={id === r.id}
                  title={byline(row.authorName, r.savedAt)} onClick={() => select(r.id)}>
                  {t('changes.text')}
                  {r.current && <span className="text-label changes-muted">{t('changes.current')}</span>}
                  {!r.applied && <span className="unapplied text-caption">{t('changes.notApplied')}</span>}
                  <Icon name="chevron-right" />
                </Button>
                {r.restoredFrom && <div className="revision-origin text-label">
                  {t('changes.origin', { when: timestamp(r.restoredFrom.savedAt) })}
                </div>}
              </Fragment>;
            })}
          </section>;
        })}
        {data?.nextCursor && <Button size="sm" disabled={busy} onClick={showMore}>{t('changes.older')}</Button>}
        {busy && <p className="changes-muted" role="status">{t('app.loading')}</p>}
      </div>
      {id !== undefined && <Comparison key={id} worldId={world.id} entryId={entry.id} id={id} currentId={current?.id}
        revision={revision} disabled={disabled} onRestore={onRestore} {...links} />}
    </div>
  </section>;
}

type Baseline = { text: TextDoc; mentioned: MentionedEntry[]; label: string };
type ComparisonProps = Pick<Props, 'reader' | 'revision' | 'disabled' | 'onRestore'> & Links & {
  worldId: string; entryId: string; id: number; currentId?: number;
};

function Comparison({ reader, worldId, entryId, id, currentId, revision, disabled, onRestore, ...links }: ComparisonProps) {
  const [withCurrent, setWithCurrent] = useState(false);
  const [pair, setPair] = useState<{ selected: EntryRevision; baseline?: Baseline }>();
  const [error, setError] = useState<string>();
  const scroll = useScrollingClass<HTMLElement>();
  useEffect(() => {
    let active = true;
    async function read() {
      const selected = await api.revision(worldId, entryId, id);
      const compareCurrent = withCurrent && !selected.current;
      const other = compareCurrent ? currentId : selected.previousId;
      let baseline: Baseline | undefined;
      if (other) {
        const r = await api.revision(worldId, entryId, other);
        baseline = { text: r.text, mentioned: r.mentioned, label: byline(r.authorName, r.savedAt) };
      } else if (compareCurrent) {
        // The current text can predate Revisions, or its row can be on a later page.
        const entry = await api.entry(worldId, entryId);
        baseline = { text: entry.text ?? EMPTY_TEXT, mentioned: entry.mentioned, label: t('changes.current') };
      }
      if (active) setPair({ selected, baseline });
    }
    setError(undefined);
    void read().catch(err => { if (active) setError(errorText(codeOf(err))); });
    return () => { active = false; };
  }, [worldId, entryId, id, currentId, revision, withCurrent]);

  const restore = async () => {
    setError(undefined);
    try { await onRestore(id); }
    catch (err) { setError(errorText(codeOf(err))); }
  };
  return <article className="comparison wb-scroll" ref={scroll}>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!error && !pair && <p className="changes-muted" role="status">{t('app.loading')}</p>}
    {pair && <>
      <div className="comparison-heading">
        <h2 className="text-section">{byline(pair.selected.authorName, pair.selected.savedAt)}</h2>
        {!reader && !pair.selected.current && <Button disabled={disabled} onClick={() => void restore()}>{t('changes.restore')}</Button>}
      </div>
      {!pair.selected.current && <div className="check-field">
        <label className="check"><input type="checkbox" checked={withCurrent} onChange={e => setWithCurrent(e.target.checked)} />
          {t('changes.compare')}
        </label>
      </div>}
      <p className="text-label changes-muted">{pair.baseline
        ? t('changes.compared', { revision: pair.baseline.label }) : t('changes.first')}</p>
      <Prose {...pair} {...links} />
    </>}
  </article>;
}

function Prose({ selected, baseline, ...links }: Links & { selected: EntryRevision; baseline?: Baseline }) {
  const { paragraphs, changed } = useMemo(() => wordDiff(baseline?.text ?? selected.text, selected.text), [selected, baseline]);
  const targets = new Map([...(baseline?.mentioned ?? []), ...selected.mentioned].map(entry => [entry.id, entry]));
  return <>
    {baseline && !changed && <p className="changes-muted">{t(JSON.stringify(baseline.text) === JSON.stringify(selected.text)
      ? 'changes.identical' : 'changes.formatting')}</p>}
    <div className="wb-prose text-prose">
      {paragraphs.map((line, i) => <p key={i}>{line.map(({ difference, text, mention }, j) => {
        const target = mention && targets.get(String(mention.attrs?.id));
        const shown = mention && (shownMention(mention, () => target?.name ?? null) ?? t('editor.deletedEntry'));
        // Not struck through like in the editor: here that means "removed".
        const value = !mention ? text : target && !target.trashed ? <EntryLink entry={target} label={shown} {...links} />
          : <span className="mention-gone" title={target ? t('editor.trashedEntry', { name: target.name }) : undefined}>{shown}</span>;
        const Mark = difference === 'added' ? 'ins' : difference === 'removed' ? 'del' : Fragment;
        return <Fragment key={j}>
          {difference === 'added' && line[j - 1]?.difference === 'removed' && ' '}
          <Mark>{value}</Mark>
        </Fragment>;
      })}</p>)}
    </div>
  </>;
}
