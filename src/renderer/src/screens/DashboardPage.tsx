import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CanonStatus, EntrySummary, EntryTypeInfo, WorldInfo } from '../../../shared/api';
import { DASHBOARD_SECTIONS, type DashboardPreferences } from '../../../shared/dashboard';
import { api } from '../api/client';
import type { ConnectionState } from '../api/connection';
import { hasUnsavedText } from '../editor/saver';
import { whenSaved } from '../editor/text-saves';
import { formatRelative, t } from '../i18n/i18n';
import { isDiscarded, ListCanonBadge, useCanonLists } from '../ui/CanonStatus';
import { Button, Checkbox, Icon, TypeIcon, useDismiss } from '../ui/components';
import { ActivityCalendarPanel } from './DashboardCalendar';
import { DashboardStatus, useDashboardData, useDashboardLive, useDashboardPages } from './dashboard-data';

export interface DashboardSettings {
  preferences: DashboardPreferences;
  onChange: (next: DashboardPreferences) => void;
  error: string | null;
}

type EntryLinks = {
  types: ReadonlyMap<string, EntryTypeInfo>;
  onOpen: (id: string) => void;
};

type Props = EntryLinks & {
  world: WorldInfo;
  entries: EntrySummary[];
  settings: DashboardSettings;
  editRevision: number;
};

