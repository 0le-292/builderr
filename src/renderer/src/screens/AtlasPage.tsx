import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import type { EntryDetail, EntrySummary, EntryTypeInfo, PlaceTreeEntry, WorldInfo } from '../../../shared/api';
import { mapVersionSize, type MapDetail, type MapMarker, type MapSummary, type StoredMarker } from '../../../shared/maps';
import { plainText } from '../../../shared/text';
import { api, codeOf } from '../api/client';
import { firstMap, mapPath, markerGroups, notOnMapYet } from '../atlas/layout';
import { useAtlasViewport } from '../atlas/viewport';
import { errorText, optionLabel, t, typeLabel } from '../i18n/i18n';
import { Button, Icon, TypeIcon, TypeTag, useMenu, useScrollingClass } from '../ui/components';
import { requestContextMenu } from '../ui/ContextMenu';
import { QuickSwitcher } from './QuickSwitcher';
import '../styles/atlas.css';

export interface MarkerUndo {
  kind: 'marker';
  placeId: string;
  marker: StoredMarker;
  removed: boolean;
  message: string;
}

interface Props {
  world: WorldInfo;
  placeId: string | null;
  tree: PlaceTreeEntry[];
  entries: EntrySummary[];
  types: Map<string, EntryTypeInfo>;
  revision: number;
  offline: boolean;
  onOpen: (id: string) => void;
  onMap: (id: string) => void;
  onChange: (undo: MarkerUndo | null) => void;
}

export function AtlasPage(props: Props) {
  const { world, placeId, revision } = props;
  const [data, setData] = useState<{ maps: MapSummary[]; map?: MapDetail }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void api.maps(world.id).then(async maps => {
      if (!active) return;
      maps.sort((a, b) => a.placeName.localeCompare(b.placeName, t('app.locale')));
      const map = placeId && maps.some(m => m.placeId === placeId) ? await api.map(world.id, placeId) : undefined;
      if (active) {
        setError('');
        setData({ maps, map });
      }
    }).catch(err => { if (active) setError(errorText(codeOf(err))); });
    return () => { active = false; };
  }, [world.id, placeId, revision]);

  // The other author can add the first Map while the empty Atlas is open.
  const emptyRef = useScrollingClass<HTMLDivElement>(!!data && !data.map);
  const initial = placeId === null && data && firstMap(data.maps, props.tree);
  useEffect(() => {
    if (initial) props.onMap(initial);
  }, [initial, props.onMap]);

  if (error) return <p role="alert" className="text-ui atlas-error">{error}</p>;
  if (!data || initial) return null;
  if (!data.map) return <section className="network-page atlas-page">
    <div ref={emptyRef} className="atlas-empty text-ui wb-scroll">
      <Icon name="map" />
      <h1 className="text-title">{t(data.maps.length ? 'errors.map_not_found' : 'atlas.empty')}</h1>
      {!data.maps.length && <p className="form-text">{t('atlas.create')}</p>}
      {data.maps.map(m => <Button key={m.placeId} onClick={() => props.onMap(m.placeId)}>{m.placeName}</Button>)}
    </div>
  </section>;
  return <Atlas key={data.map.image.id} {...props} maps={data.maps} map={data.map} />;
}

// Match StructurePage: opening the panel moves a fitted Map under the pointer.
const SELECT_DELAY_MS = 500;
const dragType = 'application/x-builderr-marker';

