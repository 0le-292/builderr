// Settings tab "Relations": Relation Groups with their Relation Types (M2.1, ADR 0005).
// Laid out like "Types and templates": groups on the left, the chosen group's types on the right.
// Every rule is checked by the server; this page only shows what it answers.

import { useEffect, useState } from 'react';
import {
  BASE_TYPES,
  type BaseType,
  type NewRelationTypeInput,
  type ReferenceFieldConflict,
  type RelationGroupInfo,
  type RelationRef,
  type RelationTypeInfo,
  type WorldRelationTypes,
} from '../../../shared/api';
import { checkLabel } from '../../../shared/validation';
import { api, ApiError, codeOf } from '../api/client';
import { errorText, fieldLabel, relationGroupLabel, relationLabel, t, typeLabel, type TextKey } from '../i18n/i18n';
import { Button, Checkbox, ConfirmDialog, Input, MenuItem, TypeIcon, useMenu } from '../ui/components';
import { InlineText } from './FieldsPanel';

/** The error text and any Relations or Reference Fields affected by a rule change. */
interface Problem {
  text: string;
  conflicts: RelationRef[];
  fieldConflicts: ReferenceFieldConflict[];
}

function problemOf(err: unknown): Problem {
  const { conflicts = [], fieldConflicts = [] } = err instanceof ApiError ? err.details : {};
  const text = conflicts.length > 0 ? t('settings.conflictsIntro')
    : fieldConflicts.length > 0 ? t('settings.fieldConflictsIntro')
    : errorText(codeOf(err));
  return { text, conflicts, fieldConflicts };
}

/** "parent of / child of" or, for two-way types, "allied with". */
function typeName(type: RelationTypeInfo): string {
  return type.directed
    ? t('settings.typeLabels', { forward: relationLabel(type, 'forward'), backward: relationLabel(type, 'backward') })
    : relationLabel(type, 'forward');
}

function typeList(types: BaseType[]): string {
  if (types.length === BASE_TYPES.length) return t('settings.allTypes');
  if (types.length === BASE_TYPES.length - 1 && !types.includes('note')) return t('settings.allButNotes');
  return types.map((b) => t(`types.${b}.one` as TextKey)).join(', ');
}

/** "Character → Organization, State · no circles · 3 connections" */
function typeCaption(type: RelationTypeInfo): string {
  const parts = [
    type.directed
      ? t('settings.typesArrow', { source: typeList(type.sourceTypes), target: typeList(type.targetTypes) })
      : t('settings.twoWayBetween', { types: typeList(type.sourceTypes) }),
  ];
  if (type.noCycles) parts.push(t('settings.ruleNoCycles'));
  if (type.singleTarget) parts.push(t('settings.ruleSingleTarget'));
  if (type.relationCount > 0)
    parts.push(type.relationCount === 1 ? t('settings.connectionsOne') : t('settings.connectionsMany', { count: type.relationCount }));
  return parts.join(t('settings.captionSeparator'));
}

