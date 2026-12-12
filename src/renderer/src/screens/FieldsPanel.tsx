// The "Fields" section in the right column of the entry page (approved design
// "Entry page"): every Template Field of the Entry's type, then its Extra Fields,
// and the "+" for a new one. A click on a value edits it in place.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChoiceListInfo, EntryConnections, EntryDetail, EntryTypeInfo, EntryWithTypes, FieldDef, FieldValue, ReferenceConnections, RelationConnection, WorldTypes } from '../../../shared/api';
import { readNumber, type NumberProblem } from '../../../shared/validation';
import { api, codeOf, detailsOf } from '../api/client';
import { errorText, fieldLabel, formatNumber, formatNumberExact, optionLabel, t, typeLabel } from '../i18n/i18n';
import { Button, ConfirmDialog, MenuItem, useMenu } from '../ui/components';
import { AddConnectionDialog, ConnectionRow, EditConnectionDialog, type ConnectionContext } from './ConnectionsPanel';
import { FieldForm } from './FieldForm';

interface Props {
  worldId: string;
  entry: EntryDetail;
  type: EntryTypeInfo | undefined;
  catalog: WorldTypes;
  fields: FieldDef[];
  references: EntryConnections['references'] | undefined;
  connectionContext: ConnectionContext;
  onEntry: (entry: EntryDetail) => void;
  onBoth: (result: EntryWithTypes) => void;
}

export function visibleEntryFields(entry: EntryDetail, catalog: WorldTypes): FieldDef[] {
  return [...catalog.fields.filter((f) => f.typeId === entry.typeId), ...entry.extraFields];
}

export function FieldsPanel({ worldId, entry, type, catalog, fields, references, connectionContext, onEntry, onBoth }: Props) {
  const [adding, setAdding] = useState(false);
  const listOf = (f: FieldDef) => catalog.lists.find((l) => l.id === f.listId);
  const many = type ? typeLabel(type, type.name ? 'one' : 'few') : '';

  return (
    <section className="wb-fields text-ui">
      <h2 className="wb-section-title text-section">{t('entry.fieldsTitle')}</h2>
      {fields.length === 0 && !adding && <p className="entry-panel-empty">{t('entry.noFields')}</p>}
      {fields.length > 0 && (
        <dl className="wb-field-rows">
          {fields.map((f) => (
            <FieldRow
              key={f.id}
              worldId={worldId}
              entry={entry}
              field={f}
              list={listOf(f)}
              references={references?.[f.id]}
              connectionContext={connectionContext}
              onAllLabel={t('fieldMenu.showOnAll', { types: many })}
              onEntry={onEntry}
              onBoth={onBoth}
            />
          ))}
        </dl>
      )}
      {adding && type ? (
        <FieldForm
          worldId={worldId}
          type={type}
          fields={fields}
          onAllOfTypeLabel={t('fieldForm.onAllOfType', { types: many })}
          onCancel={() => setAdding(false)}
          onSubmit={async (input, onAllOfType) => {
            onBoth(await api.addEntryField(worldId, entry.id, { ...input, onAllOfType }));
            setAdding(false);
          }}
        />
      ) : (!connectionContext.readOnly || connectionContext.blocked) && (
        <div className="wb-add-row">
          <Button variant="ghost" size="sm" icon="plus" disabled={!type || connectionContext.blocked} onClick={() => setAdding(true)}>
            {t('fieldForm.addField')}
          </Button>
        </div>
      )}
    </section>
  );
}

// --- One row ---------------------------------------------------------------------------

interface RowProps {
  worldId: string;
  entry: EntryDetail;
  field: FieldDef;
  list: ChoiceListInfo | undefined;
  references: ReferenceConnections | undefined;
  connectionContext: ConnectionContext;
  onAllLabel: string;
  onEntry: (entry: EntryDetail) => void;
  onBoth: (result: EntryWithTypes) => void;
}

