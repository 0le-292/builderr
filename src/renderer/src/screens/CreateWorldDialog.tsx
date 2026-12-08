import { useState } from 'react';
import type { WorldInfo } from '../../../shared/api';
import type { ServerListing } from '../../../shared/server-api';
import { worldFolderName } from '../../../shared/validation';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Dialog } from '../ui/components';
import { ServerSelect } from './ServerDialogs';
import { checkWorldForm, fieldOf, hasErrors, WorldFormFields, type WorldFormErrors, type WorldFormValues } from './WorldForm';

interface Props {
  defaultParentDir: string;
  servers: ServerListing[];
  onCreated: (world: WorldInfo) => void;
  onClose: () => void;
}

export function CreateWorldDialog({ defaultParentDir, servers, onCreated, onClose }: Props) {
  const [values, setValues] = useState<WorldFormValues>({ name: '', eraSuffix: '', present: '' });
  const [errors, setErrors] = useState<WorldFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [parentDir, setParentDir] = useState(defaultParentDir);
  const [server, setServer] = useState('');
  const [busy, setBusy] = useState(false);

  const folder = worldFolderName(values.name.trim());
  const sep = parentDir.includes('\\') ? '\\' : '/';
  const target = folder ? `${parentDir.replace(/[\\/]+$/, '')}${sep}${folder}` : parentDir;

  const chooseLocation = async () => {
    const picked = await window.wb?.pickFolder(t('worldForm.chooseLocationTitle'), parentDir);
    if (picked) setParentDir(picked);
  };

  const submit = async () => {
    const found = checkWorldForm(values);
    setErrors(found);
    setFormError(null);
    if (hasErrors(found)) return;
    setBusy(true);
    try {
      onCreated(await (server ? api.createServerWorld(server, values) : api.createWorld({ parentDir, ...values })));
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
      title={t('createWorld.title')}
      onClose={onClose}
      onSubmit={submit}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('createWorld.cancel')}
          </Button>
          <Button variant="primary" type="submit" disabled={busy}>
            {t('createWorld.submit')}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        <ServerSelect label={t('worldForm.locationLabel')} value={server} onChange={setServer} disabled={!servers.length || busy}>
          <option value="">{t('server.thisComputer')}</option>
          {servers.map(({ id, address }) => <option key={id} value={id}>{address}</option>)}
        </ServerSelect>
        {!servers.length && <p className="wb-field-hint text-caption">{t('server.connectForCreate')}</p>}
        <WorldFormFields
          values={values}
          errors={errors}
          onChange={(v) => {
            setValues(v);
            if (errors.present && (v.present !== values.present || v.eraSuffix !== values.eraSuffix)) {
              setErrors({ ...errors, present: checkWorldForm(v).present });
            }
          }}
        />
        {!server && <div className="wb-field">
          <span className="wb-field-label text-label">{t('server.worldFolder')}</span>
          <div className="form-path">
            <span className="form-path-text text-ui" title={parentDir}>
              {parentDir}
            </span>
            {window.wb && (
              <Button size="sm" onClick={chooseLocation}>
                {t('worldForm.chooseLocation')}
              </Button>
            )}
          </div>
          {folder && <div className="wb-field-hint text-caption">{t('worldForm.folderPreview', { path: target })}</div>}
        </div>}
        {formError && <p className="form-error text-caption">{formError}</p>}
      </div>
    </Dialog>
  );
}
