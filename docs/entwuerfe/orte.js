/* One set of places and control relations for both Place overview states. */
const compareByName = (a, b) => a.name.localeCompare(b.name, 'en');
const places = [
  { name: 'Andara Galaxy', kind: 'Galaxy' },
  { name: 'Kethra System', kind: 'System', parent: 'Andara Galaxy' },
  { name: 'Kethra IV', kind: 'Planet', parent: 'Kethra System', href: 'ort.html' },
  { name: 'Ashfall Region', kind: 'Region', parent: 'Kethra IV' },
  { name: 'Blackglass Reach', kind: 'Region', parent: 'Kethra IV' },
  { name: 'Halcyon Gate', kind: 'Station', parent: 'Kethra IV' },
  { name: 'Varn Station', kind: 'Station' },
  ...['Ashgate', 'Cinderbank', 'Ember Quay', 'Port Vale', 'Sable Crossing', 'West Lantern'].map(name =>
    ({ name, kind: 'City', parent: 'Ashfall Region', href: name === 'Port Vale' ? 'ort-2.html' : undefined })),
  ...['Blackglass', 'Bracken', 'Glasswater', 'Redbank', 'Saltwatch', 'White Cairn'].map(name =>
    ({ name, kind: 'City', parent: 'Blackglass Reach' })),
  { name: 'Harbor District', kind: 'District', parent: 'Port Vale' },
  { name: 'Vale Dockworks', kind: 'Building', parent: 'Harbor District' }
].sort(compareByName);

const kindGroups = [
  ['Galaxy', 'Galaxies'], ['Sector', 'Sectors'], ['System', 'Systems'], ['Star', 'Stars'],
  ['Planet', 'Planets'], ['Moon', 'Moons'], ['Station', 'Stations'], ['Region', 'Regions'],
  ['City', 'Cities'], ['District', 'Districts'], ['Building', 'Buildings']
];

const planetControls = [
  { name: 'Kethran Republic', type: 'state', href: 'structure.html', span: '50179 GZ – today' },
  { name: 'Varn Protectorate', type: 'state', span: '50130 – 50178 GZ', ended: true }
];

const planet = places.find(place => place.name === 'Kethra IV');
const port = places.find(place => place.name === 'Port Vale');
const placeLink = place => h(W.EntryLink, { ...place, type: 'place' });
const childrenOf = name => places.filter(place => place.parent === name);
const inside = name => childrenOf(name).flatMap(place => [place, ...inside(place.name)]);

function PlaceBranch({ place, current, open }) {
  const { name, href } = place;
  const [expanded, setExpanded] = React.useState(open.has(name));
  const childPlaces = childrenOf(name);
  const selected = name === current;
  return h('li', null,
    h('div', { className: 'm4-place-row wb-side-row wb-side-entry' + (selected ? ' is-selected' : '') },
      childPlaces.length > 0
        ? h(W.Button, {
          variant: 'ghost', size: 'sm', icon: expanded ? 'chevron-down' : 'chevron-right',
          iconOnly: true, className: 'm4-place-toggle', 'aria-expanded': expanded,
          'aria-label': (expanded ? 'Collapse ' : 'Expand ') + name, onClick: () => setExpanded(!expanded)
        })
        : h('span', { className: 'm4-place-leaf', 'aria-hidden': true }),
      h('a', { className: 'm4-place-link', href: href ?? '#', 'aria-current': selected ? 'page' : undefined },
        h('span', { className: 'wb-side-label' }, name))),
    expanded && childPlaces.length > 0 && h('ul', null,
      childPlaces.map(child => h(PlaceBranch, { key: child.name, place: child, current, open }))));
}

function PlaceTree({ current }) {
  const open = new Set(['Ashfall Region', 'Harbor District', 'Port Vale']);
  for (let place = places.find(place => place.name === current); place; place = places.find(item => item.name === place.parent)) {
    open.add(place.name);
  }
  return h('ul', { className: 'place-tree', 'aria-label': 'Place tree' },
    childrenOf(undefined).map(place => h(PlaceBranch, { key: place.name, place, current, open })));
}

function InsideGroup({ label, allPlaces, current }) {
  const [expanded, setExpanded] = React.useState(false);
  const visible = expanded ? allPlaces : allPlaces.slice(0, 10);
  return h('section', { className: 'place-inside-group' },
    h('h4', { className: 'wb-rel-label text-label' }, label),
    h('ul', { className: 'wb-rel-items' },
      visible.map(place => h('li', { className: 'wb-rel-item m4-row-label', key: place.name },
        placeLink(place),
        place.parent !== current && h('span', { className: 'text-caption m4-row-note' }, 'in ', place.parent)))),
    allPlaces.length > 10 && h(W.Button, {
      variant: 'ghost', size: 'sm', icon: expanded ? 'chevron-down' : 'chevron-right',
      onClick: () => setExpanded(!expanded), 'aria-expanded': expanded
    }, expanded ? 'Show fewer' : `Show ${allPlaces.length - 10} more`));
}

