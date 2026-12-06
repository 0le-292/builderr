// Fields shared by "Create world" and "World settings".

import { checkEraSuffix, checkPresentYear, checkWorldName, parseYear } from '../../../shared/validation';
import type { ErrorCode } from '../../../shared/api';
import { errorText, t } from '../i18n/i18n';
import { Input } from '../ui/components';

export interface WorldFormValues {
  name: string;
  eraSuffix: string;
  present: string;
}

export interface WorldFormErrors {
  name?: ErrorCode | null;
  eraSuffix?: ErrorCode | null;
  present?: ErrorCode | null;
}

/** Checks the form like the server does, so most mistakes show before saving. */
export function checkWorldForm(v: WorldFormValues): { errors: WorldFormErrors; presentYear: number | null } {
  const presentYear = parseYear(v.present);
  const errors: WorldFormErrors = {
    name: checkWorldName(v.name),
    eraSuffix: checkEraSuffix(v.eraSuffix),
    present: presentYear === null ? 'present_year_invalid' : checkPresentYear(presentYear),
  };
  return { errors, presentYear };
}

export const hasErrors = (e: WorldFormErrors) => Object.values(e).some(Boolean);

/** Which form field a server error belongs to, so it shows next to that field. */
export function fieldOf(code: ErrorCode): keyof WorldFormErrors | null {
  if (code === 'name_required' || code === 'name_too_long' || code === 'world_folder_exists') return 'name';
  if (code === 'era_suffix_too_long' || code === 'era_suffix_looks_like_time') return 'eraSuffix';
  if (code === 'present_year_invalid') return 'present';
  return null;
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
          inputMode="numeric"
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
