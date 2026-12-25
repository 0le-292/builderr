import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ErrorCode } from '../../../shared/api';
import { useWorldDownloads } from './WorldDownloads';
import type { WorldAccess, AccountRef, ServerListing, WorldMembers } from '../../../shared/server-api';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Dialog, Input, MenuItem, useMenu, useScrollingClass } from '../ui/components';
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
  const [registration, setRegistration] = useState(true);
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
        const info = await api.probeServer(address);
        setAddress(info.address);
        setRegistration(info.registrationOpen);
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
      {registration && step !== 'address' && <Button className="server-dialog-left" variant="ghost" disabled={busy}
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
        {!registration && <p>{t('manage.closed')}</p>}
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
  const [change, setChange] = useState(false);
  const [id, setId] = useState(servers[0]!.id);
  const server = servers.find((item) => item.id === id)!;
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
  if (change) return <PasswordDialog server={server} done={onUpdated} cancel={() => setChange(false)} />;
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
      <div className="server-person"><span className="form-text">{server.account.email}</span><Button disabled={busy || server.checking || !!server.problem} onClick={() => setChange(true)}>{t('manage.change')}</Button></div>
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

export function MembersDialog({ world, onClose, choose, onTransfer = onClose }: { choose?: boolean; onTransfer?: () => void; world: MembersTarget; onClose: () => void }) {
  const [members, setMembers] = useState<WorldMembers | null>(null);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<AccountRef[]>([]);
  const [owner, setOwner] = useState<AccountRef>();
  const [remove, setRemove] = useState<AccountRef | null>(null);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const available = found.filter((item) => item.id !== members?.owner.id && (choose || !members?.members.some((m) => m.id === item.id)));
  const searchRef = useScrollingClass<HTMLDivElement>(available.length > 0 && !owner && !remove);
  const listRef = useScrollingClass<HTMLDivElement>(!!members && !owner && !remove && !choose);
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

  const change = async (id: string, add: boolean, access?: WorldAccess) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      setMembers(await api.changeMember(world.id, id, add, access));
      setRemove(null);
      await search('');
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  };

  // Writer Names are not unique. AccountRef deliberately omits other people's emails.
  const people = members ? [members.owner, ...members.members, ...found] : found;
  const displayName = (person: AccountRef) => people.some(other => other.id !== person.id && other.writerName === person.writerName)
    ? t('manage.distinguish', { name: person.writerName, id: person.id.slice(0, 8) }) : person.writerName;
  const dismiss = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  if (owner && members) {
    const back = () => { if (!busy) { setOwner(undefined); setError(null); } };
    const transfer = async () => {
      if (busy) return;
      setBusy(true);
      try {
        await api.makeOwner(world.id, owner.id);
        onTransfer();
      } catch (err) {
        setError(codeOf(err));
        setBusy(false);
      }
    };
    return <Dialog title={t('manage.transfer', { name: displayName(owner) })} onClose={back} onSubmit={transfer}
      actions={<><Button variant="ghost" disabled={busy} onClick={back}>{t('server.cancel')}</Button>
        <Button variant="primary" type="submit" disabled={busy}>{t('manage.make')}</Button></>}>
      <div className="form-stack">
        <p>{displayName(owner)}</p>
        <p>{t('manage.transferHint', { name: displayName(owner), world: world.name })}</p>
        <p>{t('manage.former', { name: displayName(members.owner) })}</p>
        <ServerError code={error} />
      </div>
    </Dialog>;
  }

  if (remove) return <Dialog title={t('server.removeTitle', { name: displayName(remove) })}
    onClose={() => { if (!busy) { setRemove(null); setError(null); } }} onSubmit={() => change(remove.id, false)}
    actions={<>
      <Button variant="ghost" disabled={busy} onClick={() => { setRemove(null); setError(null); }}>{t('server.cancel')}</Button>
      <Button variant="danger" type="submit" disabled={busy}>{t('server.removeMember')}</Button>
    </>}>
    <p>{t('server.removeBody', { name: displayName(remove), world: world.name })}</p>
    <ServerError code={error} />
  </Dialog>;

  return <Dialog title={choose ? t('manage.choose', { world: world.name }) : t('server.membersTitle')} onClose={dismiss}
    actions={<Button disabled={busy} variant={choose ? 'ghost' : 'primary'} onClick={dismiss}>
      {t(choose ? 'server.cancel' : 'server.close')}
    </Button>}>
    <div className="form-stack">
      <p className="text-caption form-text">{t('server.worldOnServer', { world: world.name, server: world.address })}</p>
      <Input label={t('server.searchAccount')} icon="search" placeholder={t('server.searchHint')} value={query}
        onChange={(e) => { setError(null); void search(e.target.value); }} disabled={!members || busy} />
      {available.length > 0 && <div ref={searchRef} className="member-list wb-scroll">
        {available.map((item) => <div className="server-person record" key={item.id}>
          <span>{displayName(item)}</span>
          {choose ? <Button size="sm" onClick={() => setOwner(item)}>{t('manage.owner')}</Button> :
            <Button size="sm" icon="plus" disabled={busy} onClick={() => change(item.id, true)}>{t('server.addMember')}</Button>}
        </div>)}
      </div>}
      {members && !choose && <section>
        <h3 className="text-section">{t('server.people')}</h3>
        <div ref={listRef} className="member-list wb-scroll">
          <div className="server-person record">
            <span>{displayName(members.owner)}</span>
            <span className="server-owner wb-side-count">{t('server.owner')}</span>
          </div>
          {members.members.map((item) => <div className="server-person record" key={item.id}>
            <span>{displayName(item)}</span>
            {item.deactivated ? <>
              <span className="form-text">{t('manage.inactive')}</span>
              <Button size="sm" disabled={busy} onClick={() => setRemove(item)}>{t('server.remove')}</Button>
            </> : <>
              <select className="wb-input text-ui" aria-label={t('manage.access', { name: displayName(item) })}
                disabled={busy} value={item.access} onChange={e => change(item.id, true, e.target.value as WorldAccess)}>
                <option value="write">{t('manage.write')}</option><option value="read">{t('manage.read')}</option>
              </select>
              <Actions name={displayName(item)}>{pick => <>
                <MenuItem disabled={busy} onSelect={pick(() => setOwner(item))}>{t('manage.owner')}</MenuItem>
                <div className="menu-sep" role="separator" />
                <MenuItem disabled={busy} onSelect={pick(() => setRemove(item))}>{t('server.remove')}</MenuItem>
              </>}</Actions>
            </>}
          </div>)}
        </div>
      </section>}
      <ServerError code={error} />
    </div>
  </Dialog>;
}

