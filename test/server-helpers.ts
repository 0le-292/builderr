// The standalone server (M6.2) in tests: called without network, with its own data folder.
import { randomUUID } from 'node:crypto';
import { createServerApp, type ServerAppOptions } from '../src/server/standalone/app';
import { CLIENT_HEADER, type LiveEvent } from '../src/shared/server-api';
import { tempDir, track } from './helpers';

export type Call = (method: string, path: string, body?: unknown) => Promise<{ status: number; body: any }>;

export function standaloneServer(options: Partial<ServerAppOptions> = {}) {
  const dataDir = options.dataDir ?? tempDir();
  const server = createServerApp({ ...options, dataDir });
  track({ worlds: { closeAll: server.close } });

  const callAs = (token: string | null): Call => async (method, path, body) => {
    const res = await server.app.request(path, {
      method,
      headers: {
        // Reached under the VPS's own address, not 127.0.0.1.
        host: '100.64.0.1:4100',
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const json = res.headers.get('content-type')?.includes('application/json');
    return { status: res.status, body: !text ? null : json ? JSON.parse(text) : text };
  };

  /** Registers an Account and returns how to call the server as it. */
  const register = async (writerName: string, email = `${writerName.toLowerCase()}@kethra.example`, password = 'correct horse') => {
    const res = await callAs(null)('POST', '/api/accounts', { writerName, email, password });
    if (res.status !== 201) throw new Error(`Could not register ${writerName}: ${res.body?.error?.code}`);
    return { call: callAs(res.body.token), token: res.body.token as string, ...(res.body.account as { id: string; writerName: string; email: string; isServerAdmin: boolean }) };
  };

  return { ...server, dataDir, callAs, anonymous: callAs(null), register };
}

export const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

/** What a program heard about its own right to be there. */
export const about = (events: LiveEvent[]) => events.filter((e) => e.type === 'access' || e.type === 'ended');

/** A running program of an Account, with its live connection to the World at `base`. */
export async function liveProgram(app: ReturnType<typeof createServerApp>['app'], base: string, token: string, entryId: string) {
  const headers = { host: '100.64.0.1:4100', 'content-type': 'application/json', authorization: `Bearer ${token}`, [CLIENT_HEADER]: randomUUID() };
  const events: LiveEvent[] = [];
  let ended = false;
  const res = await app.request(`${base}/live`, { headers });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  void (async () => {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      for (const part of value.split('\n\n')) if (part.startsWith('data: ')) events.push(JSON.parse(part.slice(6)) as LiveEvent);
    }
    ended = true;
  })();
  await settle();
  const lock = () => app.request(`${base}/entries/${entryId}/lock`, { method: 'PUT', headers });
  return { events, lock, ended: () => ended };
}

/** Starts a request whose body is still on its way. The returned function sends it and gives the answer. */
export async function beginRequest(app: ReturnType<typeof createServerApp>['app'], token: string, method: string, path: string, body: unknown) {
  let finish = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      finish = () => {
        controller.enqueue(new TextEncoder().encode(JSON.stringify(body)));
        controller.close();
      };
    },
  });
  const response = app.request(path, {
    method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: stream, duplex: 'half',
  } as RequestInit);
  await new Promise((resolve) => setTimeout(resolve, 5));
  return async () => {
    finish();
    const res = await response;
    return { status: res.status, body: await res.json() };
  };
}
