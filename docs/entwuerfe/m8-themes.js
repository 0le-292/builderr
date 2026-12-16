/* Statische Ansichten für M8.2. Fenster, Bausteine und Bilder kommen aus den früheren Entwürfen. */
glyphs.dashboard = '<rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" />';

function ThemeWindow({ children, view }) {
  const entry = view === 'entry';
  const timeline = view === 'timeline';
  const favorites = [
    { type: 'note', name: 'Act II: the betrayal' },
    { type: 'character', name: 'Ilya Corrin' },
    { type: 'place', name: 'Kethra IV' }
  ];
  const sidebarSections = sections.map(section =>
    entry && section.type === 'place' ? {
      ...section, expanded: true, entries: [
        { name: 'Kethra IV' }, { name: 'Ashfall Region' }, { name: 'Port Vale', selected: true }
      ]
    } : section);

  return h('div', { className: 'm5-window m8-window' },
    h(TitleBar, { entry }),
    h('div', { className: 'shell' },
      h('aside', { className: 'm5-sidebar' },
        h('nav', { className: 'm5-sidebar-timeline m8-nav text-ui', 'aria-label': 'World views' },
          [['dashboard', 'Dashboard'], ['timeline', 'Timeline']].map(([icon, label]) =>
            h('button', { key: icon, type: 'button', className: 'wb-side-row', 'aria-current': timeline && icon === 'timeline' ? 'page' : undefined },
              h('span', { className: 'wb-side-icon' }, h(DraftIcon, { name: icon })), label))),
        h(W.Sidebar, { world: { label: 'Entries' }, favorites: { label: 'Favorites', items: favorites }, sections: sidebarSections }),
        h('span', { className: 'm5-sidebar-author m5-muted text-caption' }, 'Writing as Mara Vale')),
      h('main', { className: 'shell-main wb-scroll' }, children)));
}

function ThemeEntry() {
  const fields = [
    { label: 'Kind', value: 'City' },
    { label: 'Climate', value: 'Cool coastal' },
    { label: 'Gravity', value: '0.91 g', kind: 'number' },
    { label: 'Population', value: '82,000', kind: 'number' },
    { label: 'Located in', kind: 'reference', refs: [{ type: 'place', name: 'Ashfall Region' }] }
  ];
  const groups = [{ label: 'Controlled by', items: [
    { entry: { type: 'state', name: 'Kethran Republic' }, certainty: 'confirmed', certaintyLabel: 'confirmed', span: '50179 GZ – today' },
    { entry: { type: 'organization', name: 'Free Vale Front' }, certainty: 'rumor', certaintyLabel: 'rumor', span: '50252 GZ – today' },
    // Fiktiver Streitfall, damit alle Gewissheiten im selben Fenster vergleichbar sind.
    { entry: { type: 'state', name: 'Varn Protectorate' }, certainty: 'disputed', certaintyLabel: 'disputed', span: '50130 – 50178 GZ' }
  ] }];
  const header = { type: 'place', typeLabel: 'City', name: 'Port Vale', aliases: ['The Vale'], meta: 'Last edited by Mara Vale, 2 h ago' };

  return h(ThemeWindow, { view: 'entry' }, h('div', { className: 'm8-entry' },
    h(DraftEntry, { header, panel: h(Fragment, null,
      h(W.FieldList, { title: 'Fields', fields, addLabel: 'Add field' }),
      h(W.RelationList, { title: 'Relations', groups, addLabel: 'Add relation' })) },
    h('p', null, 'Port Vale is the main port of Ashfall Region, on ',
      h(W.EntryLink, { type: 'place', name: 'Kethra IV' }),
      '. Its dockworkers run the yards in the Harbor District.'),
    h('figure', { className: 'm5-inline-figure is-medium' },
      h(Picture, { asset: assets.port }),
      h('figcaption', { className: 'text-caption' }, 'Port Vale cargo quays below the cliff road')),
    h('h2', { className: 'text-prose-h2' }, 'Harbor District'),
    h('p', null, 'The cliff road joins the quays to the upper town. Freight from ',
      h(W.EntryLink, { type: 'place', name: 'Halcyon Gate' }),
      ' passes through Vale Dockworks before it moves inland.'))));
}

