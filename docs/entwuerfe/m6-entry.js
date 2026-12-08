/* M6 edit locks and connection states, shown in the same entry and shell as M5. */
const m6SyncLabels = { saved: 'Saved', saving: 'Saving…', offline: 'No connection' };

function M6SidebarFooter({ sync }) {
  return h('div', { className: 'm6-sidebar-foot' },
    h('span', { className: 'text-caption m5-muted' }, sync ? 'Writing as Mara Vale' : 'Writing as Mara'),
    sync && h('div', { role: 'status' },
      h('div', { className: 'm6-sync-line text-caption is-' + sync },
        h('span', { className: 'm6-sync-dot', 'aria-hidden': true }),
        m6SyncLabels[sync]),
      sync === 'offline' && h('p', { className: 'm6-sync-hint text-caption' },
        'You can keep typing in the open text. Other changes need a connection.')));
}

function M6EntryNotice({ title, detail, action, className = '' }) {
  return h('div', { className: 'm6-entry-notice text-ui ' + className },
    h('div', { role: 'status' },
      h('strong', { className: 'text-ui-strong' }, title),
      detail && h('p', { className: 'text-label' }, detail)),
    action);
}

function M6EntryDetails({ fieldsLocked, relationsLocked }) {
  return h(Fragment, null,
    h('div', { className: 'm6-entry-panel-section' + (fieldsLocked ? ' m6-readonly-fields' : '') },
      h(W.FieldList, { title: 'Fields', fields: planetFields, addLabel: fieldsLocked ? undefined : 'Add field' }),
      fieldsLocked && h(W.Button, { variant: 'ghost', size: 'sm', icon: 'plus', disabled: true }, 'Add field')),
    h('div', null,
      h(W.RelationList, {
        title: 'Relations',
        groups: [{ label: 'Located in', items: [{ entry: { type: 'place', name: 'Kethra System' }, certaintyLabel: 'confirmed' }] }],
        addLabel: relationsLocked ? undefined : 'Add relation'
      }),
      relationsLocked && h(W.Button, { variant: 'ghost', size: 'sm', icon: 'plus', disabled: true }, 'Add relation')),
    h(W.Button, { variant: 'ghost', size: 'sm', icon: 'plus', className: 'm6-add-image', disabled: fieldsLocked }, 'Add image'));
}

function M6Entry({ state, sync = 'saved', close = false }) {
  const local = state === 'moved';
  const offline = sync === 'offline';
  const locked = state === 'locked' || state === 'taken-over';
  const fieldsLocked = locked || offline || local;
  const relationsLocked = offline || local;
  const notices = {
    locked: h(M6EntryNotice, {
      title: 'Tarin Sol is editing this entry',
      detail: 'You can read the entry while Tarin Sol is writing.',
      action: h(W.Button, { className: 'm6-take-over' }, 'Take over')
    }),
    'taken-over': h(M6EntryNotice, { title: 'Tarin Sol has taken over', detail: 'The text and fields are now read only.' }),
    revision: h(M6EntryNotice, {
      title: 'Tarin Sol changed this entry while you were offline.',
      detail: 'Your text was saved as a revision.',
      action: h(W.Button, null, 'Copy')
    })
  };
  const lastEdited = locked || state === 'revision' ? 'Tarin Sol' : local ? 'Mara' : 'Mara Vale';
  const dialog = close && h(W.Dialog, {
    title: 'Your latest changes are not saved',
    actions: h(Fragment, null,
      h(W.Button, { variant: 'danger' }, 'Close anyway'),
      h(W.Button, { variant: 'primary' }, 'Keep open'))
  },
    h('div', { className: 'form-stack' },
      h('p', { className: 'm6-copy' },
        'Builderr has no connection to Kethra Hub. If you close now, the text you typed since the last save will be lost.')));

  return h(WorldWindow, {
    entry: true, current: 'Kethra IV', className: 'm6-window', sidebarFooter: h(M6SidebarFooter, { sync: local ? null : sync }),
    newEntryDisabled: relationsLocked, overlay: dialog
  },
    local && h(M6EntryNotice, {
      title: 'Kethra Reach moved to Kethra Hub',
      detail: 'This local world is read only.',
      className: 'm6-world-moved',
      action: h(W.Button, null, 'Open server world')
    }),
    h(DraftEntry, {
      header: {
        type: 'place', typeLabel: 'Place', name: 'Kethra IV', aliases: ['Kethra Prime'],
        meta: 'Last edited by ' + lastEdited + ', just now'
      },
      notice: notices[state],
      panel: h(M6EntryDetails, { fieldsLocked, relationsLocked })
    },
      h(PlanetProse),
      offline && h('p', null, 'The path down to the old docks is still lit at night.'),
      state === 'revision' && h('p', null, 'After dark, cargo crews use the upper road because the old docks are closed.')));
}
