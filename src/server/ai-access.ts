import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { problem, type AiResult } from './ai-queries';
import type { AiAccessSettings } from '../shared/api';
import type { AppSettingsStore } from './app-settings';
import type { SessionProtection } from './connected-servers';

type Query = (id: string, params: URLSearchParams) => Promise<AiResult>;
const string = z.string().trim().min(1).max(512);
const date = string.describe('World date, e.g. 50214, 3.50214 or 12.3.50214.');
const tools = {
  world_overview: ['Show the open world, present, era suffix, entry type counts and relation groups.', {}],
  search_entries: ['Search names, aliases, text and fields. Returns up to 50 matches.', { query: string }],
  list_entries: ['List 50 entries by type name or id, starting at a zero-based offset.', {
    type: string, offset: z.number().int().nonnegative().optional(),
  }],
  get_entry: ['Read one entry with fields, text, dates, relations and mentions. Supply either id or exact name.', {
    id: string.optional(), name: string.optional(),
  }],
  at_date: ['Show active relations, living characters with ages, organizations, states and events on a world date.', { date }],
  timeline_between: ['List dated events, lifespans, existences and relations overlapping an inclusive range in time order.', {
    from: date, to: date,
  }],
} as const;

const off = 'AI Access is turned off in Builderr.';
const noWorld = 'No world is open in Builderr.';

export class AiAccess {
  private listener?: Server;
  private key: string | null;
  private world: { id: string } | null = null;
  private pending = Promise.resolve();
  private stopped = false;

  constructor(private settings: AppSettingsStore, private query: Query, private protection?: SessionProtection) {
    const saved = settings.get().protectedAiKey;
    this.key = saved && protection?.decrypt(saved) || null;
  }

  selectWorld(id: string | null) {
    if (id !== this.world?.id) this.world = id === null ? null : { id };
  }

  state() {
    return { ...this.settings.get().aiAccess, key: this.key, listening: !!this.listener?.listening };
  }

  async start() {
    const { aiAccess } = this.settings.get();
    if (this.key) this.listener = await this.listen(aiAccess, this.key);
    else if (aiAccess.enabled) await this.configure(aiAccess);
  }

  configure(config: AiAccessSettings, rotate = false) {
    // Serialize port changes and key rotation.
    const change = this.pending.then(async () => {
      if (this.stopped) return;
      const key = rotate || (config.enabled && !this.key) ? randomBytes(32).toString('base64url') : this.key;
      const encrypted = key && this.protection?.encrypt(key) || null;
      const previous = this.listener;
      const oldConfig = this.settings.get().aiAccess;
      const samePort = previous !== undefined && config.port === oldConfig.port;
      let next: Server | undefined;
      // The old listener can stay live during a port change until the new bind succeeds.
      if (samePort) {
        this.listener = undefined;
        await this.closeListener(previous);
      }
      try {
        if (key) {
          try {
            next = await this.listen(config, key);
          } catch (error) {
            // The local disabled-status listener is best effort when switching off.
            if (config.enabled || config.port !== oldConfig.port) throw error;
          }
        }
        this.settings.setAiAccess(config, encrypted);
      } catch (error) {
        await this.closeListener(next);
        if (samePort && this.key) this.listener = await this.listen(oldConfig, this.key).catch(() => undefined);
        throw error;
      }
      this.listener = next;
      this.key = key;
      if (!samePort) await this.closeListener(previous);
    });
    this.pending = change.catch(() => {});
    return change;
  }

  // After first use a configured local client can still learn why access is off.
  // Never bind to the network or run a World query while disabled.
  private async listen(config: AiAccessSettings, key: string) {
    const listener = this.createListener(config, key);
    await new Promise<void>((resolve, reject) => {
      listener.once('error', reject);
      listener.listen(config.port, config.enabled && config.otherDevices ? undefined : '127.0.0.1', () => resolve());
    });
    return listener;
  }

  private createListener(config: AiAccessSettings, key: string) {
    const expected = Buffer.from(`Bearer ${key}`);
    const listener = createServer((req, res) => {
      const deny = (status: number) => res.writeHead(status).end();
      const origin = req.headers.origin;
      if (origin !== undefined && origin !== `http://127.0.0.1:${config.port}`) return deny(403);
      const auth = Buffer.from(req.headers.authorization ?? '');
      if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) return deny(401);
      if (req.url !== '/mcp') return deny(404);
      if (req.method !== 'POST') return deny(405);

      // Stateless Streamable HTTP: no shared sessions or streams across World changes.
      const server = new McpServer({ name: 'builderr', version: '1.0.0' });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.once('close', () => void server.close());
      for (const [tool, [description, inputSchema]] of Object.entries(tools)) {
        server.registerTool(tool, { description, inputSchema, annotations: { readOnlyHint: true } }, async (args: Record<string, unknown>) => {
          if (!config.enabled || this.listener !== listener) {
            return { content: [{ type: 'text' as const, text: off }], isError: true };
          }
          const params = new URLSearchParams();
          for (const [name, value] of Object.entries(args)) params.set(name, String(value));
          params.set('tool', tool);
          const world = this.world;
          const result = world ? await this.query(world.id, params).catch(() => problem('Cannot read the open world.')) : problem(noWorld);
          const safe = this.listener !== listener ? problem(off) : world !== this.world ? problem(noWorld) : result;
          return { content: [{ type: 'text' as const, text: safe.text }], isError: safe.isError };
        });
      }
      void server.connect(transport).then(() => transport.handleRequest(req, res)).catch(() => {
        if (!res.headersSent) deny(500);
        else res.end();
      });
    });
    return listener;
  }

  private async closeListener(listener?: Server) {
    if (!listener) return;
    await new Promise<void>((resolve) => {
      listener.close(() => resolve());
      listener.closeAllConnections();
    });
  }

  async stop() {
    this.stopped = true;
    await this.pending;
    const listener = this.listener;
    this.listener = undefined;
    await this.closeListener(listener);
  }
}
