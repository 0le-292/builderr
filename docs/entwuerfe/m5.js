/* Static review pages. Composition follows the draft starter and the current app shell. */
const W = window.Worldbuilding;
const h = React.createElement;
const Fragment = React.Fragment;

const glyphs = {
  // Existing application icons use Lucide (ISC). Image uses the same Lucide set.
  timeline: '<path d="M10 6h8 M12 16h6 M3 3v16a2 2 0 0 0 2 2h16 M8 11h7" />',
  network: '<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98 M15.41 6.51 8.59 10.49" />',
  heading: '<path d="M4 12h8 M4 18V6 M12 18V6 M21 18h-4c0-4 4-3 4-6 0-1.5-2-2.5-4-1" />',
  subheading: '<path d="M4 12h8 M4 18V6 M12 18V6 M17.5 10.5c1.7-1 3.5 0 3.5 1.5a2 2 0 0 1-2 2 M17 17.5c2 1.5 4 .3 4-1.5a2 2 0 0 0-2-2" />',
  paragraph: '<path d="M13 4v16 M17 4v16 M19 4H9.5a4.5 4.5 0 0 0 0 9H13" />',
  list: '<path d="M3 5h.01 M3 12h.01 M3 19h.01 M8 5h13 M8 12h13 M8 19h13" />',
  ordered: '<path d="M11 5h10 M11 12h10 M11 19h10 M4 4h1v5 M4 9h2 M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.7-1.02" />',
  quote: '<path d="M17 5H3 M21 12H3 M21 19H8" />',
  divider: '<path d="M5 12h14" />',
  table: '<rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18 M3 15h18 M12 3v18" />',
  image: '<rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />'
};

function DraftIcon({ name }) {
  if (!glyphs[name]) return h(W.Icon, { name });
  return h('svg', {
    className: 'wb-icon m5-glyph', viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round',
    'aria-hidden': true, dangerouslySetInnerHTML: { __html: glyphs[name] }
  });
}

function IconButton({ icon, label, ...props }) {
  return h(W.Button, {
    ...props, icon, variant: 'ghost', size: 'sm', iconOnly: true, 'aria-label': label, title: label
  });
}

function MenuItem({ icon, label, active }) {
  return h('button', { type: 'button', role: 'menuitem', className: 'menu-item text-ui' + (active ? ' is-active' : '') },
    h(DraftIcon, { name: icon }), h('span', { className: 'menu-item-label' }, label));
}

function WorldMenu() {
  return h('div', { className: 'menu', role: 'group', 'aria-label': 'World menu' },
    h('div', { role: 'menu', 'aria-label': 'Kethra Reach' },
      h(MenuItem, { icon: 'settings', label: 'Settings' }),
      h(MenuItem, { icon: 'trash', label: 'Trash (3)' }),
      h(MenuItem, { icon: 'world', label: 'Show folder' }),
      h('div', { className: 'menu-sep', role: 'separator' }),
      h(MenuItem, { icon: 'chevron-right', label: 'Switch world' })),
    h('div', { className: 'menu-sep' }),
    h('div', { className: 'm5-world-update' },
      h('div', { className: 'm5-world-update-copy' },
        h('span', { className: 'text-ui-strong' }, 'Update ready'),
        h('span', { className: 'text-caption wb-number m5-muted' }, 'Version 0.5.13')),
      h(W.Button, { size: 'sm' }, 'Restart now')));
}

function WindowControls({ maximized }) {
  return h('div', { className: 'm5-window-controls', role: 'group', 'aria-label': 'Window controls' },
    h(IconButton, { label: 'Minimize', className: 'm5-window-mark m5-minimize' }),
    maximized
      ? h(IconButton, { label: 'Restore window', className: 'm5-window-mark m5-restore' })
      : h(IconButton, { label: 'Maximize', className: 'm5-window-mark m5-maximize' }),
    h(IconButton, { label: 'Close', icon: 'x' }));
}

