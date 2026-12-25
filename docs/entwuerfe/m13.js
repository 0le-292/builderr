// Static M13 review states. Shared examples across the start screen, settings and dialogs.
const hub = 'Kethra Hub';
const reach = 'Kethra Reach';
const ash = 'Ashfall Chronicles';
const deleted = 'West Lantern';
const admin = 'Mara Vale';
const owner = 'Tarin Sol';
const editor = 'Oren Voss';
const reader = 'Nia Pell';
const inactive = 'Sen Rook';
const email = name => name.split(' ')[0].toLowerCase() + '@kethra.example';
const button = (label, variant = 'secondary', props = {}) => h(W.Button, { variant, ...props }, label);
const small = label => button(label, 'secondary', { size: 'sm' });
const heading = title => h('h2', { className: 'text-section' }, title);
const stack = (...items) => h('div', { className: 'stack' }, ...items);
const spread = (...items) => h('div', { className: 'spread' }, ...items);
const identity = name => stack(h('span', { className: 'text-ui-strong' }, name), muted(email(name)));
const choice = (ariaLabel, value, options) => h(M6Select, { ariaLabel, value, options });
const worldActions = ['Download as ZIP', 'Members…', 'Make owner…', 'Delete…'];

function Actions({ name, items, label = 'Actions for ' + name }) {
  return h('div', { className: 'menu-anchor' },
    h(IconButton, { icon: 'more', label, 'aria-haspopup': 'menu', 'aria-expanded': !!items }),
    items && h('div', { className: 'menu menu-end', role: 'menu', 'aria-label': label },
      items.map(item => {
        if (item === 'Changes') return h(MenuItem, { key: item, icon: 'list', label: item });
        const separate = ['Delete…', 'Deactivate…', 'Remove'].includes(item);
        return h(Fragment, { key: item },
          separate && h('div', { className: 'menu-sep', role: 'separator' }),
          h('button', { role: 'menuitem', className: 'menu-item text-ui' + (item === 'Delete…' ? ' destructive' : '') }, item));
      })));
}

function ServerWorldRow({ name, access, opened }) {
  const items = { 'Server admin': worldActions, Owner: worldActions, 'Can edit': ['Download as ZIP'], 'Can read': [] }[access];
  const label = name + ' on ' + hub;
  return h('li', { className: 'start-world m6-world-row' },
    h('button', { className: 'start-world-open', 'aria-label': 'Open ' + label },
      h('span', { className: 'start-world-icon' }, h(W.Icon, { name: 'link' })),
      h('span', { className: 'start-world-text' },
        h('span', { className: 'start-world-name text-ui-strong' }, name),
        h('span', { className: 'start-world-path text-caption' }, 'on ' + hub + ' · Owner: ' + owner))),
    items.length > 0 && h(Actions, { name: label, items: opened && items }));
}

function Recovery({ downgraded = false }) {
  return h('section', { className: 'recovery text-ui' + (downgraded ? ' server-moved' : ' start-section') },
    heading(downgraded ? 'You can read this world' : 'You no longer have access to Kethra Reach'),
    h('p', null, downgraded
      ? 'You can no longer edit Kethra Reach. Copy your unsaved text before you dismiss this message.'
      : 'Your access to Kethra Reach on Kethra Hub was removed. Copy your unsaved text before you dismiss this message.'),
    h('label', { className: 'wb-field text-label' }, 'Ilya Corrin · Unsaved text',
      h('textarea', { className: 'wb-input text-ui wb-scroll', rows: 3, readOnly: true,
        value: 'The manifest listed two crew members. Ilya folded the other four boarding slips into the lining of her coat.' })),
    h('div', { className: 'settings-actions' }, button('Dismiss', 'ghost'), button('Copy text')));
}

