/* Static M7 review states. All names, edits and counts are sample data. */
const mara = 'Mara Vale';
const tarin = 'Tarin Sol';
const draftAuthor = [mara, tarin];

// Sidebar icon in the same Lucide style as the existing draft navigation.
glyphs.lock = '<rect width="18" height="11" x="3" y="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />';
glyphs.dashboard = '<rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" />';

function M7Sidebar({ dashboard, empty, local }) {
  const favorites = [
    { type: 'note', name: 'Act II: the betrayal' },
    { type: 'character', name: 'Ilya Corrin' },
    { type: 'place', name: 'Kethra IV' }
  ];
  return h('aside', { className: 'm5-sidebar m7-sidebar' },
    h('nav', { className: 'm5-sidebar-timeline m7-sidebar-nav text-ui', 'aria-label': 'World views' },
      [['dashboard', 'Dashboard'], ['timeline', 'Timeline']].map(([icon, label]) =>
        h('button', { key: icon, type: 'button', className: 'wb-side-row', 'aria-current': dashboard && icon === 'dashboard' ? 'page' : undefined },
          h('span', { className: 'wb-side-icon' }, h(DraftIcon, { name: icon })), label))),
    h(W.Sidebar, {
      world: { label: 'Entries' },
      favorites: empty ? undefined : { label: 'Favorites', items: favorites },
      sections: empty ? sections.map(section => ({ ...section, count: 0 })) : sections
    }),
    h('footer', { className: 'm6-sidebar-foot' },
      h('span', { className: 'text-caption m5-muted' }, 'Writing as ' + mara),
      !local && h('div', { className: 'm6-sync-line text-caption is-saved', role: 'status' },
        h('span', { className: 'm6-sync-dot', 'aria-hidden': true }), 'Saved')));
}

function M7Window({ children, dashboard = false, empty = false, local = false }) {
  return h('div', { className: 'm5-window m6-window m7-window' },
    h(TitleBar, { back: !dashboard }),
    h('div', { className: 'shell' },
      h(M7Sidebar, { dashboard, empty, local }),
      h('main', { className: 'shell-main wb-scroll' }, children)));
}

const edits = [
  ['place', 'Kethra IV', 0, 'text, relations', '2 h ago'],
  ['character', 'Ilya Corrin', 1, 'text', '3 h ago'],
  ['state', 'Kethran Republic', 1, 'fields, relations', '5 h ago'],
  ['place', 'Halcyon Gate', 0, 'images, text', 'Yesterday'],
  ['organization', 'Kethran Navy', 1, 'relations', 'Yesterday'],
  ['place', 'Port Vale', 0, 'fields', 'Yesterday'],
  ['note', 'Act II: the betrayal', 0, 'text', '2 d ago'],
  ['character', 'Alys Venn', 1, 'text, aliases', '2 d ago'],
  ['state', 'Varn Protectorate', 0, 'text', '2 d ago'],
  ['place', 'Ashfall Region', 1, 'relations', '2 d ago'],
  ['place', 'Kethra IV', 1, 'fields', '2 d ago'],
  ['organization', 'Joint Border Authority', 0, 'renamed', '3 d ago'],
  ['character', 'Neri Asko', 0, 'text', '3 d ago'],
  ['place', 'Varn Station', 1, 'relations', '4 d ago'],
  ['life-form', 'Ash glasswing', 0, 'text', '4 d ago'],
  ['place', 'Ember Quay', 1, 'created, fields', '5 d ago'],
  ['character', 'Tesh Varo', 1, 'restored', '5 d ago'],
  ['technology', 'Border transponder', 0, 'relations', '6 d ago'],
  ['organization', 'Free Vale Front', 1, 'text', '6 d ago'],
  ['place', 'Blackglass Reach', 0, 'text, fields', '1 wk ago']
];

function Panel({ title, action, children }) {
  return h('section', { className: 'm7-panel' },
    h('header', { className: 'm7-panel-head' }, h('h2', { className: 'text-section' }, title), action), children);
}

function RecentlyEdited({ empty }) {
  return h(Panel, { title: 'Recently edited' }, empty
    ? h('p', { className: 'm7-muted m7-empty text-ui' }, 'This world has no entries yet')
    : h(Fragment, null,
      h('ul', { className: 'm7-list' }, edits.map(([type, name, author, kinds, time]) =>
        h('li', { key: name + author, className: 'm7-edit text-ui' },
          h(W.EntryLink, { type, name, href: '#' }),
          h('span', { className: 'm7-edit-meta m7-muted text-label wb-number' },
            draftAuthor[author] + ' · ' + kinds + ' · ' + time)))),
      h(W.Button, { className: 'm7-next', size: 'sm', variant: 'ghost', icon: 'chevron-down' }, 'Show more')));
}

