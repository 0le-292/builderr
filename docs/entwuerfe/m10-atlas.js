/* Static drafts, using the M5 window and the app's diagram and entry layouts. */
glyphs.dashboard = '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>';
glyphs.map = '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15"/>';
glyphs.minus = glyphs.divider;
glyphs.grip = '<path d="M9 5h.01 M15 5h.01 M9 12h.01 M15 12h.01 M9 19h.01 M15 19h.01"/>';

const markers = [
  // Coordinates in percent of the whole illustration, including the cropped areas.
  { name: 'Port Vale', type: 'place', x: 51.7, y: 44.7, map: true, group: 'vale' },
  { name: 'Ilya Corrin', type: 'character', x: 38, y: 55 },
  { name: 'Ashgate', type: 'place', x: 35.6, y: 35 },
  { name: 'The Lane Wars', type: 'event', x: 62, y: 34, ended: true },
  { name: 'Redbank', type: 'place', x: 64.3, y: 58 },
  { name: 'Saltwatch', type: 'place', x: 54, y: 69 },
  { name: 'West Lantern', type: 'place', x: 14, y: 19 },
  // Kael Corrin and the Free Vale Front stand next to Port Vale. At "Fit to view" their circles
  // overlap, so the three markers form a group. At 100 % they separate, but their names are hidden.
  { name: 'Kael Corrin', type: 'character', x: 49.2, y: 44.7, group: 'vale', crowded: true },
  { name: 'Free Vale Front', type: 'organization', x: 54.2, y: 44.7, group: 'vale', crowded: true },
  { name: 'Ember Quay', type: 'place', x: 36.3, y: 77.5 },
  { name: 'Blackglass', type: 'place', x: 76, y: 15 },
  { name: 'White Cairn', type: 'place', x: 87, y: 89 }
];
const missing = [['Ashfall Region', 'Region'], ['Blackglass Reach', 'Region'], ['Halcyon Gate', 'Station']];
const path = ['Kethra Sector', 'Kethra System', 'Kethra IV'];
// Views that put the light example image under a theme it was not drawn for.
const lightImage = ['light-map', 'chalk'];
// Views at "Fit to view", where markers that overlap form a group.
const fitViews = ['overview', 'stack'];

function AtlasSidebar({ entry }) {
  const favorites = [
    { type: 'note', name: 'Act II: the betrayal' },
    { type: 'character', name: 'Ilya Corrin' },
    { type: 'place', name: 'Kethra IV' }
  ];
  return h('aside', { className: 'm5-sidebar' },
    h('nav', { className: 'm5-sidebar-timeline text-ui', 'aria-label': 'World views' },
      [['dashboard', 'Dashboard'], ['timeline', 'Timeline'], ['map', 'Atlas']].map(([icon, label]) =>
        h('button', { key: icon, className: 'wb-side-row', 'aria-current': !entry && icon === 'map' ? 'page' : undefined },
          h('span', { className: 'wb-side-icon' }, h(DraftIcon, { name: icon })), label))),
    h(W.Sidebar, { world: { label: 'Entries' }, favorites: { label: 'Favorites', items: favorites },
      sections: sections.map(item => item.type === 'place' ? { ...item, count: 22 } : item) }),
    h('span', { className: 'm5-sidebar-author text-caption m5-muted' }, 'Writing as Mara'));
}

function Tool({ icon, children, ...props }) {
  return h(W.Button, { variant: 'ghost', size: 'sm', className: 'm5-icon-label', ...props },
    icon && h(DraftIcon, { name: icon }), children);
}