function FieldRow({ worldId, entry, field, list, references, connectionContext, onAllLabel, onEntry, onBoth }: RowProps) {
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<'name' | 'unit' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [addingReference, setAddingReference] = useState(false);
  const closeReferencePicker = useCallback(() => setAddingReference(false), []);
  const menu = useMenu();
  const extra = field.entryId !== null;
  const isReference = field.kind === 'reference';
  const value = entry.values[field.id];
  const hasValue = isReference ? Boolean(references?.current.length || references?.others.length) : value !== undefined;
  const label = fieldLabel(field);
  const addReferenceLabel = t('fieldValue.addReference', { name: label });
  const { baseType } = connectionContext;
  const { id, relationTypeId, direction } = field;

  const run = async (work: () => Promise<void>) => {
    try {
      await work();
      setError(null);
      return true;
    } catch (err) {
      setError(errorText(codeOf(err), detailsOf(err)));
      return false;
    }
  };
  const save = (v: FieldValue | null) => run(async () => onEntry(await api.setFieldValue(worldId, entry.id, field.id, v)));
  const pick = (action: () => void) => () => {
    menu.setOpen(false);
    action();
  };

  return (
    <div className={`wb-field-row field-row${extra ? ' is-extra' : ''}${isReference ? ' is-reference' : ''}`}>
      <dt className="wb-field-name text-ui">
        {renaming ? (
          <InlineText
            initial={renaming === 'name' ? label : field.unit}
            label={renaming === 'name' ? t('fieldMenu.rename') : t('fieldMenu.changeUnit')}
            onCancel={() => setRenaming(null)}
            onSave={async (text) => {
              const ok = await run(async () =>
                onEntry(await api.updateExtraField(worldId, entry.id, field.id, renaming === 'name' ? { name: text } : { unit: text })),
              );
              if (ok) setRenaming(null);
            }}
          />
        ) : (
          <span className="field-row-label">{label}</span>
        )}
        {!connectionContext.readOnly && isReference && hasValue && (
          <Button
            className="field-reference-add" variant="ghost" size="sm" icon="plus" iconOnly
            disabled={!baseType} onClick={() => setAddingReference(true)}
          >
            {addReferenceLabel}
          </Button>
        )}
      </dt>
      <dd className="wb-field-value">
        {isReference
          ? <ReferenceValue
              label={label}
              addLabel={addReferenceLabel}
              connections={references}
              context={connectionContext}
              onAdd={() => setAddingReference(true)}
            />
          : <ValueCell readOnly={connectionContext.readOnly} field={field} value={value} list={list} label={label} onSave={save} onTyping={() => setError(null)} />}
        {error && <p className="wb-field-error-text text-caption">{error}</p>}
      </dd>
      {extra && !connectionContext.readOnly && (
        <div className="menu-anchor field-row-menu" ref={menu.ref}>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            icon="more"
            aria-haspopup="menu"
            aria-expanded={menu.open}
            onClick={() => menu.setOpen(!menu.open)}
          >
            {t('fieldMenu.more', { name: label })}
          </Button>
          {menu.open && (
            <div className="menu menu-end" role="menu">
              <MenuItem icon="feather" onSelect={pick(() => setRenaming('name'))}>
                {t('fieldMenu.rename')}
              </MenuItem>
              {field.kind === 'number' && (
                <MenuItem icon="feather" onSelect={pick(() => setRenaming('unit'))}>
                  {t('fieldMenu.changeUnit')}
                </MenuItem>
              )}
              <MenuItem icon="up" onSelect={pick(() => void run(async () => onBoth(await api.promoteExtraField(worldId, entry.id, field.id))))}>
                {onAllLabel}
              </MenuItem>
              <div className="menu-sep" />
              <MenuItem
                icon="trash"
                onSelect={pick(() =>
                  !hasValue
                    ? void run(async () => onEntry(await api.deleteExtraField(worldId, entry.id, field.id)))
                    : setConfirmDelete(true),
                )}
              >
                {t('fieldMenu.delete')}
              </MenuItem>
            </div>
          )}
        </div>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title={t('settings.deleteFieldTitle', { name: label })}
          body={t(isReference ? 'fieldValue.deleteReferenceBody' : 'fieldValue.deleteExtraBody')}
          confirm={t('settings.delete')}
          cancel={t('settings.cancel')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            void run(async () => onEntry(await api.deleteExtraField(worldId, entry.id, field.id)));
          }}
        />
      )}
      {addingReference && baseType && relationTypeId && direction && (
        <AddConnectionDialog
          {...connectionContext} baseType={baseType} reference={{ id, label, relationTypeId, direction }} onClose={closeReferencePicker}
        />
      )}
    </div>
  );
}

// --- The value ---------------------------------------------------------------------------

