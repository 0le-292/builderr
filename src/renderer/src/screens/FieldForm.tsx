// Form for a new Field: on the entry page (the "+", with "show on all") and in
// the Template settings. Choice Fields get their first options right here.

import { useEffect, useRef, useState } from 'react';
import { CREATABLE_FIELD_KINDS, type CreatableFieldKind, type NewFieldInput } from '../../../shared/api';
import { checkLabel, checkUnit } from '../../../shared/validation';
import { codeOf } from '../api/client';
import { errorText, t, type TextKey } from '../i18n/i18n';
import { Button, Checkbox, Input } from '../ui/components';

interface Props {
  /** Shown as "Show on all <types>" on the entry page. Not set in the settings. */
  onAllOfTypeLabel?: string;
  onSubmit: (input: NewFieldInput, onAllOfType: boolean) => Promise<void>;
  onCancel: () => void;
}

export function FieldForm({ onAllOfTypeLabel, onSubmit, onCancel }: Props) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CreatableFieldKind>('text');
  const [unit, setUnit] = useState('');
  const [options, setOptions] = useState<string[]>(['']);
  const [multiple, setMultiple] = useState(false);
  const [onAll, setOnAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    formRef.current?.querySelector('input')?.focus();
  }, []);

  const submit = async () => {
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
        },
        onAll,
      );
    } catch (err) {
      setError(errorText(codeOf(err)));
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
        <div className="kind-grid">
          {CREATABLE_FIELD_KINDS.map((k) => (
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
              <span>{t(`fieldKinds.${k}` as TextKey)}</span>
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
      {onAllOfTypeLabel && (
        <Checkbox label={onAllOfTypeLabel} hint={t('fieldForm.onAllOfTypeHint')} checked={onAll} onChange={setOnAll} />
      )}
      <div className="field-form-actions">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('fieldForm.cancel')}
        </Button>
        <Button variant="primary" size="sm" disabled={busy} onClick={() => void submit()}>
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
