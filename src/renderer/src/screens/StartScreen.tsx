import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppState, RecentWorld, WorldInfo } from '../../../shared/api';
import type { ServerListing } from '../../../shared/server-api';
import { api, codeOf } from '../api/client';
import { errorText, t } from '../i18n/i18n';
import { Button, Icon, MenuItem, useDismiss, useScrollingClass } from '../ui/components';
import { StartScreenUpdates } from './AppUpdates';
import { AuthorDialog } from './AuthorScreens';
import { CreateWorldDialog } from './CreateWorldDialog';
import { ConnectServerDialog, MembersDialog, ServerAccountDialog, type MembersTarget } from './ServerDialogs';
import { useWorldDownloads } from './WorldDownloads';
import { CancelMoveDialog, UploadWorldDialog } from './UploadWorldDialog';

interface Props {
  state: AppState;
  initialError: string | null;
  onState: (s: AppState) => void;
  onOpened: (w: WorldInfo) => void;
}

async function checkServer(server: ServerListing): Promise<ServerListing> {
  try {
    return await api.refreshServer(server.id);
  } catch (err) {
    return { ...server, checking: undefined, problem: codeOf(err) };
  }
}

export function StartScreen({ state, initialError, onState, onOpened }: Props) {
  const [dialog, setDialog] = useState<'create' | 'rename' | 'connect' | 'account' | null>(null);
  const [upload, setUpload] = useState<RecentWorld | null>(null);
  const [cancelling, setCancelling] = useState<RecentWorld | null>(null);
  const [members, setMembers] = useState<MembersTarget | null>(null);
  const [servers, setServers] = useState<ServerListing[]>([]);
  const [error, setError] = useState<string | null>(initialError);
  const [refresh, setRefresh] = useState(0);
  const downloads = useWorldDownloads();
  const scrollRef = useScrollingClass<HTMLElement>();
  const usable = servers.filter((server) => !server.checking && !server.problem);
  const remoteCount = servers.reduce((count, server) => count + server.worlds.length, 0);

  useEffect(() => {
    let active = true;
    void api.servers().then(
      (cached) => {
        if (!active) return;
        setServers(cached);
        for (const server of cached) {
          void checkServer(server).then((result) => {
            if (active) setServers((current) => current.map((entry) => entry === server ? result : entry));
          });
        }
      },
      (err) => { if (active) setError(errorText(codeOf(err))); },
    );
    return () => { active = false; };
  }, [refresh]);

  const open = async (load: () => Promise<WorldInfo>) => {
    setError(null);
    try {
      onOpened(await load());
    } catch (err) {
      setError(errorText(codeOf(err)));
      onState(await api.appState());
    }
  };

  const openFolder = async () => {
    const path = await window.wb?.pickFolder(t('start.openWorldPickerTitle'), state.defaultWorldsDir);
    if (path) await open(() => api.openWorld(path));
  };

  const retryServer = async (server: ServerListing) => {
    const pending: ServerListing = { ...server, problem: undefined, checking: true };
    setServers((current) => current.map((entry) => entry === server ? pending : entry));
    const result = await checkServer(pending);
    setServers((current) => current.map((entry) => entry === pending ? result : entry));
  };

  const onServerChanged = () => {
    setDialog(null);
    setServers([]);
    setRefresh((n) => n + 1);
  };

  return <div className="start">
    <main className="start-content wb-scroll" ref={scrollRef}>
      <div className="start-col">
        <header className="start-head">
          <div className="start-brand">
            <Icon name="world" size={20} /><h1 className="text-title">{t('app.name')}</h1>
          </div>
          <div className="start-author text-ui">
            <span>{t('start.writingAs', { name: state.authorName ?? '' })}</span>
            <Button variant="ghost" size="sm" onClick={() => setDialog('rename')}>{t('start.changeName')}</Button>
          </div>
        </header>
        <div className="start-actions">
          <Button variant="primary" icon="plus" onClick={() => setDialog('create')}>{t('start.createWorld')}</Button>
          {window.wb && <Button onClick={openFolder}>{t('start.openWorld')}</Button>}
          <Button icon="server" onClick={() => setDialog('connect')}>{t('server.connect')}</Button>
          {servers.length > 0 && <Button variant="ghost" onClick={() => setDialog('account')}>{t('server.account')}</Button>}
        </div>
        {error && <p className="start-error text-ui" role="alert">{error}</p>}
        {servers.map((server) => server.problem && <div className="start-error server-person text-ui" role="status" key={server.id}>
          <span>{server.problem === 'server_unreachable'
            ? t('server.checkConnection', { address: server.address })
            : t('server.serverUnavailable', { address: server.address, message: errorText(server.problem) })}</span>
          <Button size="sm" onClick={() => void retryServer(server)}>{t('server.retry')}</Button>
        </div>)}
        <section className="start-section">
          <h2 className="start-section-title text-section">{t('start.recentTitle')}</h2>
          {state.recentWorlds.length === 0 && remoteCount === 0 ? <div className="start-empty">
            <p className="text-ui-strong">{t('start.emptyTitle')}</p>
            <p className="text-ui">{t('start.emptyBody')}</p>
          </div> : <ul className="start-list">
            {state.recentWorlds.map((world) => {
              const movable = world.available && (!world.moved ? usable.length > 0
                : world.moved.pending && usable.some((server) => server.address === world.moved?.address));
              return <WorldRow key={world.path} name={world.name} available={world.available} open={() => open(() => api.openWorld(world.path))}
                detail={world.moved ? t(world.moved.pending ? 'server.movePending' : 'server.movedTo', { server: world.moved.address })
                  : world.available ? world.path : `${t('start.folderMissing')} · ${world.path}`}
                actions={(close) => <>
                  {movable && <MenuItem onSelect={() => { close(); setUpload(world); }}>
                    {t(world.moved ? 'server.resume' : 'server.upload')}
                  </MenuItem>}
                  {world.available && world.moved?.pending && <MenuItem onSelect={() => { close(); setCancelling(world); }}>
                    {t('server.cancelMove')}
                  </MenuItem>}
                  <MenuItem onSelect={() => {
                    close();
                    void api.forgetRecent(world.path).then(onState, (err) => setError(errorText(codeOf(err))));
                  }}>{t('start.removeFromList')}</MenuItem>
                </>} />;
            })}
            {servers.flatMap((server) => server.worlds.map((world) => {
              const id = `${server.id}~${world.id}`;
              const available = !server.checking && !server.problem;
              return <WorldRow key={id} name={world.name} remote available={available}
                open={() => open(() => api.openServerWorld(server.id, world.id))}
                detail={t('server.onServer', { server: server.address, owner: world.owner.writerName })}
                status={server.checking ? t('server.checking') : undefined}
                actions={!available ? undefined : (close) => <>
                  {window.wb && <MenuItem disabled={downloads.busy(id)} onSelect={() => { close(); void downloads.start(id, world.name); }}>{t('server.download')}</MenuItem>}
                  {world.canManageMembers && <MenuItem onSelect={() => {
                    close();
                    setMembers({ id, name: world.name, serverId: server.id, address: server.address });
                  }}>{t('server.members')}</MenuItem>}
                </>} />;
            }))}
          </ul>}
        </section>
      </div>
    </main>
    <StartScreenUpdates />
    {dialog === 'create' && <CreateWorldDialog defaultParentDir={state.defaultWorldsDir} servers={usable}
      onClose={() => setDialog(null)} onCreated={onOpened} />}
    {dialog === 'rename' && <AuthorDialog current={state.authorName ?? ''}
      onClose={() => setDialog(null)} onSaved={(result) => { setDialog(null); onState(result); }} />}
    {dialog === 'connect' && <ConnectServerDialog defaultName={state.authorName ?? ''}
      onClose={() => setDialog(null)} onConnected={onServerChanged} />}
    {dialog === 'account' && servers.length > 0 && <ServerAccountDialog servers={servers}
      onClose={() => setDialog(null)} onUpdated={onServerChanged} />}
    {upload && <UploadWorldDialog world={upload} servers={usable}
      onClose={() => setUpload(null)} onOpen={onOpened} onUploaded={() => {
        setRefresh((n) => n + 1);
        void api.appState().then(onState);
      }} />}
    {cancelling && <CancelMoveDialog world={cancelling} onClose={() => setCancelling(null)}
      onChanged={() => {
        setRefresh((n) => n + 1);
        void api.appState().then(onState);
      }} />}
    {members && <MembersDialog world={members} onClose={() => setMembers(null)} />}
  </div>;
}

