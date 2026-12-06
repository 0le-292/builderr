import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { FAMILY_TREE_MAX_DEPTH, type EntrySummary, type FamilyTree, type FamilyTreeView, type WorldInfo } from '../../../shared/api';
import type { TimeBoundary, TimeSpan } from '../../../shared/time-span';
import { saveBeforeClose } from '../api/before-close';
import { api, codeOf } from '../api/client';
import { layoutTree, treeMeasures, type TreeStroke } from '../family-tree/layout';
import { errorText, t } from '../i18n/i18n';
import { formatTimeBoundary, formatTimeSpan, formatTimeSpanStart } from '../i18n/time-span';
import { Button, CertaintyLine, Icon, Toggle, TypeIcon, useScrollingClass } from '../ui/components';

interface Props {
  world: WorldInfo;
  root: EntrySummary;
  revision: number;
  onOpenEntry: (id: string) => void;
  onChooseCenter: () => void;
}

const pendingSaves = new Map<string, Promise<void>>();
saveBeforeClose(async () => { await Promise.all(pendingSaves.values()); });

export function FamilyTreePage({ world, root, revision, onOpenEntry, onChooseCenter }: Props) {
  const [tree, setTree] = useState<FamilyTree | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const canvas = useScrollingClass<HTMLDivElement>();
  const stage = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const preventClick = useRef(false);
  const [measures] = useState(() => treeMeasures(getComputedStyle(document.documentElement)));
  const [pairLabelWidths, setPairLabelWidths] = useState<ReadonlyMap<string, number>>(() => new Map());
  const drawing = useMemo(() => tree && layoutTree(tree, measures, pairLabelWidths), [tree, measures, pairLabelWidths]);
  const previousCenter = useRef<{ x: number; y: number } | null>(null);
  const viewKey = `${world.id}/${root.id}`;
  const request = useRef(0);

  useEffect(() => {
    const current = ++request.current;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        await pendingSaves.get(viewKey)?.catch(() => undefined);
        const data = await api.familyTree(world.id, root.id);
        if (request.current === current) setTree(data);
      } catch (err) {
        if (request.current === current) setError(errorText(codeOf(err)));
      } finally {
        if (request.current === current) setLoading(false);
      }
    };
    void load();
    return () => { request.current++; };
  }, [world.id, root.id, viewKey, revision, attempt]);

  const change = (patch: Partial<FamilyTreeView>) => {
    if (!tree || pendingSaves.has(viewKey) || loading) return;
    const current = ++request.current;
    setLoading(true);
    setError(null);
    const save = api.setFamilyTree(world.id, root.id, { ...tree.view, ...patch }).then((data) => {
      if (request.current === current) setTree(data);
    });
    pendingSaves.set(viewKey, save);
    void save.catch((err) => {
      if (request.current === current) setError(errorText(codeOf(err)));
    }).finally(() => {
      pendingSaves.delete(viewKey);
      if (request.current === current) setLoading(false);
    });
  };

  // Measure the actual captions, including localized dates and certainty, at their intrinsic width.
  useLayoutEffect(() => {
    if (!stage.current) return;
    const captions = stage.current.querySelectorAll<HTMLElement>('.family-pair-years[data-pair-id]');
    const measure = () => {
      const widths = new Map([...captions].map((caption) => [caption.dataset.pairId!, Math.ceil(caption.getBoundingClientRect().width)]));
      setPairLabelWidths((previous) => previous.size === widths.size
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

  const pointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drag.current) return;
    preventClick.current = false;
    drag.current = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop, moved: false,
    };
  };
  const pointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const active = drag.current;
    if (!active || active.id !== e.pointerId) return;
    const x = e.clientX - active.x;
    const y = e.clientY - active.y;
    if (!active.moved && Math.hypot(x, y) < measures.labelOffset) return;
    if (!active.moved) {
      active.moved = true;
      preventClick.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    e.currentTarget.scrollLeft = active.left - x;
    e.currentTarget.scrollTop = active.top - y;
  };
  const pointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
  };

  const title = t('familyTree.title', { name: root.name });
  return (
    <section className="network-page family-tree">
      <header className="network-head">
        <h1 className="network-title text-title"><TypeIcon type="character" />{title}</h1>
        <div className="network-tools family-tools">
          <DepthControl kind="ancestors" depth={tree?.view.ancestors} disabled={loading} onChange={(ancestors) => change({ ancestors })} />
          <DepthControl kind="descendants" depth={tree?.view.descendants} disabled={loading} onChange={(descendants) => change({ descendants })} />
          <Toggle on={tree?.view.hideUncertain ?? false} disabled={loading} onChange={(hideUncertain) => change({ hideUncertain })}>
            {t('network.hideUncertain')}
          </Toggle>
          <Button variant="ghost" size="sm" onClick={onChooseCenter}>{t('familyTree.centerOn')}</Button>
          <FamilyLegend />
        </div>
      </header>
      {error && (
        <div className="family-error text-ui" role="alert">
          {t('familyTree.loadError')} {error}
          <Button variant="ghost" size="sm" onClick={() => setAttempt((n) => n + 1)}>{t('network.retry')}</Button>
        </div>
      )}
      <div
        ref={canvas}
        className={`family-canvas wb-scroll${dragging ? ' is-dragging' : ''}`}
        role="region"
        aria-label={title}
        aria-busy={loading}
        tabIndex={0}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerLeave={(e) => { if (!drag.current?.moved) pointerEnd(e); }}
        onPointerCancel={pointerEnd}
        onLostPointerCapture={pointerEnd}
        onClickCapture={(e) => {
          if (e.detail && preventClick.current) {
            preventClick.current = false;
            e.stopPropagation();
          }
        }}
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

function DepthControl({ kind, depth, disabled, onChange }: {
  kind: 'ancestors' | 'descendants';
  depth: number | undefined;
  disabled: boolean;
  onChange: (depth: number) => void;
}) {
  const label = t(`familyTree.${kind}`);
  const less = t(kind === 'ancestors' ? 'familyTree.lessAncestors' : 'familyTree.lessDescendants');
  const more = t(kind === 'ancestors' ? 'familyTree.moreAncestors' : 'familyTree.moreDescendants');
  return (
    <div className="network-levels family-depth" role="group" aria-label={label}>
      <span className="network-level text-ui">{label}</span>
      <Button variant="ghost" size="sm" icon="minus" iconOnly disabled={disabled || !depth} onClick={() => onChange(depth! - 1)}>{less}</Button>
      <span className={`network-level text-ui${depth === 0 ? ' is-zero' : ''}`} aria-live="polite">{depth}</span>
      <Button variant="ghost" size="sm" icon="plus" iconOnly disabled={disabled || depth === undefined || depth >= FAMILY_TREE_MAX_DEPTH} onClick={() => onChange(depth! + 1)}>{more}</Button>
    </div>
  );
}

function FamilyLegend() {
  return (
    <ul className="network-legend family-legend text-caption">
      {(['confirmed', 'rumor', 'disputed'] as const).map((certainty) => (
        <li key={certainty}><CertaintyLine certainty={certainty} />{t(`certainty.${certainty}`)}</li>
      ))}
      <li><Icon name="ring" />{t('relationTypes.married-to.forward')}</li>
      <li><CertaintyLine />{t('relationTypes.partner-of.forward')}</li>
    </ul>
  );
}

function FamilyLine({ line, active }: { line: TreeStroke; active: boolean }) {
  const ended = line.relation && 'ended' in line.relation && line.relation.ended;
  return (
    <g data-members={line.members.join(' ')} className={`family-relation network-relation is-${line.certainty}${ended ? ' is-ended' : ''}${active ? ' is-active' : ''}`}>
      <polyline className="network-line" points={line.points.map(({ x, y }) => `${x},${y}`).join(' ')} />
    </g>
  );
}

function FamilyLineLabel({ line, era, active }: { line: TreeStroke; era: string; active: boolean }) {
  const { relation, label } = line;
  if (!relation) return null;
  const uncertain = line.certainty !== 'confirmed' ? t(`certainty.${line.certainty}`) : '';
  const position = { left: label.x, top: label.y };
  const state = `is-${line.certainty}${active ? ' is-active' : ''}`;
  if ('timeSpan' in relation) {
    const ring = relation.kind === 'married-to';
    const time = relation.timeSpan && formatTimeSpan(relation.timeSpan, era);
    return (
      <div className={`family-pair-label ${state}${relation.ended ? ' is-ended' : ''}`} style={position}>
        {(time || uncertain) && <span className="family-pair-years text-caption wb-date" data-pair-id={relation.id}>{[time, uncertain].filter(Boolean).join(t('network.detailsSeparator'))}</span>}
        {ring && <span className="family-ring" role="img" aria-label={t('relationTypes.married-to.forward')}><Icon name="ring" /></span>}
      </div>
    );
  }
  const labels = relation.kind === 'sibling-of' ? [t('familyTree.sibling')] : [
    relation.parentage && relation.parentage !== 'biological' ? t(`parentage.${relation.parentage}`) : '',
    relation.otherParentUnknown ? t('familyTree.unknownParent') : '',
  ];
  const text = [...labels, uncertain].filter(Boolean).join(t('network.detailsSeparator'));
  if (!text) return null;
  const direction = relation.kind === 'parent-of' && line.label.x > line.points.at(-1)!.x
    && line.label.y > line.points.at(-2)!.y ? ' is-beside' : '';
  return <span className={`family-line-label text-caption ${state}${direction}`} style={position}>{text}</span>;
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