const themeChoices = ['Graphite', 'Zinc', 'Ink', 'Ember', 'Paper', 'Chalk'];
const swatchChoices = ['Theme default', 'Lapis', 'Violet', 'Heather', 'Verdigris', 'Brass', 'Moss', 'Custom'];

function ThemeGrid({ theme }) {
  const hoverPreview = theme === 'paper' ? 'chalk' : 'zinc';
  return h('div', { className: 'm8-theme-grid', role: 'group', 'aria-labelledby': 'm8-theme-label' },
    themeChoices.map(name => {
      const id = name.toLowerCase();
      return h(W.Button, {
        key: id, className: 'm8-theme-button swatch-' + id + (id === hoverPreview ? ' is-hover-preview' : ''),
        'aria-pressed': id === theme
      }, h('span', { className: 'm8-theme-preview' },
        h('span', { className: 'm8-theme-dots', 'aria-hidden': true },
          [1, 2, 3].map(dot => h('span', { key: dot, className: 'm8-theme-dot' }))),
        h('span', null, name)));
    }));
}

function AccentSwatches() {
  return h('div', { className: 'appearance-swatches', role: 'group', 'aria-labelledby': 'm8-accent-label' },
    swatchChoices.map(name => {
      const isDefault = name === 'Theme default';
      const custom = name === 'Custom';
      const color = isDefault ? 'var(--accent)' : 'var(--accent-choice-' + name.toLowerCase() + ')';
      return h('div', { key: name, className: 'appearance-swatch text-caption' },
        h(W.Button, {
          iconOnly: true, icon: custom ? 'plus' : undefined,
          'aria-label': custom ? 'Choose custom color' : name, 'aria-pressed': isDefault,
          style: custom ? undefined : { background: color }
        }), h('span', { 'aria-hidden': true }, name));
    }));
}

function SettingsRow({ label, labelId, children }) {
  return h('div', { className: 'm8-settings-row' },
    h('span', { id: labelId, className: 'm8-settings-label text-ui' }, label),
    h('div', { className: 'm8-settings-value' }, children));
}

function SettingsCheck({ label, visible = true }) {
  return h('label', { className: 'check text-ui' },
    h('input', { type: 'checkbox', defaultChecked: true, 'aria-label': label }),
    visible && label);
}

function ThemeSettings({ theme }) {
  const tabs = [['App', ['General']], ['World', ['World', 'Types and templates', 'Relations', 'Place kinds', 'Organization categories']]];
  return h(ThemeWindow, { view: 'settings' },
    h('div', { className: 'settings m8-settings' },
      h('header', { className: 'settings-head' },
        h('h1', { className: 'settings-title text-title' }, 'Settings'),
        h(IconButton, { icon: 'x', label: 'Close settings' })),
      h('div', { className: 'settings-layout' },
        h('div', { className: 'settings-tabs', role: 'tablist', 'aria-label': 'Settings', 'aria-orientation': 'vertical' },
          tabs.map(([group, labels]) =>
            h('div', { key: group, className: 'settings-tab-group', role: 'group', 'aria-label': group },
              h('span', { className: 'wb-section-title text-label' }, group),
              labels.map(label => h('button', {
                key: label, type: 'button', role: 'tab', className: 'wb-side-row settings-tab text-ui',
                'aria-selected': label === 'General'
              }, label))))),
        h('div', { className: 'settings-body', role: 'tabpanel', 'aria-label': 'General' },
          h('section', null,
            h('h2', { className: 'text-section' }, 'Updates'),
            h(SettingsRow, { label: 'Version' },
              h('span', { className: 'text-ui wb-number' }, '0.5.0'),
              h(W.Button, { size: 'sm' }, 'Check for updates'),
              h('span', { className: 'update-status text-caption' }, 'You’re up to date')),
            h(SettingsRow, { label: 'Auto-update' }, h(SettingsCheck, { label: 'Auto-update', visible: false }))),
          h('section', null,
            h('h2', { className: 'text-section' }, 'Appearance'),
            h(SettingsRow, { label: 'Theme', labelId: 'm8-theme-label' }, h(ThemeGrid, { theme })),
            h(SettingsRow, { label: 'Accent color', labelId: 'm8-accent-label' }, h(AccentSwatches)),
            h('div', { className: 'm8-toggles' },
              h(SettingsRow, { label: 'Sidebar' }, h(SettingsCheck, { label: 'Colored type icons' })),
              h(SettingsRow, { label: 'Lists' }, h(SettingsCheck, { label: 'Underline entry names' })),
              h(SettingsRow, { label: 'Dashboard' }, h(SettingsCheck, { label: 'Frames around sections' }))))))));
}

