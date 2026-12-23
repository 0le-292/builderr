// Static review sheets for #243. Shared draft helpers and icons from M5, M7 and M12.
const el = (tag, className, ...children) => h(tag, { className }, ...children);
const row = (...children) => el('div', 'row', ...children);
const note = text => el('span', 'text-label subdued', text);
const prose = (...children) => el('div', 'wb-prose text-prose', ...children);
const linkSuggestion = word => el('span', 'link-suggestion', word);
const canonBadge = canonStatus => h('span', {
  className: 'canon-badge text-caption', 'data-canon-status': canonStatus.toLowerCase()
}, canonStatus);

function courier() {
  return h('span', { title: 'Ilya Corrin' }, link('The Courier'));
}

function Marks() {
  function sample(label, variant) {
    return el('section', variant,
      el('h2', 'text-section', label),
      prose(linkSuggestion('Kael'), ' watched ', link('Port Vale', 'place'),
        ' disappear into the ', el('span', 'spelling', 'mistt'), '. ', courier(),
        ' had promised to wait at ', linkSuggestion('Halcyon Gate'), ', but ',
        linkSuggestion('Kael'), ' knew the ', linkSuggestion('Kethran Navy'),
        ' had closed the route to ', linkSuggestion('Kethra IV'), '.'));
  }
  return el('main', 'marks',
    sample('A · Muted dots', 'neutral'),
    sample('B · Accent dots', 'accent'),
    sample('C · Shaded dots', 'shaded'));
}

const contextMenu = (...items) => h('span', { className: 'menu context-menu wb-scroll', role: 'menu' }, ...items);
const separator = () => h('span', { className: 'menu-sep', role: 'separator' });

// No item starts highlighted: Enter must never link a name on its own.
function Popup() {
  const target = (name, canonStatus) => h('button', { className: 'menu-item text-ui', role: 'menuitem' },
    h(W.TypeTag, { type: 'character', label: 'Character', variant: 'icon' }),
    el('span', 'menu-item-label', 'Link to ' + name), canonStatus && canonBadge(canonStatus));
  return el('main', 'popup',
    el('h2', 'text-prose-h2', 'The night crossing'),
    prose(courier(), ' had the passenger list.', h('br'), 'At dusk, ', el('span', 'anchor',
      el('span', 'link-suggestion active', 'Ka', el('span', 'caret'), 'el'),
      contextMenu(target('Kael Corrin'), target('Kael Varos', 'Draft'),
        separator(), h(MenuItem, { label: "Don't suggest in this entry" }))),
      ' waited for the last shuttle.'));
}

// Lucide icons from src/renderer/src/ui/icons.ts missing from the draft bundle.
glyphs['family-tree'] = '<circle cx="12" cy="18" r="3" /> <circle cx="6" cy="6" r="3" /> <circle cx="18" cy="6" r="3" /> <path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9" /> <path d="M12 12v3" />';
glyphs.pencil = '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /> <path d="m15 5 4 4" />';

