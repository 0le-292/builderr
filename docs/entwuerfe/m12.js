// Static states for #228. Reuse the window, settings and calendar from M5–M8.
glyphs.map = '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15"/>';
glyphs.check = '<path d="m5 12 4 4L19 6"/>';
glyphs.filter = '<path d="M3 6h18 M6 12h12 M10 18h4"/>';
const statuses = ['Idea', 'Draft', 'Canon', 'Discarded'];
const pendingStatuses = ['Idea', 'Draft'];
const currentName = 'Ilya Corrin';
const characters = [
  ['Aren Corrin', 'Canon'], ['Harlan Corrin', 'Idea'], [currentName, 'Draft'],
  ['Kael Corrin', 'Canon'], ['Mira Corrin', 'Discarded'], ['Vesna Corrin', 'Canon']
];
const statusOf = Object.fromEntries(characters);
const inline = (...children) => h('span', { className: 'inline' }, ...children);
const muted = text => h('span', { className: 'text-label m7-muted' }, text);
const link = (name, type = 'character') => h(W.EntryLink, { name, type });
const dim = name => statusOf[name] === 'Discarded' ? ' dim' : '';

function badge(status) {
  return h('span', { className: 'badge text-caption', 'data-status': status }, status);
}

function listBadge(name) {
  const status = statusOf[name];
  return status && status !== 'Canon' && badge(status);
}

function listed(name, show = true) {
  return h('span', { className: 'inline' + dim(name) }, name, show && listBadge(name));
}

function StatusMenu({ filter = false }) {
  return h('div', { className: 'menu choices text-ui', id: 'status-menu' },
    muted('Canon Status'),
    statuses.map(status => filter
      ? h('label', { key: status, className: 'menu-item' },
          h('input', { type: 'checkbox', defaultChecked: pendingStatuses.includes(status) }), badge(status))
      : h('button', { key: status, className: 'menu-item', type: 'button' },
          badge(status), status === statusOf[currentName] && h(DraftIcon, { name: 'check' }))));
}

function SidebarDraft({ view, entry }) {
  const filter = view === 'filter';
  const visible = filter ? characters.filter(([, s]) => pendingStatuses.includes(s)) : characters;
  const item = name => ({ type: 'character', name: listed(name, view !== 'plain'), selected: entry && name === currentName });
  return h('aside', { className: 'm5-sidebar m7-sidebar' },
    h('nav', { className: 'm5-sidebar-timeline m7-sidebar-nav text-ui' },
      [['dashboard', 'Dashboard'], ['timeline', 'Timeline'], ['map', 'Atlas']].map(([icon, text]) =>
        h('div', { key: icon, className: 'wb-side-row', 'aria-current': view.startsWith(icon) ? 'page' : undefined },
          h('span', { className: 'wb-side-icon' }, h(DraftIcon, { name: icon })), text)),
      h('div', { className: 'wb-side-row filter' },
        h(DraftIcon, { name: 'filter' }), 'Canon Status', muted(filter ? pendingStatuses.join(', ') : 'All'),
        h(W.Icon, { name: 'chevron-down' }), filter && h(StatusMenu, { filter }))),
    h(W.Sidebar, {
      favorites: { label: 'Favorites', items: filter ? [item(currentName)] :
        [item(currentName), { type: 'place', name: 'Kethra IV' }] },
      sections: sections.map(s => s.type === 'character'
        ? { ...s, expanded: true, entries: visible.map(([name]) => item(name)), count: visible.length }
        : { ...s, count: filter ? 0 : s.count })
    }),
    h('span', { className: 'm5-sidebar-author text-caption m5-muted' }, 'Writing as Mara'));
}

