import { useState } from 'react';
import type { LiveEndReason, WorldAccess } from '../../../shared/server-api';
import { t } from '../i18n/i18n';
import { Button } from '../ui/components';

export interface AccessChange {
  reason: LiveEndReason | WorldAccess;
  world: string;
  server: string;
  drafts: Array<{ name: string | null; text: string }>;
}

export function AccessNotice({ change, dismiss }: { change: AccessChange; dismiss: () => void }) {
  const { reason, world, server, drafts } = change;
  const [copyStatus, setCopyStatus] = useState<'live.copied' | 'ai.copyFailed'>();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(drafts.map(draft => draft.text).join('\n\n'));
      setCopyStatus('live.copied');
    } catch {
      setCopyStatus('ai.copyFailed');
    }
  };
  return <section className="access-notice text-ui" role="alert">
    <h2 className="text-ui-strong">{t(`access.${reason}`, { world, server })}</h2>
    <p>{t(`access.${reason}Detail`, { world, server })} {!!drafts.length && t('access.hint')}</p>
    {drafts.map(({ name, text }, index) => <label key={index} className="wb-field text-label">
      {name ? t('access.entryDraft', { name }) : t('access.draft')}
      <textarea className="wb-input text-ui wb-scroll" readOnly rows={3} value={text} />
    </label>)}
    <div className="settings-actions">
      <Button variant="ghost" size="sm" onClick={dismiss}>{t('access.dismiss')}</Button>
      {copyStatus && <span className="text-caption">{t(copyStatus)}</span>}
      {!!drafts.length && <Button size="sm" onClick={() => void copy()}>{t('access.copy')}</Button>}
    </div>
  </section>;
}