const draftYears = { start: 50140, end: 50280, present: 50260 };
const axisYears = [50140, 50160, 50180, 50200, 50220, 50240];
const yearOffset = year => (year - draftYears.start) / (draftYears.end - draftYears.start) * 100;
const yearPosition = year => ({ left: yearOffset(year) + '%' });

const timelineGroups = [
  ['Events', [
    { type: 'event', name: 'Siege of Halcyon Gate', date: '50184 GZ', marks: [['tick', 50184]] },
    { type: 'event', name: 'The Lane Wars', date: 'c. 50173 – 50189 GZ', marks: [['fuzz is-fade-left', 50170, 50176], ['core', 50176, 50189]] }
  ]],
  ['Lifespans', [
    { type: 'character', name: 'Ilya Corrin', date: 'c. 50161 GZ – today', marks: [['fuzz is-fade-left', 50155, 50165], ['core', 50165, 50259], ['arrow', 50260]] },
    { type: 'character', name: 'Kael Corrin', date: '50164 GZ – unknown', marks: [['core', 50164, 50174], ['fuzz is-fade-right', 50174, 50183], ['edge', 50183]] }
  ]],
  ['Organizations & States', [
    { type: 'state', name: 'Kethran Republic', date: '50179 GZ – today', marks: [['core', 50179, 50259], ['arrow', 50260]] }
  ]],
  ['Relations', [
    { type: 'organization', name: 'Free Vale Front', target: 'Port Vale', date: '50252 GZ – today', marks: [['core', 50252, 50259], ['arrow', 50260]] }
  ]]
];

function TimelineRow({ item }) {
  const link = h(W.EntryLink, { type: item.type, name: item.name });
  return h('div', { className: 'timeline-lane timeline-row' + (item.target ? ' is-relation' : '') },
    h('div', { className: 'timeline-names timeline-row-names text-ui' },
      item.target ? h('div', { className: 'timeline-relation text-caption' },
        h(W.CertaintyMark, { certainty: 'rumor', label: 'rumor', showLabel: true }),
        h('span', { className: 'timeline-relation-text' }, link, ' controls ', h(W.EntryLink, { type: 'place', name: item.target }))) : link,
      h('span', { className: 'timeline-row-date text-caption' }, item.date)),
    h('div', { className: 'timeline-lane-track', 'aria-hidden': true },
      h('div', { className: 'tl-marks' }, item.marks.map(([mark, start, end]) =>
        h('span', { key: mark, className: 'tl-mark tl-' + mark,
          style: { ...yearPosition(start), width: end ? yearOffset(end) - yearOffset(start) + '%' : undefined } })))));
}

function TimelineGroup({ label, items }) {
  return h('section', null,
    h('div', { className: 'timeline-lane timeline-group-lane' },
      h('div', { className: 'timeline-names' },
        h('button', { className: 'timeline-group-toggle text-ui-strong', type: 'button', 'aria-expanded': true },
          h(W.Icon, { name: 'chevron-down' }), label, h('span', { className: 'timeline-count text-caption' }, items.length)))),
    items.map(item => h(TimelineRow, { key: item.name, item })));
}