function Start({ view }) {
  const lost = view === 'access-lost';
  const open = view === 'start-open';
  const connected = view !== 'sign-in';
  return h('div', { className: 'start' },
    h('main', { className: 'start-content wb-scroll' },
      h('div', { className: 'start-col' },
        h('header', { className: 'start-head' },
          h('div', { className: 'start-brand' }, h(W.Icon, { name: 'world', className: 'm6-brand-icon' }),
            h('h1', { className: 'text-title' }, 'Builderr')),
          h('div', { className: 'start-author text-ui' }, 'Writing as ' + (lost ? editor : admin),
            button('Change name', 'ghost', { size: 'sm' }))),
        h('div', { className: 'start-actions' },
          button('Create world', 'primary', { icon: 'plus' }), button('Open world folder'),
          button('Connect to server', 'secondary', { icon: 'link' }), connected && button('Server account', 'ghost'),
          connected && !lost && button('Server settings', 'ghost')),
        lost && h(Recovery),
        h('section', { className: 'start-section' },
          h('h2', { className: 'start-section-title text-section' }, 'My worlds'),
          h('ul', { className: 'start-list' },
            !connected && h(M6WorldRow, { world: m6LocalWorld }),
            connected && !lost && h(M6WorldRow, { world: { ...m6LocalWorld, moved: true, note: 'Moved to Kethra Hub · Read only' } }),
            connected && (lost ? [ash] : [reach, ash]).map(name => h(ServerWorldRow, {
              key: name, name, access: lost ? 'Can edit' : 'Server admin', opened: view === 'start-menu' && name === reach
            })))),
        connected && !lost && h('section', { className: 'start-section text-ui' },
          h('button', { className: 'wb-side-row text-section', 'aria-expanded': open },
            h(W.Icon, { name: open ? 'chevron-down' : 'chevron-right' }), 'Recently deleted', muted('1')),
          open && h('div', { className: 'record' },
            spread(stack(deleted, muted('on Kethra Hub · 12 days left')), small('Restore')))))),
    h('footer', { className: 'start-updates text-caption' }, 'Version 0.5.73',
      button('Check for updates', 'ghost', { size: 'sm' })));
}

function Table({ labels, rows }) {
  return h('table', { className: 'records wb-number' },
    h('thead', null, h('tr', null, labels.map(label => h('th', { key: label, scope: 'col', className: 'text-label' }, label)))),
    h('tbody', null, rows.map((cells, i) => h('tr', { key: i },
      cells.map((cell, j) => h('td', { key: j }, cell))))));
}

const section = (title, ...content) => h('section', { className: 'settings-section' }, heading(title), ...content);
function Worlds({ view }) {
  return h('div', { className: 'world-lists' },
    section('Worlds', h(Table, { labels: ['Name', 'Owner', 'Size', 'Last edited', ''], rows: [
      [ash, owner, '82 MB', 'Dec 21, 2026', h(Actions, { name: ash })],
      [reach, owner, '1.4 GB', 'Today, 14:32', h(Actions, { name: reach, items: view === 'worlds' && worldActions })]
    ] })),
    section('Recently deleted', muted('Restore a world within 30 days to give everyone their access back.'),
      h(Table, { labels: ['Name', 'Owner', 'Size', 'Time left', ''], rows: [
        [deleted, admin, '216 MB', '12 days', small('Restore')]
      ] })));
}

function Accounts({ view }) {
  const check = (label, checked, disabled = false) => h('label', { className: 'check' },
    h('input', { type: 'checkbox', defaultChecked: checked, disabled }), label);
  return h(Fragment, null,
    section('Registration', check('Allow new registrations', false)),
    section('Accounts',
      [admin, owner, editor, inactive, reader].map(name =>
        h('div', { className: 'record', key: name },
          spread(identity(name), name === inactive
            ? inline(muted('Deactivated'), small('Reactivate'))
            : inline(check('Server admin', name === admin, name === admin),
              check('Can create worlds', name !== reader),
              h(Actions, { name, items: view === 'accounts' && name === reader && ['Reset password…', 'Deactivate…'] }))),
          name === admin && muted('You’re the only server admin. Make someone else an admin before removing this right or deactivating your account.')))));
}