function Character({ open }) {
  const status = statusOf[currentName];
  const name = h(Fragment, null, currentName,
    h(W.Button, {
      size: 'sm', icon: 'chevron-down', className: 'picker', 'data-status': status,
      'aria-expanded': open, 'aria-controls': open ? 'status-menu' : undefined
    }, status));
  const header = { name, type: 'character', typeLabel: 'Character', aliases: ['The Courier'], meta: 'Last edited by Mara, 12 min ago' };
  const fields = [
    { label: 'Occupation', value: 'Pilot' },
    { label: 'Homeworld', kind: 'reference', refs: [{ type: 'place', name: 'Kethra IV' }] }
  ];
  const relation = (name, type = 'character', certainty = 'confirmed') => ({
    entry: { name: listed(name), type }, certainty, certaintyLabel: certainty
  });
  const groups = [
    { label: 'Sibling of', items: [relation('Kael Corrin'), relation('Mira Corrin')] },
    { label: 'Member of', items: [relation('Kethran Navy', 'organization'), relation('Free Vale Front', 'organization', 'rumor')] }
  ];
  const panel = h(Fragment, null,
    h(Picture, { asset: assets.ilya }),
    h(W.FieldList, { title: 'Fields', fields, addLabel: 'Add field' }),
    h(W.RelationList, { title: 'Relations', groups, addLabel: 'Add relation' }));
  return h(DraftEntry, { header, panel, notice: open && h(StatusMenu) },
    h('p', null, 'Ilya Corrin flew the last civilian shuttle out of ', link('Port Vale', 'place'),
      ' before the blockade. The passenger list gave her a crew of two. Everyone on the docks remembers six.'),
    h('h2', { className: 'text-prose-h2' }, 'The night crossing'),
    h('p', null, 'By the time the harbor lights went out, ', link('Kael Corrin'),
      ' had already cleared the lower quay. Ilya waited for the tide to turn, then took the shuttle under the western cranes.'),
    h('figure', { className: 'm5-inline-figure is-medium' }, h(Picture, { asset: assets.port }),
      h('figcaption', { className: 'text-caption' }, 'The lower quay at Port Vale')),
    h('p', null, 'At dawn the watch at ', link('Halcyon Gate', 'place'),
      ' logged a single arrival from Kethra IV. No one signed for the cargo.'));
}

function SearchDraft({ quick }) {
  const input = h(W.Input, { icon: 'search', defaultValue: 'Corrin', 'aria-label': 'Search' });
  const results = characters.map(([name], i) =>
    h('li', { key: name, className: (quick ? 'wb-suggest-item' + (name === currentName ? ' is-active' : '') : 'search-hit') + dim(name) },
      inline(quick && h(W.TypeTag, { type: 'character', variant: 'icon' }),
        h('span', null, name.split(' ')[0], ' ', h('mark', null, 'Corrin')), listBadge(name)),
      quick ? muted('Character') : muted(['Port Vale harbor master', 'Signal officer at Halcyon Gate', 'Pilot · The Courier',
        'Dockworker at Port Vale', 'Navigator aboard the last shuttle', 'Flight instructor on Kethra IV'][i])));
  if (quick) return h('div', { className: 'wb-scrim switcher-scrim' },
    h('div', { className: 'wb-suggest switcher text-ui' }, input,
      h('ul', { className: 'wb-suggest-items' }, results),
      h('div', { className: 'wb-suggest-create' }, h(W.Icon, { name: 'search' }), 'Search all texts for “Corrin”'),
      h('div', { className: 'wb-suggest-hints text-caption' },
        inline(h(W.Keycap, null, '↑'), h(W.Keycap, null, '↓'), 'Select'),
        inline(h(W.Keycap, null, 'Enter'), 'Open'), inline(h(W.Keycap, null, 'Esc'), 'Close'))));
  return h('div', { className: 'search-page text-ui' },
    h('h1', { className: 'search-title text-title' }, 'Search'), input,
    h('div', { className: 'search-group' },
      h('div', { className: 'search-group-head' }, h(W.TypeTag, { type: 'character', variant: 'icon' }), 'Characters', muted(h('span', { className: 'wb-number' }, results.length))),
      h('ul', { className: 'search-hits' }, results)));
}