function WorldRow({ name, detail, available, remote, status, actions, open }: {
  name: string; detail: string; available: boolean; remote?: boolean; status?: string; open: () => void;
  actions?: (close: () => void) => ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = () => setMenu(false);
  useDismiss(ref, menu, close);
  const item = <>
    <span className="start-world-icon"><Icon name={remote ? 'server' : 'world'} /></span>
    <span className="start-world-text">
      <span className="start-world-name text-ui-strong">{name}</span>
      <span className="start-world-path text-caption" title={detail}>{detail}</span>
      {status && <span className="start-world-path text-caption">{status}</span>}
    </span>
  </>;
  return <li className={available ? 'start-world' : 'start-world is-missing'}>
    {available ? <button type="button" className="start-world-open" onClick={open}
      aria-label={t('start.openRecent', { name })}>{item}</button> : <div className="start-world-open">{item}</div>}
    {actions && <div className="menu-anchor start-world-menu" ref={ref}>
      <Button variant="ghost" size="sm" icon="more" iconOnly aria-haspopup="menu" aria-expanded={menu}
        onClick={() => setMenu(!menu)}>{t('server.moreWorld', { name })}</Button>
      {menu && <div role="menu" className="menu" aria-label={name}>{actions(close)}</div>}
    </div>}
  </li>;
}
