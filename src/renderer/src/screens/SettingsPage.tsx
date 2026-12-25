// Settings for this installation and the open World, shown in place of the entry page.

import { useState } from 'react';
import type { AppearancePreferences } from '../../../shared/accent-colors';
import {
  BASE_TYPES,
  NEW_ENTRY_CANON_STATUSES,
  type NewEntryCanonStatus,
  type BaseType,
  type BuiltinList,
  type ChoiceListInfo,
  type EntrySummary,
  type EntryTypeInfo,
  type FieldDef,
  type WorldInfo,
  type WorldTypes,
} from '../../../shared/api';
import { formatWorldDate } from '../../../shared/calendar';
import { checkLabel } from '../../../shared/validation';
import { api } from '../api/client';
import { errorText, fieldLabel, optionLabel, t, typeLabel, type TextKey } from '../i18n/i18n';
import { Button, ConfirmDialog, Input, MenuItem, TypeIcon, useMenu } from '../ui/components';
import { AiAccessSettingsPanel } from './AiAccessSettings';
import { AppUpdateSettings } from './AppUpdates';
import { AppearanceSettings } from './AppearanceSettings';
import { FieldForm } from './FieldForm';
import { InlineText } from './FieldsPanel';
import { RelationSettings } from './RelationSettings';
import { moved, MoveButtons, NewNameForm, useTypesChange } from './settings-parts';
import { useWorldForm, WorldFormFields } from './WorldForm';

type SettingsTab = 'ai' | 'general' | 'world' | 'types' | 'relations' | BuiltinList;

const TAB_GROUPS: Array<{ label: TextKey; tabs: Array<[SettingsTab, TextKey]> }> = [
  { label: 'settings.appGroup', tabs: [['general', 'settings.tabGeneral'], ['ai', 'ai.title']] },
  { label: 'settings.worldGroup', tabs: [
    ['world', 'settings.tabWorld'],
    ['types', 'settings.tabTypes'],
    ['relations', 'settings.tabRelations'],
    ['place-kind', 'settings.tabPlaceKinds'],
    ['organization-category', 'settings.tabCategories'],
  ] },
];

interface Props {
  reader: boolean;
  connectionsRevision: number;
  world: WorldInfo;
  catalog: WorldTypes;
  entries: EntrySummary[];
  appearance: AppearancePreferences;
  onAppearance: (patch: Partial<AppearancePreferences>) => Promise<void>;
  onWorld: (world: WorldInfo) => void;
  onTypes: (types: WorldTypes) => void;
  onClose: () => void;
}