function Backups({ view }) {
  const failed = view === 'backups-failed';
  const running = view === 'backups-running';
  return h(Fragment, null,
    section('Backups',
      spread(stack(
        failed && h('span', { className: 'destructive text-ui-strong' }, 'Last backup failed · Dec 25, 2026, 14:45'),
        failed && h('span', null, 'Check the server log, then try again.'),
        running && h('span', null, 'Backing up…'),
        muted('Last successful backup · Dec 25, 2026, 14:30'),
        !failed && muted('Last failed backup · Dec 18, 2026, 03:00')),
      button('Back up now', 'primary', { disabled: running }))),
    section('Available backups', muted('The server keeps the last three manual backups separately from daily backups.'),
      h(Table, { labels: ['Date', 'Type', 'Size'], rows: [
        ['Dec 25, 2026, 14:30', 'Manual', '1.6 GB'],
        ['Dec 25, 2026, 03:00', 'Daily', '1.5 GB'],
        ['Dec 24, 2026, 03:00', 'Daily', '1.5 GB'],
        ['Dec 23, 2026, 16:40', 'Manual', '1.4 GB'],
        ['Dec 23, 2026, 03:00', 'Daily', '1.3 GB']
      ] })));
}

function SettingsPage({ title, groups, current, children }) {
  return h('div', { className: 'settings' },
    h('header', { className: 'settings-head' },
      h('h1', { className: 'settings-title text-title' }, title),
      h(IconButton, { icon: 'x', label: 'Close settings' })),
    h('div', { className: 'settings-layout' },
      h('nav', { className: 'settings-tabs' }, Object.entries(groups).map(([label, tabs]) =>
        h('div', { key: label, className: 'settings-tab-group' },
          h('div', { className: 'settings-tab-label text-label' }, label),
          tabs.map(tab => h('button', { key: tab, className: 'wb-side-row settings-tab text-ui',
            'aria-selected': current === label + '/' + tab }, tab))))),
      h('div', { className: 'settings-body settings-general text-ui' }, children)));
}

function ServerSettings({ view, current }) {
  const Panel = { Worlds, Accounts, Backups }[current];
  return h('main', { className: 'start-content wb-scroll' },
    h(SettingsPage, { title: 'Server settings', groups: { Server: ['Worlds', 'Accounts', 'Backups'] }, current: 'Server/' + current },
      spread(h('span', { className: 'settings-row-label' }, 'Server'), choice('Server', hub, [hub, 'Lantern Hub'])),
      h(Panel, { view })));
}

function dialog(title, actions, ...content) {
  return h(W.Dialog, { title, actions: h(Fragment, null, ...actions) },
    h('div', { className: 'form-stack' }, content.map((item, index) =>
      typeof item === 'string' ? h('span', { key: index }, item) : item)));
}

