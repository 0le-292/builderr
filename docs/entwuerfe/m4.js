/* Draft-only composition of the existing Worldbuilding components. */
const W = window.Worldbuilding;
const h = React.createElement;
const fragment = React.Fragment;

const appIcons = {
  // Lucide icons used by the app that are newer than the draft bundle.
  timeline: '<path d="M10 6h8 M12 16h6 M3 3v16a2 2 0 0 0 2 2h16 M8 11h7" />',
  network: '<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98 M15.41 6.51 8.59 10.49" />',
  minus: '<path d="M5 12h14" />',
  check: '<path d="m20 6-11 11-5-5" />'
};

function AppIcon({ name }) {
  return h('svg', {
    className: 'wb-icon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
    dangerouslySetInnerHTML: { __html: appIcons[name] }
  });
}

function DraftSidebar({ current, characters = [], placeTree, placeCount = 21 }) {
  const sidebar = React.useRef(null);
  const [sidebarSlots, setSidebarSlots] = React.useState(null);
  React.useLayoutEffect(() => {
    const sections = sidebar.current.querySelector('.wb-sidebar-sections');
    const places = [...sections.querySelectorAll('.wb-side-head')]
      .find(button => button.querySelector('.wb-side-label').textContent === 'Places');
    setSidebarSlots({ sections, places: places.parentElement });
  }, []);

  const sections = [
    { type: 'character', label: 'Characters', count: 21, expanded: characters.length > 0, entries: characters.map(name => ({ name })) },
    { type: 'life-form', label: 'Life forms', count: 3 },
    { type: 'place', label: 'Places', count: placeCount, expanded: !!placeTree },
    { type: 'organization', label: 'Organizations', count: 6 },
    { type: 'state', label: 'States', count: 4 },
    { type: 'event', label: 'Events', count: 11 },
    { type: 'vehicle', label: 'Vehicles', count: 4 },
    { type: 'item', label: 'Items', count: 2 },
    { type: 'technology', label: 'Technology', count: 3 },
    { type: 'culture', label: 'Cultures', count: 1 },
    { type: 'concept', label: 'Concepts', count: 2 },
    { type: 'note', label: 'Notes', count: 6 }
  ];

  return h('aside', { className: 'm4-sidebar', ref: sidebar },
    h(W.Sidebar, {
      world: { name: 'Kethra Reach', label: 'World' },
      search: { placeholder: 'Search', shortcut: ['Ctrl', 'K'] },
      favorites: { label: 'Favorites', items: [
        { type: 'character', name: 'Ilya Corrin' },
        { type: 'place', name: 'Kethra IV', selected: current === 'Kethra IV' },
        { type: 'note', name: 'Act II: the betrayal' }
      ] },
      sections,
      footer: [{ icon: 'trash', label: 'Trash' }, { icon: 'settings', label: 'Settings' }]
    }),
    sidebarSlots && ReactDOM.createPortal(
      h('button', { type: 'button', className: 'wb-side-row sidebar-timeline' },
        h('span', { className: 'wb-side-icon' }, h(AppIcon, { name: 'timeline' })),
        h('span', { className: 'wb-side-label' }, 'Timeline')),
      sidebarSlots.sections
    ),
    sidebarSlots && placeTree && ReactDOM.createPortal(placeTree, sidebarSlots.places)
  );
}

function Shell({ children, current, characters, placeTree, placeCount, entryPage }) {
  return h('div', { className: 'shell' },
    h(DraftSidebar, { current, characters, placeTree, placeCount }),
    h('div', { className: 'shell-main' },
      h('header', { className: 'shell-bar' },
        h('div', { className: 'shell-bar-group' },
          h(W.Button, {
            variant: 'ghost', size: 'sm', icon: 'panel-left', iconOnly: true, className: 'is-on',
            'aria-label': 'Toggle sidebar', 'aria-pressed': true
          })),
        h('div', { className: 'shell-bar-group' },
          entryPage && h(W.Button, { variant: 'ghost', size: 'sm', icon: 'feather' }, 'Writing mode'),
          h(W.Button, { size: 'sm', icon: 'plus' }, 'New entry'),
          entryPage && h(W.Button, {
            variant: 'ghost', size: 'sm', icon: 'panel-right', iconOnly: true, className: 'is-on',
            'aria-label': 'Toggle right column', 'aria-pressed': true
          }))),
      children));
}