function TitleBar({ start, menu, entry, dragGuides, maximized = !start, back = true, forward = false, newEntryDisabled }) {
  if (start) {
    return h('header', { className: 'm5-title-bar is-start', 'aria-label': 'Title bar' },
      h(WindowControls, { maximized }));
  }

  return h('header', { className: 'm5-title-bar', 'aria-label': 'Title bar' },
    h('div', { className: 'm5-title-start' },
      h('div', { className: 'menu-anchor' },
        h('button', { type: 'button', className: 'wb-world text-ui-strong', 'aria-expanded': !!menu, 'aria-label': 'World menu, Kethra Reach' },
          h('span', { className: 'wb-world-name' }, 'Kethra Reach'),
          h(W.Icon, { name: 'chevron-down' })),
        menu && h(WorldMenu)),
      h(IconButton, { icon: 'panel-left', label: 'Toggle sidebar', className: 'is-on', 'aria-pressed': true }),
      h('nav', { className: 'm5-history', 'aria-label': 'Page history' },
        h(IconButton, { icon: 'up', label: 'Back', className: 'm5-back', disabled: !back }),
        h(IconButton, { icon: 'up', label: 'Forward', className: 'm5-forward', disabled: !forward })),
      dragGuides && h('span', { className: 'm5-drag-guide', title: 'Drag area' })),
    h('button', {
      type: 'button', className: 'wb-input wb-input-sm side-search text-ui m5-search',
      'aria-label': 'Search, Ctrl+K'
    },
      h('span', { className: 'wb-input-icon' }, h(W.Icon, { name: 'search' })),
      h('span', { className: 'side-search-label' }, 'Search'),
      h('span', { className: 'wb-input-keys' }, h(W.Keycap, null, 'Ctrl'), h(W.Keycap, null, 'K'))),
    h('div', { className: 'm5-title-end' },
      dragGuides && h('span', { className: 'm5-drag-guide', title: 'Drag area' }),
      entry && h(Fragment, null,
        h(W.Button, { variant: 'ghost', size: 'sm', icon: 'feather', className: 'm5-writing-full' }, 'Writing mode'),
        h(IconButton, { icon: 'feather', label: 'Writing mode', className: 'm5-writing-short' })),
      h(W.Button, { size: 'sm', icon: 'plus', disabled: newEntryDisabled }, 'New entry'),
      entry && h(IconButton, { icon: 'panel-right', label: 'Toggle right column', className: 'is-on', 'aria-pressed': true }),
      h(WindowControls, { maximized })));
}

const sections = [
  ['character', 'Characters', 23], ['life-form', 'Life forms', 2], ['place', 'Places', 21],
  ['organization', 'Organizations', 4], ['state', 'States', 4], ['event', 'Events', 2],
  ['vehicle', 'Vehicles', 1], ['item', 'Items', 0], ['technology', 'Technology', 1],
  ['culture', 'Cultures', 0], ['concept', 'Concepts', 0], ['note', 'Notes', 1]
].map(([type, label, count]) => ({ type, label, count }));

function DraftSidebar({ current, footer }) {
  const favorites = [
    { type: 'note', name: 'Act II: the betrayal' },
    { type: 'character', name: 'Ilya Corrin' },
    { type: 'place', name: 'Kethra IV' }
  ].map(item => ({ ...item, selected: item.name === current }));

  return h('aside', { className: 'm5-sidebar' },
    h('div', { className: 'm5-sidebar-timeline text-ui' },
      h('button', { className: 'wb-side-row', type: 'button' },
        h('span', { className: 'wb-side-icon' }, h(DraftIcon, { name: 'timeline' })), 'Timeline')),
    h(W.Sidebar, { world: { label: 'Entries' }, favorites: { label: 'Favorites', items: favorites }, sections }),
    footer ?? h('span', { className: 'm5-sidebar-author m5-muted text-caption' }, 'Writing as Mara'));
}

