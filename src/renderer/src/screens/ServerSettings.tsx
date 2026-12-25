import { useEffect, useState } from 'react';
import type { ErrorCode } from '../../../shared/api';
import type { DeletedWorld, ManagedAccount, ManagedAccountPatch, ManagedWorld, ManagedWorlds, ServerBackups, ServerListing } from '../../../shared/server-api';
import { api, codeOf, detailsOf } from '../api/client';
import { t } from '../i18n/i18n';
import { Button, Dialog, Icon, MenuItem, useScrollingClass } from '../ui/components';
import { Actions, WorldActions, worldTarget, DeleteDialog, MembersDialog, ServerError, type WorldAction, type MembersTarget } from './ServerDialogs';

const tabs = ['worlds', 'accounts', 'backups'] as const;
type Tab = typeof tabs[number];
const days = (count: number) => t(count === 1 ? 'manage.day' : 'manage.days', { count });
const size = (n: number) => new Intl.NumberFormat(t('app.locale'), {
  style: 'unit', unit: n >= 1e9 ? 'gigabyte' : 'megabyte', maximumFractionDigits: 1,
}).format(n / (n >= 1e9 ? 1e9 : 1e6));
const date = (value: string | null) => value ? new Date(value).toLocaleString(t('app.locale'), {
  dateStyle: 'medium', timeStyle: 'short', hourCycle: 'h23',
}) : t('manage.never');

export function RecentlyDeleted({ servers, refresh }: { servers: ServerListing[]; refresh: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [rows, setRows] = useState<{ server: ServerListing; world: DeletedWorld }[]>([]);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    setError(null);
    void Promise.all(servers.filter(s => !s.checking && !s.problem).map(async server => {
      const deleted = await api.deletedWorlds(server.id).catch(err => {
        if (active) setError(codeOf(err));
        return [];
      });
      return deleted.filter(w => w.owner.id === server.account.id).map(world => ({ server, world }));
    })).then(results => { if (active) setRows(results.flat()); });
    return () => { active = false; };
  }, [servers]);
  return <>
    <ServerError code={error} />
    {rows.length > 0 && <section className="start-section text-ui">
      <button className="wb-side-row text-section" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />{t('manage.deleted')}
        <span className="wb-side-count text-ui">{rows.length}</span>
      </button>
      {expanded && rows.map(({ server, world }) => <div key={server.id + world.id} className="server-person record">
        <div>{world.name}<p className="wb-side-count wb-number text-caption">{t('manage.left', { address: server.address, days: days(world.daysLeft) })}</p></div>
        <Button size="sm" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await api.restoreWorld(server.id, world.id); refresh(); }
          catch (err) { setError(codeOf(err)); setBusy(false); }
        }}>{t('manage.restore')}</Button>
      </div>)}
    </section>}
  </>;
}

export function ServerSettings({ servers, close }: {
  servers: ServerListing[]; close: () => void;
}) {
  const scrollRef = useScrollingClass<HTMLElement>();
  const [id, setId] = useState(servers[0]!.id);
  const [tab, setTab] = useState<Tab>('worlds');
  const server = servers.find(s => s.id === id) ?? servers[0]!;
  return <div className="start"><main ref={scrollRef} className="start-content wb-scroll">
    <div className="settings admin text-ui">
      <header className="settings-head"><h1 className="settings-title text-title">{t('manage.title')}</h1>
        <Button icon="x" iconOnly variant="ghost" onClick={close}>{t('server.close')}</Button>
      </header>
      <div className="settings-layout">
        <nav className="settings-tabs"><div role="tablist" className="settings-tab-group">
          <span className="settings-tab-label text-label">{t('server.server')}</span>
          {tabs.map(key => <button key={key} role="tab" className="wb-side-row settings-tab text-ui"
            aria-selected={tab === key} onClick={() => setTab(key)}>{t(`manage.${key}`)}</button>)}
        </div></nav>
        <div className="settings-general">
          <label className="settings-row-value form-text">{t('server.server')}
            <select className="wb-input text-ui" value={server.id} onChange={e => setId(e.target.value)}>
              {servers.map(s => <option key={s.id} value={s.id}>{s.address}</option>)}
            </select>
          </label>
          <Panel key={server.id + tab} server={server} tab={tab} close={close} />
        </div>
      </div>
    </div>
  </main></div>;
}

type WorldRef = Pick<ManagedWorld, 'id' | 'name'>;

function TableHead({ labels }: { labels: string[] }) {
  return <thead><tr>{labels.map(label => <th key={label} scope="col" className="text-label">{label}</th>)}</tr></thead>;
}

type AccountAction = { account: ManagedAccount; kind: 'reset' | 'disable' } |
  { account: ManagedAccount; kind: 'blocked'; owned: WorldRef[] } |
  { account: ManagedAccount; kind: 'temporary'; password: string };

