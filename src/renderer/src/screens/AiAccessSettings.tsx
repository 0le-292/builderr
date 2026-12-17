import { useEffect, useState } from 'react';
import type { AiAccessState, AiAccessSettings as Options } from '../../../shared/api';
import { api } from '../api/client';
import { t, type TextKey } from '../i18n/i18n';
import { Button, ConfirmDialog, Input } from '../ui/components';
import { SettingsRow } from '../ui/SettingsRow';

export function AiAccessSettings() {
  const [state, setState] = useState<AiAccessState>();
  const [port, setPort] = useState('');
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<TextKey>();
  const [notice, setNotice] = useState<TextKey>();

  useEffect(() => {
    void api.aiAccess().then(value => {
      setState(value);
      setPort(String(value.port));
      if (value.enabled && !value.listening) setError('ai.failed');
    }).catch(() => setError('ai.loadFailed'));
  }, []);

  if (!state) return error && <p className="form-error text-caption">{t(error)}</p>;
  const { enabled, otherDevices, key, listening } = state;
  const changed = port !== String(state.port);
  const valid = /^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535;
  const address = `http://127.0.0.1:${state.port}/mcp`;

  async function save(patch: Partial<Options>, rotate = false) {
    if (!state) return;
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    setVisible(false);
    try {
      const next = await api.setAiAccess({ enabled, otherDevices, port: state.port, ...patch }, rotate);
      setState(next);
      setPort(String(next.port));
      if (rotate || patch.port) setNotice('ai.reconnect');
    } catch {
      setError('ai.failed');
    } finally {
      setBusy(false);
    }
  }

  async function copy(kind: 'address' | 'key' | 'claude') {
    if (!key || !state) return;
    setNotice(undefined);
    try {
      let value = kind === 'address' ? address : key;
      if (kind === 'claude') {
        const bridge = await window.wb!.aiBridge();
        value = JSON.stringify({ mcpServers: { builderr: {
          ...bridge, env: { ELECTRON_RUN_AS_NODE: '1', BUILDERR_PORT: String(state.port), BUILDERR_KEY: key },
        } } }, null, 2);
      }
      await navigator.clipboard.writeText(value);
      setNotice(kind === 'address' ? 'ai.addressCopied' : kind === 'key' ? 'ai.keyCopied' : 'ai.copied');
    } catch {
      setNotice('ai.copyFailed');
    }
  }

  return <>
    <SettingsRow label={t('ai.title')} htmlFor="ai-enabled">
      <span className="check">
        <input id="ai-enabled" type="checkbox" role="switch" className="update-switch" checked={enabled}
          disabled={busy} onChange={event => void save({ enabled: event.target.checked })} />
      </span>
      <p className="wb-field-hint text-caption ai-note">{t('ai.scope')}</p>
    </SettingsRow>
    <SettingsRow label={t('ai.port')} htmlFor="ai-port">
      <Input id="ai-port" inputMode="numeric" value={port} disabled={busy}
        onChange={event => setPort(event.target.value)} error={!valid ? t('ai.invalid') : undefined} />
      <Button size="sm" disabled={busy || !valid || (!changed && (!enabled || listening))}
        onClick={() => void save({ port: Number(port) })}>{t('ai.apply')}</Button>
    </SettingsRow>
    <SettingsRow label={t('ai.devices')} htmlFor="ai-devices">
      <span className="check">
        <input id="ai-devices" type="checkbox" role="switch" className="update-switch" checked={otherDevices}
          disabled={busy || !enabled} onChange={event => void save({ otherDevices: event.target.checked })} />
      </span>
      <p className="wb-field-hint text-caption ai-note">{t('ai.network')}</p>
    </SettingsRow>
    {error && <p role="alert" className="form-error text-caption">{t(error)}</p>}
    {enabled && listening && key && <>
      <SettingsRow label={t('ai.address')}>
        <span className="text-ui">{address}</span>
        <Button size="sm" disabled={busy || changed} onClick={() => void copy('address')}>{t('ai.copyAddress')}</Button>
      </SettingsRow>
      <SettingsRow label={t('ai.key')}>
        {visible && <code className="text-ui ai-note">{key}</code>}
        <Button size="sm" onClick={() => setVisible(!visible)}>{t(visible ? 'ai.hide' : 'ai.show')}</Button>
        <Button size="sm" disabled={busy} onClick={() => void copy('key')}>{t('ai.copyKey')}</Button>
        <Button size="sm" disabled={busy} onClick={() => setConfirm(true)}>{t('ai.rotate')}</Button>
      </SettingsRow>
      <SettingsRow label={t('ai.claude')}>
        <Button size="sm" disabled={busy || changed} onClick={() => void copy('claude')}>{t('ai.copyClaude')}</Button>
        <p className="wb-field-hint text-caption ai-note">{t('ai.secret')}</p>
      </SettingsRow>
    </>}
    {notice && <p role="status" className="text-caption">{t(notice)}</p>}
    {confirm && <ConfirmDialog title={t('ai.confirm')} body={t('ai.confirmBody')}
      confirm={t('ai.rotate')} cancel={t('settings.cancel')} onClose={() => setConfirm(false)}
      onConfirm={() => { setConfirm(false); void save({}, true); }} />}
  </>;
}
