import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FAMILY_TREE_MAX_DEPTH, type EntrySummary, type WorldInfo } from '../../../shared/api';
import type { TimeBoundary, TimeSpan } from '../../../shared/time-span';
import { api } from '../api/client';
import { useDiagramView } from '../api/diagram-view';
import { layoutTree, treeMeasures, type TreeStroke } from '../family-tree/layout';
import { t } from '../i18n/i18n';
import { formatTimeBoundary, formatTimeSpan, formatTimeSpanStart } from '../i18n/time-span';
import { DepthControl, DiagramLegend, useDiagramPan } from '../ui/DiagramControls';
import { Button, CertaintyLine, Icon, Toggle, TypeIcon, useScrollingClass } from '../ui/components';

interface Props {
  world: WorldInfo;
  root: EntrySummary;
  revision: number;
  onOpenEntry: (id: string) => void;
  onChooseCenter: () => void;
}

export function FamilyTreePage({ world, root, revision, onOpenEntry, onChooseCenter }: Props) {
  const { data: tree, error, loading, change, retry } = useDiagramView(
    'family-tree', world.id, root.id, revision, api.familyTree, api.setFamilyTree,
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const canvas = useScrollingClass<HTMLDivElement>();
  const stage = useRef<HTMLDivElement>(null);
  const [measures] = useState(() => treeMeasures(getComputedStyle(document.documentElement)));
  const { dragging, handlers } = useDiagramPan(measures.labelOffset);
  const [labelWidths, setLabelWidths] = useState<ReadonlyMap<string, number>>(() => new Map());
  const drawing = useMemo(() => tree && layoutTree(tree, measures, labelWidths), [tree, measures, labelWidths]);
  const previousCenter = useRef<{ x: number; y: number } | null>(null);
  // Measure the actual captions, including localized dates and certainty, at their intrinsic width.
  useLayoutEffect(() => {
    if (!stage.current) return;
    const captions = stage.current.querySelectorAll<HTMLElement>('[data-line-caption]');
    const measure = () => {
      const widths = new Map([...captions].map((caption) => [caption.dataset.lineCaption!, Math.ceil(caption.getBoundingClientRect().width)]));
      setLabelWidths((previous) => previous.size === widths.size
        && [...widths].every(([id, width]) => previous.get(id) === width) ? previous : widths);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const caption of captions) observer.observe(caption);
    return () => observer.disconnect();
  }, [tree, world.eraSuffix]);

  useLayoutEffect(() => {
    if (!drawing || !canvas.current || !stage.current) return;
    const center = drawing.cards.get(root.id)!;
    const scroll = canvas.current;
    const at = { x: center.x + stage.current.offsetLeft, y: center.y + stage.current.offsetTop };
    const previous = previousCenter.current;
    if (previous) {
      scroll.scrollLeft += at.x - previous.x;
      scroll.scrollTop += at.y - previous.y;
    } else {
      scroll.scrollLeft = at.x - scroll.clientWidth / 2;
      if (at.y + measures.cardHeight > scroll.clientHeight) scroll.scrollTop = at.y - scroll.clientHeight / 2;
    }
    previousCenter.current = at;
  }, [drawing, canvas, root.id, measures.cardHeight]);

  const title = t('familyTree.title', { name: root.name });
  return (
    <section className="network-page family-tree">
      <header className="network-head">
        <h1 className="network-title text-title"><TypeIcon type="character" />{title}</h1>
        <div className="network-tools family-tools">
          <FamilyDepthControl kind="ancestors" depth={tree?.view.ancestors} disabled={loading} onChange={(ancestors) => change({ ancestors })} />
          <FamilyDepthControl kind="descendants" depth={tree?.view.descendants} disabled={loading} onChange={(descendants) => change({ descendants })} />
          <Toggle on={tree?.view.hideUncertain ?? false} disabled={loading} onChange={(hideUncertain) => change({ hideUncertain })}>
            {t('network.hideUncertain')}
          </Toggle>
          <Button variant="ghost" size="sm" onClick={onChooseCenter}>{t('familyTree.centerOn')}</Button>
          <DiagramLegend>
            <li><Icon name="ring" />{t('relationTypes.married-to.forward')}</li>
            <li><CertaintyLine />{t('relationTypes.partner-of.forward')}</li>
          </DiagramLegend>
        </div>
      </header>
      {error && (
        <div className="family-error text-ui" role="alert">
          {t('familyTree.loadError')} {error}
          <Button variant="ghost" size="sm" onClick={retry}>{t('network.retry')}</Button>
        </div>
      )}
      <div
        ref={canvas}
        className={`family-canvas wb-scroll${dragging ? ' is-dragging' : ''}`}
        role="region"
        aria-label={title}
        aria-busy={loading}
        tabIndex={0}
        {...handlers}
      >
        {tree && drawing && (
          <div className="family-stage" ref={stage} style={{ width: drawing.width, height: drawing.height }}>
            <svg className="family-lines" width={drawing.width} height={drawing.height} aria-hidden="true">
              {drawing.strokes.map((line) => (
                <FamilyLine key={line.id} line={line} active={isActive(line, hovered, focused)} />
              ))}
            </svg>
            {drawing.strokes.map((line) => (
              <FamilyLineLabel key={line.id} line={line} era={world.eraSuffix} active={isActive(line, hovered, focused)} />
            ))}
            {tree.entries.map((entry) => {
              const { x, y } = drawing.cards.get(entry.id)!;
              return (
                <button
                  key={entry.id}
                  type="button"
                  className={`family-card${entry.id === root.id ? ' is-root' : ''}`}
                  data-entry-id={entry.id}
                  style={{ left: x, top: y, width: measures.cardWidth, height: measures.cardHeight }}
                  onClick={() => onOpenEntry(entry.id)}
                  onPointerEnter={() => setHovered(entry.id)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => setFocused(entry.id)}
                  onBlur={() => setFocused(null)}
                >
                  <span className="family-name text-ui-strong" title={entry.name}>{entry.name}</span>
                  <span className="family-lifespan text-caption">
                    {entry.lifespan ? <Lifespan span={entry.lifespan} era={world.eraSuffix} /> : t('timeSpan.undated')}
                  </span>
                </button>
              );
            })}
            {!tree.hasFamilyRelations && <p className="family-empty text-caption">{t('familyTree.empty')}</p>}
          </div>
        )}
      </div>
    </section>
  );
}

function isActive(line: TreeStroke, hovered: string | null, focused: string | null) {
  return line.members.some((id) => id === hovered || id === focused);
}

function FamilyDepthControl({ kind, depth, disabled, onChange }: {
  kind: 'ancestors' | 'descendants';
  depth: number | undefined;
  disabled: boolean;
  onChange: (depth: number) => void;
}) {
  const label = t(`familyTree.${kind}`);
  const less = t(kind === 'ancestors' ? 'familyTree.lessAncestors' : 'familyTree.lessDescendants');
  const more = t(kind === 'ancestors' ? 'familyTree.moreAncestors' : 'familyTree.moreDescendants');
  return <DepthControl label={label} less={less} more={more} depth={depth} max={FAMILY_TREE_MAX_DEPTH} disabled={disabled} onChange={onChange} />;
}

function FamilyLine({ line, active }: { line: TreeStroke; active: boolean }) {
  const ended = line.relation && 'ended' in line.relation && line.relation.ended;
  return (
    <g data-relation-id={line.id} data-members={line.members.join(' ')}
      className={`family-relation network-relation is-${line.certainty}${ended ? ' is-ended' : ''}${active ? ' is-active' : ''}`}>
      <polyline className="network-line" points={line.points.map(({ x, y }) => `${x},${y}`).join(' ')} />
    </g>
  );
}

function FamilyLineLabel({ line, era, active }: { line: TreeStroke; era: string; active: boolean }) {
  const { relation, label } = line;
  if (!relation) return null;
  const uncertain = line.certainty !== 'confirmed' ? t(`diagram.certainty.${line.certainty}`) : '';
  const position = { left: label.x, top: label.y };
  const positionClass = line.labelSide === 'left' ? ' is-left' : line.labelSide === 'right' ? ' is-beside' : '';
  const state = `is-${line.certainty}${active ? ' is-active' : ''}${positionClass}`;
  if ('timeSpan' in relation) {
    const ring = relation.kind === 'married-to';
    const time = relation.timeSpan && formatTimeSpan(relation.timeSpan, era);
    return (
      <div className={`family-pair-label ${state}${relation.ended ? ' is-ended' : ''}`} style={position}>
        {(time || uncertain) && <span className="family-pair-years text-caption wb-date" data-line-caption={line.id}>{[time, uncertain].filter(Boolean).join(t('network.detailsSeparator'))}</span>}
        {ring && <span className="family-ring" role="img" aria-label={t('relationTypes.married-to.forward')}><Icon name="ring" /></span>}
      </div>
    );
  }
  const labels = relation.kind === 'sibling-of' ? [t('familyTree.sibling')] : [
    relation.parentage && relation.parentage !== 'biological' ? t(`diagram.parentage.${relation.parentage}`) : '',
    relation.otherParentUnknown ? t('familyTree.unknownParent') : '',
  ];
  const text = [...labels, uncertain].filter(Boolean).join(t('network.detailsSeparator'));
  if (!text) return null;
  return <span className={`family-line-label text-caption ${state}`}
    data-line-caption={line.id} style={position}>{text}</span>;
}

function Lifespan({ span, era }: { span: TimeSpan; era: string }) {
  const boundary = (value: TimeBoundary, text: string) => (
    <span className={value.kind === 'date' && value.precision !== 'exact' ? 'family-date-uncertain' : undefined}>{text}</span>
  );
  const start = boundary(span.start, formatTimeSpanStart(span, era));
  if (!span.end) return start;
  const end = boundary(span.end, formatTimeBoundary(span.end, era));
  return t('timeSpan.range').split(/(\{start\}|\{end\})/).map((part, i) => (
    <span key={i}>{part === '{start}' ? start : part === '{end}' ? end : part}</span>
  ));
}