export function RelationSettings({ worldId }: { worldId: string }) {
  const [data, setData] = useState<WorldRelationTypes | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    api.relationTypes(worldId).then(setData, (err) => setLoadError(errorText(codeOf(err))));
  }, [worldId]);

  if (loadError) return <p className="form-error text-caption">{loadError}</p>;
  if (!data) return null;
  const selected = data.groups.find((g) => g.id === selectedId) ?? data.groups[0];
  const count = (groupId: string) => data.types.filter((ty) => ty.groupId === groupId).length;

  return (
    <div className="settings-types">
      <div className="settings-type-list">
        <p className="settings-intro text-ui">{t('settings.relationsIntro')}</p>
        <div className="settings-type-rows text-ui">
          {data.groups.map((g) => (
            <button
              type="button"
              key={g.id}
              className={`wb-side-row${g.id === selected?.id ? ' is-selected' : ''}`}
              aria-current={g.id === selected?.id ? 'true' : undefined}
              onClick={() => {
                setSelectedId(g.id);
                setCreating(false);
              }}
            >
              <span className="wb-side-label">{relationGroupLabel(g)}</span>
              <span className="wb-side-count text-caption">{count(g.id)}</span>
            </button>
          ))}
        </div>
        {creating ? (
          <NewGroupForm
            onCancel={() => setCreating(false)}
            onCreate={async (name) => {
              const next = await api.createRelationGroup(worldId, name);
              setData(next);
              setSelectedId(next.groups.at(-1)?.id ?? null);
              setCreating(false);
            }}
          />
        ) : (
          <div className="wb-add-row">
            <Button variant="ghost" size="sm" icon="plus" onClick={() => setCreating(true)}>
              {t('settings.newGroup')}
            </Button>
          </div>
        )}
      </div>
      {selected && <GroupEditor key={selected.id} worldId={worldId} group={selected} data={data} onData={setData} onDeleted={() => setSelectedId(null)} />}
    </div>
  );
}

function NewGroupForm({ onCreate, onCancel }: { onCreate: (name: string) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const problem = checkLabel(name);
    if (problem) return setError(errorText(problem));
    try {
      await onCreate(name);
    } catch (err) {
      setError(errorText(codeOf(err)));
    }
  };
  return (
    <div
      className="field-form"
      role="group"
      aria-label={t('settings.newGroupTitle')}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void submit();
        }
        if (e.key === 'Escape') onCancel();
      }}
    >
      <Input
        size="sm"
        autoFocus
        label={t('settings.groupNameLabel')}
        placeholder={t('settings.groupNamePlaceholder')}
        value={name}
        error={error}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      <div className="field-form-actions">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('settings.cancel')}
        </Button>
        <Button variant="primary" size="sm" onClick={() => void submit()}>
          {t('settings.createGroup')}
        </Button>
      </div>
    </div>
  );
}

interface GroupProps {
  worldId: string;
  group: RelationGroupInfo;
  data: WorldRelationTypes;
  onData: (data: WorldRelationTypes) => void;
  onDeleted: () => void;
}