function MapHeader({ view, zoom }) {
  const drop = view === 'drop';
  const fit = fitViews.includes(view);
  const trail = drop ? [...path, 'Port Vale'] : path;
  return h('header', { className: 'network-head' },
    h('div', { className: 'atlas-row' },
      h('nav', { className: 'atlas-path', 'aria-label': 'Map path' },
        trail.slice(0, -1).map(place => h(Fragment, { key: place },
          h(Tool, null, place), h(W.Icon, { name: 'chevron-right' }))),
        h('h1', { className: 'text-title' }, trail.at(-1))),
      h('div', { className: 'menu-anchor' },
        h(Tool, { icon: 'map', 'aria-expanded': view === 'maps' }, 'All maps', h(W.Icon, { name: 'chevron-down' })),
        view === 'maps' && h('div', { className: 'atlas-maps' },
          h(W.SuggestionList, { label: 'All maps', query: '', activeIndex: 0,
            items: [['Kethra IV', 'Planet'], ['Kethra Sector', 'Sector'], ['Kethra System', 'System'], ['Port Vale', 'City']]
              .map(([name, typeLabel]) => ({ name, typeLabel, type: 'place' })) })))),
    !drop && h('div', { className: 'network-tools' },
      h(Tool, { icon: 'plus' }, 'Add marker…'),
      h(Tool, { 'aria-pressed': view === 'places' }, 'Not on map yet', h('span', { className: 'text-caption m5-muted wb-number' }, missing.length)),
      h('div', { className: 'network-levels atlas-zoom', role: 'group', 'aria-label': 'Zoom' },
        h(Tool, { disabled: fit, 'aria-label': 'Zoom out' }, h(DraftIcon, { name: 'minus' })),
        h('span', { className: 'network-level text-ui wb-number' }, zoom + '%'),
        h(IconButton, { icon: 'plus', label: 'Zoom in' }),
        h(Tool, null, 'Fit to view')),
      h('div', { className: 'menu-anchor' },
        h(IconButton, { icon: 'more', label: 'Map actions', 'aria-expanded': view === 'actions' }),
        view === 'actions' && h('div', { className: 'menu atlas-actions', role: 'menu' },
          h(MenuItem, { icon: 'image', label: 'Replace image' }),
          h(MenuItem, { icon: 'trash', label: 'Remove map' })))));
}

function PlanetMap({ view, onZoom }) {
  const overview = fitViews.includes(view);
  const sheet = React.useRef(null);
  React.useLayoutEffect(() => {
    if (!overview) return;
    const observer = new ResizeObserver(([entry]) => {
      onZoom(Math.round(100 * entry.contentRect.width / mapWidth));
    });
    observer.observe(sheet.current);
    return () => observer.disconnect();
  }, [overview, onZoom]);

  return h('div', { className: 'network-canvas atlas-viewport' },
    h('div', { ref: sheet, style: { '--map-ratio': mapWidth / mapHeight }, className: 'atlas-sheet' + (overview ? ' is-fit' : '') },
      // A light image stays light in every theme: the author's picture never follows the theme.
      h('canvas', { width: mapWidth, height: mapHeight, ref: drawRelief, 'aria-label': 'Kethra IV',
        'data-theme': lightImage.includes(view) ? 'paper' : undefined }),
      markers.map(({ name, type, x, y, map, ended, group, crowded }) => {
        // In a group only the first marker is drawn: the selection, then places with a map,
        // then other places, then everything else (ties: most recently edited marker).
        const grouped = fitViews.includes(view) && group;
        const members = grouped ? markers.filter(m => m.group === group) : [];
        if (grouped && members[0].name !== name) return null;
        const selected = name === 'Port Vale' && ['atlas', 'paper', 'overview', 'marker', 'stack', ...lightImage].includes(view);
        const more = members.length - 1;
        return h('button', {
          key: name, className: 'atlas-marker' + (ended ? ' is-ended' : '') + (crowded && !grouped ? ' is-crowded' : ''),
          style: { left: x + '%', top: y + '%' }, 'aria-pressed': selected,
          'aria-label': name + ', ' + type + (map ? ', has a map' : '') + (more > 0 ? `, and ${more} more here` : '')
        }, h(W.TypeTag, { type, label: type[0].toUpperCase() + type.slice(1), variant: 'icon' }),
        // The map badge sits on the circle, so it stays visible when the names are hidden.
        map && h('span', { className: 'atlas-badge', 'aria-hidden': true }, h(DraftIcon, { name: 'map' })),
        more > 0 && h('span', { className: 'atlas-count text-caption wb-number', 'aria-hidden': true }, '+' + more),
        h('span', { className: 'atlas-name text-ui-strong' }, name));
      })));
}

