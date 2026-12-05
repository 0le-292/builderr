#!/usr/bin/env bash
# Startet einen Befehl mit unsichtbarem Bildschirm (Xvfb), z. B.:
#   bash scripts/xvfb.sh npm run screenshots
# Findet xvfb-run im System (Claude-Cloud) oder dort, wo scripts/codex-setup.sh
# es ohne Admin-Rechte ablegt (Codex-Cloud). Kein Verlass auf ~/.bashrc:
# Nicht-interaktive Shells lesen sie unter Debian nicht.
set -euo pipefail
XVFB_BIN="$(cd "$(dirname "$0")/.." && pwd)/.tools/xvfb/usr/bin"
if ! command -v xvfb-run >/dev/null 2>&1; then
  if [ -x "$XVFB_BIN/xvfb-run" ]; then
    export PATH="$XVFB_BIN:$PATH"
  else
    echo "xvfb-run fehlt. Zuerst 'bash scripts/codex-setup.sh' ausführen." >&2
    exit 127
  fi
fi
exec xvfb-run -a "$@"