function TimelineLegend() {
  const items = [
    ['Known', 'known'],
    ['Uncertain (circa, between, before, after)', 'fuzz'],
    ['Until the present', 'bar', 'arrow', 'present'],
    ['Unknown end', 'fuzz', 'edge'],
    ['Single date', 'single']
  ];
  return h('div', { className: 'timeline-legend text-caption' },
    items.map(([label, ...marks]) => h('span', { key: label, className: 'timeline-legend-item' },
      h('span', { className: 'tl-legend-open', 'aria-hidden': true },
        marks.map(mark => h('span', { key: mark, className: 'tl-legend-' + mark }))), label)));
}

function ThemeTimeline() {
  const present = yearPosition(draftYears.present);
  const backdrop = h('div', { className: 'timeline-backdrop', 'aria-hidden': true },
    h('div', { className: 'timeline-after-present', style: present }),
    axisYears.map(year => h('span', { key: year, className: 'timeline-gridline', style: yearPosition(year) })),
    h('span', { className: 'timeline-present-line', style: present }));

  return h(ThemeWindow, { view: 'timeline' },
    h('div', { className: 'timeline-page m8-timeline-entry' },
      h('header', { className: 'timeline-head' },
        h('div', { className: 'timeline-title-row' },
          h('div', { className: 'timeline-title' }, h('h1', { className: 'text-title' }, 'Timeline'),
            h('span', { className: 'timeline-present text-label' }, 'Present 50260 GZ')),
          h('div', { className: 'timeline-tools' },
            h('label', { className: 'check text-ui' }, h('input', { type: 'checkbox' }), 'Hide uncertain'),
            h('div', { className: 'timeline-zoom' },
              ['Fit all', 'Millennia', 'Centuries', 'Decades', 'Years'].map(label =>
                h(W.Button, { key: label, variant: label === 'Decades' ? 'secondary' : 'ghost', size: 'sm' }, label))))),
        h(TimelineLegend),
        h('p', { className: 'm8-timeline-note text-caption' }, 'Drag to move. Ctrl + wheel to zoom, Shift + wheel to scroll sideways.')),
      h('div', { className: 'timeline-scroll wb-scroll' },
        h('div', { className: 'timeline-axis-row' },
          h('div', { className: 'timeline-names' }, h(W.Button, { icon: 'chevrons-down-up', variant: 'ghost', size: 'sm' }, 'Collapse all')),
          h('div', { className: 'timeline-track text-caption' },
            h('div', { className: 'timeline-after-present', style: present }),
            axisYears.slice(1).map(year => h('span', { key: year, className: 'timeline-tick-label', style: yearPosition(year) }, year)),
            h('span', { className: 'timeline-present-line', style: present }),
            h('span', { className: 'timeline-present-label', style: present }, 'Present'))),
        h('div', { className: 'timeline-body' }, backdrop,
          timelineGroups.map(([label, items]) => h(TimelineGroup, { key: label, label, items })),
          h('div', { className: 'timeline-end' }))),
      h('section', { className: 'timeline-undated' },
        h('div', { className: 'timeline-undated-head' },
          h('h2', { className: 'text-section' }, 'Undated'), h('span', { className: 'timeline-count text-caption' }, '2')),
        h('p', { className: 'timeline-undated-hint text-label' }, 'Characters, events, organizations and states without a date. Give them one on their page.'),
        h('div', { className: 'timeline-undated-list' }, ['Orla Ombra', 'Alys Venn'].map(name =>
          h('div', { key: name, className: 'timeline-undated-card text-ui' }, h(W.EntryLink, { type: 'character', name }),
            h('span', { className: 'timeline-undated-type text-caption' }, 'Character')))))));
}
