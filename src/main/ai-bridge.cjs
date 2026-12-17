// Run with Builderr's embedded Node runtime, outside app.asar. Only JSON-RPC goes to stdout.
const { createInterface } = require('node:readline');

const port = Number(process.env.BUILDERR_PORT);
const key = process.env.BUILDERR_KEY;
if (!Number.isInteger(port) || port < 1 || port > 65535 || !key) process.exit(1);

async function forward(message) {
  let reply;
  try {
    // Builderr's stateless transport always answers requests with JSON and notifications with 202.
    const response = await fetch(`http://127.0.0.1:${port}/mcp`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error();
    if (response.status === 202) return;
    reply = await response.json();
  } catch {
    if (message.id === undefined) return;
    reply = { jsonrpc: '2.0', id: message.id, error: {
      code: -32000, message: 'Cannot reach Builderr. Check that Builderr is running with AI Access turned on. If it is, copy the AI Access configuration again.',
    } };
  }
  process.stdout.write(JSON.stringify(reply) + '\n');
}

createInterface({ input: process.stdin }).on('line', line => {
  try {
    const message = JSON.parse(line);
    if (message?.jsonrpc === '2.0') void forward(message);
  } catch {
    process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}\n');
  }
});
