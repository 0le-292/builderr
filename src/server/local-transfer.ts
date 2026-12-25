import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { DatabaseSync } from 'node:sqlite';
import type { ApiErrorBody, ErrorCode } from '../shared/api';
import { TRANSFER_CHUNK_BYTES, type AuthorAssignment, type MovedWorldLocation } from '../shared/server-api';
import type { LocalAuthor } from './author-list';
import { listAuthors, localWritingAuthor } from './author-list';
import type { ConnectedServers } from './connected-servers';
import { WORLD_FILE_NAME } from './db/world-db';
import { transferFiles } from './transfer-files';
import { markMoved, movedLocation } from './world-move';
import { WorldError, type WorldStore } from './world-store';

/** The server answers these before it takes anything, so nothing was published. */
const NOT_ALLOWED: readonly ErrorCode[] = ['forbidden', 'unauthorized', 'password_change_required'];

export class LocalTransfer {
  private readonly sending = new Set<string>();
  /** Uploads that broke off before their last step. A retry continues them instead of leaving a half copy on the server. */
  private readonly unfinished = new Map<string, string>();

  constructor(private readonly worlds: WorldStore, private readonly servers: ConnectedServers) {}

  locked(worldId: string): boolean {
    return this.sending.has(worldId);
  }

  authors(path: string, author: LocalAuthor) {
    const world = this.worlds.openFolder(path, localWritingAuthor(author));
    return listAuthors(this.worlds.db(world.id));
  }

  /**
   * Gives up a move the server has not confirmed. If the server turns out to have the World,
   * the move is completed instead, so that two editable copies do not arise unnoticed.
   */
  async cancel(path: string, author: LocalAuthor): Promise<{ published: boolean }> {
    const world = this.worlds.openFolder(path, localWritingAuthor(author));
    const db = this.worlds.db(world.id);
    const location = movedLocation(db);
    if (!location) return { published: false };
    if (!location.pending) throw new WorldError('world_moved');
    if (this.sending.has(world.id)) throw new WorldError('transfer_conflict');
    this.sending.add(world.id);
    try {
      const published = await this.isPublished(location);
      if (published) markMoved(db, { address: location.address, worldId: location.worldId });
      else db.exec('DROP TABLE moved_world');
      return { published };
    } finally {
      this.sending.delete(world.id);
    }
  }

  /** False also when the server cannot be asked: the Author decides then. */
  private async isPublished({ address, worldId }: MovedWorldLocation): Promise<boolean> {
    try {
      const { server, token } = this.servers.sessionAt(address);
      const status = await this.servers.json<{ published: boolean }>(
        server.address, `/api/uploads/${worldId}`, 'GET', undefined, token,
      );
      return status.published;
    } catch (error) {
      if (!(error instanceof WorldError)) throw error;
      // The server answers this when the World is there but belongs to another Account.
      return error.code === 'transfer_conflict';
    }
  }

  async upload(c: Context, path: string, serverId: string, assignments: AuthorAssignment[], author: LocalAuthor) {
    const { server, token } = this.servers.session(serverId);
    await this.servers.probe(server.address);
    const world = this.worlds.openFolder(path, localWritingAuthor(author));
    const db = this.worlds.db(world.id);
    const previous = movedLocation(db);
    if (previous && (!previous.pending || previous.address !== server.address)) throw new WorldError('world_moved');
    if (this.sending.has(world.id)) throw new WorldError('transfer_conflict');
    // Never derived from the World: a copy of its folder must not pass for an upload that already happened.
    const key = JSON.stringify([server.address, world.path]);
    const id = previous?.worldId ?? this.unfinished.get(key) ?? randomUUID();
    if (!previous) this.unfinished.set(key, id);

    const uploaded = {
      ...world, id: `${server.id}~${id}`, path: '', moved: undefined,
      remote: { serverId, address: server.address, writerName: server.account.writerName, canManageMembers: true, access: 'write' as const },
    };
    this.sending.add(world.id);
    return streamSSE(c, async (stream) => {
      let tmp: string | undefined;
      /** The server said that an earlier try did not arrive. */
      let notPublished = !previous;
      try {
        if (previous) {
          const status = await this.servers.json<{ published: boolean }>(
            server.address, `/api/uploads/${id}`, 'GET', undefined, token,
          );
          if (status.published) {
            markMoved(db, { address: server.address, worldId: id });
            await stream.writeSSE({ event: 'finished', data: JSON.stringify(uploaded) });
            return;
          }
          notPublished = true;
        }
        tmp = mkdtempSync(join(tmpdir(), 'builderr-upload-'));
        const dbPath = join(tmp, WORLD_FILE_NAME);
        db.prepare('VACUUM INTO ?').run(dbPath);
        const snapshot = new DatabaseSync(dbPath);
        let files: ReturnType<typeof transferFiles>;
        try {
          // Remove any pending marker from a retried upload's copy.
          snapshot.exec('DROP TABLE IF EXISTS moved_world');
          files = transferFiles(snapshot, world.path, dbPath);
        } finally {
          snapshot.close();
        }
        let sent = 0;
        const total = files.reduce((sum, file) => sum + file.size, 0);
        const buffer = Buffer.alloc(TRANSFER_CHUNK_BYTES);
        for (const file of files) {
          const handle = await open(file.path);
          try {
            for (let offset = 0; offset < file.size;) {
              if (stream.aborted) return;
              const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, file.size - offset), offset);
              if (!bytesRead) throw new WorldError('transfer_invalid');
              const query = new URLSearchParams({ file: file.name, offset: String(offset) });
              const result = await this.servers.request(server.address, `/api/uploads/${id}/chunk?${query}`, {
                method: 'PUT', body: Uint8Array.from(buffer.subarray(0, bytesRead)),
              }, token);
              if (!result.ok) {
                const code = ((await result.json().catch(() => null)) as Partial<ApiErrorBody> | null)?.error?.code;
                throw new WorldError(code && NOT_ALLOWED.includes(code) ? code : 'transfer_invalid');
              }
              offset += bytesRead;
              sent += bytesRead;
              await stream.writeSSE({ event: 'progress', data: String(Math.floor(sent / total * 99)) });
            }
          } finally {
            await handle.close();
          }
        }
        if (stream.aborted) return;
        // From here on the id may be published; only the marker in the World may bring it back.
        this.unfinished.delete(key);
        // A lost reply after publication must never leave the old copy editable.
        markMoved(db, { address: server.address, worldId: id, pending: true });
        try {
          await this.servers.json(server.address, `/api/uploads/${id}/finish`, 'POST', { assignments }, token);
        } catch (error) {
          // A definitive rejection from the server leaves the original editable for another attempt.
          if (!previous && error instanceof WorldError && ['transfer_invalid', 'account_not_found'].includes(error.code)) {
            db.exec('DROP TABLE moved_world');
          }
          throw error;
        }
        markMoved(db, { address: server.address, worldId: id });
        await stream.writeSSE({ event: 'finished', data: JSON.stringify(uploaded) });
      } catch (error) {
        // Without the right to upload, waiting for a retry would only keep the original read-only.
        if (notPublished && error instanceof WorldError && NOT_ALLOWED.includes(error.code)) db.exec('DROP TABLE IF EXISTS moved_world');
        await stream.writeSSE({ event: 'failed', data: error instanceof WorldError ? error.code : 'transfer_invalid' });
      } finally {
        if (tmp) rmSync(tmp, { recursive: true, force: true });
        this.sending.delete(world.id);
      }
    });
  }
}
