import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { STRUCTURE_DEFAULT_VIEW, STRUCTURE_MAX_DEPTH, type EntryTypeInfo, type StructureEntry, type WorldInfo } from '../../../shared/api';
import { isUncertainBoundary } from '../../../shared/time-span';
import { api } from '../api/client';
import { useDiagramView } from '../api/diagram-view';
import { optionLabel, t, typeLabel } from '../i18n/i18n';
import { formatTimeSpan } from '../i18n/time-span';
import { layoutStructure, structureMeasures, type StructureLabelSize } from '../structure/layout';
import { Button, Toggle, TypeIcon, TypeTag, useScrollingClass } from '../ui/components';
import { DepthControl, DiagramLegend, useDiagramPan } from '../ui/DiagramControls';
import { StructurePanel } from './StructurePanel';

interface Props {
  world: WorldInfo;
  root: Pick<StructureEntry, 'id' | 'name' | 'typeId'>;
  types: ReadonlyMap<string, EntryTypeInfo>;
  revision: number;
  onOpenEntry: (id: string) => void;
  onChooseCenter: () => void;
  prepareNetwork: (id: string) => Promise<void>;
  onOpenNetwork: (id: string) => void;
}

// Give a double-click time to arrive before opening a panel that moves the cards.
const SELECT_DELAY_MS = 500;

