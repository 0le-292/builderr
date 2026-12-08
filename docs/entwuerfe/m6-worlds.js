/* Static M6 review states. All names, accounts, addresses and paths are examples. */
const m6Server = { name: 'Kethra Hub', address: 'http://kethra.example:4100', writer: 'Mara Vale' };
const m6LocalPath = 'Worlds / Kethra Reach';
const m6LocalWorld = { name: 'Kethra Reach', detail: m6LocalPath, actions: ['Upload to server…', 'Remove from list'] };
const m6ServerWorlds = [
  { name: 'Kethra Atlas', owner: 'Mara Vale', actions: ['Download as ZIP', 'Members…'] },
  { name: 'Ashfall Chronicles', owner: 'Tarin Sol', actions: ['Download as ZIP'] }
];

function M6WorldRow({ world, opened }) {
  const { name, server, detail, note, actions, unavailable, moved } = world;
  const worldLabel = server ? name + ' on ' + m6Server.name : moved ? name + ', local read-only copy' : name;
  return h('li', { className: 'start-world m6-world-row' + (unavailable ? ' is-unreachable' : '') },
    h('button', { type: 'button', className: 'start-world-open', disabled: unavailable, 'aria-label': 'Open ' + worldLabel },
      h('span', { className: 'start-world-icon' }, h(W.Icon, { name: server ? 'link' : 'world' })),
      h('span', { className: 'start-world-text' },
        h('span', { className: 'start-world-name text-ui-strong' }, name),
        h('span', { className: 'start-world-path text-caption' }, detail),
        note && h('span', { className: 'm6-world-note text-caption' }, note))),
    h('div', { className: 'menu-anchor' },
      h(IconButton, { icon: 'more', label: 'Actions for ' + worldLabel, 'aria-haspopup': 'menu', 'aria-expanded': opened }),
      opened && h('div', { className: 'menu menu-end', role: 'menu', 'aria-label': 'Actions for ' + worldLabel },
        actions.map(label => h('button', { key: label, className: 'menu-item text-ui', type: 'button', role: 'menuitem' }, label)))));
}

function M6Start({ connected = true, unreachable = false, moved = false, menu, overlay }) {
  const worlds = [
    moved
      ? { ...m6LocalWorld, moved: true, note: 'Moved to Kethra Hub · Read only', actions: ['Remove from list'] }
      : m6LocalWorld
  ];
  if (connected) {
    for (const world of m6ServerWorlds) {
      worlds.push({
        ...world,
        name: moved && world.owner === m6Server.writer ? 'Kethra Reach' : world.name,
        server: true,
        detail: 'on ' + m6Server.name + ' · Owner: ' + world.owner,
        note: unreachable ? 'Server unavailable' : undefined,
        unavailable: unreachable
      });
    }
  }

  return h('div', { className: 'm5-window m6-window start-window' },
    h(TitleBar, { start: true }),
    h('div', { className: 'start', inert: overlay ? '' : undefined },
      h('main', { className: 'start-content wb-scroll' },
        h('div', { className: 'start-col' },
          h('header', { className: 'start-head' },
            h('div', { className: 'start-brand' },
              h(W.Icon, { name: 'world', className: 'm6-brand-icon' }),
              h('h1', { className: 'text-title' }, 'Builderr')),
            h('div', { className: 'start-author text-ui' }, 'Writing as Mara',
              h(W.Button, { variant: 'ghost', size: 'sm' }, 'Change name'))),
          h('div', { className: 'start-actions' },
            h(W.Button, { variant: 'primary', icon: 'plus' }, 'Create world'),
            h(W.Button, null, 'Open world folder'),
            h(W.Button, { icon: 'link' }, 'Connect to server'),
            connected && h(W.Button, { variant: 'ghost' }, 'Server account')),
          unreachable && h('div', { className: 'start-error text-ui' },
            h('p', { role: 'alert' }, 'Kethra Hub is unavailable. Check your connection.'),
            h(W.Button, { size: 'sm' }, 'Try again')),
          h('section', { className: 'start-section', 'aria-labelledby': 'my-worlds' },
            h('h2', { id: 'my-worlds', className: 'start-section-title text-section' }, 'My worlds'),
            h('ul', { className: 'start-list' },
              worlds.map((world, index) => h(M6WorldRow, { key: index, world, opened: index === menu })))))),
      h('footer', { className: 'start-updates text-caption' },
        h('span', null, 'Version 0.5.10'),
        h(W.Button, { variant: 'ghost', size: 'sm' }, 'Check for updates'))),
    overlay && h('div', { className: 'm5-overlay' }, overlay));
}

function M6StartDialog({ connected, moved, title, actions, children }) {
  return h(M6Start, { connected, moved, overlay: h(W.Dialog, { title, actions }, children) });
}

