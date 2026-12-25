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

function Actions({ name, items }) {
  return h('div', { className: 'menu-anchor' },
    h(IconButton, { icon: 'more', label: 'Actions for ' + name, 'aria-expanded': !!items }),
    items && h('div', { className: 'menu menu-end', role: 'menu' },
      items.map(label => {
        const danger = ['Delete…', 'Deactivate…', 'Remove'].includes(label);
        return h(Fragment, { key: label },
          danger && h('div', { className: 'menu-sep' }),
          h('button', { role: 'menuitem', className: 'menu-item text-ui' + (danger ? ' destructive' : '') }, label));
      })));
}

function Start({ view }) {
  const lost = view === 'access-lost';
  const open = view === 'start-open';
  return h('div', { className: 'start' },
    h('main', { className: 'start-content wb-scroll' },
      h('div', { className: 'start-col' },
        h('header', { className: 'start-head' },
          h('div', { className: 'start-brand' }, h(W.Icon, { name: 'world', className: 'm6-brand-icon' }),
            h('h1', { className: 'text-title' }, 'Builderr')),
          h('div', { className: 'start-author text-ui' }, lost ? 'Writing as Oren' : 'Writing as Mara',
            button('Change name', 'ghost', { size: 'sm' }))),
        h('div', { className: 'start-actions' },
          button('Create world', 'primary', { icon: 'plus' }), button('Open world folder'),
          button('Connect to server', 'secondary', { icon: 'link' }), button('Server account', 'ghost'),
          !lost && button('Server settings', 'ghost')),
        lost && h('section', { className: 'start-section recovery text-ui' },
          heading('You no longer have access to Kethra Reach'),
          h('p', null, 'Your access on Kethra Hub was removed. Copy your unsaved text before you dismiss this message.'),
          h('label', { className: 'wb-field text-label' }, 'Ilya Corrin · Unsaved text',
            h('textarea', { className: 'wb-input text-ui wb-scroll', rows: 3, readOnly: true,
              value: 'The manifest listed two crew members. Ilya folded the other four boarding slips into the lining of her coat.' })),
          h('div', { className: 'settings-actions' }, button('Dismiss', 'ghost'), button('Copy text', 'primary'))),
        h('section', { className: 'start-section' },
          h('h2', { className: 'start-section-title text-section' }, 'My worlds'),
          h('ul', { className: 'start-list' },
            !lost && h(M6WorldRow, { world: { ...m6LocalWorld, moved: true, note: 'Moved to Kethra Hub · Read only' } }),
            (lost ? [ash] : [reach, ash]).map(name => h(M6WorldRow, { key: name, opened: view === 'start-menu' && name === reach, world: {
              name, server: true, detail: 'on Kethra Hub · Owner: ' + owner, actions: worldActions
            } })))),
        !lost && h('section', { className: 'start-section text-ui' },
          h('button', { className: 'wb-side-row text-section', 'aria-expanded': open },
            h(W.Icon, { name: open ? 'chevron-down' : 'chevron-right' }), 'Recently deleted', muted('1')),
          open && h('div', { className: 'record' },
            spread(stack(deleted, muted('on Kethra Hub · 12 days left')), small('Restore')))))),
    h('footer', { className: 'start-updates text-caption' }, 'Version 0.5.73',
      button('Check for updates', 'ghost', { size: 'sm' })));
}

function Table({ labels, rows }) {
  return h('table', { className: 'records wb-number' },
    h('thead', null, h('tr', null, labels.map(label => h('th', { key: label, className: 'text-label' }, label)))),
    h('tbody', null, rows.map((cells, i) => h('tr', { key: i },
      cells.map((cell, j) => h('td', { key: j }, cell))))));
}