export function SettingsPage({ reader, connectionsRevision, world, catalog, entries, appearance, onAppearance, onWorld, onTypes, onClose }: Props) {
  const [tab, setTab] = useState<SettingsTab>('general');
  return (
    <div className="settings">
      <header className="settings-head">
        <h1 className="text-title settings-title">{t('settings.title')}</h1>
        <Button variant="ghost" size="sm" iconOnly icon="x" onClick={onClose}>
          {t('settings.close')}
        </Button>
      </header>
      <div className="settings-layout">
        <div className="settings-tabs" role="tablist" aria-label={t('settings.title')} aria-orientation="vertical">
          {TAB_GROUPS.map(({ label, tabs }) => (
            <div key={label} role="group" aria-labelledby={label} className="settings-tab-group">
              <span id={label} className="settings-tab-label text-label">{t(label)}</span>
              {tabs.map(([id, name]) => (
                <button type="button" key={id} id={`settings-tab-${id}`} role="tab"
                  aria-selected={tab === id} aria-controls="settings-panel" className="wb-side-row settings-tab text-ui"
                  onClick={() => setTab(id)}>
                  {t(name)}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className={tab === 'general' || tab === 'ai' ? 'settings-general' : undefined} id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`}>
          {tab === 'general' && <>
            <AppUpdateSettings />
            <AppearanceSettings canonStatusEnabled={world.canonStatusEnabled} appearance={appearance} onSave={onAppearance} />
          </>}
          {tab === 'ai' && <AiAccessSettingsPanel />}
          {tab === 'world' && (reader ? <WorldValues world={world} /> : <WorldSettings world={world} onSaved={onWorld} />)}
          {tab === 'types' && <TypeSettings reader={reader} worldId={world.id} catalog={catalog} entries={entries} onTypes={onTypes} onOpenList={setTab} />}
          {tab === 'relations' && <RelationSettings reader={reader} revision={reader ? connectionsRevision : 0} worldId={world.id} />}
          {(tab === 'place-kind' || tab === 'organization-category') && (
            <div className="settings-narrow">
              <p className="settings-intro text-ui">{t(tab === 'place-kind' ? 'settings.placeKindsIntro' : 'settings.categoriesIntro')}</p>
              {reader ? <ul className="settings-field-list text-ui">
                {catalog.lists.find(l => l.builtin === tab)?.options.map(o => <li className="settings-read-field" key={o.id}>{optionLabel(o)}</li>)}
              </ul> : <OptionsEditor worldId={world.id} list={catalog.lists.find((l) => l.builtin === tab)} onTypes={onTypes} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- World ---------------------------------------------------------------------------------

function WorldValues({ world }: { world: WorldInfo }) {
  const yesNo = (value: boolean) => t(value ? 'fieldValue.yes' : 'fieldValue.no');
  const row = (label: TextKey, value: string) => <div className="settings-row text-ui">
    <dt className="settings-row-label">{t(label)}</dt><dd className="settings-row-value">{value}</dd>
  </div>;
  return <div className="settings-general">
    <section className="settings-section">
      <h2 className="text-section">{t('settings.worldGroup')}</h2>
      <dl>
        {row('worldForm.nameLabel', world.name)}
        {row('worldForm.presentLabel', formatWorldDate(world.present))}
        {row('worldForm.eraSuffixLabel', world.eraSuffix)}
        {row('server.server', world.remote?.address ?? '')}
        {row('ai.allow', yesNo(world.allowAiAccess))}
      </dl>
    </section>
    <section className="settings-section">
      <h2 className="text-section">{t('canonStatus.label')}</h2>
      <dl>
        {row('canonStatus.use', yesNo(world.canonStatusEnabled))}
        {world.canonStatusEnabled && row('canonStatus.newEntries', t(`canonStatus.${world.newEntryCanonStatus}`))}
      </dl>
    </section>
  </div>;
}

function WorldSettings({ world, onSaved }: { world: WorldInfo; onSaved: (w: WorldInfo) => void }) {
  const [allowAiAccess, setAllowAiAccess] = useState<boolean | undefined>();
  const [canonStatusEnabled, setCanonStatusEnabled] = useState<boolean>();
  const [newEntryCanonStatus, setNewEntryCanonStatus] = useState<NewEntryCanonStatus>();
  const usesCanonStatus = canonStatusEnabled ?? world.canonStatusEnabled;
  const canManage = !world.remote || world.remote.canManageMembers;
  const [saved, setSaved] = useState(false);
  const { fields, formError, busy, submit } = useWorldForm({
    name: world.name, eraSuffix: world.eraSuffix, present: formatWorldDate(world.present),
  }, async (values) => {
    onSaved(await api.updateWorld(world.id, {
      ...values, allowAiAccess: canManage ? allowAiAccess : undefined, canonStatusEnabled, newEntryCanonStatus,
    }));
    setAllowAiAccess(undefined);
    setCanonStatusEnabled(undefined);
    setNewEntryCanonStatus(undefined);
    setSaved(true);
  });

  return (
    <form
      className="settings-narrow form-stack"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <WorldFormFields
        {...fields}
        onChange={(values) => {
          fields.onChange(values);
          setSaved(false);
        }}
      />
      <div className="wb-field">
        <span className="wb-field-label text-label">{t(world.remote ? 'server.server' : 'worldSettings.folderLabel')}</span>
        <div className="form-path">
          <span className="form-path-text text-ui" title={world.path}>
            {world.remote?.address ?? world.path}
          </span>
          {window.wb && world.path && (
            <Button size="sm" onClick={() => window.wb?.showFolder(world.path)}>
              {t('worldSettings.showFolder')}
            </Button>
          )}
        </div>
        {world.path && <div className="wb-field-hint text-caption">{t('worldSettings.folderHint')}</div>}
      </div>
      <div className="wb-field">
        <label className="check text-ui">
          <input type="checkbox" role="switch" className="update-switch" disabled={!canManage || busy}
            checked={allowAiAccess ?? world.allowAiAccess} aria-describedby="ai-world-hint"
            onChange={(event) => {
              setAllowAiAccess(event.target.checked);
              setSaved(false);
            }} />
          {t('ai.allow')}
        </label>
        <div id="ai-world-hint" className="wb-field-hint text-caption">
          {t('ai.agreement')} {!canManage && t('ai.manager')}
        </div>
      </div>
      <div className="canon-world-settings">
        <label className="check text-ui">
          <input type="checkbox" role="switch" className="update-switch" checked={usesCanonStatus} disabled={busy || !!world.moved}
            aria-describedby="canon-world-hint" onChange={(event) => {
              setCanonStatusEnabled(event.currentTarget.checked);
              setSaved(false);
            }} />
          {t('canonStatus.use')}
        </label>
        <div id="canon-world-hint" className="wb-field-hint text-label">{t('canonStatus.worldHint')}</div>
        {usesCanonStatus && <label className="canon-world-default text-ui">
          {t('canonStatus.newEntries')}
          <select className="wb-input text-ui connection-select" value={newEntryCanonStatus ?? world.newEntryCanonStatus}
            disabled={busy || !!world.moved} onChange={(event) => {
              const next = NEW_ENTRY_CANON_STATUSES.find((status) => status === event.currentTarget.value);
              if (next) setNewEntryCanonStatus(next);
              setSaved(false);
            }}>
            {NEW_ENTRY_CANON_STATUSES.map((status) => <option key={status} value={status}>{t(`canonStatus.${status}`)}</option>)}
          </select>
        </label>}
      </div>
      {formError && <p className="form-error text-caption">{formError}</p>}
      <div className="settings-actions">
        {saved && <span className="settings-saved text-caption">{t('settings.saved')}</span>}
        <Button variant="primary" type="submit" disabled={busy}>
          {t('worldSettings.save')}
        </Button>
      </div>
    </form>
  );
}

// --- Types and templates ------------------------------------------------------------------------

interface TypeSettingsProps {
  worldId: string;
  catalog: WorldTypes;
  entries: EntrySummary[];
  onTypes: (types: WorldTypes) => void;
  onOpenList: (tab: SettingsTab) => void;
}

function TypeSettings({ reader, worldId, catalog, entries, onTypes, onOpenList }: TypeSettingsProps & { reader: boolean }) {
  const [selectedId, setSelectedId] = useState<string>(catalog.types[0]?.id ?? 'character');
  const [creating, setCreating] = useState(false);
  const selected = catalog.types.find((ty) => ty.id === selectedId) ?? catalog.types[0];
  const count = (typeId: string) => entries.filter((e) => e.typeId === typeId).length;

  return (
    <div className="settings-types">
      <div className="settings-type-list">
        <p className="settings-intro text-ui">{t('settings.typesIntro')}</p>
        <div className="settings-type-rows text-ui">
          {catalog.types.map((ty) => (
            <button
              type="button"
              key={ty.id}
              className={`wb-side-row${ty.name ? ' settings-type-own' : ''}${ty.id === selected?.id ? ' is-selected' : ''}`}
              aria-current={ty.id === selected?.id ? 'true' : undefined}
              onClick={() => {
                setSelectedId(ty.id);
                setCreating(false);
              }}
            >
              <TypeIcon type={ty.baseType} />
              <span className="wb-side-label">{typeLabel(ty)}</span>
              <span className="wb-side-count text-caption">{count(ty.id)}</span>
            </button>
          ))}
        </div>
        {reader ? null : creating ? (
          <NewTypeForm
            onCancel={() => setCreating(false)}
            onCreate={async (name, baseType) => {
              const next = await api.createType(worldId, { name, baseType });
              onTypes(next);
              const made = next.types.find((ty) => ty.name !== null && ty.name === name.trim());
              if (made) setSelectedId(made.id);
              setCreating(false);
            }}
          />
        ) : (
          <div className="wb-add-row">
            <Button variant="ghost" size="sm" icon="plus" onClick={() => setCreating(true)}>
              {t('settings.newType')}
            </Button>
          </div>
        )}
      </div>
      {selected && reader && <section className="settings-template text-ui">
        <h2 className="text-ui-strong">{typeLabel(selected)}</h2>
        <p className="settings-template-meta text-caption">{selected.name
          ? t('settings.basedOn', { type: t(`types.${selected.baseType}.one` as TextKey) }) : t('settings.baseTypeNote')}</p>
        {catalog.fields.filter(f => f.typeId === selected.id).map(field => {
          const list = catalog.lists.find(l => l.id === field.listId);
          return <div className="settings-read-field" key={field.id}>
            {fieldLabel(field)}
            <p className="settings-template-meta text-caption">{kindText(field, list)}</p>
            {list?.options.map(optionLabel).join(t('app.listSeparator'))}
          </div>;
        })}
      </section>}
      {selected && !reader && (
        <TemplateEditor
          key={selected.id}
          worldId={worldId}
          type={selected}
          catalog={catalog}
          onTypes={onTypes}
          onOpenList={onOpenList}
          onDeleted={() => setSelectedId(selected.baseType)}
        />
      )}
    </div>
  );
}

function NewTypeForm({ onCreate, onCancel }: { onCreate: (name: string, base: BaseType) => Promise<void>; onCancel: () => void }) {
  const [base, setBase] = useState<BaseType>('character');
  return (
    <NewNameForm
      title={t('settings.newTypeTitle')}
      label={t('settings.typeNameLabel')}
      placeholder={t('settings.typeNamePlaceholder')}
      submitLabel={t('settings.createType')}
      onSubmit={(name) => onCreate(name, base)}
      onCancel={onCancel}
    >
      <div className="wb-field" role="radiogroup" aria-label={t('settings.baseTypeLabel')}>
        <span className="wb-field-label text-label">{t('settings.baseTypeLabel')}</span>
        <div className="kind-grid kind-grid-2">
          {BASE_TYPES.map((b) => (
            <button type="button" key={b} role="radio" aria-checked={b === base} className="type-option text-ui" onClick={() => setBase(b)}>
              <TypeIcon type={b} />
              <span>{t(`types.${b}.one` as TextKey)}</span>
            </button>
          ))}
        </div>
      </div>
    </NewNameForm>
  );
}

interface TemplateProps {
  worldId: string;
  type: EntryTypeInfo;
  catalog: WorldTypes;
  onTypes: (types: WorldTypes) => void;
  onOpenList: (tab: SettingsTab) => void;
  onDeleted: () => void;
}

function TemplateEditor({ worldId, type, catalog, onTypes, onOpenList, onDeleted }: TemplateProps) {
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { problem: error, run } = useTypesChange(onTypes);
  const fields = catalog.fields.filter((f) => f.typeId === type.id);
  const own = type.name !== null;

  return (
    <section className="settings-template" aria-label={typeLabel(type)}>
      <div className="settings-template-head">
        <TypeIcon type={type.baseType} size={20} />
        {renaming ? (
          <InlineText
            initial={typeLabel(type)}
            label={t('settings.renameType')}
            onCancel={() => setRenaming(false)}
            onSave={async (name) => {
              if (await run(() => api.renameType(worldId, type.id, name))) setRenaming(false);
            }}
          />
        ) : (
          <h2 className="text-title settings-template-title">{typeLabel(type)}</h2>
        )}
        {own && !renaming && (
          <div className="settings-template-actions">
            <Button variant="ghost" size="sm" icon="feather" onClick={() => setRenaming(true)}>
              {t('settings.renameType')}
            </Button>
            <Button variant="ghost" size="sm" icon="trash" onClick={() => setConfirmDelete(true)}>
              {t('settings.deleteType')}
            </Button>
          </div>
        )}
      </div>
      <p className="settings-template-meta text-caption">
        {own ? t('settings.basedOn', { type: t(`types.${type.baseType}.one` as TextKey) }) : t('settings.baseTypeNote')}
      </p>
      {error && <p className="form-error text-caption settings-error">{error}</p>}

      <h3 className="wb-section-title text-section settings-template-label">{t('settings.templateTitle')}</h3>
      {fields.length === 0 && !adding && <p className="entry-panel-empty">{t('settings.templateEmpty')}</p>}
      <ul className="settings-field-list">
        {fields.map((f, i) => (
          <TemplateFieldRow
            key={f.id}
            worldId={worldId}
            type={type}
            field={f}
            list={catalog.lists.find((l) => l.id === f.listId)}
            index={i}
            count={fields.length}
            onMove={(step) => void run(() => api.reorderTemplate(worldId, type.id, moved(fields, i, step)))}
            run={run}
            onOpenList={onOpenList}
          />
        ))}
      </ul>
      {adding ? (
        <div className="settings-add-field">
          <FieldForm
            worldId={worldId}
            type={type}
            fields={fields}
            onCancel={() => setAdding(false)}
            onSubmit={async (input) => {
              onTypes(await api.addTemplateField(worldId, type.id, input));
              setAdding(false);
            }}
          />
        </div>
      ) : (
        <div className="wb-add-row">
          <Button variant="ghost" size="sm" icon="plus" onClick={() => setAdding(true)}>
            {t('fieldForm.addField')}
          </Button>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('settings.deleteTypeTitle', { name: typeLabel(type) })}
          body={t('settings.deleteTypeBody')}
          confirm={t('settings.delete')}
          cancel={t('settings.cancel')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setConfirmDelete(false);
            if (await run(() => api.deleteType(worldId, type.id))) onDeleted();
          }}
        />
      )}
    </section>
  );
}

interface FieldRowProps {
  worldId: string;
  type: EntryTypeInfo;
  field: FieldDef;
  list: ChoiceListInfo | undefined;
  index: number;
  count: number;
  onMove: (step: number) => void;
  run: (work: () => Promise<WorldTypes>) => Promise<boolean>;
  onOpenList: (tab: SettingsTab) => void;
}

function kindText(field: FieldDef, list: ChoiceListInfo | undefined): string {
  if (field.kind === 'number' && field.unit) return t('settings.kindNumberUnit', { unit: field.unit });
  if (field.kind === 'choice' && list?.builtin)
    return t('settings.kindChoiceFrom', { list: t(list.builtin === 'place-kind' ? 'settings.tabPlaceKinds' : 'settings.tabCategories') });
  if (field.kind === 'choice' && field.multiple) return t('settings.kindChoiceSeveral');
  return t(`fieldKinds.${field.kind}` as TextKey);
}

function TemplateFieldRow({ worldId, type, field, list, index, count, onMove, run, onOpenList }: FieldRowProps) {
  const [editing, setEditing] = useState<'name' | 'unit' | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menu = useMenu();
  const { pick } = menu;
  const label = fieldLabel(field);

  return (
    <li className="settings-field">
      <div className="settings-field-row">
        <div className="settings-field-text">
          {editing ? (
            <InlineText
              initial={editing === 'name' ? label : field.unit}
              label={editing === 'name' ? t('fieldMenu.rename') : t('fieldMenu.changeUnit')}
              onCancel={() => setEditing(null)}
              onSave={async (text) => {
                if (await run(() => api.updateTemplateField(worldId, field.id, editing === 'name' ? { name: text } : { unit: text }))) setEditing(null);
              }}
            />
          ) : (
            <span className="settings-field-name text-ui">{label}</span>
          )}
          <span className="settings-field-kind text-caption">{kindText(field, list)}</span>
        </div>
        <div className="settings-field-actions">
          <MoveButtons name={label} index={index} count={count} onMove={onMove} />
          <div className="menu-anchor" ref={menu.ref}>
            <Button variant="ghost" size="sm" iconOnly icon="more" aria-haspopup="menu" aria-expanded={menu.open} onClick={() => menu.setOpen(!menu.open)}>
              {t('fieldMenu.more', { name: label })}
            </Button>
            {menu.open && (
              <div className="menu menu-end" role="menu">
                <MenuItem icon="feather" onSelect={pick(() => setEditing('name'))}>
                  {t('fieldMenu.rename')}
                </MenuItem>
                {field.kind === 'number' && (
                  <MenuItem icon="feather" onSelect={pick(() => setEditing('unit'))}>
                    {t('fieldMenu.changeUnit')}
                  </MenuItem>
                )}
                {field.kind === 'choice' && (
                  <MenuItem
                    icon="chevron-down"
                    onSelect={pick(() => (list?.builtin ? onOpenList(list.builtin) : setOptionsOpen(!optionsOpen)))}
                  >
                    {t('fieldMenu.editOptions')}
                  </MenuItem>
                )}
                <div className="menu-sep" />
                <MenuItem icon="trash" onSelect={pick(() => setConfirmDelete(true))}>
                  {t('fieldMenu.delete')}
                </MenuItem>
              </div>
            )}
          </div>
        </div>
      </div>
      {optionsOpen && list && !list.builtin && (
        <div className="settings-field-options">
          <OptionsEditor worldId={worldId} list={list} onTypes={(ty) => void run(async () => ty)} />
        </div>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title={t('settings.deleteFieldTitle', { name: label })}
          body={t(field.kind === 'reference' ? 'settings.deleteReferenceFieldBody' : 'settings.deleteFieldBody', { type: typeLabel(type) })}
          confirm={t('settings.delete')}
          cancel={t('settings.cancel')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            void run(() => api.deleteTemplateField(worldId, field.id));
          }}
        />
      )}
    </li>
  );
}

// --- Options of a choice list --------------------------------------------------------------------

interface OptionsProps {
  worldId: string;
  list: ChoiceListInfo | undefined;
  onTypes: (types: WorldTypes) => void;
}

function OptionsEditor({ worldId, list, onTypes }: OptionsProps) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; label: string } | null>(null);
  const { problem: error, setProblem: setError, run } = useTypesChange(onTypes);
  if (!list) return null;

  const add = async () => {
    const problem = checkLabel(draft);
    if (problem) return setError(errorText(problem === 'name_required' ? 'option_required' : problem));
    if (await run(() => api.addOption(worldId, list.id, draft))) setDraft('');
  };

  return (
    <div className="options-editor text-ui">
      {list.options.length === 0 && <p className="entry-panel-empty">{t('settings.optionsEmpty')}</p>}
      <ul className="settings-field-list">
        {list.options.map((o, i) => {
          const label = optionLabel(o);
          return (
            <li className="settings-field" key={o.id}>
              <div className="settings-field-row">
                <div className="settings-field-text">
                  {editing === o.id ? (
                    <InlineText
                      initial={label}
                      label={t('settings.renameOption', { name: label })}
                      onCancel={() => setEditing(null)}
                      onSave={async (name) => {
                        if (await run(() => api.renameOption(worldId, list.id, o.id, name))) setEditing(null);
                      }}
                    />
                  ) : (
                    <button type="button" className="option-name text-ui" title={t('settings.renameOption', { name: label })} onClick={() => setEditing(o.id)}>
                      {label}
                    </button>
                  )}
                </div>
                <div className="settings-field-actions">
                  <MoveButtons name={label} index={i} count={list.options.length}
                    onMove={(step) => void run(() => api.reorderOptions(worldId, list.id, moved(list.options, i, step)))} />
                  <Button variant="ghost" size="sm" iconOnly icon="trash" onClick={() => setDeleting({ id: o.id, label })}>
                    {t('settings.deleteOption', { name: label })}
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <form
        className="options-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input
          size="sm"
          className="form-grow"
          placeholder={t('settings.optionPlaceholder')}
          aria-label={t('settings.addOption')}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
        />
        <Button size="sm" icon="plus" type="submit">
          {t('settings.addOption')}
        </Button>
      </form>
      {error && <p className="wb-field-error-text text-caption">{error}</p>}
      {deleting && (
        <ConfirmDialog
          title={t('settings.deleteOptionTitle', { name: deleting.label })}
          body={t('settings.deleteOptionBody')}
          confirm={t('settings.delete')}
          cancel={t('settings.cancel')}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            const id = deleting.id;
            setDeleting(null);
            void run(() => api.deleteOption(worldId, list.id, id));
          }}
        />
      )}
    </div>
  );
}
