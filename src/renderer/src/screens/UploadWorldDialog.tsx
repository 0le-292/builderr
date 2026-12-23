import { useEffect, useState } from 'react';
import type { ErrorCode, RecentWorld, WorldInfo } from '../../../shared/api';
import type { AccountRef, ServerListing } from '../../../shared/server-api';
import { api, codeOf, uploadWorld } from '../api/client';
import { t } from '../i18n/i18n';
import { Button, Dialog } from '../ui/components';
import { ServerError, ServerSelect } from './ServerDialogs';

type UploadStatus =
  | { kind: 'ready' }
  | { kind: 'uploading'; progress: number }
  | { kind: 'failed'; error: ErrorCode }
  | { kind: 'finished'; world: WorldInfo };

/** `servers`: only those that can be reached now. */
export function UploadWorldDialog({ world, servers, onClose, onUploaded, onOpen }: {
  world: RecentWorld; servers: ServerListing[]; onClose: () => void; onUploaded: () => void; onOpen: (world: WorldInfo) => void;
}) {
  const [targets] = useState(() => servers.filter((server) => !world.moved || server.address === world.moved.address));
  const [serverId, setServerId] = useState(targets[0]!.id);
  const [authors, setAuthors] = useState<{ id: string; name: string }[]>([]);
  const [accounts, setAccounts] = useState<AccountRef[]>([]);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<UploadStatus>({ kind: 'ready' });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [attempt, retry] = useState(0);
  const address = targets.find((server) => server.id === serverId)!.address;

  useEffect(() => {
    let active = true;
    setReady(false);
    setError(null);
    setChoices({});
    void Promise.all([api.uploadAuthors(world.path), api.uploadAccounts(serverId)]).then(
      ([local, remote]) => {
        if (!active) return;
        setAuthors(local);
        setAccounts(remote);
        const initial = local.flatMap((author) => {
          const matches = remote.filter((account) => account.writerName === author.name);
          return matches.length === 1 ? [[author.id, matches[0]!.id]] : [];
        });
        setChoices(Object.fromEntries(initial));
        setReady(true);
      },
      (err) => { if (active) setError(codeOf(err)); },
    );
    return () => { active = false; };
  }, [world.path, serverId, attempt]);

  const start = async () => {
    if (!ready || status.kind === 'uploading') return;
    setStatus({ kind: 'uploading', progress: 0 });
    try {
      const uploaded = await uploadWorld(world.path, serverId,
        authors.map(({ id }) => ({ authorId: id, accountId: choices[id] || null })),
        (progress) => setStatus({ kind: 'uploading', progress }));
      setStatus({ kind: 'finished', world: uploaded });
    } catch (err) {
      setStatus({ kind: 'failed', error: codeOf(err) });
    } finally {
      onUploaded();
    }
  };

  const caption = <p className="text-caption form-text">{t('server.worldOnServer', { world: world.name, server: address })}</p>;
  if (status.kind === 'uploading') return <Dialog title={t('server.uploading')} onClose={() => undefined} actions={null}>
    <div className="form-stack">
      {caption}
      <label className="server-progress">
        <span>{t('server.uploadingFiles')}</span><span>{status.progress}%</span>
        <progress value={status.progress} max={100} />
      </label>
    </div>
  </Dialog>;

  if (status.kind === 'failed') return <Dialog title={t('server.uploadFailed')} onClose={onClose}
    actions={<>
      <Button variant="ghost" onClick={onClose}>{t('server.close')}</Button>
      <Button variant="primary" onClick={start}>{t('server.retry')}</Button>
    </>}>
    <div className="form-stack">{caption}<ServerError code={status.error} /></div>
  </Dialog>;

  if (status.kind === 'finished') {
    const uploaded = status.world;
    return <Dialog title={t('server.uploadFinished')} onClose={onClose}
      actions={<>
        <Button variant="ghost" onClick={onClose}>{t('server.close')}</Button>
        <Button variant="primary" onClick={() => onOpen(uploaded)}>{t('server.openServerWorld')}</Button>
      </>}>
      <div className="form-stack">{caption}<p>{t('server.uploadedBody', { world: world.name, server: address })}</p></div>
    </Dialog>;
  }

  return <Dialog title={t('server.upload')} onClose={onClose} onSubmit={start}
    actions={<>
      <Button variant="ghost" onClick={onClose}>{t('server.cancel')}</Button>
      <Button variant="primary" type="submit" disabled={!ready}>{t('server.uploadAction')}</Button>
    </>}>
    <div className="form-stack">
      <p className="text-caption form-text">{world.name}</p>
      <ServerSelect label={t('server.server')} value={serverId} onChange={setServerId}>
        {targets.map((server) => <option key={server.id} value={server.id}>{server.address}</option>)}
      </ServerSelect>
      <p className="form-text">{t('server.uploadHelp')}</p>
      <div className="server-mapping">
        <span className="text-caption form-text">{t('server.nameInWorld')}</span>
        <span className="text-caption form-text">{t('server.accountOnServer', { server: address })}</span>
        {authors.map(({ id, name }) => <div key={id} className="server-mapping-row">
          <span>{name}</span>
          <select className="wb-input text-ui connection-select" value={choices[id] ?? ''} aria-label={name}
            onChange={(e) => setChoices({ ...choices, [id]: e.target.value })}>
            <option value="">{t('server.keepName')}</option>
            {accounts.map((account) => <option key={account.id} value={account.id}>{account.writerName}</option>)}
          </select>
        </div>)}
      </div>
      <p className="text-caption form-text">{t('server.uploadNote')}</p>
      <ServerError code={error} />
      {error && <Button onClick={() => retry((n) => n + 1)}>{t('server.retry')}</Button>}
    </div>
  </Dialog>;
}

/** For a move the server never confirmed. */
export function CancelMoveDialog({ world, onClose, onChanged }: {
  world: RecentWorld; onClose: () => void; onChanged: () => void;
}) {
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState<ErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const values = { world: world.name, server: world.moved?.address ?? '' };

  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { published } = await api.cancelMove(world.path);
      onChanged();
      if (published) setFinished(true);
      else onClose();
    } catch (err) {
      setError(codeOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (finished) return <Dialog title={t('server.uploadFinished')} onClose={onClose}
    actions={<Button variant="primary" onClick={onClose}>{t('server.close')}</Button>}>
    <p>{t('server.uploadedBody', values)}</p>
  </Dialog>;

  return <Dialog title={t('server.cancelMoveTitle')} onClose={busy ? () => undefined : onClose} onSubmit={cancel}
    actions={<>
      <Button variant="ghost" disabled={busy} onClick={onClose}>{t('server.back')}</Button>
      <Button variant="primary" type="submit" disabled={busy}>{t('server.cancelMoveAction')}</Button>
    </>}>
    <div className="form-stack">
      <p>{t('server.cancelMoveBody', values)}</p>
      <ServerError code={error} />
    </div>
  </Dialog>;
}