function Atlas({ world, entries, types, tree, map, maps, revision, offline, onOpen, onMap, onChange }:
  Props & { maps: MapSummary[]; map: MapDetail }) {
  const { placeId } = map;
  const size = mapVersionSize(map.image.width, map.image.height);
  const view = useAtlasViewport(size.width, size.height);
  const width = size.width * view.scale;
  const height = size.height * view.scale;
  const [panel, setPanel] = useState<'missing' | 'group' | 'preview'>();
  const [selected, select] = useState<string>();
  const { open: choosing, setOpen: choose, ref: menu } = useMenu();
  const [search, setSearch] = useState(false);
  const [placingId, place] = useState<string>();
  const placing = placingId && entries.find(entry => entry.id === placingId);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pathRef = useScrollingClass<HTMLElement>();
  const mapsRef = useScrollingClass<HTMLDivElement>(choosing);
  const disabled = busy || offline;
  const groups = useMemo(() => markerGroups(map.markers, selected, width, height, view.diameter),
    [map.markers, selected, width, height, view.diameter]);
  const group = groups.find(([lead]) => lead.id === selected);
  const current = group?.[0];
  const panelRef = useScrollingClass<HTMLElement>(panel === 'missing' || (!!panel && !!current));
  const missing = useMemo(() => notOnMapYet(tree, placeId, map.markers), [tree, placeId, map.markers]);
  const path = useMemo(() => mapPath(tree, maps, placeId), [tree, maps, placeId]);
  const kinds = useMemo(() => new Map(tree.map(p => [p.id, p.kind])), [tree]);
  const entryTypes = useMemo(() => new Map(entries.map(e => [e.id, e.typeId])), [entries]);
  const kind = (id: string, typeId: string) => {
    const option = kinds.get(id);
    return option ? optionLabel(option) : typeLabel(types.get(typeId) ?? { baseType: 'place', name: null });
  };
  const markerType = (m: MapMarker) => typeLabel(types.get(m.entryTypeId) ?? { baseType: m.baseType, name: null });
  const markerLabel = (m: MapMarker, others: number) => [
    m.entryName, markerType(m), m.hasMap && t('atlas.hasMap'), others && t('atlas.others', { count: others }),
  ].filter(Boolean).join(t('app.listSeparator'));

  const click = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(click.current), []);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || search || choosing) return;
      window.clearTimeout(click.current);
      if (placing) place(undefined);
      else setPanel(undefined);
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [choosing, placing, search]);

  useLayoutEffect(() => {
    const nav = pathRef.current!;
    nav.scrollLeft = nav.scrollWidth;
  }, [pathRef, map.placeName, path.length]);

  // Measure actual text in the current theme. Keep hidden labels measurable for the next zoom.
  useLayoutEffect(() => {
    const buttons = [...view.sheet.current!.querySelectorAll<HTMLButtonElement>('.atlas-marker')];
    const circles = buttons.map(button => button.getBoundingClientRect());
    const names: DOMRect[] = [];
    for (const [i, button] of buttons.entries()) {
      const rect = button.querySelector('.atlas-name')!.getBoundingClientRect();
      const overlaps = (r: DOMRect) => r.left < rect.right && r.right > rect.left && r.top < rect.bottom && r.bottom > rect.top;
      const hidden = button.getAttribute('aria-pressed') !== 'true' && (view.scale < 1 ||
        names.some(overlaps) || circles.some((circle, j) => i !== j && overlaps(circle)));
      button.classList.toggle('is-crowded', hidden);
      if (!hidden) names.push(rect);
    }
  }, [map, selected, view.scale, view.sheet]);

  const write = async (action: () => Promise<MarkerUndo | null>) => {
    if (disabled) return;
    setBusy(true);
    setError('');
    try { onChange(await action()); }
    catch (err) { setError(errorText(codeOf(err))); }
    finally { setBusy(false); }
  };
  const undo = (marker: StoredMarker, name: string, removed: boolean): MarkerUndo => ({
    kind: 'marker', placeId, marker, removed, message: t(removed ? 'atlas.removed' : 'atlas.moved', { name }),
  });
  const position = (x: number, y: number) => {
    const rect = view.sheet.current!.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    return { x: clamp((x - rect.left) / rect.width), y: clamp((y - rect.top) / rect.height) };
  };
  const add = (entryId: string, x: number, y: number) => write(async () => {
    const marker = await api.addMarker(world.id, placeId, { entryId, ...position(x, y) });
    select(marker.id);
    place(undefined);
    return null;
  });
  const drag = useRef<{ marker: MapMarker; dx: number; dy: number } | null>(null);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    const entryId = e.dataTransfer.getData(dragType);
    const active = drag.current;
    if (active && entryId === active.marker.entryId) {
      const next = position(e.clientX - active.dx, e.clientY - active.dy);
      void write(async () => {
        await api.moveMarker(world.id, placeId, active.marker.id, next);
        select(active.marker.id);
        return undo(active.marker, active.marker.entryName, false);
      });
    } else if (missing.some(p => p.id === entryId)) void add(entryId, e.clientX, e.clientY);
  };
  const open = (m: MapMarker) => m.hasMap ? onMap(m.entryId) : onOpen(m.entryId);
  const close = <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => setPanel(undefined)}>{t('atlas.close')}</Button>;
  const addButton = (variant: 'ghost' | 'secondary') => (
    <Button variant={variant} size="sm" icon="plus" disabled={disabled} onClick={() => setSearch(true)}>{t('atlas.add')}</Button>
  );

  // Cancel a queued preview as soon as the next press begins. Waiting for the
  // second click (release) would let the panel move the target during a double-click.
  return <section className="network-page atlas-page" onPointerDownCapture={() => window.clearTimeout(click.current)}>
    <header className="network-head">
      <div className="atlas-row">
        <nav ref={pathRef} className="atlas-path wb-scroll" aria-label={t('atlas.path')}>
          {path.slice(0, -1).map(m => <Fragment key={m.placeId}>
            <Button variant="ghost" size="sm" onClick={() => onMap(m.placeId)}>{m.placeName}</Button>
            <Icon name="chevron-right" />
          </Fragment>)}
          <h1 className="text-title">{map.placeName}</h1>
        </nav>
        <div className="menu-anchor" ref={menu}>
          <Button variant="ghost" size="sm" icon="map" aria-expanded={choosing} onClick={() => choose(!choosing)}>
            {t('atlas.maps')} <Icon name="chevron-down" />
          </Button>
          {choosing && <div ref={mapsRef} className="atlas-maps wb-suggest wb-scroll">
            {maps.map(m => <button key={m.placeId} className="atlas-item wb-suggest-item text-ui"
              aria-current={m.placeId === placeId ? 'page' : undefined} onClick={() => { choose(false); onMap(m.placeId); }}>
              <TypeIcon type="place" /><strong>{m.placeName}</strong><small className="text-caption">{kind(m.placeId, m.placeTypeId)}</small>
            </button>)}
          </div>}
        </div>
      </div>
      <div className="network-tools">
        {placing ? <>
          <span className="atlas-prompt text-ui" role="status">{t('atlas.place', { name: placing.name })}</span>
          <Button size="sm" icon="x" onClick={() => place(undefined)}>{t('atlas.cancel')}</Button>
        </> : addButton('ghost')}
        <Button size="sm" variant="ghost" aria-pressed={panel === 'missing'}
          onClick={() => setPanel(panel === 'missing' ? undefined : 'missing')}>
          {t('atlas.missing')} <span className="text-caption atlas-muted wb-number">{missing.length}</span>
        </Button>
        <div className="network-levels atlas-zoom" role="group" aria-label={t('timeline.zoom')}>
          <Button size="sm" variant="ghost" iconOnly icon="minus" disabled={view.scale <= view.minimum} onClick={() => view.change(150)}>{t('atlas.zoomOut')}</Button>
          <span className="network-level text-ui wb-number">{t('atlas.percent', { value: Math.round(view.scale * 100) })}</span>
          <Button size="sm" variant="ghost" iconOnly icon="plus" disabled={view.scale >= 2} onClick={() => view.change(-150)}>{t('atlas.zoomIn')}</Button>
          <Button size="sm" variant="ghost" onClick={view.fit}>{t('atlas.fit')}</Button>
        </div>
      </div>
      {error && <div className="atlas-error text-ui" role="alert">{error}</div>}
    </header>
    <div className="structure-content">
      <div className="network-canvas atlas-viewport wb-scroll" ref={view.canvas} {...view.pan.handlers}>
        <div className={`atlas-sheet${placing ? ' is-placing' : ''}`} ref={view.sheet} style={{ width, height }}
          onClick={e => { if (placing) void add(placing.id, e.clientX, e.clientY); }}
          onDragOver={e => { if (e.dataTransfer.types.includes(dragType)) e.preventDefault(); }} onDrop={drop}>
          <img alt={map.placeName} draggable={false} onError={() => setError(t('atlas.imageError'))}
            src={view.scale < 1 ? api.imageUrl(world.id, map.image.id, true) : api.mapImageUrl(world.id, map.image.id)} />
          {groups.map(([m, ...others]) => <button key={m.id} className="atlas-marker" aria-label={markerLabel(m, others.length)}
            style={{ left: m.x * width, top: m.y * height }} aria-pressed={selected === m.id}
            onFocus={e => {
              if (e.currentTarget.matches(':focus-visible')) {
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
              }
            }}
            draggable={!disabled} onPointerDown={e => e.stopPropagation()}
            onDragStart={e => {
              const rect = e.currentTarget.getBoundingClientRect();
              drag.current = { marker: m, dx: e.clientX - rect.x - rect.width / 2, dy: e.clientY - rect.y - rect.height / 2 };
              e.dataTransfer.setData(dragType, m.entryId);
            }} onDragEnd={() => { drag.current = null; }}
            onClick={e => {
              e.stopPropagation();
              window.clearTimeout(click.current);
              const preview = () => { select(m.id); setPanel(others.length ? 'group' : 'preview'); };
              // Opening the panel resizes a fitted image. Leave the target in place for a double click.
              if (!e.detail) preview();
              else click.current = window.setTimeout(preview, SELECT_DELAY_MS);
            }}
            onDoubleClick={() => { window.clearTimeout(click.current); open(m); }}
            onContextMenu={e => requestContextMenu(e, () => [
              { label: t('atlas.open'), onSelect: () => onOpen(m.entryId) },
              { label: t('atlas.remove'), icon: 'trash', disabled, onSelect: () => void write(async () =>
                undo(await api.removeMarker(world.id, placeId, m.id), m.entryName, true)) },
            ])}>
            <TypeIcon type={m.baseType} />
            {m.hasMap && <span className="atlas-badge"><Icon name="map" /></span>}
            {!!others.length && <span className="atlas-count text-caption wb-number">{t('atlas.more', { count: others.length })}</span>}
            <span className="atlas-name text-ui-strong">{m.entryName}</span>
          </button>)}
        </div>
      </div>
      {panel === 'missing' ? <aside ref={panelRef} className="structure-panel wb-scroll">
        <div className="atlas-row"><h2 className="text-title">{t('atlas.missing')}</h2>{close}</div>
        <p className="text-ui form-text">{t('atlas.drag', { name: map.placeName })}</p>
        <ul className="atlas-list text-ui">{missing.map(p => <li className="atlas-item" key={p.id} draggable={!disabled}
          onDragStart={e => e.dataTransfer.setData(dragType, p.id)}>
          <Icon name="grip" />
          <button className="connection-entry wb-entry-link" data-entry-id={p.id} onClick={() => onOpen(p.id)}>
            <TypeIcon type="place" /><span className="wb-entry-link-name">{p.name}</span>
          </button>
          <small className="text-caption">{kind(p.id, entryTypes.get(p.id) ?? 'place')}</small>
        </li>)}</ul>
        <div className="atlas-more">{addButton('secondary')}<span className="text-caption atlas-muted">{t('atlas.search', { name: world.name })}</span></div>
      </aside> : panel && current && group && <aside ref={panelRef} className="structure-panel wb-scroll">
        {panel === 'group' && group.length > 1 ? <>
          <div className="atlas-row"><h2 className="text-title">{t('atlas.group', { count: group.length })}</h2>{close}</div>
          <p className="text-ui form-text">{t('atlas.separate')}</p>
          <div className="atlas-list">{group.map(m => <button className="atlas-item atlas-stack-item wb-entry-link text-ui" key={m.id}
            onClick={() => { select(m.id); setPanel('preview'); }}>
            <TypeIcon type={m.baseType} /><span className="wb-entry-link-name">{m.entryName}</span>{m.hasMap && <Icon name="map" />}
            <small className="text-caption">{markerType(m)}</small>
          </button>)}</div>
          <div className="atlas-more"><Button size="sm" icon="plus" disabled={view.scale >= 2}
            onClick={() => view.change(-700, current)}>{t('atlas.zoomIn')}</Button></div>
        </> : <>
          <div className="atlas-row"><TypeTag type={current.baseType}
            label={markerType(current)} />{close}</div>
          <h2 className="text-title">{current.entryName}</h2>
          <div className="atlas-detail">
            <Preview key={current.entryId} world={world.id} id={current.entryId} revision={revision} />
            <div className="atlas-buttons">
              <Button size="sm" onClick={() => onOpen(current.entryId)}>{t('atlas.open')}</Button>
              {current.hasMap && <Button size="sm" variant="ghost" icon="map" onClick={() => open(current)}>{t('atlas.map')}</Button>}
            </div>
          </div>
        </>}
      </aside>}
    </div>
    {search && <QuickSwitcher entries={entries} types={types} label={t('atlas.add')}
      matchLimit={entries.length} enterHint={t('atlas.choose')} onClose={() => setSearch(false)}
      onOpen={id => {
        setSearch(false);
        if (map.markers.some(m => m.entryId === id)) return setError(t('errors.marker_exists'));
        setError('');
        setPanel(undefined);
        place(id);
      }} />}
  </section>;
}

function Preview({ world, id, revision }: { world: string; id: string; revision: number }) {
  const [entry, setEntry] = useState<EntryDetail>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void api.entry(world, id).then(result => {
      if (active) { setEntry(result); setError(''); }
    }).catch(err => { if (active) setError(errorText(codeOf(err))); });
    return () => { active = false; };
  }, [world, id, revision]);
  if (error) return <p role="alert">{error}</p>;
  if (!entry) return null;
  return <>
    {entry.entryImageId && <img alt={entry.name} src={api.imageUrl(world, entry.entryImageId, true)} />}
    {entry.text && <p className="text-prose">{plainText(entry.text, id => entry.mentioned.find(m => m.id === id)?.name ?? null)}</p>}
  </>;
}