function M6DialogActions({ alternate, back = 'Cancel', submit }) {
  return h('div', { className: 'm6-dialog-actions' },
    alternate && h(W.Button, { variant: 'ghost', className: 'm6-dialog-alt' }, alternate),
    back && h(W.Button, { variant: 'ghost', className: alternate ? undefined : 'm6-dialog-back' }, back),
    submit && h(W.Button, { variant: 'primary' }, submit));
}

function M6Connect({ stage, error }) {
  const registration = stage === 'register';
  const addressStep = stage === 'address';
  const title = addressStep ? 'Connect to server' : registration ? 'Create account' : 'Sign in';
  return h(M6StartDialog, {
    connected: false,
    title,
    actions: h(M6DialogActions, {
      alternate: addressStep ? null : registration ? 'Sign in' : 'Create account',
      back: addressStep ? 'Cancel' : 'Back',
      submit: addressStep ? 'Continue' : title
    })
  },
    addressStep
      ? h('div', { className: 'form-stack' },
        h(W.Input, {
          label: 'Server address', type: 'url', defaultValue: error ? m6Server.address : undefined,
          placeholder: m6Server.address,
          hint: error ? undefined : 'Enter the address given to you by your server admin',
          error: error ? 'Could not reach this server. Check the address and your connection, then try again.' : undefined
        }))
      : h('div', { className: 'form-stack' },
        h('p', { className: 'm6-copy text-label m6-dialog-note' }, m6Server.name + ' · ' + m6Server.address),
        registration && h(W.Input, { label: 'Writer name', defaultValue: 'Mara', autoComplete: 'nickname' }),
        h(W.Input, {
          label: 'Email', type: 'email', defaultValue: error ? 'mara@kethra.example' : undefined, autoComplete: 'email',
          error: registration && error ? 'An account already uses this email. Sign in or use a different email.' : undefined
        }),
        h(W.Input, {
          label: 'Password', type: 'password',
          autoComplete: registration ? 'new-password' : 'current-password',
          defaultValue: error ? '••••••••' : undefined
        }),
        error && !registration && h('p', { className: 'm6-copy form-error text-label', role: 'alert' },
          'Email or password is incorrect. Check both and try again.')));
}

function M6Compatibility({ serverNeedsUpdate }) {
  return h(M6StartDialog, {
    connected: false,
    title: serverNeedsUpdate ? 'Server needs update' : 'Please update Builderr',
    actions: h(W.Button, { variant: 'primary' }, 'Close')
  },
    h('div', { className: 'form-stack' },
      h('p', { className: 'm6-copy' }, serverNeedsUpdate
        ? 'Kethra Hub runs an older version. Ask your server admin to update it, then reconnect.'
        : 'Kethra Hub requires a newer version of Builderr. Check for updates on the start screen, then reconnect.')));
}

function M6ServerAccount() {
  return h(M6StartDialog, {
    title: 'Server account',
    actions: h(M6DialogActions, { alternate: 'Sign out', back: 'Close', submit: 'Save name' })
  },
    h('div', { className: 'form-stack' },
      h('p', { className: 'm6-copy text-label m6-dialog-note' }, m6Server.name + ' · ' + m6Server.address),
      h(W.Input, { label: 'Writer name', defaultValue: m6Server.writer, hint: 'Changes the name shown on your worlds on this server' })));
}

function M6Select({ label, value, options, ariaLabel, disabled }) {
  return h('label', { className: 'wb-field' },
    label && h('span', { className: 'wb-field-label text-label' }, label),
    h('select', { className: 'wb-input text-ui m6-select', defaultValue: value, disabled, 'aria-label': ariaLabel },
      options.map(option => h('option', { key: option }, option))));
}

function M6CreateWorld({ destination, connected }) {
  return h(M6StartDialog, {
    connected,
    title: 'Create world',
    actions: h(M6DialogActions, { submit: 'Create world' })
  },
    h('div', { className: 'form-stack' },
      h(M6Select, { label: 'Location', value: destination, disabled: !connected, options: connected ? ['On this computer', m6Server.name] : ['On this computer'] }),
      !connected && h('p', { className: 'm6-copy text-caption m6-dialog-note' }, 'Connect to a server to create a world there.'),
      h(W.Input, { label: 'Name', defaultValue: 'Blackglass Reach' }),
      h('div', { className: 'form-row' },
        h(W.Input, { className: 'form-grow', label: 'Present', defaultValue: '50240', hint: 'Where your story is now. Open time spans end here' }),
        h(W.Input, { className: 'form-grow', label: 'Era suffix', defaultValue: 'GZ', hint: 'Shown after dates, as in 50214 GZ. Can stay empty' })),
      destination === 'On this computer' && h('div', { className: 'wb-field' },
        h('span', { className: 'wb-field-label text-label' }, 'World folder'),
        h('div', { className: 'form-path' },
          h('span', { className: 'form-path-text text-ui' }, 'Worlds'),
          h(W.Button, { size: 'sm' }, 'Choose folder')),
        h('span', { className: 'wb-field-hint text-caption' }, 'The world will be saved in Worlds / Blackglass Reach'))));
}