function AtlasDraft({ view }) {
  const entry = view === 'place' || view === 'add';
  return h('div', { className: 'm5-window atlas-window' },
    h(TitleBar, { entry }),
    h('div', { className: 'shell' },
      h(AtlasSidebar, { entry }),
      h('main', { className: 'shell-main wb-scroll' },
        entry ? h(PlacePage, { hasMap: view === 'place' }) : h(Atlas, { view }))),
    view === 'remove' && h('div', { className: 'm5-overlay' },
      h(W.Dialog, { title: `Remove map and its ${markers.length} markers?`,
        actions: h(Fragment, null, h(W.Button, null, 'Cancel'), h(W.Button, { variant: 'danger' }, 'Remove map')) },
        'This removes the map from Kethra IV. The entries stay in Kethra Reach. You can undo this.')));
}

function Atlas({ view }) {
  const [zoom, setZoom] = React.useState(100);
  if (view === 'empty') return h(EmptyAtlas);
  return h('section', { className: 'network-page' },
    h(MapHeader, { view, zoom }),
    view === 'drop' ? h(EmptyAtlas, { place: true }) :
      h('div', { className: 'structure-content' },
        h(PlanetMap, { view, onZoom: setZoom }),
        view === 'marker' && h(MarkerDetails),
        view === 'places' && h(MissingPlaces),
        view === 'stack' && h(StackedMarkers)));
}

function PortIntro({ preview }) {
  return h('p', { className: 'text-prose' }, 'Port Vale is the main port of Ashfall Region, on ',
    preview ? 'Kethra IV' : h(W.EntryLink, { type: 'place', name: 'Kethra IV' }),
    '. Its dockworkers run the yards in the Harbor District.');
}

function MarkerDetails() {
  return h('aside', { className: 'structure-panel wb-scroll' },
    h('div', { className: 'atlas-row' },
      h(W.TypeTag, { type: 'place', label: 'Place' }),
      h(IconButton, { icon: 'x', label: 'Close preview' })),
    h('h2', { className: 'text-title' }, 'Port Vale'),
    h('div', { className: 'atlas-detail' },
      h(EntryImage, { asset: assets.port }),
      h(PortIntro, { preview: true }),
      h('div', { className: 'atlas-buttons' },
        h(W.Button, { size: 'sm' }, 'Open'),
        h(Tool, { icon: 'map' }, 'Map'))));
}

function StackedMarkers() {
  const here = markers.filter(m => m.group === 'vale');
  return h('aside', { className: 'structure-panel wb-scroll' },
    h('div', { className: 'atlas-row' },
      h('h2', { className: 'text-title' }, `${here.length} markers here`),
      h(IconButton, { icon: 'x', label: 'Close list' })),
    h('p', { className: 'text-ui form-text' }, 'Zoom in to see them apart'),
    h('ul', { className: 'atlas-list text-ui' }, here.map(({ name, type, map }) =>
      h('li', { key: name, className: 'atlas-item atlas-stack-item' },
        h(W.EntryLink, { type, name }),
        map && h(DraftIcon, { name: 'map' }),
        h('span', { className: 'text-caption m5-muted' }, type[0].toUpperCase() + type.slice(1))))),
    h('div', { className: 'atlas-more' },
      h(W.Button, { size: 'sm', icon: 'plus' }, 'Zoom in')));
}