function SettingsDraft({ world }) {
  const row = (label, value) => h(SettingsRow, { label }, value);
  const check = label => h(SettingsCheck, { label });
  const options = (...labels) => inline(...labels.map((label, index) =>
    h(W.Button, { key: label, size: 'sm', 'aria-pressed': index === 0 }, label)));
  const tabs = (group, selected, labels) => h('div', { className: 'settings-tab-group' },
    h('div', { className: 'wb-section-title text-label' }, group),
    labels.map(label => h('button', { key: label, className: 'wb-side-row settings-tab text-ui',
      'aria-selected': selected && label === 'General' }, label)));
  const content = world ? h('div', { className: 'world-form text-ui' },
    h(W.Input, { label: 'Name', defaultValue: 'Kethra Reach' }),
    inline(h(W.Input, { label: 'Present', defaultValue: '50260' }), h(W.Input, { label: 'Era suffix', defaultValue: 'GZ' })),
    h('div', null, muted('Folder'), h('div', { className: 'spread' }, 'Builderr / Kethra Reach', h(W.Button, { size: 'sm' }, 'Show folder'))),
    h('div', null, check('Allow AI Access'), muted('Anyone who can read this world can still copy its contents by hand.')),
    h('div', { className: 'world-status' }, check('Use Canon Status'),
      muted('When off, Canon Status is hidden for everyone. Existing values are kept and new entries start as Canon.'),
      h('div', { className: 'spread' }, 'New entries start as',
        h('select', { className: 'wb-input text-ui', defaultValue: 'Draft' },
          statuses.filter(s => s !== 'Discarded').map(s => h('option', { key: s }, s))))),
    h(W.Button, { variant: 'primary' }, 'Save changes'))
    : h(Fragment, null,
      h('section', null, h('h2', { className: 'text-section' }, 'Updates'),
        row('Version', inline('0.5.0', h(W.Button, { size: 'sm' }, 'Check for updates'), muted('You’re up to date'))),
        row('Auto-update', h(SettingsCheck, { label: 'Auto-update', visible: false }))),
      h('section', null, h('h2', { className: 'text-section' }, 'Appearance'),
        row('Theme', h(ThemeGrid, { theme: 'graphite' })), row('Accent color', h(AccentSwatches)),
        h('div', { className: 'm8-toggles' },
          row('Sidebar', check('Colored type icons')),
          row('Lists', check('Underline entry names')),
          row('', check('Show Canon Status in lists')),
          row('', inline('Discarded entries in lists', options('Dimmed', 'Hidden'))),
          row('Dashboard', check('Frames around sections')))));
  return h('div', { className: 'settings m8-settings' },
    h('header', { className: 'settings-head' }, h('h1', { className: 'settings-title text-title' }, 'Settings'),
      h(IconButton, { icon: 'x', label: 'Close settings' })),
    h('div', { className: 'settings-layout' },
      h('div', { className: 'settings-tabs' }, tabs('App', !world, ['General', 'AI Access']),
        tabs('World', world, ['General', 'Types and templates', 'Relations', 'Place kinds', 'Organization categories'])),
      h('div', { className: 'settings-body text-ui' }, content)));
}

function DashboardDraft({ customize }) {
  const controls = h('div', { className: 'm7-customize' },
    h(W.Button, { size: 'sm', icon: 'settings', 'aria-expanded': customize }, 'Customize'),
    customize && h('div', { className: 'menu m7-customize-options' },
      ['Recently edited', 'Activity calendar', 'World statistics', 'Needs work', 'Not canon yet'].map(label =>
        h('label', { key: label, className: 'check text-ui' },
          h('input', { type: 'checkbox', defaultChecked: label !== 'Needs work' }), label))));
  const edits = [
    [currentName, 'Mara · Canon Status', '12 min ago'],
    ['Kael Corrin', 'Tarin · relations', '1 h ago'],
    ['Harlan Corrin', 'Mara · text', '3 h ago']
  ];
  const list = pending => h(Panel, { title: pending ? 'Not canon yet' : 'Recently edited' },
    edits.filter(([name]) => !pending || pendingStatuses.includes(statusOf[name])).map(([name, edit, time]) =>
      h('div', { key: name, className: 'spread text-ui' },
        inline(link(name), listBadge(name)),
        muted(pending ? time : edit + ' · ' + time))));
  return h('div', { className: 'm7-dashboard' },
    h('header', { className: 'm7-dashboard-head' }, h('h1', { className: 'text-title' }, 'Dashboard'), controls),
    h('div', { className: 'm7-board' },
      h('div', { className: 'overview' }, h(Calendar, {}),
        h('div', { className: 'totals text-section wb-number' }, inline('41', muted('Entries')), inline('75', muted('Relations')), inline('2', muted('Events')))),
      list(false), list(true)));
}

function CanonDraft({ view }) {
  if (view === 'themes') return h('div', { className: 'themes' }, themeChoices.map(theme =>
    h('section', { key: theme, 'data-theme': theme.toLowerCase() },
      h('h2', { className: 'text-title' }, theme), inline(...statuses.map(s => badge(s))),
      h('div', { className: 'sample text-ui' }, characters.slice(1, 5).map(([name]) => listed(name))))));
  const entry = ['entry', 'menu', 'plain', 'filter', 'switcher'].includes(view);
  return h('div', { className: 'm5-window m8-window' }, h(TitleBar, { entry }),
    h('div', { className: 'shell' }, h(SidebarDraft, { view, entry }),
      h('main', { className: 'shell-main wb-scroll' },
        entry && h(Character, { open: view === 'menu' }),
        view === 'search' && h(SearchDraft, {}),
        view.startsWith('dashboard') && h(DashboardDraft, { customize: view === 'dashboard-customize' }),
        ['appearance', 'world'].includes(view) && h(SettingsDraft, { world: view === 'world' }))),
    view === 'switcher' && h(SearchDraft, { quick: true }));
}