function PlaceOverview({ current, short }) {
  const contained = inside(current).sort(compareByName);
  const lifeForms = short ? [] : [
    { type: 'life-form', name: 'Human' },
    { type: 'life-form', name: 'Ash glasswing', note: 'from Ashfall Region' }
  ];
  const controlledBy = short ? [
    { name: 'Free Vale Front', type: 'organization', certainty: 'rumor', span: '50252 GZ – today' },
    ...planetControls.map(row => ({ ...row, note: '· via Kethra IV', inherited: true }))
  ] : planetControls;

  return h('section', { className: 'place-overview text-ui' },
    h('h2', { className: 'text-section' }, 'Place overview'),
    h('div', null,
      h('h3', { className: 'text-ui-strong' }, 'Inside'),
      kindGroups.map(([kind, label]) => {
        const matches = contained.filter(place => place.kind === kind);
        return matches.length > 0 && h(InsideGroup, { key: kind, label, allPlaces: matches, current });
      })),
    lifeForms.length > 0 && h(RelationRows, { title: 'Life forms from here', heading: 'h3', groups: [{ items: lifeForms }] }),
    h(RelationRows, { title: 'Controlled by', heading: 'h3', groups: [{ items: controlledBy }] }));
}

function EntryAction({ icon, children }) {
  return h(W.Button, { className: 'm4-entry-action', variant: 'ghost', size: 'sm' },
    h(AppIcon, { name: icon }), children);
}

function PlacePage({ short = false }) {
  const currentPlace = short ? port : planet;
  const { name, kind, parent } = currentPlace;
  const parentRef = { type: 'place', name: parent };
  const fields = [
    { label: 'Kind', value: kind },
    { label: 'Climate', value: short ? 'Cool coastal' : 'Cold desert' },
    { label: 'Gravity', value: '0,91 g', kind: 'number' },
    { label: 'Population', value: short ? '82.000' : '1.900.000', kind: 'number' },
    { label: 'Located in', kind: 'reference', refs: [parentRef] }
  ];

  return h(Shell, {
    current: name, entryPage: true, placeCount: places.length, placeTree: h(PlaceTree, { current: name })
  },
    h('main', { className: 'shell-content wb-scroll' },
      h('article', { className: 'entry-page' },
        h(W.EntryHeader, {
          type: 'place', typeLabel: 'Place', name, aliasesLabel: 'Also known as',
          aliases: short ? ['The Vale'] : ['Kethra Prime'],
          meta: 'Last edited by Mara, 2 days ago',
          actions: h(fragment, null,
            h(EntryAction, { icon: 'network' }, 'Network'),
            h(EntryAction, { icon: 'timeline' }, 'Show on timeline'),
            h(W.Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: short ? 'star' : 'star-filled',
              'aria-label': short ? 'Add to favorites' : 'Remove from favorites' }),
            h(W.Button, { variant: 'ghost', size: 'sm', iconOnly: true, icon: 'more', 'aria-label': 'More actions' }))
        }),
        h('div', { className: 'entry-body' },
          h('div', { className: 'entry-text wb-prose text-prose' },
            short
              ? h('p', null, 'Port Vale is the main port of Ashfall Region, on ', placeLink(planet), '. Its dockworkers run the yards in the Harbor District.')
              : h(fragment, null,
                h('p', null, 'Kethra IV is a cold desert world in the Kethra System. Most arrivals pass through ',
                  placeLink(port), ', where the cliff road links the docks to the settlements of Ashfall Region. ',
                  h(W.EntryLink, { type: 'character', name: 'Ilya Corrin' }), ' grew up in the shipyards there.'),
                h('h2', { className: 'text-prose-h2' }, 'Ports and settlements'),
                h('p', null, 'The settlements of Blackglass Reach trade through Port Vale. Halcyon Gate moved from Kethra System to orbit Kethra IV in 50232 GZ.'))),
          h('aside', { className: 'entry-panel', 'aria-label': 'Entry details' },
            h(W.FieldList, { title: 'Fields', fields, addLabel: 'Add field' }),
            h(PlaceOverview, { current: name, short }),
            !short && h(W.RelationList, {
              title: 'Relations', addLabel: 'Add relation', groups: [{
                label: 'Home of', items: [{ entry: { type: 'character', name: 'Ilya Corrin' }, certaintyLabel: 'confirmed' }]
              }]
            }))))));
}