function Statistics({ empty }) {
  const metrics = [['Entries', sections.reduce((total, section) => total + section.count, 0)], ['Relations', 83], ['Events', 2]];
  return h('dl', { className: 'm7-panel m7-stats', 'aria-label': 'World statistics' }, metrics.map(([label, count]) =>
    h('div', { key: label },
      h('dt', { className: 'm7-muted text-label' }, label),
      h('dd', { className: 'text-ui-strong wb-number' }, empty ? 0 : count))));
}

// Monday-first weeks from 15 Jun to 14 Dec 2026. A deterministic pattern keeps the two layouts comparable.
const dayCount = 183;
const weekCount = Math.ceil(dayCount / 7);
const inspectedDay = dayCount - 3;
const civilDate = day => new Date(Date.UTC(2026, 5, 15 + day));
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

function dayLevel(day, empty) {
  if (empty) return 0;
  if (day === inspectedDay) return 3;
  const score = (day * 17 + Math.floor(day / 7) * 11 + day % 5 * 3) % 31;
  return score < 15 ? 0 : score < 22 ? 1 : score < 27 ? 2 : score < 30 ? 3 : 4;
}

function Calendar({ empty, inspect }) {
  const months = [];
  const squares = Array.from({ length: dayCount }, (_, day) => {
    const date = civilDate(day);
    const gridColumn = Math.floor(day / 7) + 2;
    if (day === 0 || date.getUTCDate() === 1) {
      months.push(h('span', { key: day, className: 'm7-month m7-muted text-caption', style: { gridColumn, gridRow: 1 } }, monthFormat.format(date)));
    }
    const level = dayLevel(day, empty);
    const highlighted = inspect && day === inspectedDay;
    return h('span', {
      key: day, className: 'm7-day' + (highlighted ? ' is-inspected' : ''), 'data-level': level,
      style: { gridColumn, gridRow: day % 7 + 2 },
      ...(highlighted ? { 'aria-describedby': 'm7-day-tooltip' } : {}),
      title: dayFormat.format(date) + (level === 0 ? ' · No activity' : '')
    });
  });
  const period = h('div', { className: 'm7-period', role: 'group', 'aria-label': 'Calendar period' }, [3, 6, 12].map(months =>
    h(W.Button, { key: months, variant: 'ghost', size: 'sm', 'aria-pressed': months === 6 }, `${months} months`)));
  return h(Panel, { title: 'Activity calendar', action: period },
    h('div', { className: 'm7-calendar wb-scroll', style: { '--weeks': weekCount } },
      h('div', { className: 'm7-calendar-grid', role: 'group', 'aria-label': 'Daily activity, June to December 2026' },
        months, [[2, 'Mon'], [4, 'Wed'], [6, 'Fri']].map(([gridRow, label]) =>
          h('span', { key: label, className: 'm7-weekday m7-muted text-caption', style: { gridColumn: 1, gridRow } }, label)), squares),
      h('div', { className: 'm7-calendar-foot' },
        h('div', { className: 'm7-legend m7-muted text-caption' }, 'Less',
          [0, 1, 2, 3, 4].map(level => h('span', { key: level, className: 'm7-day', 'data-level': level, 'aria-hidden': true })), 'More'),
        inspect && h('div', { className: 'm7-tooltip text-caption wb-number', id: 'm7-day-tooltip', role: 'tooltip' },
          dayFormat.format(civilDate(inspectedDay)) + ` · ${mara} 4 entries · ${tarin} 2 entries`))));
}

function WhoIsHere({ alone }) {
  return h(Panel, { title: 'Who’s here' }, alone
    ? h('p', { className: 'm7-muted m7-empty text-ui' }, 'Only you right now')
    : h('div', { className: 'm7-presence text-ui' },
      h('span', { className: 'text-ui-strong' }, tarin),
      h('span', { className: 'm7-muted text-label' }, 'is editing'),
      h('span', { className: 'm7-lock', title: 'Edit lock' },
        h(DraftIcon, { name: 'lock' }), h(W.EntryLink, { type: 'character', name: 'Ilya Corrin', href: '#' }))));
}

const gaps = [
  ['place', 'Ember Quay', 'no text'],
  ['character', 'Tesh Varo', 'no text'],
  ['technology', 'Border transponder', 'not connected'],
  ['vehicle', 'Picket cutter', 'no text, not connected']
];

function NeedsWork() {
  return h(Panel, { title: 'Needs work' },
    h('ul', { className: 'm7-list' }, gaps.map(([type, name, reason]) =>
      h('li', { key: name, className: 'm7-work text-ui' },
        h(W.EntryLink, { type, name, href: '#' }), h('span', { className: 'm7-muted text-label' }, reason)))));
}