function GroupEditor({ worldId, group, data, onData, onDeleted }: GroupProps) {
  const [renaming, setRenaming] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const types = data.types.filter((ty) => ty.groupId === group.id);
  const groupIndex = data.groups.findIndex((g) => g.id === group.id);
  const label = relationGroupLabel(group);

  const run = async (work: () => Promise<WorldRelationTypes>) => {
    try {
      onData(await work());
      setProblem(null);
      return true;
    } catch (err) {
      setProblem(problemOf(err));
      return false;
    }
  };
  const swap = (ids: string[], index: number, step: number) => {
    const next = [...ids];
    [next[index], next[index + step]] = [next[index + step]!, next[index]!];
    return next;
  };

  return (
    <section className="settings-template" aria-label={label}>
      <div className="settings-template-head">
        {renaming ? (
          <InlineText
            initial={label}
            label={t('settings.renameGroup')}
            onCancel={() => setRenaming(false)}
            onSave={async (name) => {
              if (await run(() => api.renameRelationGroup(worldId, group.id, name))) setRenaming(false);
            }}
          />
        ) : (
          <h2 className="text-title settings-template-title">{label}</h2>
        )}
        {!renaming && (
          <div className="settings-template-actions">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon="up"
              disabled={groupIndex === 0}
              onClick={() => void run(() => api.reorderRelationGroups(worldId, swap(data.groups.map((g) => g.id), groupIndex, -1)))}
            >
              {t('settings.moveGroupUp')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon="down"
              disabled={groupIndex === data.groups.length - 1}
              onClick={() => void run(() => api.reorderRelationGroups(worldId, swap(data.groups.map((g) => g.id), groupIndex, 1)))}
            >
              {t('settings.moveGroupDown')}
            </Button>
            <Button variant="ghost" size="sm" icon="feather" onClick={() => setRenaming(true)}>
              {t('settings.renameGroup')}
            </Button>
            {types.length === 0 && (
              <Button variant="ghost" size="sm" icon="trash" onClick={() => setConfirmDelete(true)}>
                {t('settings.deleteGroup')}
              </Button>
            )}
          </div>
        )}
      </div>
      {problem && (
        <ProblemNote
          problem={problem}
          label={(c) => {
            const type = data.types.find((ty) => ty.id === c.typeId);
            return type ? relationLabel(type, 'forward') : '';
          }}
        />
      )}

      <h3 className="wb-section-title text-section settings-template-label">{t('settings.relationTypesTitle')}</h3>
      {types.length === 0 && !adding && <p className="entry-panel-empty">{t('settings.groupEmpty')}</p>}
      <ul className="settings-field-list">
        {types.map((ty, i) => (
          <li className="settings-field" key={ty.id}>
            <RelationTypeRow
              type={ty}
              first={i === 0}
              last={i === types.length - 1}
              onMove={(step) => void run(() => api.reorderRelationTypes(worldId, group.id, swap(types.map((x) => x.id), i, step)))}
              onEdit={() => {
                setEditing(editing === ty.id ? null : ty.id);
                setAdding(false);
              }}
              onDelete={(force) => run(() => api.deleteRelationType(worldId, ty.id, force))}
            />
            {editing === ty.id && (
              <div className="settings-field-options">
                <RelationTypeForm
                  type={ty}
                  groups={data.groups}
                  onCancel={() => setEditing(null)}
                  onSubmit={async (input) => {
                    onData(await api.updateRelationType(worldId, ty.id, input));
                    setEditing(null);
                    setProblem(null);
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
      {adding ? (
        <div className="settings-add-field">
          <RelationTypeForm
            type={null}
            groups={data.groups}
            groupId={group.id}
            onCancel={() => setAdding(false)}
            onSubmit={async (input) => {
              onData(await api.createRelationType(worldId, input));
              setAdding(false);
              setProblem(null);
            }}
          />
        </div>
      ) : (
        <div className="wb-add-row">
          <Button
            variant="ghost"
            size="sm"
            icon="plus"
            onClick={() => {
              setAdding(true);
              setEditing(null);
            }}
          >
            {t('settings.newRelationType')}
          </Button>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('settings.deleteGroupTitle', { name: label })}
          body={t('settings.deleteGroupBody')}
          confirm={t('settings.delete')}
          cancel={t('settings.cancel')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setConfirmDelete(false);
            if (await run(() => api.deleteRelationGroup(worldId, group.id))) onDeleted();
          }}
        />
      )}
    </section>
  );
}

/** An error, and for broken rules the list of Relations that stand in the way. */
function ProblemNote({ problem, label }: { problem: Problem; label: (c: RelationRef) => string }) {
  return (
    <div className="relation-conflicts" role="alert">
      <p className="form-error text-caption">{problem.text}</p>
      {problem.conflicts.length + problem.fieldConflicts.length > 0 && (
        <ul className="relation-conflict-list text-ui">
          {problem.conflicts.map((c) => (
            <li key={c.id}>{t('settings.conflictLine', { source: c.sourceName, label: label(c), target: c.targetName })}</li>
          ))}
          {problem.fieldConflicts.map((f) => (
            <li key={f.id}>{t('settings.fieldConflictLine', { field: fieldLabel(f), type: typeLabel(f.entryType) })}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface RowProps {
  type: RelationTypeInfo;
  first: boolean;
  last: boolean;
  onMove: (step: number) => void;
  onEdit: () => void;
  onDelete: (force: boolean) => Promise<boolean>;
}

function RelationTypeRow({ type, first, last, onMove, onEdit, onDelete }: RowProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menu = useMenu();
  const name = typeName(type);
  const pick = (action: () => void) => () => {
    menu.setOpen(false);
    action();
  };
  const deleteBody =
    type.relationCount === 0
      ? t('settings.deleteRelationTypeBody')
      : type.relationCount === 1
        ? t('settings.deleteRelationTypeUsedOne')
        : t('settings.deleteRelationTypeUsedMany', { count: type.relationCount });

  return (
    <div className="settings-field-row">
      <div className="settings-field-text">
        <button type="button" className="option-name settings-field-name text-ui" onClick={onEdit}>
          {name}
        </button>
        <span className="settings-field-kind text-caption">{typeCaption(type)}</span>
      </div>
      <div className="settings-field-actions">
        <Button variant="ghost" size="sm" iconOnly icon="up" disabled={first} onClick={() => onMove(-1)}>
          {t('fieldMenu.moveUp', { name })}
        </Button>
        <Button variant="ghost" size="sm" iconOnly icon="down" disabled={last} onClick={() => onMove(1)}>
          {t('fieldMenu.moveDown', { name })}
        </Button>
        <div className="menu-anchor" ref={menu.ref}>
          <Button variant="ghost" size="sm" iconOnly icon="more" aria-haspopup="menu" aria-expanded={menu.open} onClick={() => menu.setOpen(!menu.open)}>
            {t('settings.moreRelationType', { name })}
          </Button>
          {menu.open && (
            <div className="menu menu-end" role="menu">
              <MenuItem icon="feather" onSelect={pick(onEdit)}>
                {t('settings.editRelationType')}
              </MenuItem>
              <div className="menu-sep" />
              <MenuItem icon="trash" onSelect={pick(() => setConfirmDelete(true))}>
                {t('settings.deleteRelationType')}
              </MenuItem>
            </div>
          )}
        </div>
      </div>
      {confirmDelete && (
        <ConfirmDialog
          title={t('settings.deleteRelationTypeTitle', { name })}
          body={deleteBody}
          confirm={t('settings.deleteRelationTypeConfirm')}
          cancel={t('settings.cancel')}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            void onDelete(type.relationCount > 0);
          }}
        />
      )}
    </div>
  );
}

interface FormProps {
  /** The type to edit, or null for a new one. */
  type: RelationTypeInfo | null;
  groups: RelationGroupInfo[];
  /** Group of a new type. */
  groupId?: string;
  onSubmit: (input: NewRelationTypeInput) => Promise<void>;
  onCancel: () => void;
}

function RelationTypeForm({ type, groups, groupId, onSubmit, onCancel }: FormProps) {
  const [directed, setDirected] = useState(type?.directed ?? true);
  const [forward, setForward] = useState(type ? relationLabel(type, 'forward') : '');
  const [backward, setBackward] = useState(type?.directed ? relationLabel(type, 'backward') : '');
  const [sources, setSources] = useState<BaseType[]>(type?.sourceTypes ?? []);
  const [targets, setTargets] = useState<BaseType[]>(type?.targetTypes ?? []);
  const [noCycles, setNoCycles] = useState(type?.noCycles ?? false);
  const [singleTarget, setSingleTarget] = useState(type?.singleTarget ?? false);
  const [group, setGroup] = useState(type?.groupId ?? groupId ?? groups[0]!.id);
  const [errors, setErrors] = useState<{ forward?: string; backward?: string }>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = type !== null && type.relationCount + type.fieldCount > 0;
  const title = type ? t('settings.editRelationTypeTitle', { name: typeName(type) }) : t('settings.newRelationTypeTitle');

  const submit = async () => {
    const found = {
      forward: checkLabel(forward) ? errorText(checkLabel(forward)!) : undefined,
      backward: directed && checkLabel(backward) ? errorText(checkLabel(backward)!) : undefined,
    };
    setErrors(found);
    if (found.forward || found.backward) return;
    setBusy(true);
    try {
      await onSubmit({
        groupId: group,
        directed,
        forwardName: forward,
        ...(directed ? { backwardName: backward } : {}),
        sourceTypes: sources,
        targetTypes: directed ? targets : sources,
        noCycles: directed && noCycles,
        singleTarget: directed && singleTarget,
      });
    } catch (err) {
      setProblem(problemOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="field-form relation-type-form"
      role="group"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox') {
          e.preventDefault();
          void submit();
        }
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div className="wb-field" role="radiogroup" aria-label={t('settings.directionLabel')}>
        <span className="wb-field-label text-label">{t('settings.directionLabel')}</span>
        <div className="kind-grid kind-grid-2">
          {([true, false] as const).map((d) => (
            <button
              type="button"
              key={String(d)}
              role="radio"
              aria-checked={d === directed}
              disabled={locked && d !== directed}
              className="type-option text-ui"
              onClick={() => setDirected(d)}
            >
              <span>{t(d ? 'settings.oneWay' : 'settings.twoWay')}</span>
            </button>
          ))}
        </div>
        <div className="wb-field-hint text-caption">
          {locked ? t('settings.directionLocked') : t(directed ? 'settings.oneWayHint' : 'settings.twoWayHint')}
        </div>
      </div>
      <Input
        size="sm"
        autoFocus
        label={t('settings.forwardLabel')}
        placeholder={t('settings.forwardPlaceholder')}
        value={forward}
        error={errors.forward}
        onChange={(e) => setForward(e.target.value)}
      />
      {directed && (
        <Input
          size="sm"
          label={t('settings.backwardLabel')}
          placeholder={t('settings.backwardPlaceholder')}
          value={backward}
          error={errors.backward}
          onChange={(e) => setBackward(e.target.value)}
        />
      )}
      <BaseTypePicker label={t(directed ? 'settings.sourceLabel' : 'settings.betweenLabel')} value={sources} onChange={setSources} />
      {directed && <BaseTypePicker label={t('settings.targetLabel')} value={targets} onChange={setTargets} />}
      {directed && (
        <>
          <Checkbox label={t('settings.noCycles')} hint={t('settings.noCyclesHint')} checked={noCycles} onChange={setNoCycles} />
          <Checkbox label={t('settings.singleTarget')} hint={t('settings.singleTargetHint')} checked={singleTarget} onChange={setSingleTarget} />
        </>
      )}
      {type && (
        <div className="wb-field" role="radiogroup" aria-label={t('settings.groupLabel')}>
          <span className="wb-field-label text-label">{t('settings.groupLabel')}</span>
          <div className="kind-grid">
            {groups.map((g) => (
              <button type="button" key={g.id} role="radio" aria-checked={g.id === group} className="type-option text-ui" onClick={() => setGroup(g.id)}>
                <span>{relationGroupLabel(g)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Inside the form the Relations are named with the label typed so far. */}
      {problem && <ProblemNote problem={problem} label={() => forward.trim()} />}
      <div className="field-form-actions">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('settings.cancel')}
        </Button>
        <Button variant="primary" size="sm" disabled={busy} onClick={() => void submit()}>
          {type ? t('settings.saveRelationType') : t('settings.createRelationType')}
        </Button>
      </div>
    </div>
  );
}

/** The twelve Base Types as toggles. */
function BaseTypePicker({ label, value, onChange }: { label: string; value: BaseType[]; onChange: (v: BaseType[]) => void }) {
  return (
    <div className="wb-field" role="group" aria-label={label}>
      <span className="wb-field-label text-label">{label}</span>
      <div className="kind-grid kind-grid-3">
        {BASE_TYPES.map((b) => {
          const on = value.includes(b);
          return (
            <button
              type="button"
              key={b}
              role="checkbox"
              aria-checked={on}
              className="type-option text-ui"
              onClick={() => onChange(on ? value.filter((x) => x !== b) : BASE_TYPES.filter((x) => x === b || value.includes(x)))}
            >
              <TypeIcon type={b} />
              <span>{t(`types.${b}.one` as TextKey)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