const m6Accounts = [m6Server.writer, 'Tarin Sol', 'Keep as name'];

function M6AuthorMapping() {
  const mapping = [
    { author: 'Mara', account: m6Server.writer },
    { author: 'Tarin', account: 'Tarin Sol' },
    { author: 'Sera', account: 'Keep as name' }
  ];
  return h('table', { className: 'm6-mapping text-ui' },
    h('thead', null, h('tr', null,
      h('th', { scope: 'col', className: 'text-label' }, 'Name in this world'),
      h('th', { scope: 'col', className: 'text-label' }, 'Account on Kethra Hub'))),
    h('tbody', null, mapping.map(({ author, account }) => h('tr', { key: author },
      h('td', null, author),
      h('td', null, h(M6Select, { ariaLabel: 'Account for ' + author, value: account, options: m6Accounts }))))));
}

function M6Upload({ state }) {
  const content = {
    mapping: {
      title: 'Upload to server',
      actions: h(M6DialogActions, { submit: 'Upload world' }),
      body: h(Fragment, null,
        h(M6Select, { label: 'Server', value: m6Server.name, options: [m6Server.name] }),
        h('p', { className: 'm6-copy' }, 'Match each name to a server account, or choose “Keep as name” to leave it as written.'),
        h(M6AuthorMapping),
        h('p', { className: 'm6-copy text-caption m6-dialog-note' }, 'After the upload, this local world will open read only.'))
    },
    progress: {
      title: 'Uploading world…',
      body: h('div', { role: 'status' },
        h('div', { className: 'm6-progress-line text-label' },
          h('span', null, 'Uploading files and images'), h('span', { className: 'wb-number' }, '62%')),
        h('progress', { className: 'm6-progress', value: 62, max: 100, 'aria-label': 'Upload progress' }))
    },
    finished: {
      title: 'World uploaded',
      actions: h(M6DialogActions, { back: 'Close', submit: 'Open server world' }),
      body: h('p', { className: 'm6-copy' },
        'Kethra Reach is on Kethra Hub. The local world is now read only.')
    },
    failed: {
      title: 'Upload failed',
      actions: h(M6DialogActions, { back: 'Close', submit: 'Try again' }),
      body: h('p', { className: 'm6-copy form-error', role: 'alert' },
        'Could not reach Kethra Hub. Your local world is still editable. Check your connection and try again.')
    }
  }[state];
  return h(M6StartDialog, { title: content.title, actions: content.actions, moved: state === 'finished' },
    h('div', { className: 'form-stack' },
      h('p', { className: 'm6-copy text-label m6-dialog-note' }, state === 'mapping' ? 'Kethra Reach' : 'Kethra Reach · Kethra Hub'),
      content.body));
}

function M6Members({ state }) {
  if (state === 'remove') {
    return h(M6StartDialog, {
      title: 'Remove Tarin Sol?',
      actions: h(Fragment, null, h(W.Button, { variant: 'ghost' }, 'Cancel'), h(W.Button, { variant: 'danger' }, 'Remove member'))
    },
      h('div', { className: 'form-stack' },
        h('p', { className: 'm6-copy' }, 'Tarin Sol will lose access to Kethra Atlas. Their existing contributions stay in the world.')));
  }

  return h(M6StartDialog, { title: 'Members', actions: h(W.Button, { variant: 'primary' }, 'Close') },
    h('div', { className: 'form-stack' },
      h('p', { className: 'm6-copy text-label m6-dialog-note' }, 'Kethra Atlas · Kethra Hub'),
      h(W.Input, { label: 'Find an account', icon: 'search', placeholder: 'Writer name or email', defaultValue: state === 'match' ? 'sera@kethra.example' : undefined }),
      state === 'match' && h('div', { className: 'm6-member-row m6-account-match' },
        h('span', { className: 'm6-member-name text-ui-strong' }, 'Sera Dain'),
        h(W.Button, { size: 'sm', icon: 'plus' }, 'Add member')),
      h('div', null,
        h('h3', { className: 'm6-section-heading text-section' }, 'People with access'),
        h('ul', { className: 'm6-member-list' },
          h('li', { className: 'm6-member-row' },
            h('span', { className: 'm6-member-name' }, 'Mara Vale'),
            h('span', { className: 'm6-dialog-note text-caption' }, 'Owner')),
          state !== 'removed' && h('li', { className: 'm6-member-row' },
            h('span', { className: 'm6-member-name' }, 'Tarin Sol'),
            h(W.Button, { variant: 'ghost', size: 'sm', title: 'Remove Tarin Sol' }, 'Remove'))),
        state === 'removed' && h('p', { className: 'm6-copy m6-dialog-note text-caption', role: 'status' }, 'Tarin Sol was removed.'))));
}
