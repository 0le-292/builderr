import { useState } from 'react';
import type { WorldInfo } from '../../../shared/api';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Dialog } from '../ui/components';
import { checkWorldForm, fieldOf, hasErrors, WorldFormFields, type WorldFormErrors, type WorldFormValues } from './WorldForm';

interface Props {
  world: WorldInfo;
  onSaved: (world: WorldInfo) => void;
  onClose: () => void;
}

export function WorldSettingsDialog({ world, onSaved, onClose }: Props) {
  const [values, setValues] = useState<WorldFormValues>({
    name: world.name,
    eraSuffix: world.eraSuffix,
    present: String(world.presentYear),
  });
  const [errors, setErrors] = useState<WorldFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const { errors: found, presentYear } = checkWorldForm(values);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found) || presentYear === null) return;
    setBusy(true);
    try {
      onSaved(await api.updateWorld(world.id, { name: values.name, eraSuffix: values.eraSuffix, presentYear }));
    } catch (err) {
      const code = codeOf(err);
      const field = fieldOf(code);
      if (field) setErrors({ [field]: code });
      else setFormError(errorText(code));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t('worldSettings.title')}
      onClose={onClose}
      onSubmit={submit}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('worldSettings.cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {t('worldSettings.save')}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <WorldFormFields values={values} errors={errors} onChange={setValues} />
        <div className="wb-field">
          <span className="wb-field-label text-label">{t('worldSettings.folderLabel')}</span>
          <div className="form-path">
            <span className="form-path-text text-ui" title={world.path}>
              {world.path}
            </span>
            {window.wb && (
              <Button size="sm" onClick={() => window.wb?.showFolder(world.path)}>
                {t('worldSettings.showFolder')}
              </Button>
            )}
          </div>
          <div className="wb-field-hint text-caption">{t('worldSettings.folderHint')}</div>
        </div>
        {formError && <p className="form-error text-caption">{formError}</p>}
      </div>
    </Dialog>
  );
}
