import { useEffect, useState } from 'react';
import type { AiAccessSettings, AiAccessState } from '../../../shared/api';
import { api } from '../api/client';
import { t, type TextKey } from '../i18n/i18n';
import { Button, Dialog, Input } from '../ui/components';
import { SettingsRow } from '../ui/SettingsRow';

export function AiAccessSettingsPanel() {
  const [state, setState] = useState<AiAccessState>();
  const [portDraft, setPortDraft] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<TextKey>();
  const [notice, setNotice] = useState<TextKey>();

  useEffect(() => {
    void api.aiAccess().then(value => {
      setState(value);
      if (value.enabled && !value.listening) setError('ai.failed');
    }).catch(() => setError('ai.loadFailed'));
  }, []);

  if (!state) return error && <p role="alert" className="form-error text-caption">{t(error)}</p>;
  const { enabled, otherDevices, key, listening } = state;
  const port = portDraft ?? String(state.port);
  const portChanged = port !== String(state.port);
  const valid = /^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535;
  const address = `http://127.0.0.1:${state.port}/mcp`;
  const desktop = window.wb;

  async function save(patch: Partial<AiAccessSettings>, rotate = false) {
    if (!state) return;
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    setVisible(false);
    try {
      const next = await api.setAiAccess({ enabled, otherDevices, port: state.port, ...patch }, rotate);
      setState(next);
      if (patch.port !== undefined) setPortDraft(undefined);
      if (rotate || next.port !== state.port) setNotice('ai.reconnect');
    } catch {
      setError(patch.port !== undefined || patch.enabled === true ? 'ai.failed' : 'ai.saveFailed');
    } finally {
      setBusy(false);
    }
  }

  async function copy(kind: 'address' | 'key' | 'claude') {
    if (!key || !state) return;
    setBusy(true);
    setNotice(undefined);
    try {
      let value = kind === 'address' ? address : key;
      if (kind === 'claude') {
        if (!desktop) return;
        const bridge = await desktop.aiBridge();
        value = JSON.stringify({ mcpServers: { builderr: {
          ...bridge, env: { ELECTRON_RUN_AS_NODE: '1', BUILDERR_PORT: String(state.port), BUILDERR_KEY: key },
        } } }, null, 2);
      }
      await navigator.clipboard.writeText(value);
      setNotice(copyNotice[kind]);
    } catch {
      setNotice('ai.copyFailed');
    } finally {
      setBusy(false);
    }
  }

  return <section className="settings-section">
    <SettingsRow label={t('ai.title')} htmlFor="ai-enabled">
      <span className="check">
        <input id="ai-enabled" type="checkbox" role="switch" className="update-switch" checked={enabled}
          aria-describedby="ai-scope" disabled={busy} onChange={event => void save({ enabled: event.target.checked })} />
      </span>
      <p id="ai-scope" className="wb-field-hint text-caption ai-note">{t('ai.scope')}</p>
    </SettingsRow>
    <SettingsRow label={t('ai.port')} htmlFor="ai-port">
      <Input id="ai-port" inputMode="numeric" value={port} disabled={busy}
        onChange={event => setPortDraft(event.target.value)} error={!valid ? t('ai.invalid') : undefined} />
      <Button size="sm" disabled={busy || !valid || (!portChanged && (!enabled || listening))}
        onClick={() => void save({ port: Number(port) })}>{t('ai.apply')}</Button>
    </SettingsRow>
    <SettingsRow label={t('ai.devices')} htmlFor="ai-devices">
      <span className="check">
        <input id="ai-devices" type="checkbox" role="switch" className="update-switch" checked={otherDevices}
          aria-describedby="ai-network" disabled={busy || !enabled}
          onChange={event => void save({ otherDevices: event.target.checked })} />
      </span>
      <p id="ai-network" className="wb-field-hint text-caption ai-note">{t('ai.network')}</p>
    </SettingsRow>
    {error && <p role="alert" className="form-error text-caption">{t(error)}</p>}
    {enabled && listening && key && <>
      <SettingsRow label={t('ai.address')} group>
        <span className="text-ui wb-number">{address}</span>
        <Button size="sm" disabled={busy} onClick={() => void copy('address')}>{t('ai.copyAddress')}</Button>
      </SettingsRow>
      <SettingsRow label={t('ai.key')} group>
        {visible && <code className="text-ui ai-note">{key}</code>}
        <Button size="sm" disabled={busy} onClick={() => setVisible(!visible)}>{t(visible ? 'ai.hide' : 'ai.show')}</Button>
        <Button size="sm" disabled={busy} onClick={() => void copy('key')}>{t('ai.copyKey')}</Button>
        <Button size="sm" disabled={busy} onClick={() => setConfirm(true)}>{t('ai.rotate')}</Button>
      </SettingsRow>
      {desktop && <SettingsRow label={t('ai.claude')} group>
        <Button size="sm" disabled={busy} aria-describedby="ai-claude-hint" onClick={() => void copy('claude')}>
          {t('ai.copyClaude')}
        </Button>
        <p id="ai-claude-hint" className="wb-field-hint text-caption ai-note">{t('ai.claudeSetup')}</p>
        <p className="wb-field-hint text-caption ai-note">{t('ai.secret')}</p>
      </SettingsRow>}
    </>}
    <p role="status" className="text-caption settings-saved">{notice && t(notice)}</p>
    {confirm && <Dialog title={t('ai.confirm')} onClose={() => setConfirm(false)}
      onSubmit={() => { setConfirm(false); void save({}, true); }}
      actions={<>
        <Button variant="ghost" onClick={() => setConfirm(false)}>{t('settings.cancel')}</Button>
        <Button variant="primary" type="submit">{t('ai.rotate')}</Button>
      </>}>
      <p>{t('ai.confirmBody')}</p>
    </Dialog>}
  </section>;
}

const copyNotice = {
  address: 'ai.addressCopied',
  key: 'ai.keyCopied',
  claude: 'ai.copied',
} as const;
