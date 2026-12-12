// Entry point of the standalone server build (npm run build:server).

import { runCli } from './cli';

const { exitCode, stop } = await runCli(process.argv.slice(2), process.env, (line) => console.log(line));
process.exitCode = exitCode;

if (stop) {
  // "docker stop" sends SIGTERM: close the World files cleanly.
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => void stop().then(() => process.exit(0)));
  }
}