function ReferenceValue({ label, addLabel, connections, context, onAdd }: {
  label: string;
  addLabel: string;
  connections: ReferenceConnections | undefined;
  context: ConnectionContext;
  onAdd: () => void;
}) {
  const [editing, setEditing] = useState<RelationConnection | null>(null);
  const closeEdit = useCallback(() => setEditing(null), []);

  if (!connections || (!connections.current.length && !connections.others.length)) {
    if (context.readOnly) return <span className="wb-field-empty">{t('fieldValue.empty')}</span>;
    return (
      <button type="button" className="field-value-button" aria-label={addLabel} title={addLabel} disabled={!context.baseType} onClick={onAdd}>
        <span className="wb-field-empty">{t('fieldValue.empty')}</span>
      </button>
    );
  }

  const row = (connection: RelationConnection, secondary = false) => (
    <ConnectionRow
      key={connection.relation.id}
      connection={connection}
      inField
      secondary={secondary}
      worldTime={context.worldTime}
      baseType={context.baseTypes.get(connection.entry.id)}
      onOpenEntry={context.onOpenEntry}
      onEdit={context.readOnly ? undefined : () => setEditing(connection)}
    />
  );
  return (
    <>
      <ul className="connection-list wb-ref-list">
        {connections.current.map((connection) => row(connection))}
        {connections.others.map((connection) => row(connection, true))}
      </ul>
      {editing && <EditConnectionDialog {...context} label={label} name={editing.entry.name} relation={editing.relation} onClose={closeEdit} />}
    </>
  );
}

interface ValueProps {
  readOnly?: boolean;
  field: FieldDef;
  value: FieldValue | undefined;
  list: ChoiceListInfo | undefined;
  label: string;
  onSave: (value: FieldValue | null) => Promise<boolean>;
  onTyping: () => void;
}

function ValueCell({ readOnly, field, value, list, label, onSave, onTyping }: ValueProps) {
  if (field.kind === 'boolean' || field.kind === 'choice') return <PickValue readOnly={readOnly} field={field} value={value} list={list} label={label} onSave={onSave} />;
  return <TypedValue readOnly={readOnly} field={field} value={value} label={label} onSave={onSave} onTyping={onTyping} />;
}

/** Text and numbers: the value is a button; a click turns it into a box. Enter or clicking away saves, Escape cancels. */
function TypedValue({ readOnly, field, value, label, onSave, onTyping }: Omit<ValueProps, 'list'>) {
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<NumberProblem | null>(null);
  const isNumber = field.kind === 'number';

  const shown = value === undefined ? null : isNumber ? formatNumber(value as number) : String(value);

  if (readOnly) return shown === null ? <span className="wb-field-empty">{t('fieldValue.empty')}</span>
    : <span className={isNumber ? 'wb-number' : 'field-value-text'}>{shown}{isNumber && field.unit && <span className="field-unit"> {field.unit}</span>}</span>;

  if (draft === null)
    return (
      <button
        type="button"
        className="field-value-button"
        aria-label={t('fieldValue.edit', { name: label })}
        // A number starts in the authors' format without rounding, so saving it unchanged keeps it exactly.
        onClick={() => setDraft(value === undefined ? '' : isNumber ? formatNumberExact(value as number) : String(value))}
      >
        {shown === null ? (
          <span className="wb-field-empty">{t('fieldValue.empty')}</span>
        ) : (
          <span className={isNumber ? 'wb-number' : 'field-value-text'}>
            {shown}
            {isNumber && field.unit && <span className="field-unit"> {field.unit}</span>}
          </span>
        )}
      </button>
    );

  const commit = async () => {
    const text = draft.trim();
    let next: FieldValue | null = text === '' ? null : text;
    if (isNumber && text !== '') {
      const r = readNumber(text);
      if ('error' in r) return setProblem(r.error);
      next = r.value;
    }
    if (await onSave(next)) setDraft(null);
  };

  // While typing, show what the number will be read as, so "1.200" vs "1,200" cannot go wrong unnoticed.
  const read = isNumber && draft.trim() !== '' ? readNumber(draft) : null;
  const preview = read && 'value' in read ? formatNumberExact(read.value) : null;

  return (
    <div className="field-edit">
      <InlineText
        initial={draft}
        label={label}
        invalid={problem !== null}
        suffix={isNumber ? field.unit : undefined}
        onChange={(text) => {
          setDraft(text);
          setProblem(null);
          onTyping();
        }}
        onCancel={() => {
          setDraft(null);
          setProblem(null);
          onTyping();
        }}
        onSave={() => void commit()}
      />
      {problem !== null ? (
        <p className="wb-field-error-text text-caption">
          {t(problem === 'number_decimal_point' ? 'fieldValue.numberDecimalPoint' : 'fieldValue.numberInvalid')}
        </p>
      ) : (
        preview !== null && (
          <p className="field-number-preview text-caption wb-number" aria-live="polite">
            {t('fieldValue.numberPreview', { value: preview })}
            {field.unit && ` ${field.unit}`}
          </p>
        )
      )}
    </div>
  );
}