function MentionText() {
  const sample = menu => el('div', 'anchor', prose(courier(), ' left at dawn.'), menu);
  return el('main', 'mention-text',
    sample(contextMenu(
      h(MenuItem, { icon: 'enter', label: 'Open' }),
      separator(),
      h(MenuItem, { icon: 'pencil', label: 'Change text…', active: true }),
      h(MenuItem, { icon: 'character', label: 'Use entry name' }),
      separator(),
      h(MenuItem, { icon: 'network', label: 'Show in network' }),
      h(MenuItem, { icon: 'family-tree', label: 'Show family tree' }),
      h(MenuItem, { icon: 'timeline', label: 'Show on timeline' }),
      h(MenuItem, { icon: 'place', label: 'Show on map' }),
      h(MenuItem, { icon: 'image', label: 'Replace image' }),
      h(MenuItem, { icon: 'star-filled', label: 'Remove from favorites' }),
      separator(),
      h(MenuItem, { icon: 'trash', label: 'Move to trash' }))),
    sample(el('div', 'link-card link-card-form',
      h(W.Input, { size: 'sm', label: 'Text for Ilya Corrin', defaultValue: 'The Courier', maxLength: 200 }),
      el('div', 'link-card-actions', h(W.Button, { variant: 'ghost', size: 'sm' }, 'Cancel'),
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
      el('summary', 'wb-rel-label wb-number', h(W.Icon, { name: 'chevron-right' }), label + ' (' + items.length + ')'),
      el('ul', 'wb-rel-items', ...items));
  }
  function panel(expanded) {
    return el('section', 'text-ui',
      group('Mentioned in', false,
        el('li', 'wb-rel-item', link('Kethra IV', 'place')),
        el('li', 'wb-rel-item', link('Kethran Navy', 'organization'))),
      group('Not linked', expanded,
        source('Port Vale', 'place', '…the watch let ', 'Kael Varos', ' through before the gates closed.'),
        source('Ilya Corrin', 'character', 'She found ', 'Kael’s', ' name on the passenger list twice.', true),
        source('Act II: the betrayal', 'note', 'Who told ', 'Kael', ' about the second shuttle?')));
  }
  return el('main', 'not-linked',
    h(W.EntryHeader, { type: 'character', typeLabel: 'Character',
      name: h(Fragment, null, 'Kael Varos',
        h(W.Button, { className: 'canon-picker', size: 'sm', 'data-canon-status': 'draft' },
          'Draft', h(W.Icon, { name: 'chevron-down' }))) }),
    panel(false), panel(true));
}

function checkbox(label, checked = true) {
  return el('div', 'check-field', el('label', 'check text-ui',
    h('input', { type: 'checkbox', defaultChecked: checked }), label));
}

function writingSession({ author, date }, ...events) {
  return el('section', 'writing-session',
    row(el('span', 'text-ui-strong', author), note(date)), ...events);
}

function change(label, before, after) {
  return el('div', 'change',
    note(label),
    row(el('span', 'before', before), note('→'), after));
}

// Both views show the same Entry before and after restoring the 12 December text.
const original = { author: 'Mara', date: '12 Dec, 18:40' };
const tarinEdit = { author: 'Tarin', date: '14 Dec, 21:05' };
const maraEdit = { author: 'Mara', date: '15 Dec, 09:12' };
const rescued = { author: 'Tarin', date: '15 Dec, 09:14' };
const restored = { author: 'Mara', date: '16 Dec, 08:15' };

function changePage({ current, selected, baseline }, ...paragraphs) {
  const byline = revision => revision.author + ' · ' + revision.date;
  function textChange(revision, ...events) {
    return writingSession(revision,
      h(W.Button, {
        variant: 'ghost', className: 'revision', 'aria-current': revision === selected,
        title: byline(revision)
      }, 'Text',
        revision === current && note('Current'),
        revision === rescued && el('span', 'unapplied text-caption', 'Not applied'),
        h(W.Icon, { name: 'chevron-right' })),
      ...events);
  }

  const changeList = [
    ...(current === restored ? [
      textChange(restored, el('div', 'origin text-label', 'Restored from ' + original.date)),
      textChange(rescued)
    ] : []),
    textChange(maraEdit,
      change('Canon Status', canonBadge('Idea'), canonBadge('Draft')),
      change('Occupation', 'Navigator', 'Pilot')),
    textChange(tarinEdit,
      change('Alias', 'Courier', 'The Courier'),
      change('Member of Kethran Navy · Role', 'Cadet', 'Pilot')),
    textChange(original),
    writingSession({ author: 'Tarin', date: '8 Dec, 10:25' }, el('div', 'change', 'Field changed'))
  ];

  return el('div', 'changes text-ui wb-number',
    el('header', 'row', el('h1', 'text-title', 'Changes'), link('Ilya Corrin')),
    el('div', 'columns',
      el('div', 'change-list', ...changeList, h(W.Button, { size: 'sm' }, 'Load older changes')),
      el('article', 'comparison',
        row(el('h2', 'text-section', byline(selected)), h(W.Button, null, 'Restore')),
        checkbox('Compare with current', baseline === current),
        note('Compared with ' + byline(baseline)),
        prose(...paragraphs))));
}

const added = content => el('ins', '', content);
const removed = content => el('del', '', content);

function textChanges() {
  return changePage({ current: maraEdit, selected: tarinEdit, baseline: original },
    el('p', '', 'Ilya Corrin flew the ', removed('first'), ' ', added('last civilian'),
      ' shuttle out of ', link('Port Vale', 'place'), ' before the blockade.'),
    el('p', '', 'The passenger list gave her a crew of ', removed('six.'), ' ', added('two.'),
      ' ', added('Everyone on the docks remembers six.')),
    el('p', '', 'At dawn ', removed(link('Kael Varos')), ' ', added(link('Kael Corrin')),
      ' found the list under the pilot’s seat. ', added('His name was on it twice.')));
}

function rescuedText() {
  return changePage({ current: restored, selected: rescued, baseline: restored },
    el('p', '', 'Ilya Corrin flew the ', removed('first'), ' ', added('last'),
      ' shuttle out of ', link('Port Vale', 'place'), ' before the blockade.'),
    el('p', '', 'The passenger list gave her a crew of six. ',
      added('Only two names were legible.')),
    el('p', '', 'At dawn ', link('Kael Varos'), ' found the list under the pilot’s seat. ',
      added('Someone had drawn a line through the other four names.')));
}

function worldSidebar({ showFavorites = true, canon = true, types = sections, selected, footer }) {
  const pages = [['dashboard', 'Dashboard'], ['timeline', 'Timeline'], ['map', 'Atlas']];
  const favorites = { label: 'Favorites', items: [
    { type: 'character', name: h(Fragment, null, 'Ilya Corrin', canon && canonBadge('Draft')), selected },
    { type: 'place', name: 'Kethra IV' }
  ] };
  return el('div', 'm5-sidebar text-ui',
    el('div', 'world-pages',
      el('nav', 'wb-side-favorites', ...pages.map(([name, text]) =>
        el('div', 'wb-side-row', el('span', 'wb-side-icon', h(DraftIcon, { name })), text))),
      canon && el('div', 'canon-filter',
        el('div', 'wb-side-row',
          el('span', 'wb-side-icon', h(DraftIcon, { name: 'filter' })), 'Canon Status',
          el('span', 'canon-filter-summary text-label', 'All'), h(W.Icon, { name: 'chevron-down' })))),
    h(W.Sidebar, { favorites: showFavorites && favorites, sections: types }),
    footer);
}

function appWindow(page) {
  return el('div', 'm5-window', h(TitleBar),
    el('div', 'shell',
      worldSidebar({ footer: el('span', 'm5-sidebar-author m5-muted text-caption', 'Writing as Mara') }),
      el('main', 'shell-main', el('div', 'entry-page', page))));
}

const Changes = () => appWindow(textChanges());
const Revisions = () => appWindow(rescuedText());
const ChangesDetail = () => el('main', '', textChanges());
const RevisionsDetail = () => el('main', '', rescuedText());

function Sidebars() {
  const panel = (label, options) => el('section', 'sidebar-sample',
    el('h2', 'text-section', label),
    worldSidebar({ types: sections.slice(0, 5), selected: true, ...options }));
  return el('div', 'sidebars',
    panel('With favorites'),
    panel('Without favorites', { showFavorites: false }),
    panel('Canon Status off', { canon: false }));
}

function AppearanceToggles() {
  function setting(label, ...controls) {
    return el('div', 'settings-row',
      el('span', 'settings-row-label text-label', label),
      el('div', 'settings-row-value', el('div', 'appearance-toggle-stack', ...controls)));
  }
  // Each choice wears its own marking, so the names need no explanation.
  const style = (label, variant, selected = false) =>
    h(W.Button, { size: 'sm', className: variant, 'aria-pressed': selected }, linkSuggestion(label));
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
        setting('Editor', checkbox('Link suggestions'),
          el('div', 'canon-list-mode text-ui', 'Suggestion style',
            style('Muted dots', 'neutral', true),
            style('Accent dots', 'accent'),
            style('Shaded dots', 'shaded'))))));
}
