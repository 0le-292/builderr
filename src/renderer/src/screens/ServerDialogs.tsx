import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ErrorCode } from '../../../shared/api';
import type { AccountRef, ServerListing, WorldMembers } from '../../../shared/server-api';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Dialog, Input } from '../ui/components';
import { useCanCheckForUpdates } from './AppUpdates';

export function ServerSelect({ label, value, onChange, children, disabled }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode; disabled?: boolean;
}) {
  const id = useId();
  return <div className="wb-field">
    <label htmlFor={id} className="wb-field-label text-label">{label}</label>
    <select id={id} className="wb-input text-ui connection-select" value={value}
      onChange={(e) => onChange(e.target.value)} disabled={disabled}>{children}</select>
  </div>;
}

export function ServerError({ code }: { code: ErrorCode | null }) {
  return code && <p className="form-error text-caption" role="alert">{errorText(code)}</p>;
}

export function ConnectServerDialog({ defaultName, onConnected, onClose }: {
  defaultName: string; onConnected: () => void; onClose: () => void;
}) {
  const [step, setStep] = useState<'address' | 'signIn' | 'register'>('address');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [writerName, setWriterName] = useState(defaultName);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (step === 'address') {
        setAddress((await api.probeServer(address)).address);
        setStep('signIn');
      } else {
        await api.connectServer({ address, email, password, ...(step === 'register' ? { writerName } : {}) });
        onConnected();
      }
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  };

  const canCheckForUpdates = useCanCheckForUpdates();
  const oldServer = error === 'server_needs_update';
  if (oldServer || error === 'app_needs_update') {
    const appMessage = canCheckForUpdates ? 'server.appOldBody' : 'server.appOldManualBody';
    return <Dialog title={t(oldServer ? 'server.serverOld' : 'server.appOld')} onClose={onClose}
      actions={<Button variant="primary" onClick={onClose}>{t('server.close')}</Button>}>
      <p>{t(oldServer ? 'server.serverOldBody' : appMessage, { address })}</p>
    </Dialog>;
  }

  const changeStep = (next: typeof step) => {
    setError(null);
    setPassword('');
    setStep(next);
  };
  return <Dialog key={step} title={t(step === 'address' ? 'server.connect' : `server.${step}`)}
    onClose={busy ? () => undefined : onClose} onSubmit={submit}
    actions={<>
      {step !== 'address' && <Button className="server-dialog-left" variant="ghost" disabled={busy}
        onClick={() => changeStep(step === 'register' ? 'signIn' : 'register')}>
        {t(step === 'register' ? 'server.signIn' : 'server.register')}
      </Button>}
      <Button variant="ghost" disabled={busy} onClick={step === 'address' ? onClose : () => changeStep('address')}>
        {t(step === 'address' ? 'server.cancel' : 'server.back')}
      </Button>
      <Button type="submit" variant="primary" disabled={busy}>{t(step === 'address' ? 'server.continue' : `server.${step}`)}</Button>
    </>}>
    <div className="form-stack">
      {step === 'address' ? <Input label={t('server.address')} value={address} required
        onChange={(e) => setAddress(e.target.value)} hint={!error ? t('server.addressHint') : undefined}
        error={error ? errorText(error) : undefined} /> : <>
        <p className="text-caption form-text">{address}</p>
        {step === 'register' && <Input label={t('server.writerName')} value={writerName} required
          onChange={(e) => setWriterName(e.target.value)} />}
        <Input label={t('server.email')} type="email" autoComplete="email" value={email} required
          onChange={(e) => setEmail(e.target.value)} error={error === 'email_taken' ? errorText(error) : undefined} />
        <Input label={t('server.password')} type="password" autoComplete={step === 'register' ? 'new-password' : 'current-password'}
          value={password} required onChange={(e) => setPassword(e.target.value)} />
        {error !== 'email_taken' && <ServerError code={error} />}
      </>}
    </div>
  </Dialog>;
}

