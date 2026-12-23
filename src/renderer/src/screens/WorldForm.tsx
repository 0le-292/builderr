// Fields shared by "Create world" and "World settings".

import { useState } from 'react';
import type { ErrorCode } from '../../../shared/api';
import { parsePresentDate } from '../../../shared/calendar';
import { checkEraSuffix, checkWorldName } from '../../../shared/validation';
import { codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Input } from '../ui/components';

interface WorldFormValues {
  name: string;
  eraSuffix: string;
  present: string;
}

interface WorldFormErrors {
  name?: ErrorCode | null;
  eraSuffix?: ErrorCode | null;
  present?: ErrorCode | null;
}

/** Checks the form like the server does, so most mistakes show before saving. */
function checkWorldForm(v: WorldFormValues): WorldFormErrors {
  const date = parsePresentDate(v.present, v.eraSuffix.trim());
  return {
    name: checkWorldName(v.name),
    eraSuffix: checkEraSuffix(v.eraSuffix),
    present: 'error' in date ? date.error : null,
  };
}

const hasErrors = (e: WorldFormErrors) => Object.values(e).some(Boolean);

/** Which form field a server error belongs to, so it shows next to that field. */
function fieldOf(code: ErrorCode): keyof WorldFormErrors | null {
  if (code === 'name_required' || code === 'name_too_long' || code === 'world_folder_exists') return 'name';
  if (code === 'era_suffix_too_long' || code === 'era_suffix_looks_like_time') return 'eraSuffix';
  if (code === 'present_date_invalid' || code === 'date_out_of_range') return 'present';
  return null;
}

/** The state of the form. `save` runs once everything is filled in correctly. */
export function useWorldForm(initial: WorldFormValues, save: (values: WorldFormValues) => Promise<void>) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<WorldFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onChange = (next: WorldFormValues) => {
    setValues(next);
    if (errors.present && (next.present !== values.present || next.eraSuffix !== values.eraSuffix)) {
      setErrors({ ...errors, present: checkWorldForm(next).present });
    }
  };
  const submit = async () => {
    if (busy) return;
    const found = checkWorldForm(values);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setBusy(true);
    try {
      await save(values);
    } catch (err) {
      const code = codeOf(err);
      const field = fieldOf(code);
      if (field) setErrors({ [field]: code });
      else setFormError(errorText(code));
    } finally {
      setBusy(false);
    }
  };
  return { fields: { values, errors, onChange }, formError, busy, submit };
}

interface Props {
  values: WorldFormValues;
  errors: WorldFormErrors;
  onChange: (v: WorldFormValues) => void;
}

export function WorldFormFields({ values, errors, onChange }: Props) {
  const err = (code?: ErrorCode | null) => (code ? errorText(code) : null);
  return (
    <>
      <Input
        label={t('worldForm.nameLabel')}
        placeholder={t('worldForm.namePlaceholder')}
        value={values.name}
        error={err(errors.name)}
        onChange={(e) => onChange({ ...values, name: e.target.value })}
      />
      <div className="form-row">
        <Input
          className="form-grow"
          label={t('worldForm.presentLabel')}
          placeholder={t('worldForm.presentPlaceholder')}
          value={values.present}
          error={err(errors.present)}
          hint={t('worldForm.presentHint')}
          onChange={(e) => onChange({ ...values, present: e.target.value })}
        />
        <Input
          className="form-grow"
          label={t('worldForm.eraSuffixLabel')}
          placeholder={t('worldForm.eraSuffixPlaceholder')}
          value={values.eraSuffix}
          error={err(errors.eraSuffix)}
          hint={t('worldForm.eraSuffixHint')}
          onChange={(e) => onChange({ ...values, eraSuffix: e.target.value })}
        />
      </div>
    </>
  );
}