function WorldWindow({ children, overlay, current, sidebarFooter, className = '', ...title }) {
  return h('div', { className: 'm5-window ' + className },
    h(TitleBar, title),
    h('div', { className: 'shell' },
      h(DraftSidebar, { current, footer: sidebarFooter }),
      h('main', { className: 'shell-main wb-scroll' }, children)),
    overlay && h('div', { className: 'm5-overlay' }, overlay));
}

function StartUpdateFooter({ ready }) {
  return h('footer', { className: 'm5-start-update' },
    h('span', { className: 'text-caption m5-muted wb-number' }, 'Version 0.5.12'),
    ready
      ? h(W.Button, { className: 'm5-restart', size: 'sm' }, 'Restart to update')
      : h(W.Button, { variant: 'ghost', size: 'sm' }, 'Check for updates'));
}

function StartWindow({ updateReady }) {
  return h('div', { className: 'm5-window m5-start-window' },
    h(TitleBar, { start: true }),
    h('main', { className: 'start' },
      h('div', { className: 'start-col' },
        h('header', { className: 'start-head' },
          h('div', { className: 'start-brand' }, h(W.Icon, { name: 'world' }), h('h1', { className: 'text-title' }, 'Builderr')),
          h('div', { className: 'start-author text-ui' }, 'Writing as Mara',
            h(W.Button, { variant: 'ghost', size: 'sm' }, 'Change name'))),
        h('div', { className: 'start-actions' },
          h(W.Button, { variant: 'primary', icon: 'plus' }, 'Create world'),
          h(W.Button, null, 'Open world folder')),
        h('section', { className: 'start-section' },
          h('h2', { className: 'start-section-title text-section' }, 'Recent worlds'),
          h('button', { className: 'start-world-open', type: 'button' },
            h('span', { className: 'start-world-icon' }, h(W.Icon, { name: 'world' })),
            h('span', { className: 'start-world-text' },
              h('span', { className: 'start-world-name text-ui-strong' }, 'Kethra Reach'),
              h('span', { className: 'start-world-path text-caption' }, 'Worlds / Kethra Reach')))))),
    h(StartUpdateFooter, { ready: updateReady }));
}

const assets = {
  planet: { src: 'm5-bilder/kethra-iv.webp', alt: 'The full disc of Kethra IV, a pale desert planet seen from orbit' },
  station: { src: 'm5-bilder/halcyon-gate.webp', alt: 'Halcyon Gate, an orbital relay station above Kethra IV' },
  port: { src: 'm5-bilder/port-vale.webp', alt: 'Cargo quays under the cliffs of Port Vale' },
  ilya: { src: 'm5-bilder/ilya-corrin.webp', alt: 'Portrait of Ilya Corrin in a charcoal flight jacket' }
};

const planetFields = [
  { label: 'Kind', value: 'Planet' },
  { label: 'Climate', value: 'Cold desert' },
  { label: 'Gravity', value: '0,91 g' },
  { label: 'Population', value: '1.900.000' },
  { label: 'Located in', kind: 'reference', refs: [{ type: 'place', name: 'Kethra System' }] }
];

function PlanetFields() {
  return h(W.FieldList, { title: 'Fields', fields: planetFields, addLabel: 'Add field' });
}

function PlanetRelations() {
  return h(W.RelationList, {
    title: 'Relations', addLabel: 'Add relation',
    groups: [{ label: 'Located in', items: [{ entry: { type: 'place', name: 'Kethra System' }, certaintyLabel: 'confirmed' }] }]
  });
}

function PlanetProse() {
  return h(Fragment, null,
    h('p', null, 'Kethra IV is a cold desert world in the Kethra System. Most arrivals pass through ',
      h(W.EntryLink, { type: 'place', name: 'Port Vale' }), ', where the cliff road links the docks to the settlements of Ashfall Region. ',
      h(W.EntryLink, { type: 'character', name: 'Ilya Corrin' }), ' grew up in the shipyards there.'),
    h('h2', { className: 'text-prose-h2' }, 'Ports and settlements'),
    h('p', null, 'The settlements of Blackglass Reach trade through Port Vale. Halcyon Gate moved from Kethra System to orbit Kethra IV in 50232 GZ.'));
}

