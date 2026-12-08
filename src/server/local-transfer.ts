import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { DatabaseSync } from 'node:sqlite';
import { TRANSFER_CHUNK_BYTES, type AuthorAssignment } from '../shared/server-api';
import type { LocalAuthor } from './author-list';
import { listAuthors, localWritingAuthor } from './author-list';
import type { ConnectedServers } from './connected-servers';
import { WORLD_FILE_NAME } from './db/world-db';
import { transferFiles } from './transfer-files';
import { markMoved, movedLocation } from './world-move';
import { WorldError, type WorldStore } from './world-store';

function destinationId(installationId: string, worldId: string): string {
  const hex = createHash('sha256').update(JSON.stringify([installationId, worldId])).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export class LocalTransfer {
  private readonly sending = new Set<string>();

  constructor(private readonly worlds: WorldStore, private readonly servers: ConnectedServers) {}

  locked(worldId: string): boolean {
    return this.sending.has(worldId);
  }

  authors(path: string, author: LocalAuthor) {
    const world = this.worlds.openFolder(path, localWritingAuthor(author));
    return listAuthors(this.worlds.db(world.id));
  }

  async upload(c: Context, path: string, serverId: string, assignments: AuthorAssignment[], author: LocalAuthor) {
    const { server, token } = this.servers.session(serverId);
    await this.servers.probe(server.address);
    const world = this.worlds.openFolder(path, localWritingAuthor(author));
    const db = this.worlds.db(world.id);
    const previous = movedLocation(db);
    if (previous && (!previous.pending || previous.address !== server.address)) throw new WorldError('world_moved');
    if (this.sending.has(world.id)) throw new WorldError('transfer_conflict');
    const id = previous?.worldId ?? destinationId(author.id, world.id);

    const uploaded = {
      ...world, id: `${server.id}~${id}`, path: '', moved: undefined,
      remote: { serverId, address: server.address, writerName: server.account.writerName, canManageMembers: true },
    };
    this.sending.add(world.id);
    return streamSSE(c, async (stream) => {
      let tmp: string | undefined;
      try {
        if (previous?.pending) {
          const status = await this.servers.json<{ published: boolean }>(
            server.address, `/api/uploads/${id}`, 'GET', undefined, token,
          );
          if (status.published) {
            markMoved(db, { address: server.address, worldId: id });
            await stream.writeSSE({ event: 'finished', data: JSON.stringify(uploaded) });
            return;
          }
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
                await result.body?.cancel();
                throw new WorldError('transfer_invalid');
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
        await stream.writeSSE({ event: 'failed', data: error instanceof WorldError ? error.code : 'transfer_invalid' });
      } finally {
        if (tmp) rmSync(tmp, { recursive: true, force: true });
        this.sending.delete(world.id);
      }
    });
  }
}