export function PasswordDialog({ server, forced, done, cancel }: {
  server: ServerListing; forced?: boolean; done: () => void; cancel?: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const submit = async (logout = false) => {
    if (busy || (!logout && next !== confirm)) return;
    setBusy(true);
    try {
      if (logout) await api.signOutServer(server.id);
      else await api.changePassword(server.id, current, next);
      done();
    } catch (err) {
      setError(codeOf(err));
      setBusy(false);
    }
  };
  const close = useCallback(() => { if (!busy) cancel?.(); }, [busy, cancel]);
  return <Dialog title={t(forced ? 'manage.forced' : 'manage.changeTitle')} onClose={close}
    onSubmit={() => submit()} actions={<>
      <Button variant="ghost" className={forced ? 'server-dialog-left' : ''} disabled={busy}
        onClick={() => forced ? submit(true) : cancel?.()}>{t(forced ? 'server.signOut' : 'server.cancel')}</Button>
      <Button variant="primary" type="submit" disabled={busy || next !== confirm}>{t(forced ? 'manage.set' : 'manage.changeTitle')}</Button>
    </>}>
    <div className="form-stack">
      <p className="form-text text-caption">{t('manage.identity', { address: server.address, email: server.account.email })}</p>
      <p>{t(forced ? 'manage.forcedHint' : 'manage.changeHint')}</p>
      <Input type="password" required autoComplete="current-password" label={t(forced ? 'manage.temporary' : 'manage.current')}
        value={current} onChange={e => setCurrent(e.target.value)} />
      <Input type="password" required autoComplete="new-password" label={t('manage.new')} hint={t('manage.passwordHint')}
        value={next} onChange={e => setNext(e.target.value)} />
      <Input type="password" required autoComplete="new-password" label={t('manage.confirm')}
        error={confirm && confirm !== next ? t('manage.mismatch') : undefined}
        value={confirm} onChange={e => setConfirm(e.target.value)} />
      <ServerError code={error} />
    </div>
  </Dialog>;
}

export function Actions({ name, children }: { name: string; children: (pick: (action: () => void) => () => void) => ReactNode }) {
  const { open, setOpen, ref, pick } = useMenu();
  return <div className="menu-anchor start-world-menu" ref={ref} onKeyDown={event => {
    if (open && event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      ref.current?.querySelector('button')?.focus();
    }
  }}>
    <Button size="sm" variant="ghost" iconOnly icon="more" aria-haspopup="menu" aria-expanded={open}
      onClick={() => setOpen(!open)}>{t('manage.more', { name })}</Button>
    {open && <div role="menu" className="menu" aria-label={name}>{children(pick)}</div>}
  </div>;
}

export type WorldAction = 'members' | 'choose' | 'delete';

export function worldTarget(server: ServerListing, world: { id: string; name: string }): MembersTarget {
  return { id: `${server.id}~${world.id}`, serverId: server.id, address: server.address, name: world.name };
}

export function WorldActions({ world, server, canManage, onAction }: {
  world: { id: string; name: string };
  server: ServerListing;
  canManage: boolean;
  onAction: (kind: WorldAction, target: MembersTarget) => void;
}) {
  const downloads = useWorldDownloads();
  const target = worldTarget(server, world);
  const select = (kind: WorldAction) => () => onAction(kind, target);
  if (!window.wb && !canManage) return null;
  return <Actions name={world.name}>{pick => <>
    {window.wb && <MenuItem disabled={downloads.busy(target.id)}
      onSelect={pick(() => void downloads.start(target.id, world.name))}>{t('server.download')}</MenuItem>}
    {canManage && <>
      <MenuItem onSelect={pick(select('members'))}>{t('server.members')}</MenuItem>
      <MenuItem onSelect={pick(select('choose'))}>{t('manage.owner')}</MenuItem>
      <div className="menu-sep" role="separator" />
      <MenuItem onSelect={pick(select('delete'))}><span className="destructive">{t('manage.delete')}</span></MenuItem>
    </>}
  </>}</Actions>;
}

export function DeleteDialog({ world, close, done }: {
  world: MembersTarget; close: () => void; done: () => void;
}) {
  const [local, setLocal] = useState(false);
  const [people, setPeople] = useState<WorldMembers>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const downloads = useWorldDownloads();
  useEffect(() => {
    void Promise.all([api.members(world.id), api.hasMovedWorld(world.id)]).then(([members, moved]) => {
      setLocal(moved);
      setPeople(members);
    }, err => setError(codeOf(err)));
  }, [world.id]);
  const names = people?.members.filter(m => !m.deactivated).map(m => m.writerName);
  const dismiss = useCallback(() => { if (!busy) close(); }, [busy, close]);
  const blocked = busy || downloads.busy(world.id) || !people || name.trim().normalize('NFC') !== world.name.normalize('NFC');
  const submit = async () => {
    if (blocked) return;
    setBusy(true);
    try {
      await api.deleteWorld(world.id, name);
      done();
    } catch (err) {
      setError(codeOf(err));
      setBusy(false);
    }
  };
  return <Dialog title={t('manage.deleteTitle', { world: world.name })} onClose={dismiss} onSubmit={submit}
    actions={<>
      <Button variant="ghost" disabled={busy} onClick={close}>{t('server.cancel')}</Button>
      <Button variant="danger" type="submit" disabled={blocked}>{t('manage.destroy')}</Button>
    </>}>
    <div className="form-stack">
      {people && <p>{t('manage.loss', { name: people.owner.writerName })} {names?.length ? t('manage.members', { names: names.join(t('app.listSeparator')) }) : ''}</p>}
      <p>{t('manage.retention')}</p>
      {local && <p>{t('manage.local')}</p>}
      {window.wb && <div><p>{t('manage.save')}</p>
        <Button disabled={busy || downloads.busy(world.id)} onClick={() => downloads.start(world.id, world.name)}>{t('server.download')}</Button></div>}
      <Input label={t('manage.type', { world: world.name })} value={name} onChange={e => setName(e.target.value)} />
      <ServerError code={error} />
    </div>
  </Dialog>;
}