export function ServerAccountDialog({ servers, onUpdated, onClose }: {
  servers: ServerListing[]; onUpdated: () => void; onClose: () => void;
}) {
  const [id, setId] = useState(servers[0]!.id);
  const server = servers.find((item) => item.id === id) ?? servers[0]!;
  const [name, setName] = useState(server.account.writerName);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const update = async (signOut: boolean) => {
    if (busy || (!signOut && (server.checking || server.problem))) return;
    setBusy(true);
    setError(null);
    try {
      if (signOut) await api.signOutServer(server.id);
      else await api.renameWriter(server.id, name);
      onUpdated();
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  };
  return <Dialog title={t('server.account')} onClose={onClose} onSubmit={() => update(false)}
    actions={<>
      <Button className="server-dialog-left" variant="ghost" disabled={busy} onClick={() => update(true)}>{t('server.signOut')}</Button>
      <Button variant="ghost" disabled={busy} onClick={onClose}>{t('server.close')}</Button>
      <Button variant="primary" type="submit" disabled={busy || server.checking || !!server.problem}>{t('server.saveName')}</Button>
    </>}>
    <div className="form-stack">
      {servers.length > 1 ? <ServerSelect label={t('server.server')} value={id} disabled={busy} onChange={(value) => {
        setId(value);
        setName(servers.find((item) => item.id === value)!.account.writerName);
        setError(null);
      }}>
        {servers.map((item) => <option key={item.id} value={item.id}>{item.address}</option>)}
      </ServerSelect> : <p className="text-caption form-text">{server.address}</p>}
      <Input label={t('server.writerName')} value={name} onChange={(e) => setName(e.target.value)}
        hint={t('server.nameHint')} disabled={server.checking || !!server.problem || busy} required />
      {!server.remembered && <p className="text-caption form-text">{t('server.temporarySession')}</p>}
      <ServerError code={error ?? server.problem ?? null} />
    </div>
  </Dialog>;
}

export interface MembersTarget {
  id: string;
  name: string;
  serverId: string;
  address: string;
}

export function MembersDialog({ world, onClose }: { world: MembersTarget; onClose: () => void }) {
  const [members, setMembers] = useState<WorldMembers | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<AccountRef[]>([]);
  const [remove, setRemove] = useState<AccountRef | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const newestQuery = useRef(0);

  useEffect(() => {
    let active = true;
    void api.members(world.id).then(
      (result) => { if (active) setMembers(result); },
      (err) => { if (active) setError(codeOf(err)); },
    );
    return () => { active = false; };
  }, [world.id]);

  const search = async (value: string) => {
    setQuery(value);
    const current = ++newestQuery.current;
    setFound([]);
    if (!value.trim()) return;
    try {
      const result = await api.serverAccounts(world.serverId, value);
      if (newestQuery.current === current) setFound(result);
    } catch (err) {
      if (newestQuery.current === current) setError(codeOf(err));
    }
  };

  const change = async (id: string, add: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setMembers(await api.changeMember(world.id, id, add));
      setRemove(null);
      await search('');
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (remove) return <Dialog title={t('server.removeTitle', { name: remove.writerName })}
    onClose={() => { if (!busy) { setRemove(null); setError(null); } }} onSubmit={() => change(remove.id, false)}
    actions={<>
      <Button variant="ghost" disabled={busy} onClick={() => { setRemove(null); setError(null); }}>{t('server.cancel')}</Button>
      <Button variant="danger" type="submit" disabled={busy}>{t('server.removeMember')}</Button>
    </>}>
    <p>{t('server.removeBody', { name: remove.writerName, world: world.name })}</p>
    <ServerError code={error} />
  </Dialog>;

  const available = found.filter((item) => item.id !== members?.owner.id && !members?.members.some((m) => m.id === item.id));
  return <Dialog title={t('server.membersTitle')} onClose={onClose}
    actions={<Button variant="primary" onClick={onClose}>{t('server.close')}</Button>}>
    <div className="form-stack">
      <p className="text-caption form-text">{t('server.worldOnServer', { world: world.name, server: world.address })}</p>
      <Input label={t('server.searchAccount')} icon="search" placeholder={t('server.searchHint')} value={query}
        onChange={(e) => { setError(null); void search(e.target.value); }} disabled={!members || busy} />
      {available.map((item) => <div className="server-person" key={item.id}>
        <span>{item.writerName}</span>
        <Button size="sm" icon="plus" disabled={busy} onClick={() => change(item.id, true)}>{t('server.addMember')}</Button>
      </div>)}
      {members && <div>
        <h3 className="text-label">{t('server.people')}</h3>
        <div className="server-person">
          <span>{members.owner.writerName}</span>
          <span className="server-owner form-text">{t('server.owner')}</span>
        </div>
        {members.members.map((item) => <div className="server-person" key={item.id}>
          <span>{item.writerName}</span>
          <Button size="sm" disabled={busy} onClick={() => { setError(null); setRemove(item); }}>
            {t('server.remove')}
          </Button>
        </div>)}
      </div>}
      <ServerError code={error} />
    </div>
  </Dialog>;
}