function DraftEntry({ header, children, panel, notice }) {
  return h('article', { className: 'entry-page' },
    h(W.EntryHeader, {
      aliasesLabel: 'Also known as', ...header,
      actions: h(Fragment, null,
        h(W.Button, { variant: 'ghost', size: 'sm', className: 'm5-icon-label' }, h(DraftIcon, { name: 'network' }), 'Network'),
        h(W.Button, { variant: 'ghost', size: 'sm', className: 'm5-icon-label' }, h(DraftIcon, { name: 'timeline' }), 'Show on timeline'),
        h(IconButton, { icon: 'star-filled', label: 'Remove from favorites', className: 'is-on' }),
        h(IconButton, { icon: 'more', label: 'More actions' }))
    }),
    notice,
    h('div', { className: 'entry-body' },
      h('div', { className: 'entry-text wb-prose text-prose' }, children),
      h('aside', { className: 'entry-panel', 'aria-label': 'Entry details' }, panel)));
}

function PlanetEntry({ children, panel }) {
  return h(DraftEntry, {
    header: { type: 'place', typeLabel: 'Place', name: 'Kethra IV', aliases: ['Kethra Prime'], meta: 'Last edited by Mara, just now' },
    panel: panel || h(PlanetFields)
  }, children || h(PlanetProse));
}

function ReviewState({ label, children, className = '' }) {
  return h('figure', { className: 'm5-state' },
    h('figcaption', { className: 'm5-state-label text-label' }, label),
    h('div', { className: 'm5-frame ' + className }, children));
}

function Picture({ asset }) {
  return h('button', { className: 'm5-image-open', type: 'button', 'aria-label': 'Open image in large view' },
    h('img', asset));
}

function EntryImage({ asset, hover }) {
  return h('figure', { className: 'm5-entry-image' },
    h(Picture, { asset }),
    hover && h('div', { className: 'm5-image-actions', role: 'group', 'aria-label': 'Image actions on hover' },
      h(W.Button, { variant: 'ghost', size: 'sm' }, 'Replace'),
      h(W.Button, { variant: 'ghost', size: 'sm' }, 'Remove')));
}

function ImagePlaceholder({ wide }) {
  return h('div', { className: 'm5-image-placeholder text-ui' + (wide ? ' is-wide' : ''), role: 'status' },
    h(DraftIcon, { name: 'image' }), 'Adding image…');
}

function ImageViewer({ asset, title }) {
  return h('div', { className: 'wb-scrim m5-viewer-scrim' },
    h('div', { className: 'm5-viewer', role: 'dialog', 'aria-modal': true, 'aria-label': title || 'Image preview' },
      h('div', { className: 'm5-viewer-bar' },
        title && h('span', { className: 'text-ui-strong' }, title),
        h('div', { className: 'm5-viewer-hint' },
          h(W.Keycap, null, 'Esc'), h(IconButton, { icon: 'x', label: 'Close image' }))),
      h('img', asset)));
}

function UpdateSuccessful({ titles, scrollable }) {
  const changes = h('ul', { className: 'm5-release-list', lang: 'de' },
    titles.map(title => h('li', { key: title }, title)));

  return h(W.Dialog, {
    title: 'Update successful',
    actions: h(W.Button, { variant: 'primary' }, 'Close')
  },
    h('p', { className: 'text-ui m5-muted wb-number' }, 'Builderr 0.5.13'),
    h('h3', { className: 'wb-section-title text-section' }, 'What’s new'),
    scrollable
      ? h('div', {
        className: 'm5-release-scroll wb-scroll is-scrolling', tabIndex: 0,
        role: 'region', 'aria-label': 'Release notes'
      }, changes)
      : changes);
}

function renderDraft(Page) {
  ReactDOM.createRoot(document.getElementById('root')).render(h(Page));
}