function MissingPlaces() {
  return h('aside', { className: 'structure-panel wb-scroll' },
    h('div', { className: 'atlas-row' },
      h('h2', { className: 'text-title' }, 'Not on map yet'),
      h(IconButton, { icon: 'x', label: 'Close list' })),
    h('p', { className: 'text-ui form-text' }, 'Drag a place onto the map of Kethra IV'),
    h('ul', { className: 'atlas-list text-ui' }, missing.map(([name, kind]) =>
      h('li', { key: name, className: 'atlas-item', draggable: true },
        h(DraftIcon, { name: 'grip' }), h(W.EntryLink, { type: 'place', name }),
        h('span', { className: 'text-caption m5-muted' }, kind)))),
    h('div', { className: 'atlas-more' },
      h(W.Button, { size: 'sm', icon: 'plus' }, 'Add marker…'),
      h('p', { className: 'text-caption m5-muted' }, 'Search all entries in Kethra Reach')));
}

function EmptyAtlas({ place }) {
  return h('div', { className: 'atlas-empty' },
    h(DraftIcon, { name: place ? 'image' : 'map' }),
    h('h2', { className: 'text-title' }, place ? 'Add a map of Port Vale' : 'No maps yet'),
    h('p', { className: 'text-ui form-text' }, place
      ? 'Drop an image here or choose a file'
      : 'Open a place and choose “Add map” to create your first map'),
    place && h(Fragment, null,
      h('p', { className: 'text-caption m5-muted' }, 'PNG, JPG, WebP or GIF up to 100 MB'),
      h(W.Button, null, 'Choose file…')));
}

function PlacePage({ hasMap }) {
  const fields = [
    { label: 'Kind', value: 'City' },
    { label: 'Climate', value: 'Cool coastal' },
    { label: 'Gravity', value: '0,91 g' },
    { label: 'Population', value: '82.000' },
    { label: 'Located in', kind: 'reference', refs: [{ type: 'place', name: 'Ashfall Region' }] }
  ];
  return h('article', { className: 'entry-page' },
    h(W.EntryHeader, { type: 'place', typeLabel: 'Place', name: 'Port Vale',
      aliasesLabel: 'Also known as', aliases: ['The Vale'], meta: 'Last edited by Mara, 3 days ago',
      actions: h(Fragment, null,
        // Own views of this place first, then "where is it elsewhere".
        h(Tool, { icon: 'network' }, 'Network'),
        hasMap ? h(Tool, { icon: 'map' }, 'Map') : h(Tool, { icon: 'plus' }, 'Add map'),
        h(Tool, { icon: 'timeline' }, 'Show on timeline'),
        h(Tool, { icon: 'place' }, 'Show on map'),
        h(IconButton, { icon: 'star', label: 'Add to favorites' }),
        h(IconButton, { icon: 'more', label: 'More actions' })) }),
    h('div', { className: 'entry-body' },
      h('div', { className: 'entry-text wb-prose text-prose' },
        h(PortIntro),
        h('h2', { className: 'text-prose-h2' }, 'Harbor District'),
        h('p', null, 'The cliff road joins the quays to the upper town. Freight from ',
          h(W.EntryLink, { type: 'place', name: 'Halcyon Gate' }), ' passes through Vale Dockworks before it moves inland.')),
      h('aside', { className: 'entry-panel' },
        h(EntryImage, { asset: assets.port }),
        h(W.FieldList, { title: 'Fields', fields, addLabel: 'Add field' }),
        h('section', { className: 'place-overview text-ui' },
          h('h2', { className: 'text-section' }, 'Place overview'),
          h('div', null, h('h3', { className: 'text-ui-strong' }, 'Inside'),
            h('div', { className: 'wb-rel-label text-label' }, 'Districts'),
            h('div', { className: 'wb-rel-item' }, h(W.EntryLink, { type: 'place', name: 'Harbor District' })),
            h('div', { className: 'wb-rel-label text-label' }, 'Buildings'),
            h('div', { className: 'wb-rel-item place-overview-row' },
              h(W.EntryLink, { type: 'place', name: 'Vale Dockworks' }),
              h('span', { className: 'text-caption m5-muted' }, 'in Harbor District')))))));
}