function DepthControl({ label, value, less, more }) {
  const atMinimum = value === 0;
  return h('div', { className: 'network-levels m4-depth', role: 'group', 'aria-label': label },
    h('span', { className: 'network-level text-ui' }, label),
    h(W.Button, {
      size: 'sm', variant: 'ghost', className: 'wb-btn-icon', title: less, disabled: atMinimum
    }, h(AppIcon, { name: 'minus' })),
    h('span', { className: 'network-level text-ui wb-number' + (atMinimum ? ' m4-depth-zero' : '') }, value),
    h(W.Button, {
      size: 'sm', variant: 'ghost', icon: 'plus', iconOnly: true, title: more, 'aria-label': more
    }));
}

function ViewHeader({ title, type, controls, hidden = false, toggleUncertain, children }) {
  return h('header', { className: 'network-head' },
    h('h1', { className: 'network-title text-title' },
      h(W.TypeTag, { type, variant: 'icon' }), h('span', null, title)),
    h('div', { className: 'network-tools m4-tools' },
      controls.map(control => h(DepthControl, { key: control.label, ...control })),
      h(W.Button, { size: 'sm', variant: 'ghost', className: hidden ? 'm4-toggle is-on' : 'm4-toggle',
        'aria-pressed': hidden, onClick: toggleUncertain },
        hidden && h(AppIcon, { name: 'check' }), 'Hide uncertain'),
      h(W.Button, { size: 'sm', variant: 'ghost' }, 'Center on…'),
      h('ul', { className: 'network-legend text-caption', 'aria-label': 'Legend' },
        ['confirmed', 'rumor', 'disputed'].map(label =>
          h('li', { key: label }, h(W.CertaintyMark, { certainty: label, label, showLabel: true }))),
        children)));
}

function DiagramLines({ width, height, lines, hovered }) {
  const paths = lines.map(({ d, entries, tone }) => ({
    d, tone, highlighted: entries.includes(hovered)
  }));
  // Paint highlighted paths last where two relationships share one segment.
  paths.sort((a, b) => Number(a.highlighted) - Number(b.highlighted));
  return h('svg', { className: 'm4-lines', width, height, 'aria-hidden': true },
    paths.map(({ d, tone, highlighted }) => h('path', {
      key: d, d, className: ['m4-line', tone, highlighted && 'is-highlighted'].filter(Boolean).join(' ')
    })));
}

function RelationRow({ row }) {
  const { name, type, href, span, certainty = 'confirmed', note, ended, inherited } = row;
  return h('li', {
    className: ['wb-rel-item', ended && 'is-ended', inherited && 'is-inherited'].filter(Boolean).join(' ')
  },
    h('span', { className: 'm4-row-certainty' }, h(W.CertaintyMark, {
      certainty, label: certainty, showLabel: false
    })),
    h('span', { className: 'm4-row-label' },
      h(W.EntryLink, { type, name, href }),
      certainty !== 'confirmed' && h('span', { className: 'text-caption wb-certainty-text-' + certainty }, certainty),
      note && h('span', { className: 'm4-row-note text-caption' }, note)),
    span && h('span', { className: 'wb-rel-span m4-row-span text-caption' }, span));
}

function RelationRows({ title, groups, heading = 'h2' }) {
  return h('section', { className: 'm4-relations text-ui' },
    h(heading, { className: 'text-section' }, title),
    groups.map(({ label, items }) =>
      h('div', { className: 'wb-rel-group', key: label ?? title },
        label && h('h3', { className: 'wb-rel-label text-label' }, label),
        h('ul', { className: 'wb-rel-items' },
          items.map(row => h(RelationRow, { key: row.name + (row.span ?? ''), row }))))));
}

function renderDraft(page) {
  ReactDOM.createRoot(document.getElementById('root')).render(page);
}
