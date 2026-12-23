// Static review sheets for #243. Shared draft helpers and icons from M5, M7 and M12.
const el = (tag, className, ...children) => h(tag, { className }, ...children);
const row = (...children) => el('div', 'row', ...children);
const note = text => el('span', 'text-label subdued', text);
const prose = (...children) => el('div', 'wb-prose text-prose', ...children);
const suggestion = word => el('span', 'link-suggestion', word);
const statusBadge = status => h('span', {
  className: 'canon-badge text-caption', 'data-canon-status': status.toLowerCase()
}, status);

function courier() {
  return h('span', { className: 'custom', title: 'Ilya Corrin' }, link('The Courier'));
}

function Marks() {
  function sample(label, variant) {
    return el('section', variant,
      el('h2', 'text-section', label),
      prose(suggestion('Kael'), ' watched ', link('Port Vale', 'place'),
        ' disappear into the ', el('span', 'spelling', 'mistt'), '. ', courier(),
        ' had promised to wait at ', suggestion('Halcyon Gate'), ', but ',
        suggestion('Kael'), ' knew the ', suggestion('Kethran Navy'),
        ' had closed the route to ', suggestion('Kethra IV'), '.'));
  }
  return el('main', 'marks',
    sample('A · Muted dots', 'neutral'),
    sample('B · Accent dots', 'accent'),
    sample('C · Shaded dots', 'shaded'));
}

function menuItem(text, active = false) {
  return el('button', 'menu-item text-ui' + (active ? ' is-active' : ''), text);
}

function Popup() {
  const target = (name, status) => menuItem(h(Fragment, null,
    h(W.TypeTag, { type: 'character', label: 'Character', variant: 'icon' }),
    'Link to ' + name, status && statusBadge(status)), name === 'Kael Corrin');
  return el('main', 'popup',
    el('h2', 'text-prose-h2', 'The night crossing'),
    prose(courier(), ' had the passenger list.', h('br'), 'At dusk, ', el('span', 'anchor',
      el('span', 'link-suggestion active', 'Ka', el('span', 'caret'), 'el'),
      el('span', 'menu context-menu',
        target('Kael Corrin'), target('Kael Varos', 'Draft'),
        el('span', 'menu-sep'), menuItem("Don't suggest in this entry"))),
      ' waited for the last shuttle.'));
}

function MentionText() {
  const sample = menu => prose(el('span', 'anchor', courier(), menu), ' left at dawn.');
  return el('main', 'mention-text',
    sample(el('span', 'menu context-menu',
      menuItem('Open'), el('span', 'menu-sep'),
      menuItem('Change text…', true), menuItem('Use entry name'))),
    sample(el('span', 'menu change-input text-ui',
      h(W.Input, { label: 'Ilya Corrin', defaultValue: 'The Courier', maxLength: 200 }),
      row(h(W.Button, { variant: 'ghost', size: 'sm' }, 'Cancel'),
        h(W.Button, { variant: 'primary', size: 'sm' }, 'Save')))));
}

function NotLinked() {
  function source(name, type, before, match, after, locked = false) {
    return el('li', 'source',
      link(name, type),
      el('div', 'excerpt', before, el('mark', '', match), after),
      row(h(W.Button, { size: 'sm', icon: 'link', disabled: locked }, 'Link'),
        h(W.Button, { size: 'sm', variant: 'ghost' }, "Don't suggest"),
        locked && el('span', 'lock text-label', h(DraftIcon, { name: 'lock' }), 'Mara is editing')));
  }
  function group(label, open, ...items) {
    return h('details', { className: 'mention-group wb-rel-group', open },
      el('summary', 'wb-rel-label', h(W.Icon, { name: 'chevron-right' }), label),
      open && el('ul', 'wb-rel-items', ...items));
  }
  function panel(expanded) {
    return el('section', 'text-ui',
      group('Mentioned in (2)', false),
      group('Not linked (3)', expanded,
        source('Port Vale', 'place', '…the watch let ', 'Kael Varos', ' through before the gates closed.'),
        source('Ilya Corrin', 'character', 'She found ', 'Kael’s', ' name on the passenger list twice.', true),
        source('Act II: the betrayal', 'note', 'Who told ', 'Kael', ' about the second shuttle?')));
  }
  return el('main', 'not-linked',
    row(h(W.TypeTag, { type: 'character', label: 'Character' }), el('h1', 'text-title', 'Kael Varos')),
    panel(false), panel(true));
}

function checkbox(label, checked = true) {
  return el('div', 'check-field', el('label', 'check text-ui',
    h('input', { type: 'checkbox', defaultChecked: checked }), label));
}

function session(author, date, ...events) {
  return el('section', 'session',
    row(el('span', 'text-ui-strong', author), note(date)), ...events);
}

function change(label, before, after) {
  return el('div', 'change',
    note(label),
    row(el('span', 'before', before), note('→'), after));
}

function revision(label, selected = false) {
  return el('button', 'revision text-ui' + (selected ? ' selected' : ''),
    'Text', label, h(W.Icon, { name: 'chevron-right' }));
}

function comparison(author, date, baseline, current, ...paragraphs) {
  return el('article', 'comparison',
    row(el('h2', 'text-section', author + ' · ' + date), h(W.Button, null, 'Restore')),
    checkbox('Compare with current', current),
    note('Compared with ' + baseline),
    prose(...paragraphs));
}