/** Yes/no and choices: the value opens a small menu. Several choices keep the menu open. */
function PickValue({ readOnly, field, value, list, label, onSave }: Omit<ValueProps, 'onTyping'>) {
  const menu = useMenu();
  const chosen = Array.isArray(value) ? value : [];

  let shown: string | null = null;
  if (field.kind === 'boolean' && value !== undefined) shown = value ? t('fieldValue.yes') : t('fieldValue.no');
  if (field.kind === 'choice' && chosen.length > 0) {
    shown = (list?.options ?? [])
      .filter((o) => chosen.includes(o.id))
      .map(optionLabel)
      .join(', ');
  }

  if (readOnly) return shown === null ? <span className="wb-field-empty">{t('fieldValue.empty')}</span>
    : <span className="field-value-text">{shown}</span>;

  const choose = async (next: FieldValue | null, close: boolean) => {
    if (close) menu.setOpen(false);
    await onSave(next);
  };

  return (
    <div className="menu-anchor" ref={menu.ref}>
      <button
        type="button"
        className="field-value-button"
        aria-label={t('fieldValue.edit', { name: label })}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        onClick={() => menu.setOpen(!menu.open)}
      >
        {shown === null ? <span className="wb-field-empty">{t('fieldValue.empty')}</span> : <span className="field-value-text">{shown}</span>}
      </button>
      {menu.open && (
        <div className="menu field-menu wb-scroll" role="menu" aria-label={label}>
          {field.kind === 'boolean' ? (
            <>
              <MenuItem single checked={value === true} onSelect={() => void choose(true, true)}>
                {t('fieldValue.yes')}
              </MenuItem>
              <MenuItem single checked={value === false} onSelect={() => void choose(false, true)}>
                {t('fieldValue.no')}
              </MenuItem>
            </>
          ) : (
            <>
              {(list?.options ?? []).length === 0 && <p className="menu-note text-caption">{t('fieldValue.noOptions')}</p>}
              {(list?.options ?? []).map((o) => {
                const on = chosen.includes(o.id);
                return (
                  <MenuItem
                    key={o.id}
                    single={!field.multiple}
                    checked={on}
                    onSelect={() =>
                      void (field.multiple
                        ? choose(on ? chosen.filter((x) => x !== o.id) : [...chosen, o.id], false)
                        : choose(on ? null : [o.id], true))
                    }
                  >
                    {optionLabel(o)}
                  </MenuItem>
                );
              })}
            </>
          )}
          {value !== undefined && (
            <>
              <div className="menu-sep" />
              <MenuItem icon="x" onSelect={() => void choose(null, true)}>
                {t('fieldValue.clear')}
              </MenuItem>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// --- Small text box used for values and names ------------------------------------------------

interface InlineProps {
  initial: string;
  label: string;
  invalid?: boolean;
  suffix?: string;
  onChange?: (text: string) => void;
  onSave: (text: string) => void;
  onCancel: () => void;
}

/** A box that saves on Enter and on clicking away, and cancels on Escape. */
export function InlineText({ initial, label, invalid, suffix, onChange, onSave, onCancel }: InlineProps) {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.select();
  }, []);

  const finish = (save: boolean) => {
    if (done.current) return;
    if (save) onSave(text);
    else {
      done.current = true;
      onCancel();
    }
  };

  return (
    <div className={`wb-input wb-input-sm text-ui inline-text${invalid ? ' is-invalid' : ''}`}>
      <input
        ref={ref}
        value={text}
        aria-label={label}
        aria-invalid={invalid || undefined}
        onChange={(e) => {
          setText(e.target.value);
          onChange?.(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
          }
          if (e.key === 'Escape') {
            e.stopPropagation();
            finish(false);
          }
        }}
        onBlur={() => finish(true)}
      />
      {suffix && <span className="wb-input-icon text-ui">{suffix}</span>}
    </div>
  );
}