function Panel({ server, tab, close }: {
  server: ServerListing; tab: Tab; close: () => void;
}) {
  const id = server.id;
  const settings = api.settings(id);
  const [worlds, setWorlds] = useState<ManagedWorlds>();
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [registration, setRegistration] = useState<boolean>();
  const [backup, setBackup] = useState<ServerBackups>();
  const [action, setAction] = useState<AccountAction>();
  const [target, setTarget] = useState<{ world: MembersTarget; kind: WorldAction }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const source = api.settings(id);
    const load = async () => {
      if (tab === 'worlds') setWorlds(await source.worlds());
      if (tab === 'backups') setBackup(await source.backups());
      if (tab === 'accounts') {
        const [list, options] = await Promise.all([source.accounts(), source.registration()]);
        setAccounts(list);
        setRegistration(options.registrationOpen);
      }
    };
    void load().catch(err => setError(codeOf(err)));
  }, [id, tab]);

  useEffect(() => {
    if (!backup?.running) return;
    let active = true;
    const poll = async () => {
      try {
        const state = await api.settings(id).backups();
        if (active) {
          setBackup(state);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(codeOf(err));
          timer = setTimeout(poll, 5000);
        }
      }
    };
    let timer = setTimeout(poll, 1000);
    return () => { active = false; clearTimeout(timer); };
  }, [id, backup]);

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try { await task(); } catch (err) { setError(codeOf(err)); } finally { setBusy(false); }
  };
  const cancel = () => {
    if (busy) return;
    setAction(undefined);
    setTarget(undefined);
    setError(null);
    setCopied(false);
  };
  const changed = () => {
    cancel();
    if (tab === 'worlds') void run(async () => setWorlds(await settings.worlds()));
  };
  const open = (kind: WorldAction, world: MembersTarget) => {
    cancel();
    setTarget({ kind, world });
  };
  const update = (account: ManagedAccount, patch: ManagedAccountPatch) => run(async () => {
    try {
      const updated = await settings.update(account.id, patch);
      setAccounts(accounts.map(a => a.id === account.id ? updated : a));
      setAction(undefined);
      if (account.id === server.account.id && (!updated.isServerAdmin || updated.deactivatedAt)) close();
    } catch (err) {
      const owned = detailsOf(err).worlds;
      if (codeOf(err) !== 'account_owns_worlds' || !owned) throw err;
      setAction({ account, kind: 'blocked', owned });
    }
  });
  const failed = backup?.lastFailure && (!backup.lastSuccess || backup.lastFailure > backup.lastSuccess);
  const admins = accounts.filter(a => a.isServerAdmin && !a.deactivatedAt);
  const startBackup = () => run(async () => {
    try {
      setBackup(await settings.startBackup());
    } catch (err) {
      // Another admin or the daily schedule may have started it in the meantime.
      if (codeOf(err) !== 'backup_running') throw err;
      setBackup(await settings.backups());
    }
  });
  const restore = (w: DeletedWorld) => run(async () => {
    await api.restoreWorld(id, w.id);
    setWorlds(await settings.worlds());
  });

  return <>
    {!action && <ServerError code={error} />}
    {worlds && <div className="world-lists">
      <section className="settings-section"><h2 className="text-section">{t('manage.worlds')}</h2>
        <table className="records wb-number">
          <TableHead labels={[t('manage.name'), t('server.owner'), t('manage.size'), t('manage.edited'), '']} />
          <tbody>{worlds.worlds.map(w => <tr key={w.id}><td>{w.name}</td><td>{w.owner.writerName}</td>
            <td>{size(w.size)}</td><td>{date(w.lastEditedAt)}</td>
            <td><WorldActions canManage server={server} world={w} onAction={open} /></td></tr>)}</tbody>
        </table>
      </section>
      {!!worlds.deleted.length && <section className="settings-section"><h2 className="text-section">{t('manage.deleted')}</h2>
        <p className="wb-side-count">{t('manage.restoreHint')}</p>
        <table className="records wb-number">
          <TableHead labels={[t('manage.name'), t('server.owner'), t('manage.size'), t('manage.time'), '']} />
          <tbody>{worlds.deleted.map(w => <tr key={w.id}><td>{w.name}</td><td>{w.owner.writerName}</td>
            <td>{size(w.size)}</td><td>{days(w.daysLeft)}</td>
            <td><Button size="sm" disabled={busy} onClick={() => restore(w)}>{t('manage.restore')}</Button></td></tr>)}</tbody>
        </table>
      </section>}
    </div>}
    {registration !== undefined && <>
      <section className="settings-section"><h2 className="text-section">{t('manage.registration')}</h2>
        <label className="check"><input type="checkbox" checked={registration} disabled={busy}
          onChange={() => run(async () => setRegistration((await settings.setRegistrationOpen(!registration)).registrationOpen))} />
          {t('manage.allow')}</label>
      </section>
      <section className="settings-section"><h2 className="text-section">{t('manage.accounts')}</h2>
        {accounts.map(a => {
          const last = admins.length === 1 && admins[0]?.id === a.id;
          return <div className="record" key={a.id}>
            <div className="server-person">
              <div>{a.writerName}<p className="wb-side-count text-label">{a.email}</p></div>
              {a.deactivatedAt ? <>
                <span className="form-text">{t('manage.inactive')}</span>
                <Button size="sm" disabled={busy} onClick={() => update(a, { deactivated: false })}>{t('manage.activate')}</Button>
              </> : <>
                <label className="check"><input type="checkbox" checked={a.isServerAdmin} disabled={last || busy}
                  onChange={() => update(a, { isServerAdmin: !a.isServerAdmin })} />{t('manage.admin')}</label>
                <label className="check"><input type="checkbox" checked={a.canCreateWorlds} disabled={busy}
                  onChange={() => update(a, { canCreateWorlds: !a.canCreateWorlds })} />{t('manage.create')}</label>
                <Actions name={a.writerName}>{pick => <>
                  <MenuItem disabled={busy || a.id === server.account.id}
                    onSelect={pick(() => setAction({ kind: 'reset', account: a }))}>{t('manage.reset')}</MenuItem>
                  <div className="menu-sep" role="separator" />
                  <MenuItem disabled={busy || last} onSelect={pick(() => setAction({ kind: 'disable', account: a }))}>{t('manage.disable')}</MenuItem>
                </>}</Actions>
              </>}
            </div>
            {last && <p className="text-label form-text">{t('manage.last')}</p>}
          </div>;
        })}
      </section>
    </>}
    {backup && <>
      <section className="settings-section"><h2 className="text-section">{t('manage.backups')}</h2>
        <div className="server-person">
          <div className="backup-state wb-number" role="status">
            {failed && <>
              <p className="destructive text-ui-strong">{t('manage.failed', { date: date(backup.lastFailure) })}</p>
              <p>{t('manage.retryBackup')}</p>
            </>}
            {backup.running && <p>{t('manage.running')}</p>}
            <p className="wb-side-count">{t('manage.success', { date: date(backup.lastSuccess) })}</p>
            {!failed && <p className="wb-side-count">{t('manage.failure', { date: date(backup.lastFailure) })}</p>}
          </div>
          <Button variant="primary" disabled={busy || backup.running}
            onClick={startBackup}>
            {t('manage.now')}</Button>
        </div>
      </section>
      <section className="settings-section"><h2 className="text-section">{t('manage.available')}</h2>
        <p className="wb-side-count">{t('manage.keep')}</p>
        <table className="records wb-number">
          <TableHead labels={[t('manage.date'), t('manage.typeBackup'), t('manage.size')]} />
          <tbody>{backup.backups.map(b => <tr key={b.id}><td>{date(b.createdAt)}</td>
            <td>{t(b.manual ? 'manage.manual' : 'manage.daily')}</td><td>{size(b.size)}</td></tr>)}</tbody>
        </table>
      </section>
    </>}
    {target && (target.kind === 'delete'
      ? <DeleteDialog world={target.world} close={cancel} done={changed} />
      : <MembersDialog world={target.world} choose={target.kind === 'choose'} onClose={cancel} onTransfer={changed} />)}
    {action && <Dialog title={t(action.kind === 'temporary' ? 'manage.temporary' : action.kind === 'blocked'
      ? 'manage.blocked' : action.kind === 'reset' ? 'manage.resetTitle' : 'manage.disableTitle', { name: action.account.writerName })}
      onClose={cancel} actions={<>
        <Button variant="ghost" disabled={busy} onClick={cancel}>{t(action.kind === 'disable' || action.kind === 'reset' ? 'server.cancel' : 'server.close')}</Button>
        {action.kind === 'disable' && <Button variant="danger" disabled={busy}
          onClick={() => update(action.account, { deactivated: true })}>{t('manage.deactivate')}</Button>}
        {action.kind === 'reset' && <Button variant="primary" disabled={busy} onClick={() => run(async () => {
          const { password } = await settings.reset(action.account.id);
          setAction({ kind: 'temporary', account: action.account, password });
        })}>{t('manage.resetNow')}</Button>}
      </>}>
      <div className="form-stack">
        <div>{action.account.writerName}<p className="form-text text-caption">{action.account.email}</p></div>
        {action.kind === 'temporary' ? <>
          <p>{t('manage.once', { name: action.account.writerName })}</p>
          <div className="server-person"><output className="text-title wb-number">{action.password}</output>
            <Button variant="primary" onClick={() => run(async () => {
              await navigator.clipboard.writeText(action.password);
              setCopied(true);
            })}>{t(copied ? 'manage.copied' : 'manage.copy')}</Button></div>
          <p className="form-text">{t('manage.must', { name: action.account.writerName })}</p>
        </> : action.kind === 'blocked' ? <>
          <p>{t('manage.blockedHint')}</p>
          {action.owned.map(w => <div key={w.id} className="server-person record"><span>{w.name}</span>
            <Button size="sm" onClick={() => open('choose', worldTarget(server, w))}>{t('manage.owner')}</Button></div>)}
        </> : <p>{t(action.kind === 'disable' ? 'manage.disableHint' : 'manage.resetHint')}</p>}
        <ServerError code={error} />
      </div>
    </Dialog>}
  </>;
}
