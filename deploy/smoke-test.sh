#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the Builderr Server image}
test_server=${2:?Pass true for a Test Server or false for a release}
container=$(docker run --detach --network none "$image")
trap 'docker rm --force "$container" >/dev/null' EXIT

for attempt in {1..15}; do
  if [ "$(docker inspect --format '{{.State.Running}}' "$container")" != true ]; then break; fi
  if docker exec "$container" node -e '
    async function check() {
      const url = "http://127.0.0.1:8787";
      const response = await fetch(url + "/api/version", { signal: AbortSignal.timeout(2000) });
      const { apiVersion, testServer } = await response.json();
      const desktop = await fetch(url + "/api/app", { signal: AbortSignal.timeout(2000) });
      if (!response.ok || !Number.isInteger(apiVersion) || apiVersion < 1
        || testServer !== (process.argv[1] === "true") || desktop.status !== 401) process.exit(1);
      console.log(JSON.stringify({ apiVersion, testServer, desktopStatus: desktop.status }));
    }
    check().catch(() => process.exit(1));
  ' "$test_server"; then
    exit 0
  fi
  sleep 1
done

docker logs "$container"
exit 1