const section = (title, ...content) => h('section', { className: 'settings-section' }, heading(title), ...content);
function Worlds({ view }) {
  return h(Fragment, null,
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
      [admin, owner, editor, reader, inactive].map(name =>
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
        failed && h('span', null, 'Free up space on the server and try again.'),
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
    hint: label === 'New password' ? 'At least 8 characters' : undefined });
  const signOut = button('Sign out', 'ghost', { className: 'push-left' });
  switch (view) {
    case 'delete':
      return dialog('Delete Kethra Reach?', confirm('Delete world', 'danger'),
        'Everyone loses access immediately. Tarin Sol owns this world. Oren Voss and Nia Pell are members.',
        'The owner or a server admin can restore the world and its members for 30 days. After that, the server deletes it permanently.',
        stack('The local copy is read-only and out of date. Download the latest version before deleting the world.',
          button('Download as ZIP')),
        h(W.Input, { label: 'Type Kethra Reach to confirm', defaultValue: reach }));
    case 'members':
      return dialog('Members', [close], muted('Kethra Reach · Kethra Hub'),
        h(W.Input, { label: 'Find an account', icon: 'search', placeholder: 'Writer name or email' }),
        h('div', null, heading('People with access'),
          [owner, editor, reader].map(name => h('div', { className: 'record', key: name },
            spread(identity(name), name === owner ? muted('Owner') :
              inline(choice('Access for ' + name, name === reader ? 'Can read' : 'Can edit', ['Can edit', 'Can read']),
                h(Actions, { name, items: name === reader && ['Make owner…', 'Remove'] })))))));
    case 'owner':
      return dialog('Make Nia Pell the owner?', confirm('Make owner'),
        identity(reader), 'Nia will manage access to Kethra Reach and can delete the world.',
        'Tarin Sol will stay a member with “Can edit” access.');
    case 'account':
      return dialog('Server account', [signOut, close, button('Save name', 'primary')],
        choice('Server', hub, [hub, 'Lantern Hub']),
        h(W.Input, { label: 'Writer name', defaultValue: admin }),
        spread(email(admin), button('Change password…')));
    case 'change-password':
      return dialog('Change password', confirm('Change password'), identity(admin),
        password('Current password'), password('New password'), password('Confirm new password'),
        muted('You’ll stay signed in here and be signed out on all other devices.'));
    case 'reset':
      return dialog('Reset password?', confirm('Reset password'), identity(reader),
        'Nia will be signed out on all devices. Give her the temporary password shown next so she can sign in and set a new one.');
    case 'temporary':
      return dialog('Temporary password', [close], identity(reader),
        'You can only see this password once. Copy it now and share it privately with Nia.',
        spread(h('span', { className: 'text-title wb-number' }, 'Example-7wQ3-xN8p'), button('Copy', 'primary')),
        muted('Nia must set a new password after signing in.'));
    case 'set-password':
      return dialog('Set a new password', [signOut, button('Set password', 'primary')],
        muted('Kethra Hub · ' + email(reader)), 'Choose a new password before opening your worlds.',
        password('Temporary password'), password('New password'), password('Confirm new password'));
    case 'deactivate':
      return dialog('Deactivate account?', confirm('Deactivate account', 'danger'), identity(reader),
        'Nia will be signed out immediately and can’t sign back in until you reactivate this account.',
        'Her name stays on her work. Reactivating the account restores her memberships.');
    case 'blocked':
      return dialog('Can’t deactivate Tarin Sol', [close], identity(owner),
        'Choose a new owner for these worlds before deactivating this account.',
        h('div', null, [ash, reach].map(name => h('div', { key: name, className: 'record' },
          spread(name, small('Make owner…'))))));
    case 'sign-in':
      return dialog('Connect to server', confirm('Sign in'), muted(hub),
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
function ReadEntry() {
  const { header, panel, children } = Character({}).props;
  const name = h(Fragment, null, currentName, badge(statusOf[currentName]));
  return h(DraftEntry, { header: { ...header, name }, panel }, children);
}

function ReadWorld({ view }) {
  const entry = view === 'entry';
  const atlas = view === 'atlas';
  return h('div', { className: 'm5-window m6-window m8-window reading' + (atlas ? ' atlas-window' : '') },
    h(TitleBar, { entry }),
    h('div', { className: 'shell' },
      h(SidebarDraft, { view: atlas ? 'map' : view, entry }),
      h('main', { className: 'shell-main wb-scroll' },
        h('div', { className: 'server-moved text-ui' }, inline('You can read this world',
          muted('Changes appear live. You can still manage your favorites.'))),
        entry ? h(ReadEntry) : atlas ? h(Atlas, { view: 'atlas' }) : h(WorldValues))));
}

function M13({ view }) {
  if (['entry', 'atlas', 'settings'].includes(view)) return h(ReadWorld, { view });
  const current = ['worlds', 'delete'].includes(view) ? 'Worlds'
    : ['accounts', 'deactivate', 'blocked', 'reset', 'temporary'].includes(view) ? 'Accounts'
    : view.startsWith('backups') ? 'Backups' : null;
  const overlay = reviewDialog(view);
  return h('div', { className: 'm5-window m6-window start-window' },
    h(TitleBar, { start: true }),
    current ? h(ServerSettings, { view, current }) : view !== 'set-password' && h(Start, { view }),
    overlay && h('div', { className: 'm5-overlay' }, overlay));
}
