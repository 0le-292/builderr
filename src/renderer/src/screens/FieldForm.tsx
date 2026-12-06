// Form for a new Field: on the entry page (the "+", with "show on all") and in
// the Template settings. Choice Fields get their first options right here.

import { useEffect, useRef, useState } from 'react';
import {
  FIELD_KINDS, RELATION_ENDS, type EntryTypeInfo, type ExtraReferenceField, type FieldDef,
  type FieldKind, type NewFieldInput, type RelationEnd, type RelationTypeInfo,
} from '../../../shared/api';
import { relationSide } from '../../../shared/relations';
import { checkLabel, checkUnit, relationOtherTypes, sameName } from '../../../shared/validation';
import { api, codeOf, detailsOf } from '../api/client';
import { errorText, relationLabel, t } from '../i18n/i18n';
import { Button, Checkbox, Input } from '../ui/components';

interface Props {
  worldId: string;
  type: EntryTypeInfo;
  fields: FieldDef[];
  /** Shown as "Show on all <types>" on the entry page. Not set in the settings. */
  onAllOfTypeLabel?: string;
  onSubmit: (input: NewFieldInput, onAllOfType: boolean) => Promise<void>;
  onCancel: () => void;
}

export function FieldForm({ worldId, type, fields, onAllOfTypeLabel, onSubmit, onCancel }: Props) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<FieldKind>('text');
  const [unit, setUnit] = useState('');
  const [options, setOptions] = useState<string[]>(['']);
  const [multiple, setMultiple] = useState(false);
  const [referenceOptions, setReferenceOptions] = useState<{ types: RelationTypeInfo[]; extras: ExtraReferenceField[] } | null>(null);
  const [relationTypeId, setRelationTypeId] = useState('');
  const [direction, setDirection] = useState<RelationEnd | null>(null);
  const [relationTypesError, setRelationTypesError] = useState<string | null>(null);
  const [onAll, setOnAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    formRef.current?.querySelector('input')?.focus();
  }, []);

  useEffect(() => {
    if (kind !== 'reference') return;
    let active = true;
    setRelationTypesError(null);
    Promise.all([api.relationTypes(worldId), api.extraReferenceFields(worldId, type.id)]).then(
      ([{ types }, extras]) => { if (active) setReferenceOptions({ types, extras }); },
      (err) => { if (active) setRelationTypesError(errorText(codeOf(err))); },
    );
    return () => { active = false; };
  }, [worldId, type.id, kind]);

  const addingToTemplate = onAllOfTypeLabel === undefined || onAll;
  const occupied = addingToTemplate
    ? [
      ...fields.filter((field) => field.typeId !== null),
      ...(referenceOptions?.extras ?? []).filter((field) => field.name === null || !sameName(field.name, name.trim())),
    ]
    : fields;
  const allowedTypes = (referenceOptions?.types ?? [])
    .map((relationType) => ({
      relationType,
      ends: RELATION_ENDS.filter((end) => relationOtherTypes(relationType, type.baseType, end)
        && !occupied.some((field) => field.relationTypeId === relationType.id && field.direction === end)),
    }))
    .filter(({ ends }) => ends.length > 0);
  const selected = allowedTypes.find(({ relationType }) => relationType.id === relationTypeId);
  const ends = selected?.ends ?? [];
  const chosenEnd = direction && ends.includes(direction) ? direction : ends[0];
  const canSubmit = !busy && (kind !== 'reference' || Boolean(selected && chosenEnd && !relationTypesError));

  const submit = async () => {
    if (!canSubmit) return;
    const problem = checkLabel(name) ?? (kind === 'number' ? checkUnit(unit) : null);
    if (problem) return setError(errorText(problem));
    setBusy(true);
    try {
      await onSubmit(
        {
          name,
          kind,
          ...(kind === 'number' ? { unit } : {}),
          // Option boxes left empty are simply dropped.
          ...(kind === 'choice' ? { options: options.map((o) => o.trim()).filter(Boolean), multiple } : {}),
          ...(kind === 'reference' ? { relationTypeId, direction: chosenEnd } : {}),
        },
        onAll,
      );
    } catch (err) {
      setError(errorText(codeOf(err), detailsOf(err)));
      setBusy(false);
    }
  };

  return (
    <div
      className="field-form"
      ref={formRef}
      role="group"
      aria-label={t('fieldForm.title')}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox') {
          e.preventDefault();
          void submit();
        }
        if (e.key === 'Escape') {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <Input
        size="sm"
        label={t('fieldForm.nameLabel')}
        placeholder={t('fieldForm.namePlaceholder')}
        value={name}
        error={error}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      <div className="wb-field" role="radiogroup" aria-label={t('fieldForm.kindLabel')}>
        <span className="wb-field-label text-label">{t('fieldForm.kindLabel')}</span>
        <div className="kind-grid kind-grid-3">
          {FIELD_KINDS.map((k) => (
            <button
              type="button"
              key={k}
              role="radio"
              aria-checked={k === kind}
              className="type-option text-ui"
              onClick={() => {
                setKind(k);
                setError(null);
              }}
            >
              <span>{t(`fieldKinds.${k}`)}</span>
            </button>
          ))}
        </div>
      </div>
      {kind === 'number' && (
        <Input
          size="sm"
          label={t('fieldForm.unitLabel')}
          placeholder={t('fieldForm.unitPlaceholder')}
          hint={t('fieldForm.unitHint')}
          value={unit}
          onChange={(e) => {
            setUnit(e.target.value);
            setError(null);
          }}
        />
      )}
      {kind === 'choice' && (
        <>
          <OptionDrafts options={options} onChange={setOptions} />
          <Checkbox label={t('fieldForm.multiple')} checked={multiple} onChange={setMultiple} />
        </>
      )}
      {kind === 'reference' && (
        <>
          <label className="wb-field">
            <span className="wb-field-label text-label">{t('fieldForm.relationType')}</span>
            <select
              className="wb-input text-ui connection-select"
              value={selected?.relationType.id ?? ''}
              disabled={allowedTypes.length === 0 || Boolean(relationTypesError)}
              onChange={(e) => {
                setRelationTypeId(e.target.value);
                setDirection(null);
                setError(null);
              }}
            >
              <option value="" disabled>
                {t(relationTypesError ? 'fieldForm.chooseRelationType'
                  : !referenceOptions ? 'app.loading'
                  : allowedTypes.length === 0 ? 'fieldForm.noRelationTypes' : 'fieldForm.chooseRelationType')}
              </option>
              {allowedTypes.map(({ relationType }) => (
                <option key={relationType.id} value={relationType.id}>{relationLabel(relationType, 'forward')}</option>
              ))}
            </select>
          </label>
          {selected && (
            <label className="wb-field">
              <span className="wb-field-label text-label">{t('settings.directionLabel')}</span>
              <select
                className="wb-input text-ui connection-select"
                value={chosenEnd}
                onChange={(e) => { setDirection(e.target.value as RelationEnd); setError(null); }}
              >
                {ends.map((end) => (
                  <option key={end} value={end}>{relationLabel(selected.relationType, relationSide(end))}</option>
                ))}
              </select>
            </label>
          )}
          {relationTypesError && <p className="wb-field-error-text" role="alert">{relationTypesError}</p>}
        </>
      )}
      {onAllOfTypeLabel && (
        <Checkbox label={onAllOfTypeLabel} hint={t('fieldForm.onAllOfTypeHint')} checked={onAll} onChange={setOnAll} />
      )}
      <div className="field-form-actions">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('fieldForm.cancel')}
        </Button>
        <Button variant="primary" size="sm" disabled={!canSubmit} onClick={() => void submit()}>
          {t('fieldForm.create')}
        </Button>
      </div>
    </div>
  );
}

/** The first options of a new choice Field, one box each. */
function OptionDrafts({ options, onChange }: { options: string[]; onChange: (options: string[]) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  return (
    <div className="wb-field" ref={listRef}>
      <span className="wb-field-label text-label">{t('fieldForm.optionsLabel')}</span>
      {options.map((o, i) => (
        <div className="alias-row" key={i}>
          <Input
            size="sm"
            className="form-grow"
            value={o}
            placeholder={t('fieldForm.optionPlaceholder')}
            aria-label={t('fieldForm.optionsLabel')}
            onChange={(e) => onChange(options.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <Button variant="ghost" size="sm" iconOnly icon="x" onClick={() => onChange(options.filter((_, j) => j !== i))}>
            {t('fieldForm.removeOption', { name: o || t('fieldForm.optionPlaceholder') })}
          </Button>
        </div>
      ))}
      <div>
        <Button
          variant="ghost"
          size="sm"
          icon="plus"
          onClick={() => {
            onChange([...options, '']);
            requestAnimationFrame(() => {
              const inputs = listRef.current?.querySelectorAll('input');
              inputs?.[inputs.length - 1]?.focus();
            });
          }}
        >
          {t('fieldForm.addOption')}
        </Button>
      </div>
    </div>
  );
}
