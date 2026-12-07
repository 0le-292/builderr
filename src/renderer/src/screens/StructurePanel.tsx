import { useEffect, useRef, useState } from 'react';
import type { EntryTypeInfo, NetworkEntry, StructureDetailRelation, StructureDetails, WorldInfo } from '../../../shared/api';
import { api, codeOf } from '../api/client';
import { errorText, t, typeLabel } from '../i18n/i18n';
import { Button, CertaintyLine, TypeTag, useScrollingClass } from '../ui/components';
import { RelationEntryLink, RelationTimeSpan } from '../ui/RelationDetails';

interface Props {
  world: WorldInfo;
  entry: NetworkEntry;
  types: ReadonlyMap<string, EntryTypeInfo>;
  revision: number;
  hideUncertain: boolean;
  onOpenEntry: (id: string) => void;
  prepareNetwork: (id: string) => Promise<void>;
  onOpenNetwork: (id: string) => void;
}

export function StructurePanel({ world, entry, types, revision, hideUncertain, onOpenEntry, prepareNetwork, onOpenNetwork }: Props) {
  const panel = useScrollingClass<HTMLElement>();
  const [details, setDetails] = useState<StructureDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    let current = true;
    setError(null);
    setDetails(null);
    void api.structureDetails(world.id, entry.id, hideUncertain).then(
      (result) => { if (current) setDetails(result); },
      (err) => { if (current) setError(errorText(codeOf(err))); },
    );
    return () => { current = false; };
  }, [world.id, world.present, entry.id, revision, hideUncertain, attempt]);

  const openNetwork = async () => {
    setOpening(true);
    setNetworkError(null);
    try {
      await prepareNetwork(entry.id);
      if (alive.current) onOpenNetwork(entry.id);
    } catch (err) {
      if (alive.current) setNetworkError(errorText(codeOf(err)));
    } finally {
      if (alive.current) setOpening(false);
    }
  };

  const type = types.get(entry.typeId);
  const rows = (items: StructureDetailRelation[]) => (
    <ul className="wb-rel-items">
      {items.map(({ id, entry, certainty, timeSpan, ended }) => (
        <li key={id} className={`wb-rel-item structure-detail-row${ended ? ' is-ended' : ''}`}
          title={ended ? t('placeOverview.ended') : undefined}>
          <CertaintyLine certainty={certainty} />
          <div className="structure-detail-name">
            <RelationEntryLink entry={entry} baseType={types.get(entry.typeId)?.baseType} onOpenEntry={onOpenEntry} />
            {certainty !== 'confirmed' && <span className={`wb-certainty-text-${certainty} text-caption`}>{t(`certainty.${certainty}`)}</span>}
          </div>
          <RelationTimeSpan span={timeSpan} era={world.eraSuffix} />
        </li>
      ))}
    </ul>
  );

  return (
    <aside ref={panel} className="structure-panel text-ui wb-scroll" aria-label={entry.name}>
      <header className="structure-panel-header">
        {type && <TypeTag type={type.baseType} label={typeLabel(type)} />}
        <h2 className="text-title">{entry.name}</h2>
        <div className="structure-panel-actions">
          <Button size="sm" onClick={() => onOpenEntry(entry.id)}>{t('contextMenu.open')}</Button>
          <Button size="sm" disabled={opening} onClick={() => void openNetwork()}>{t('structure.showRelations')}</Button>
        </div>
      </header>
      {networkError && <p className="structure-panel-error text-caption" role="alert">{t('structure.networkError', { reason: networkError })}</p>}
      <div className="structure-panel-body" aria-busy={!details && !error}>
        {error && (
          <div className="structure-panel-error text-caption" role="alert">
            {error}
            <Button variant="ghost" size="sm" onClick={() => setAttempt((n) => n + 1)}>{t('network.retry')}</Button>
          </div>
        )}
        {!!details?.members.length && (
          <section>
            <h3 className="text-section">{t('structure.members')}</h3>
            {details.members.map(({ label, relations }) => (
              <div className="wb-rel-group" key={relations[0]!.id}>
                <h4 className="wb-rel-label text-label">{label}</h4>
                {rows(relations)}
              </div>
            ))}
          </section>
        )}
        {!!details?.territory.length && (
          <section>
            <h3 className="text-section">{t('structure.territory')}</h3>
            {rows(details.territory)}
          </section>
        )}
        {!!details?.products.length && (
          <section>
            <h3 className="text-section">{t('structure.products')}</h3>
            {rows(details.products)}
          </section>
        )}
        {details && !details.members.length && !details.territory.length && !details.products.length &&
          <p className="structure-panel-error text-caption">{t('structure.emptyDetails')}</p>}
      </div>
    </aside>
  );
}