export function StructurePage({ world, root, types, revision, onOpenEntry, onChooseCenter, prepareNetwork, onOpenNetwork }: Props) {
  const { data, error, loading, retry, change } = useDiagramView('structure', world.id, root.id, revision, api.structure, api.setStructure);
  const view = data?.view ?? STRUCTURE_DEFAULT_VIEW;
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const selectionTimer = useRef<number | undefined>(undefined);
  const previousCenter = useRef<{ x: number; y: number } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useScrollingClass<HTMLDivElement>();
  const [size] = useState(() => structureMeasures(getComputedStyle(document.documentElement)));
  const [labelSizes, setLabelSizes] = useState<ReadonlyMap<string, StructureLabelSize>>(() => new Map());
  const drawing = useMemo(() => data && layoutStructure(data, size, labelSizes), [data, size, labelSizes]);
  const ended = useMemo(() => new Set(data?.entries.filter((entry) => entry.ended).map(({ id }) => id)), [data]);
  const { dragging, handlers } = useDiagramPan(size.dragThreshold);
  const selectedEntry = data?.entries.find(({ id }) => id === selected);

  useEffect(() => () => window.clearTimeout(selectionTimer.current), []);
  useEffect(() => {
    if (selected && data && !selectedEntry) setSelected(null);
  }, [data, selected, selectedEntry]);

  useLayoutEffect(() => {
    if (!stage.current) return;
    const labels = stage.current.querySelectorAll<HTMLElement>('.structure-line-label');
    const measure = () => {
      const current = new Map([...labels].map((label) => {
        const { width, height } = label.getBoundingClientRect();
        return [label.dataset.relationId!, { width: Math.ceil(width), height: Math.ceil(height) }];
      }));
      setLabelSizes((previous) => previous.size === current.size && [...current].every(([id, { width, height }]) => {
        const known = previous.get(id);
        return known?.width === width && known.height === height;
      }) ? previous : current);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const label of labels) observer.observe(label);
    return () => observer.disconnect();
  }, [data]);

  useLayoutEffect(() => {
    if (!drawing || !canvas.current || !stage.current) return;
    const scroll = canvas.current;
    const { center } = drawing;
    const at = { x: center.x + stage.current.offsetLeft, y: center.y };
    if (previousCenter.current) {
      scroll.scrollLeft += at.x - previousCenter.current.x;
      scroll.scrollTop += at.y - previousCenter.current.y;
    } else {
      scroll.scrollLeft = at.x - scroll.clientWidth / 2;
      if (at.y + size.height > scroll.clientHeight) scroll.scrollTop = at.y - scroll.clientHeight / 2;
    }
    previousCenter.current = at;
  }, [canvas, drawing, selectedEntry?.id, size.height]);

  const select = (id: string | null) => {
    window.clearTimeout(selectionTimer.current);
    setSelected(id);
  };
  const title = t('structure.title', { name: root.name });
  const rootType = types.get(root.typeId);
  return (
    <section className="network-page structure">
      <header className="network-head">
        <h1 className="network-title text-title">{rootType && <TypeIcon type={rootType.baseType} />}{title}</h1>
        <div className="network-tools family-tools">
          <DepthControl label={t('structure.above')} less={t('structure.lessAbove')} more={t('structure.moreAbove')}
            depth={view.above} max={STRUCTURE_MAX_DEPTH} disabled={loading || !data} onChange={(above) => change({ above })} />
          <DepthControl label={t('structure.below')} less={t('structure.lessBelow')} more={t('structure.moreBelow')}
            depth={view.below} max={STRUCTURE_MAX_DEPTH} disabled={loading || !data} onChange={(below) => change({ below })} />
          <Toggle on={view.hideUncertain} disabled={loading || !data} onChange={(hideUncertain) => change({ hideUncertain })}>
            {t('network.hideUncertain')}
          </Toggle>
          <Button variant="ghost" size="sm" onClick={onChooseCenter}>{t('familyTree.centerOn')}</Button>
          <DiagramLegend />
        </div>
      </header>
      {error && (
        <div className="family-error text-ui" role="alert">
          {t('structure.loadError', { reason: error })}
          <Button variant="ghost" size="sm" onClick={retry}>{t('network.retry')}</Button>
        </div>
      )}
      <div className="structure-content">
        <div
          ref={canvas}
          className={`family-canvas structure-canvas wb-scroll${dragging ? ' is-dragging' : ''}`}
          role="region"
          aria-label={title}
          aria-busy={loading}
          tabIndex={0}
          {...handlers}
          onClick={(event) => {
            if (!(event.target as Element).closest('.structure-card')) select(null);
          }}
          onKeyDown={(event) => { if (event.key === 'Escape') select(null); }}
        >
          {data && drawing && (
            <div className="family-stage" ref={stage} style={{ width: drawing.width, height: drawing.height }}>
              <svg className="family-lines" width={drawing.width} height={drawing.height} aria-hidden="true">
                {drawing.strokes.map((line) => {
                  const active = [line.sourceId, line.targetId].some((id) => id === hovered || id === focused);
                  const dim = line.ended || ended.has(line.sourceId) || ended.has(line.targetId);
                  return (
                    <g key={line.id} data-relation-id={line.id} data-members={`${line.sourceId} ${line.targetId}`} data-relation-kind={line.kind}
                      className={`family-relation network-relation is-${line.certainty}${dim ? ' is-ended' : ''}${active ? ' is-active' : ''}`}>
                      <polyline className="network-line" points={line.points} />
                    </g>
                  );
                })}
              </svg>
              {drawing.strokes.map(({ id, kind, certainty, label, labelBeside, sourceId, targetId }) => {
                const labels = [
                  kind === 'vassal-of' && t('structure.vassal'),
                  certainty !== 'confirmed' && t(`diagram.certainty.${certainty}`),
                ].filter(Boolean);
                if (!labels.length) return null;
                const active = [sourceId, targetId].some((entryId) => entryId === hovered || entryId === focused);
                return <span key={id} data-relation-id={id} className={`family-line-label structure-line-label text-caption is-${certainty}${labelBeside ? ' is-beside' : ''}${active ? ' is-active' : ''}`}
                  style={{ left: label.x, top: label.y }}>{labels.join(t('network.detailsSeparator'))}</span>;
              })}
              {data.entries.map((entry) => {
                const { x, y } = drawing.cards.get(entry.id)!;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    className={`family-card structure-card${entry.id === root.id ? ' is-root' : ''}${selected === entry.id ? ' is-selected' : ''}${entry.ended ? ' is-ended' : ''}`}
                    data-entry-id={entry.id}
                    aria-current={entry.id === root.id || undefined}
                    aria-pressed={selected === entry.id}
                    aria-label={entry.name}
                    style={{ left: x, top: y }}
                    onClick={(event) => {
                      if (event.detail === 0 || selectedEntry) select(entry.id);
                      else if (event.detail === 1) {
                        window.clearTimeout(selectionTimer.current);
                        selectionTimer.current = window.setTimeout(() => select(entry.id), SELECT_DELAY_MS);
                      }
                    }}
                    onDoubleClick={() => {
                      window.clearTimeout(selectionTimer.current);
                      onOpenEntry(entry.id);
                    }}
                    onPointerEnter={() => setHovered(entry.id)}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setFocused(entry.id); }}
                    onBlur={() => setFocused(null)}
                  >
                    <CardDetails entry={entry} type={types.get(entry.typeId)} era={world.eraSuffix} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {selectedEntry && (
          <StructurePanel key={selectedEntry.id} world={world} entry={selectedEntry} types={types}
            revision={revision} hideUncertain={view.hideUncertain} onOpenEntry={onOpenEntry}
            prepareNetwork={prepareNetwork} onOpenNetwork={onOpenNetwork} />
        )}
      </div>
    </section>
  );
}

function CardDetails({ entry, type, era }: { entry: StructureEntry; type: EntryTypeInfo | undefined; era: string }) {
  const dates = entry.existence ? formatTimeSpan(entry.existence, era) : t('timeSpan.undated');
  const uncertain = entry.existence && [entry.existence.start, entry.existence.end].some(isUncertainBoundary);
  const labels = entry.categories.map(optionLabel).sort((a, b) => a.localeCompare(b, t('app.locale')));
  const categories = new Intl.ListFormat(t('app.locale'), { type: 'unit', style: 'short' }).format(labels);
  return (
    <>
      {type && <TypeTag type={type.baseType} label={typeLabel(type)} />}
      <span className="family-name text-ui-strong" title={entry.name}>{entry.name}</span>
      <span className={`family-lifespan text-caption wb-date${uncertain ? ' wb-date-uncertain' : ''}`}
        title={entry.ended ? t('structure.endedExistence', { dates }) : dates}>{dates}</span>
      {!!categories && <span className="structure-categories text-caption" title={categories}>{categories}</span>}
      {entry.leader && (
        <span className="structure-lead text-label">
          <TypeIcon type="character" />
          <span className="family-name" title={entry.leader.name}>{entry.leader.name}</span>
          {entry.leader.additional > 0 && (
            <span className="structure-lead-count text-caption wb-number" title={t('structure.moreLeaders', { count: entry.leader.additional })}>
              {t('structure.additionalLeaders', { count: entry.leader.additional })}
            </span>
          )}
        </span>
      )}
    </>
  );
}