export function DashboardPage({ world, entries, types, onOpen, settings, editRevision }: Props) {
  const { preferences, onChange, error } = settings;
  const [ready, setReady] = useState(() => !hasUnsavedText());
  useEffect(() => {
    if (ready) return;
    let active = true;
    // Leaving the editor starts its final save. Read the Change Log after that save settles.
    void whenSaved(world.id).then(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [ready, world.id]);
  const remote = !!world.remote;
  const { connection, revision: liveRevision } = useDashboardLive(world.id, remote);
  const revision = liveRevision + editRevision;
  const links = { types, onOpen };
  const sections = DASHBOARD_SECTIONS.filter((section) => (
    (section !== 'whosHere' || remote) && (section !== 'notCanonYet' || world.canonStatusEnabled)
  ));
  const visible = (section: typeof sections[number]) => !preferences.hidden.includes(section);
  const showRecent = visible('recentlyEdited');
  const showCounts = visible('counts');
  const showCalendar = visible('activityCalendar');
  const shortPeriod = preferences.calendarMonths !== 12;
  const showSide = sections.some((section) => (section === 'whosHere' || section === 'needsWork') && visible(section));

  return (
    <div className="dashboard text-ui">
      <header className="dashboard-head">
        <h1 className="text-title">{t('dashboard.title')}</h1>
        <Customize sections={sections} preferences={preferences} onChange={onChange} />
      </header>
      {error && <p className="dashboard-error" role="alert">{error}</p>}
      {!ready ? <DashboardStatus pending /> : <div className="dashboard-stack">
        {(showCalendar || showCounts) && (
          <div className="dashboard-summary" data-period={shortPeriod ? 'short' : 'year'} data-paired={showCalendar && showCounts || undefined}>
            {showCalendar && <ActivityCalendarPanel
              worldId={world.id}
              revision={revision}
              months={preferences.calendarMonths}
              onChange={(calendarMonths) => onChange({ ...preferences, calendarMonths })}
            />}
            {showCounts && <CountsPanel worldId={world.id} revision={revision} />}
          </div>
        )}
        <div className={`dashboard-board${showRecent && showSide ? ' has-two-columns' : ''}`}>
          {showRecent && <RecentlyEditedPanel worldId={world.id} entries={entries} revision={revision} {...links} />}
          {showSide && <div className="dashboard-rail">
            {remote && visible('whosHere') && <WhosHerePanel worldId={world.id} connection={connection} entries={entries} {...links} />}
            {visible('needsWork') && <NeedsWorkPanel worldId={world.id} revision={revision} {...links} />}
          </div>}
        </div>
        {world.canonStatusEnabled && visible('notCanonYet') && <NotCanonYetPanel worldId={world.id} revision={revision} {...links} />}
      </div>}
    </div>
  );
}

function Customize({ sections, preferences, onChange }: {
  sections: readonly typeof DASHBOARD_SECTIONS[number][];
  preferences: DashboardPreferences;
  onChange: DashboardSettings['onChange'];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(root, open, (event) => {
    setOpen(false);
    if (event.type === 'keydown') root.current?.querySelector('button')?.focus();
  });

  return (
    <div className="dashboard-customize" ref={root}>
      <Button icon="settings" size="sm" aria-expanded={open} aria-controls={open ? 'dashboard-options' : undefined}
        onClick={() => setOpen(!open)}>
        {t('dashboard.customize')}
      </Button>
      {open && <div className="menu dashboard-options" role="group" id="dashboard-options" aria-label={t('dashboard.customize')}>
        {sections.map((section) => <Checkbox
          key={section}
          label={t(`dashboard.sections.${section}`)}
          checked={!preferences.hidden.includes(section)}
          onChange={(show) => onChange({
            ...preferences,
            hidden: show ? preferences.hidden.filter((hidden) => hidden !== section) : [...preferences.hidden, section],
          })}
        />)}
      </div>}
    </div>
  );
}

function DashboardEntryLink({ id, name, type, status, onOpen }: {
  id: string;
  name: string;
  type: EntryTypeInfo | undefined;
  status?: CanonStatus;
  onOpen: EntryLinks['onOpen'];
}) {
  const canonLists = useCanonLists();
  return (
    <button className="wb-entry-link dashboard-entry-link" aria-label={name}
      aria-description={status && canonLists?.showCanonStatusInLists && status !== 'canon' ? t(`canonStatus.${status}`) : undefined}
      data-discarded={isDiscarded(!!canonLists, status) || undefined} type="button" data-entry-id={id} onClick={() => onOpen(id)}>
      {type && <TypeIcon type={type.baseType} />}
      <span className="wb-entry-link-name">{name}</span>
      {status && <ListCanonBadge status={status} lists={canonLists} />}
    </button>
  );
}

function DashboardList<T>({ section, result, empty, renderRows }: {
  section: 'recentlyEdited' | 'needsWork' | 'notCanonYet';
  result: ReturnType<typeof useDashboardPages<T>>;
  empty: string;
  renderRows: (rows: T[]) => ReactNode;
}) {
  const { data, busy, error, showMore } = result;
  return (
    <section className="dashboard-panel" aria-label={t(`dashboard.sections.${section}`)}>
      <h2 className="text-section">{t(`dashboard.sections.${section}`)}</h2>
      {data && (data.rows.length > 0
        ? <ul className="dashboard-list">{renderRows(data.rows)}</ul>
        : <p className="dashboard-muted">{empty}</p>)}
      {data?.nextCursor && <Button className="dashboard-next" variant="ghost" size="sm" icon="chevron-down" aria-disabled={busy || undefined}
        onClick={showMore}>{t('dashboard.showMore')}</Button>}
      <DashboardStatus pending={!data || busy} error={busy ? undefined : error} />
    </section>
  );
}

function RecentlyEditedPanel({ worldId, entries, revision, types, onOpen }: EntryLinks & {
  worldId: string; entries: EntrySummary[]; revision: number;
}) {
  const statusById = new Map(entries.map((entry) => [entry.id, entry.canonStatus]));
  const load = useCallback((after?: string) => api.recentlyEdited(worldId, after), [worldId]);
  const result = useDashboardPages(load, revision);
  return <DashboardList
    section="recentlyEdited"
    result={result}
    empty={t(entries.length === 0 ? 'dashboard.emptyWorld' : 'dashboard.emptyRecent')}
    renderRows={(rows) => {
      const occurrences = new Map<string, number>();
      return rows.map((row) => {
        const key = JSON.stringify([row.entryId, row.authorId, row.changedAt]);
        const occurrence = (occurrences.get(key) ?? 0) + 1;
        occurrences.set(key, occurrence);
        return (
          <li className="dashboard-row" key={`${key}:${occurrence}`}>
            <DashboardEntryLink id={row.entryId} name={row.entryName} type={types.get(row.typeId)}
              status={statusById.get(row.entryId)} onOpen={onOpen} />
            <span className="dashboard-muted dashboard-row-meta text-label wb-number">{t('dashboard.recentMeta', {
              author: row.authorName,
              changes: row.kinds.map((kind) => t(`dashboard.changes.${kind}`)).join(t('app.listSeparator')),
              when: formatRelative(row.changedAt),
            })}</span>
          </li>
        );
      });
    }}
  />;
}

function NotCanonYetPanel({ worldId, revision, types, onOpen }: EntryLinks & { worldId: string; revision: number }) {
  const load = useCallback((after?: string) => api.notCanonYet(worldId, after), [worldId]);
  const result = useDashboardPages(load, revision);
  return <DashboardList
    section="notCanonYet"
    result={result}
    empty={t('dashboard.emptyNotCanonYet')}
    renderRows={(rows) => rows.map((row) => (
      <li className="dashboard-row" key={row.entryId}>
        <DashboardEntryLink id={row.entryId} name={row.entryName} type={types.get(row.typeId)}
          status={row.canonStatus} onOpen={onOpen} />
        <span className="dashboard-muted dashboard-row-meta text-label wb-number">{formatRelative(row.updatedAt)}</span>
      </li>
    ))}
  />;
}

function CountsPanel({ worldId, revision }: { worldId: string; revision: number }) {
  const load = useCallback(() => api.dashboardCounts(worldId), [worldId]);
  const { data, error } = useDashboardData(load, revision);
  return (
    <section className="dashboard-counts" aria-label={t('dashboard.sections.counts')}>
      {data && <dl className="dashboard-stats">
        {(['entries', 'relations', 'events'] as const).map((count) => (
          <div key={count}>
            <dt className="dashboard-muted text-label">{t(`dashboard.counts.${count}`)}</dt>
            <dd className="text-title">{data[count].toLocaleString(t('app.locale'))}</dd>
          </div>
        ))}
      </dl>}
      <DashboardStatus pending={!data} error={error} />
    </section>
  );
}

function WhosHerePanel({ worldId, connection, entries, types, onOpen }: EntryLinks & {
  worldId: string; connection: ConnectionState; entries: EntrySummary[];
}) {
  const others = connection.whosHere.filter(({ id }) => id !== connection.accountId);
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  return (
    <section className="dashboard-panel" aria-label={t('dashboard.sections.whosHere')}>
      <h2 className="text-section">{t('dashboard.sections.whosHere')}</h2>
      {connection.worldId !== worldId || (connection.online && !connection.accountId) ? <DashboardStatus pending />
        : !connection.online ? <p className="dashboard-muted">{t('live.offline')}</p>
        : others.length === 0 ? <p className="dashboard-muted">{t('dashboard.onlyYou')}</p> : (
          <ul className="dashboard-whos-here-list">
            {others.map((author) => {
              const locked = [...connection.locks]
                .filter(([, holder]) => holder.accountId === author.id)
                .flatMap(([id]) => entryById.get(id) ?? []);
              return (
                <li className="dashboard-whos-here" key={author.id}>
                  <span>{author.writerName}</span>
                  {locked.length > 0 && <>
                    <span className="dashboard-muted">{t('dashboard.isEditing')}</span>
                    {locked.map((entry) => <span className="dashboard-lock" key={entry.id}>
                      <Icon name="lock" />
                      <DashboardEntryLink id={entry.id} name={entry.name} type={types.get(entry.typeId)} onOpen={onOpen} />
                    </span>)}
                  </>}
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}

function NeedsWorkPanel({ worldId, revision, types, onOpen }: EntryLinks & { worldId: string; revision: number }) {
  const load = useCallback((after?: string) => api.needsWork(worldId, after), [worldId]);
  const result = useDashboardPages(load, revision);
  return <DashboardList
    section="needsWork"
    result={result}
    empty={t('dashboard.emptyNeedsWork')}
    renderRows={(rows) => rows.map((row) => (
      <li className="dashboard-row" key={row.entryId}>
        <DashboardEntryLink id={row.entryId} name={row.entryName} type={types.get(row.typeId)} onOpen={onOpen} />
        <span className="dashboard-muted dashboard-row-meta text-label">
          {row.reasons.map((reason) => t(`dashboard.reasons.${reason}`)).join(t('app.listSeparator'))}
        </span>
      </li>
    ))}
  />;
}