function changePage(history, preview) {
  return el('main', 'changes text-ui wb-number',
    el('header', 'row', el('h1', 'text-title', 'Changes'), link('Ilya Corrin')),
    el('div', 'columns',
      el('div', 'history', ...history, h(W.Button, { size: 'sm' }, 'Load older changes')),
      preview));
}

const added = text => el('ins', '', text);
const removed = text => el('del', '', text);

function Changes() {
  const history = [
    session('Mara', '15 Dec, 09:12',
      revision(note('Current')),
      change('Canon Status', statusBadge('Idea'), statusBadge('Draft')),
      change('Occupation', 'Navigator', 'Pilot')),
    session('Tarin', '14 Dec, 21:05',
      revision(null, true),
      change('Alias', 'Courier', 'The Courier'),
      change('Member of Kethran Navy · Role', 'Cadet', 'Pilot')),
    session('Mara', '12 Dec, 18:40', revision()),
    session('Tarin', '8 Dec, 10:25', el('div', 'change', 'Field changed'))
  ];
  return changePage(history,
    comparison('Tarin', '14 Dec, 21:05', 'Mara · 12 Dec, 18:40', false,
      el('p', '', 'Ilya Corrin flew the ', removed('first'), ' ', added('last civilian'),
        ' shuttle out of ', link('Port Vale', 'place'), ' before the blockade.'),
      el('p', '', 'The passenger list gave her a crew of ', removed('six.'), ' ', added('two.'),
        ' ', added('Everyone on the docks remembers six.')),
      el('p', '', 'At dawn ', link('Kael Corrin'), ' found the list under the pilot’s seat. ',
        added('His name was on it twice.'))));
}

function Revisions() {
  const history = [
    session('Mara', '16 Dec, 08:15', revision(note('Current')),
      el('div', 'origin text-label', 'Restored from 12 Dec, 18:40')),
    session('Tarin', '15 Dec, 09:14',
      revision(el('span', 'unapplied text-caption', 'Not applied'), true)),
    session('Mara', '15 Dec, 09:12', revision()),
    session('Tarin', '14 Dec, 21:05', revision()),
    session('Mara', '12 Dec, 18:40', revision())
  ];
  return changePage(history,
    comparison('Tarin', '15 Dec, 09:14', 'Mara · 16 Dec, 08:15', true,
      el('p', '', 'Ilya Corrin flew the ', removed('first'), ' ', added('last'),
        ' shuttle out of ', link('Port Vale', 'place'), ' before the blockade.'),
      el('p', '', 'The passenger list gave her a crew of six. ',
        added('Only two names were legible.')),
      el('p', '', 'At dawn ', link('Kael Corrin'), ' found the list under the pilot’s seat. ',
        added('Someone had drawn a line through the other four names.'))));
}

function Sidebars() {
  const pages = [['dashboard', 'Dashboard'], ['timeline', 'Timeline'], ['map', 'Atlas']];
  const favorites = canon => ({ label: 'Favorites', items: [
    { type: 'character', name: h(Fragment, null, 'Ilya Corrin', canon && statusBadge('Draft')), selected: true },
    { type: 'place', name: 'Kethra IV' }
  ] });
  function panel(label, showFavorites, canon) {
    return el('section', 'sidebar-sample',
      el('h2', 'text-section', label),
      el('div', 'm5-sidebar text-ui',
        el('div', 'world-pages',
          el('nav', 'wb-side-favorites', ...pages.map(([name, text]) =>
            el('div', 'wb-side-row', el('span', 'wb-side-icon', h(DraftIcon, { name })), text))),
          canon && el('div', 'canon-filter',
            el('div', 'wb-side-row',
              el('span', 'wb-side-icon', h(DraftIcon, { name: 'filter' })), 'Canon Status',
              el('span', 'canon-filter-summary text-label', 'All'), h(W.Icon, { name: 'chevron-down' })))),
        h(W.Sidebar, { favorites: showFavorites && favorites(canon), sections: sections.slice(0, 5) })));
  }
  return el('div', 'sidebars',
    panel('With favorites', true, true),
    panel('Without favorites', false, true),
    panel('Canon Status off', true, false));
}

function AppearanceToggles() {
  function setting(label, ...controls) {
    return el('div', 'settings-row',
      el('span', 'settings-row-label text-label', label),
      el('div', 'settings-row-value', el('div', 'appearance-toggle-stack', ...controls)));
  }
  return el('main', 'settings-general preferences',
    el('section', 'settings-section',
      el('h2', 'text-section', 'Appearance'),
      el('div', 'appearance-toggles',
        setting('Sidebar', checkbox('Colored type icons')),
        setting('Lists', checkbox('Underline entry names'), checkbox('Show Canon Status in lists'),
          el('div', 'canon-list-mode text-ui', 'Discarded entries in lists',
            h(W.Button, { size: 'sm', 'aria-pressed': true }, 'Dimmed'),
            h(W.Button, { size: 'sm', 'aria-pressed': false }, 'Hidden'))),
        setting('Dashboard', checkbox('Frames around sections')),
        setting('Editor', checkbox('Link suggestions')))));
}
