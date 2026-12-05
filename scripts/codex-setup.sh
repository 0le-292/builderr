#!/usr/bin/env bash
# Einrichtung der Codex-Cloud-Umgebung (siehe AGENTS.md).
# Codex führt das einmal pro Umgebung aus, mit Internet, bevor der Agent startet.
# Danach hat der Agent kein Internet mehr, deshalb muss hier alles landen:
# Pakete, Electron-Programmdatei und das unsichtbare Bildschirmfenster für die Screenshots.
set -euo pipefail

SUDO=""
if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi

# Systembibliotheken, die Electron unter Linux braucht, plus Xvfb.
# Ubuntu 24.04 hängt an manche Namen "t64" an, deshalb wird beides probiert.
$SUDO apt-get update -qq
for pkg in xvfb libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libgtk-3-0 \
           libgbm1 libxss1 libxkbcommon0 libxcomposite1 libxdamage1 libxrandr2 \
           libpango-1.0-0 libcairo2 libasound2 fonts-liberation; do
  $SUDO apt-get install -y -qq "${pkg}t64" >/dev/null 2>&1 \
    || $SUDO apt-get install -y -qq "$pkg" >/dev/null \
    || echo "WARNUNG: Paket $pkg nicht installierbar"
done

# Node-Pakete. Lädt dabei auch die Electron-Programmdatei herunter.
npm ci

# Prüfen, ob Electron wirklich da ist. Sonst scheitern später die Screenshots,
# und ohne Internet kann der Agent es nicht mehr nachholen.
ELECTRON_BIN="$(node -p "require('electron')")"
if [ ! -x "$ELECTRON_BIN" ]; then
  echo "FEHLER: Electron-Programmdatei fehlt ($ELECTRON_BIN)" >&2
  exit 1
fi
echo "Einrichtung fertig: Node $(node -v), Electron unter $ELECTRON_BIN"