function reviewDialog(view) {
  const close = button('Close');
  const cancel = button('Cancel', 'ghost');
  const confirm = (label, variant = 'primary') => [cancel, button(label, variant)];
  const password = label => h(W.Input, { label, type: 'password',
    hint: label === 'New password' ? 'At least 8 characters. Must differ from your current password.' : undefined });
  const signOut = button('Sign out', 'ghost', { className: 'push-left' });
  switch (view) {
    case 'delete':
    case 'delete-no-local':
      return dialog('Delete Kethra Reach?', confirm('Delete world', 'danger'),
        'Everyone loses access immediately. Tarin Sol owns this world. Oren Voss and Nia Pell are active members.',
        'The owner or a server admin can restore the world and its members for 30 days. After that, the server deletes it permanently.',
        view === 'delete' && 'The local world on this computer is read-only and out of date.',
        stack('Save the latest version before deleting the world.', button('Download as ZIP')),
        h(W.Input, { label: 'Type Kethra Reach to confirm', defaultValue: reach }));
    case 'members':
    case 'members-closed':
      return dialog('Members', [button('Close', 'primary')], muted('Kethra Reach · Kethra Hub'),
        h(W.Input, { label: 'Find an account', icon: 'search', placeholder: 'Writer Name or email' }),
        h('div', null, heading('People with access'),
          h('div', { className: 'member-list wb-scroll' },
            [owner, editor, inactive, reader].map(name => h('div', { className: 'record', key: name },
              spread(identity(name), name === owner ? muted('Owner') :
                name === inactive ? inline(muted('Deactivated'), small('Remove')) :
                inline(choice('Access for ' + name, name === reader ? 'Can read' : 'Can edit', ['Can edit', 'Can read']),
                  h(Actions, { name, items: view === 'members' && name === reader && ['Make owner…', 'Remove'] }))))))));
    case 'choose-owner':
      return dialog('Choose a new owner for Kethra Reach', [cancel], muted(hub),
        h(W.Input, { label: 'Find an account', icon: 'search', defaultValue: 'kethra.example' }),
        h('div', { className: 'member-list wb-scroll' },
          [admin, reader, editor].map(name => h('div', { key: name, className: 'record' },
            spread(identity(name), small('Make owner…'))))));
    case 'owner':
      return dialog('Make Nia Pell the owner?', confirm('Make owner'),
        identity(reader), 'Nia Pell will manage access to Kethra Reach and can delete the world.',
        'Tarin Sol will stay a member with “Can edit” access.');
    case 'account':
      return dialog('Server account', [signOut, close, button('Save name', 'primary')],
        h(M6Select, { label: 'Server', value: hub, options: [hub, 'Lantern Hub'] }),
        h(W.Input, { label: 'Writer Name', defaultValue: admin,
          hint: 'Changes to your Writer Name appear wherever you have written on this server.' }),
        spread(email(admin), button('Change password…')));
    case 'change-password':
      return dialog('Change password', confirm('Change password'), identity(admin),
        password('Current password'), password('New password'), password('Confirm new password'),
        muted('You’ll stay signed in here and be signed out on all other devices.'));
    case 'reset':
      return dialog('Reset password for Nia Pell?', confirm('Reset password'), identity(reader),
        'Nia Pell will be signed out on all devices. Give them the temporary password shown next so they can sign in and set a new one.');
    case 'temporary':
      return dialog('Temporary password', [close], identity(reader),
        'You can only see this password once. Copy it now and share it privately with Nia Pell.',
        spread(h('span', { className: 'text-title wb-number' }, 'Example-7wQ3-xN8p'), button('Copy', 'primary')),
        muted('Nia Pell must set a new password after signing in.'));
    case 'set-password':
      return dialog('Set a new password', [signOut, button('Set password', 'primary')],
        muted('Kethra Hub · ' + email(reader)), 'Choose a new password before opening your worlds.',
        password('Temporary password'), password('New password'), password('Confirm new password'));
    case 'deactivate':
      return dialog('Deactivate Nia Pell?', confirm('Deactivate account'), identity(reader),
        'Nia Pell will be signed out immediately and can’t sign back in until you reactivate this account.',
        'Their name stays on their work. Reactivating the account restores their memberships.');
    case 'blocked':
      return dialog('Can’t deactivate Tarin Sol', [close], identity(owner),
        'Choose a new owner for these worlds before deactivating this account.',
        h('div', null, [ash, reach].map(name => h('div', { key: name, className: 'record' },
          spread(name, small('Make owner…'))))));
    case 'sign-in':
      return dialog('Sign in', [button('Back', 'ghost'), button('Sign in', 'primary')], muted(hub),
        'New registrations are closed. Sign in with an existing account.',
        h(W.Input, { label: 'Email' }), password('Password'));
    default:
      return null;
  }
}

function WorldValues() {
  const values = (title, items) => section(title, Object.entries(items).map(([label, value]) =>
    h('div', { className: 'settings-row', key: label },
      h('span', { className: 'settings-row-label' }, label),
      h('div', { className: 'settings-row-value' }, value))));
  return h(SettingsPage, { title: 'Settings', current: 'World/General', groups: {
    App: ['General', 'AI Access'], World: ['General', 'Types and templates', 'Relations', 'Place kinds', 'Organization categories']
  } },
  values('World', { Name: reach, Present: '50260', 'Era suffix': 'GZ', Server: hub, 'Allow AI Access': 'Yes' }),
  values('Canon Status', { 'Use Canon Status': 'Yes', 'New entries start as': 'Draft' }));
}

