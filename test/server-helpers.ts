// The standalone server (M6.2) in tests: called without network, with its own data folder.
import { createServerApp, type ServerAppOptions } from '../src/server/standalone/app';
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
