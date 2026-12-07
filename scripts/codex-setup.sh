#!/usr/bin/env bash
# Einrichtung der Codex-Cloud-Umgebung (siehe AGENTS.md).
# In Codex eintragen als Installationsskript UND als Wartungsskript:
#   bash scripts/codex-setup.sh
# Läuft mit Internet, bevor der Agent startet. Danach erreicht der Agent nur noch
# die Paketmanager, deshalb muss hier alles landen.
#
# Stand der Codex-Umgebung (Dez. 2026, vom Codex-Agenten selbst ermittelt):
# Debian 13, Benutzer "agent" ohne root/sudo. Electrons Systembibliotheken und
# xauth sind vorhanden, Xvfb fehlt. Ein normales "apt-get install" geht deshalb nicht.
set -euo pipefail

cd "$(dirname "$0")/.."

# Commits von Codex immer unter einer neutralen Adresse, nie unter der des Kontos
# (das Repo ist öffentlich, siehe AGENTS.md "Commits").
git config user.name "Codex"
git config user.email "codex@users.noreply.github.com"
# Alles landet im Repo-Ordner (.tools/, von Git ignoriert): Der ist in Codex sicher
# beschreibbar, Home und Systemordner sind es während einer Aufgabe nicht immer.
TOOLS="$PWD/.tools"
XVFB_DIR="$TOOLS/xvfb"
mkdir -p "$TOOLS/tmp"
export TMPDIR="$TOOLS/tmp"

node -e 'if (Number(process.versions.node.split(".")[0]) !== 24) throw new Error("Node 24 einstellen (wie in den GitHub-Prüfungen)")'

# Node-Pakete. Die Electron-Programmdatei kommt über den Proxy der Umgebung;
# "npm ci" allein hat sie beim ersten Versuch nicht geladen, deshalb der Installer danach.
export NODE_USE_ENV_PROXY=1
export electron_config_cache="$TOOLS/electron-cache"
npm ci --cache "$TOOLS/npm-cache"
node node_modules/electron/install.js
ELECTRON_BIN="$(node -p "require('electron')")"
test -x "$ELECTRON_BIN" || { echo "FEHLER: Electron-Programmdatei fehlt ($ELECTRON_BIN)" >&2; exit 1; }

# Xvfb ohne root: Paket über APT herunterladen (APT prüft die Signatur)
# und nur entpacken, statt es zu installieren.
if [ ! -x "$XVFB_DIR/usr/bin/Xvfb" ]; then
  . /etc/os-release
  apt_root="$(mktemp -d)"
  trap 'rm -rf -- "$apt_root"' EXIT
  mkdir -p "$apt_root/lists/partial" "$apt_root/cache/archives/partial" "$apt_root/debs"
  printf '%s\n' \
    "deb [signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] https://deb.debian.org/debian ${VERSION_CODENAME} main" \
    "deb [signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] https://deb.debian.org/debian-security ${VERSION_CODENAME}-security main" \
    > "$apt_root/sources.list"
  apt_options=(
    -o "Dir::Etc::sourcelist=$apt_root/sources.list"
    -o Dir::Etc::sourceparts=-
    -o "Dir::State::lists=$apt_root/lists"
    -o "Dir::Cache=$apt_root/cache"
    -o Acquire::Languages=none
    -o APT::Update::Error-Mode=any
  )
  apt-get "${apt_options[@]}" update
  (cd "$apt_root/debs" && apt-get "${apt_options[@]}" download xvfb)
  mkdir -p "$XVFB_DIR"
  dpkg-deb -x "$apt_root"/debs/xvfb_*.deb "$XVFB_DIR"
fi

# Den Pfad kennt scripts/xvfb.sh, ein "export" hier käme beim Agenten nicht an.
command -v xauth >/dev/null || { echo "FEHLER: xauth fehlt" >&2; exit 1; }
bash scripts/xvfb.sh true
echo "Einrichtung fertig: Node $(node -v), Electron unter $ELECTRON_BIN, Xvfb unter $XVFB_DIR"
