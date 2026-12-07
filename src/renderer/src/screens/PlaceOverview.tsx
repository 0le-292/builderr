import { useEffect, useState, type ReactNode } from 'react';
import type { BaseType, ChoiceOption, ConnectionEntry, PlaceOverviewData, PlaceOverviewRelation, WorldTime } from '../../../shared/api';
import { isUncertainBoundary } from '../../../shared/time-span';
import { api, codeOf } from '../api/client';
import { errorText, t, type TextKey } from '../i18n/i18n';
import { formatTimeSpan } from '../i18n/time-span';
import { Button, CertaintyLine, TypeIcon } from '../ui/components';

const PAGE_SIZE = 10;

interface Props {
  worldId: string;
  entryId: string;
  worldTime: WorldTime;
  revision: number;
  onOpenEntry: (id: string) => void;
}

export function PlaceOverview({ worldId, entryId, worldTime, revision, onOpenEntry }: Props) {
  const [data, setData] = useState<PlaceOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    void api.placeOverview(worldId, entryId).then(
      (overview) => { if (active) setData(overview); },
      (err) => { if (active) setError(errorText(codeOf(err))); },
    );
    return () => { active = false; };
  }, [worldId, entryId, worldTime.present, revision, retry]);

  if (!error && (!data || (!data.inside.length && !data.lifeForms.length && !data.controlledBy.length))) return null;

  const relationRows = (relations: PlaceOverviewRelation[], context: 'from' | 'via') => relations.map((relation) => {
    const { id, place, entry, baseType, certainty, timeSpan, ended } = relation;
    const indirect = place.id !== entryId;
    const period = timeSpan && formatTimeSpan(timeSpan, worldTime.eraSuffix);
    const uncertain = timeSpan && [timeSpan.start, timeSpan.end].some(isUncertainBoundary);
    return (
      <li key={id} className={`wb-rel-item place-overview-row${ended ? ' is-ended' : ''}${indirect && context === 'via' ? ' is-inherited' : ''}`} title={ended ? t('placeOverview.ended') : undefined}>
        <CertaintyLine certainty={certainty} />
        <div className="place-overview-names">
          <EntryLink entry={entry} baseType={baseType} onOpenEntry={onOpenEntry} />
          {indirect && <PlaceContext entry={place} context={context} onOpenEntry={onOpenEntry} />}
          {certainty !== 'confirmed' && (
            <span className={`wb-certainty-text-${certainty} place-overview-certainty text-caption`}>{t(`certainty.${certainty}`)}</span>
          )}
        </div>
        {period && <span className={`wb-rel-span text-caption${uncertain ? ' wb-date-uncertain' : ''}`}>{period}</span>}
      </li>
    );
  });

  return (
    <section className="place-overview text-ui" aria-label={t('placeOverview.title')}>
      <h2 className="wb-section-title text-section">{t('placeOverview.title')}</h2>
      {error && (
        <div className="entry-panel-empty" role="status">
          {error}
          <Button variant="ghost" size="sm" onClick={() => setRetry((n) => n + 1)}>{t('connections.retry')}</Button>
        </div>
      )}
      {!!data?.inside.length && (
        <section>
          <h3 className="place-overview-heading text-ui-strong">{t('placeOverview.inside')}</h3>
          {data.inside.map(({ kind, places }) => (
            <div className="wb-rel-group" key={kind?.id ?? 'other'}>
              <h4 className="wb-rel-label text-label">{kindLabel(kind)}</h4>
              <OverviewList rows={places.map(({ entry, parent }) => (
                <li className="wb-rel-item place-overview-row is-inside" key={entry.id}>
                  <div className="place-overview-names">
                    <EntryLink entry={entry} baseType="place" onOpenEntry={onOpenEntry} />
                    {parent.id !== entryId && <PlaceContext entry={parent} context="in" onOpenEntry={onOpenEntry} />}
                  </div>
                </li>
              ))} />
            </div>
          ))}
        </section>
      )}
      {!!data?.lifeForms.length && (
        <section>
          <h3 className="place-overview-heading text-section">{t('placeOverview.lifeForms')}</h3>
          <OverviewList rows={relationRows(data.lifeForms, 'from')} />
        </section>
      )}
      {!!data?.controlledBy.length && (
        <section>
          <h3 className="place-overview-heading text-section">{t('placeOverview.controlledBy')}</h3>
          <OverviewList rows={relationRows(data.controlledBy.filter(({ place }) => place.id === entryId), 'via')} />
          <OverviewList rows={relationRows(data.controlledBy.filter(({ place }) => place.id !== entryId), 'via')} />
        </section>
      )}
    </section>
  );
}

function kindLabel(kind: ChoiceOption | null) {
  if (!kind) return t('placeOverview.other');
  return kind.name ?? t(`placeOverview.kinds.${kind.key}` as TextKey);
}

function OverviewList({ rows }: { rows: ReactNode[] }) {
  const [expanded, setExpanded] = useState(false);
  if (!rows.length) return null;
  const more = rows.length - PAGE_SIZE;
  return (
    <ul className="wb-rel-items">
      {expanded ? rows : rows.slice(0, PAGE_SIZE)}
      {more > 0 && (
        <li>
          <Button variant="ghost" size="sm" icon={expanded ? 'chevron-down' : 'chevron-right'} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? t('placeOverview.showLess') : t('placeOverview.showMore', { count: more })}
          </Button>
        </li>
      )}
    </ul>
  );
}

function EntryLink({ entry, baseType, onOpenEntry }: {
  entry: ConnectionEntry;
  baseType: BaseType;
  onOpenEntry: Props['onOpenEntry'];
}) {
  return (
    <button className="connection-entry wb-entry-link" type="button" data-entry-id={entry.id} onClick={() => onOpenEntry(entry.id)}>
      <TypeIcon type={baseType} />
      <span className="wb-entry-link-name">{entry.name}</span>
    </button>
  );
}

function PlaceContext({ entry, context, onOpenEntry }: {
  entry: ConnectionEntry;
  context: 'in' | 'from' | 'via';
  onOpenEntry: Props['onOpenEntry'];
}) {
  return (
    <button className="place-overview-context text-caption" type="button" data-entry-id={entry.id} onClick={() => onOpenEntry(entry.id)}>
      {t(`placeOverview.${context}`, { name: entry.name })}
    </button>
  );
}