// Reuse the M12 entry with a plain status label in place of its picker.
function ReadEntry({ menu }) {
  const { header, panel, children } = Character({}).props;
  const name = h(Fragment, null, currentName, badge(statusOf[currentName]));
  const actions = h(Fragment, null,
    h(W.Button, { variant: 'ghost', size: 'sm', className: 'm5-icon-label' }, h(DraftIcon, { name: 'network' }), 'Network'),
    h(W.Button, { variant: 'ghost', size: 'sm', className: 'm5-icon-label' }, h(DraftIcon, { name: 'timeline' }), 'Show on timeline'),
    h(IconButton, { icon: 'star-filled', label: 'Remove from favorites', className: 'is-on' }),
    h(Actions, { label: 'More actions', items: menu && ['Changes'] }));
  return h('article', { className: 'entry-page' },
    h(W.EntryHeader, { ...header, name, actions, aliasesLabel: 'Also known as' }),
    h('div', { className: 'entry-body' },
      h('div', { className: 'entry-text wb-prose text-prose' }, children),
      h('aside', { className: 'entry-panel', 'aria-label': 'Entry details' }, panel)));
}

function ReadPlaces() {
  return h('section', { className: 'network-page' },
    h(MapHeader, { view: 'places', zoom: 100 }),
    h('div', { className: 'structure-content' },
      h(PlanetMap, { view: 'places' }),
      h('aside', { className: 'structure-panel wb-scroll' },
        h('div', { className: 'atlas-row' }, h('h2', { className: 'text-title' }, 'Not on map yet'),
          h(IconButton, { icon: 'x', label: 'Close list' })),
        h('ul', { className: 'atlas-list text-ui' }, missing.map(([name, kind]) =>
          h('li', { key: name, className: 'atlas-item' },
            h(W.EntryLink, { type: 'place', name }), muted(kind)))))));
}

function ReadWorld({ view }) {
  const downgraded = view === 'downgrade';
  const atlas = view.startsWith('atlas');
  const entry = !atlas && view !== 'settings';
  const sidebar = SidebarDraft({ view: atlas ? 'map' : view, entry });
  const footer = h('div', { className: 'm5-sidebar-author m6-sidebar-foot' },
    h('span', { className: 'text-caption m5-muted' }, 'Writing as ' + (downgraded ? editor : reader)),
    h('div', { className: 'sync-line text-caption', role: 'status' },
      h('span', { className: 'sync-dot', 'aria-hidden': true }), downgraded ? 'Unsaved text' : 'Saved'));
  return h('div', { className: 'm5-window m6-window m8-window reading' + (atlas ? ' atlas-window' : '') },
    h(TitleBar, { entry }),
    h('div', { className: 'shell' },
      React.cloneElement(sidebar, {}, ...sidebar.props.children.slice(0, -1), footer),
      h('main', { className: 'shell-main wb-scroll' },
        downgraded ? h(Recovery, { downgraded }) :
          h('div', { className: 'server-moved text-ui' }, inline('You can read this world',
            muted('Changes appear live. You can still manage your favorites.'))),
        entry ? h(ReadEntry, { menu: view === 'entry-menu' }) :
          view === 'atlas-places' ? h(ReadPlaces) : atlas ? h(Atlas, { view }) : h(WorldValues))));
}

function M13({ view }) {
  if (['entry', 'entry-menu', 'downgrade', 'atlas', 'atlas-places', 'settings'].includes(view)) return h(ReadWorld, { view });
  const current = ['worlds', 'worlds-closed', 'delete', 'delete-no-local', 'choose-owner'].includes(view) ? 'Worlds'
    : ['accounts', 'accounts-closed', 'deactivate', 'blocked', 'reset', 'temporary'].includes(view) ? 'Accounts'
    : view.startsWith('backups') ? 'Backups' : null;
  const overlay = reviewDialog(view);
  return h('div', { className: 'm5-window m6-window start-window' },
    h(TitleBar, { start: true }),
    current ? h(ServerSettings, { view, current }) : view !== 'set-password' && h(Start, { view }),
    overlay && h('div', { className: 'm5-overlay' }, overlay));
}