function Customize({ open }) {
  const labels = ['Recently edited', 'Activity calendar', 'World statistics', 'Who’s here', 'Needs work'];
  return h('div', { className: 'm7-customize' },
    h(W.Button, { size: 'sm', icon: 'settings', 'aria-expanded': open, 'aria-controls': open ? 'm7-customize-options' : undefined }, 'Customize'),
    open && h('div', { className: 'menu m7-customize-options', role: 'group', id: 'm7-customize-options', 'aria-label': 'Dashboard sections' },
      labels.map(label => h('label', { key: label, className: 'check text-ui' },
        h('input', { type: 'checkbox', defaultChecked: label !== 'Needs work' }), label))));
}

function Dashboard({ variant, state = 'server' }) {
  const local = state === 'local' || state === 'empty';
  const empty = state === 'empty';
  const customize = state === 'customize';
  const stats = h(Statistics, { empty });
  const calendar = h(Calendar, { empty, inspect: state === 'server' });
  const recent = h(RecentlyEdited, { empty });
  const presence = !local && h(WhoIsHere, { alone: state === 'alone' });
  const work = !empty && !customize && h(NeedsWork);

  return h(M7Window, { dashboard: true, empty, local },
    h('div', { className: 'm7-dashboard' },
      h('header', { className: 'm7-dashboard-head' },
        h('h1', { className: 'text-title' }, 'Dashboard'), h(Customize, { open: customize })),
      variant === 'a'
        ? h('div', { className: 'm7-board m7-board-a' },
          h('div', { className: 'm7-summary' }, stats, calendar), recent, h('div', { className: 'm7-rail' }, presence, work))
        : h('div', { className: 'm7-board m7-board-b' },
          recent, h('div', { className: 'm7-rail' }, stats, calendar, presence, work))));
}

const accents = ['Lapis', 'Violet', 'Heather', 'Verdigris', 'Brass', 'Moss', 'Custom'];

function Appearance({ ink }) {
  return h('section', { className: 'm7-appearance' },
    h('h2', { className: 'text-section' }, 'Appearance'),
    h('fieldset', null, h('legend', { className: 'text-label m7-muted' }, 'Theme'),
      h('div', { className: 'm7-themes' }, ['Graphite', 'Ink'].map(theme =>
        h(W.Button, { key: theme, 'aria-pressed': theme === (ink ? 'Ink' : 'Graphite') }, theme)))),
    h('fieldset', null, h('legend', { className: 'text-label m7-muted' }, 'Accent color'),
      h('div', { className: 'm7-swatches' }, accents.map(accent => {
        const custom = accent === 'Custom';
        const selected = accent === (ink ? 'Brass' : 'Custom');
        const swatch = custom ? 'var(--line-strong)' : `var(--accent-choice-${accent.toLowerCase()})`;
        return h('div', { key: accent, className: 'm7-swatch text-caption', style: { '--swatch': swatch } },
          h(W.Button, {
            icon: custom ? 'plus' : undefined, iconOnly: true, size: 'sm',
            'aria-label': custom ? 'Choose custom color' : accent, 'aria-pressed': selected,
            style: custom ? { '--swatch-ink': 'var(--ink)' } : undefined
          }), h('span', { 'aria-hidden': true }, accent));
      })),
      !ink && h(Fragment, null,
        h('div', { className: 'm7-hex' }, h(W.Input, { label: 'Hex', defaultValue: '#3d3d3d', 'aria-describedby': 'm7-color-hint' })),
        h('p', { id: 'm7-color-hint', className: 'm7-hint text-label m7-empty' }, 'The accent color is lightened where it is used for text to keep it readable'))));
}

function AppearanceSettings({ ink }) {
  const tabs = [['App', ['General']], ['World', ['World', 'Types and templates', 'Relations', 'Place kinds', 'Organization categories']]];
  return h(M7Window, null,
    h('div', { className: 'settings' },
      h('header', { className: 'settings-head' }, h('h1', { className: 'settings-title text-title' }, 'Settings'),
        h(IconButton, { icon: 'x', label: 'Close settings' })),
      h('div', { className: 'settings-layout' },
        h('div', { className: 'settings-tabs', role: 'tablist', 'aria-label': 'Settings', 'aria-orientation': 'vertical' },
          tabs.map(([group, labels]) => h('div', { key: group, className: 'settings-tab-group', role: 'group', 'aria-label': group },
            h('span', { className: 'wb-section-title text-section' }, group),
            labels.map(label => h('button', {
              key: label, type: 'button', role: 'tab', className: 'wb-side-row settings-tab text-ui',
              'aria-selected': label === 'General'
            }, label))))),
        h('div', { className: 'settings-body', role: 'tabpanel', 'aria-label': 'General' },
          // Version and Auto-update stay on top (user decision on PR #76), Appearance follows below.
          h('div', { className: 'form-stack m7-updates' },
            h('span', { className: 'text-ui' }, 'Installed version 0.5.0'),
            h('label', { className: 'check text-ui' }, h('input', { type: 'checkbox', defaultChecked: true }), 'Auto-update'),
            h('div', null, h(W.Button, { size: 'sm' }, 'Check for updates'))),
          h(Appearance, { ink })))));
}
