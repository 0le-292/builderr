# Hinweise für Codex

## Zu Beginn jeder Aufgabe

1. Den Checkout per Fast-Forward auf den neuesten Stand des vorgegebenen Branches auf GitHub bringen. Der Branch steht in der Vorgabe des Nutzers oder im Issue unter **„Branch:“**. Ohne Vorgabe gilt `main`. Auf diesem Branch arbeiten, der Pull Request geht dorthin. Die Codex-Umgebung startet mit einem zwischengespeicherten, oft veralteten Stand. Geht es nicht per Fast-Forward, aufhören und Bescheid sagen. Danach diese Datei neu lesen, falls sie sich geändert hat.
2. Fehlt `.tools/xvfb` oder hat sich `package-lock.json` geändert: `bash scripts/codex-setup.sh`.

**Lies zuerst [CLAUDE.md](CLAUDE.md) und halte dich an alles dort.** Die Regeln gelten für jeden Coding-Agenten, nicht nur für Claude. Für Aufgaben in der Codex-Cloud gilt zusätzlich:

## Was in der Codex-Umgebung anders ist

- Nutze für GitHub die verbundenen Werkzeuge oder `gh api` für die REST-API. Wenn der Zugriff auf ein Issue oder einen PR fehlt, arbeite mit dem Text aus dem Auftrag und kläre fehlende Angaben mit dem Nutzer.
- Die Arbeitsumgebung richtet `scripts/codex-setup.sh` ein. Neue Pakete nur, wenn das Issue es verlangt, und dann im Ergebnis erwähnen.
- **Xvfb liegt nicht im System**, sondern unter `.tools/xvfb` im Repo-Ordner (kein root in der Umgebung). Deshalb nie `xvfb-run` direkt aufrufen, sondern immer `bash scripts/xvfb.sh <Befehl>`. Die Einrichtung nicht nachbauen, sondern melden, wenn etwas fehlt.
- **Kein Zugriff auf die Design-Fläche** (die liegt bei Claude). Das Design System liegt als Kopie unter `design/system/` (Regeln im README, Bausteine), freigegebene Entwürfe unter `docs/entwuerfe/` (Erklärung in der README dort). Maßgeblich für Farben, Abstände und Schriften sind immer `design/tokens.json` und die vorhandenen Bausteine in `src/renderer/`. Braucht ein Issue eine neue Ansicht, für die es noch keinen freigegebenen Entwurf gibt, sag das, statt eine eigene zu erfinden. Entwürfe entstehen in eigenen Entwurfs-Issues.
- **Specs** liegen unter `docs/specs/`, wenn ein Issue darauf verweist. Das Issue im Prompt gilt; die Spec liefert die Einzelheiten.

## Prüfen, bevor du fertig bist

```
npm test
npm run typecheck
npm run build
bash scripts/xvfb.sh npm run screenshots
```

`npm run screenshots` startet das echte Programm und prüft die Oberfläche. Neue Funktionen bekommen dort ihre Klicks und Prüfungen dazu.

**Bei Oberflächen-Issues mit Entwurf:** Öffne das Entwurfsbild (`docs/entwuerfe/*.png`) **vor** dem Bauen und schau es dir an. Am Ende öffnest du deine eigenen Screenshots und vergleichst sie mit dem Bild: Anordnung, Reihenfolge, welche Elemente da sind, Abstände, Schriftgrößen, Farbrollen (gedämpft, Akzent, Gewissheit). Abweichungen beheben. Was bewusst abweicht (README „Was nicht gilt“, Spec, Issue), listest du im Ergebnis unter **„Abweichungen vom Entwurf“** auf, mit Grund. Steht dort nichts, heißt das: Es sieht aus wie im Entwurf.

## Commits

Das Repo ist öffentlich. Commits immer als `Codex <codex@users.noreply.github.com>` (setzt `scripts/codex-setup.sh`). Vor dem ersten Commit `git config user.email` prüfen; steht dort etwas anderes, mit `git config user.name "Codex"` und `git config user.email "codex@users.noreply.github.com"` setzen. Keine E-Mail-Adressen, Namen echter Personen, Zugangsdaten oder Pfade mit Benutzernamen in Dateien, Commits oder PR-Texten. Die Prüfung „Checks“ lehnt Pull Requests mit anderen Commit-Adressen ab.

## Pull Requests

- **Öffne den Pull Request selbst**, sobald ein Auftrag mit Änderungen am Repo abgeschlossen ist. Pushe die Commits auf einen separaten PR-Branch. Als Basis für den PR dient der vorgegebene Branch. Wenn der Nutzer einen anderen Ablauf vorgibt, gilt seine Vorgabe. Den Merge macht der Nutzer.
- Beschreibe die Änderung auf Deutsch. Nenne das zugehörige Issue, falls vorhanden, und die tatsächlich ausgeführten Prüfungen mit ihrem Ergebnis. Führe bewusste Abweichungen vom freigegebenen Entwurf mit Grund auf.
- Lege bei sichtbaren Änderungen die geprüften Screenshots im passenden Unterordner von `docs/screenshots/` ab und committe sie mit der Änderung. Bette sie in die PR-Beschreibung mit `https://github.com/0le-292/builderr/raw/<Commit>/<Pfad>` ein. Verlinke unter jedem Bild die PNG-Datei in voller Größe über `https://github.com/0le-292/builderr/blob/<Commit>/<Pfad>`. Prüfe, dass die Links auf die Dateien im veröffentlichten Commit zeigen.
- Pushe Review-Korrekturen auf den bestehenden PR-Branch. Führe die betroffenen Prüfungen erneut aus, erneuere die betroffenen Screenshots und verweise in der PR-Beschreibung auf die aktualisierten Bilder. Fasse Korrekturen und Prüfergebnisse im bestehenden PR zusammen.

## Entwürfe

Ein Entwurfs-Issue verlangt eine HTML-Seite plus Bild unter `docs/entwuerfe/`, keinen Programmcode. Anleitung, Regeln und Werkzeuge: **[design/system/ENTWUERFE.md](design/system/ENTWUERFE.md)**. Das Bild nimmst du mit `bash scripts/xvfb.sh node scripts/draft-shot.mjs docs/entwuerfe/<name>.html [Höhe]` auf und siehst es dir an, bevor du fertig meldest. `src/`, Tests und Datenbank bleiben dabei unberührt.

## Welche Issues Codex bekommt

Jedes Bau-Issue hat eine Zeile **„Geeignet für: Codex“** oder **„Geeignet für: Claude“**. Bekommst du ein Issue mit „Claude“, sag das zuerst und frag nach, statt loszulegen. Steht dort „Codex (Claude, falls …)“, gilt Codex, solange der Nutzer nichts anderes sagt.

## Datenbank

Ein Issue mit **„Datenbank: ja“** darf eine neue Struktur-Version in `src/server/db/migrations.ts` anhängen. Bei „Datenbank: nein“ wird dort nichts geändert. Muss es doch sein, hör auf und sag Bescheid: Dann läuft vielleicht gerade ein anderes Issue, das ebenfalls die Datenbank ändert.

## Am Ende

Fass auf Deutsch und ohne Fachbegriff-Ballast zusammen, was gebaut wurde, was du nicht prüfen konntest und welche Entscheidungen der Nutzer prüfen sollte. Wie in CLAUDE.md endet jede Aufgabe mit einer Empfehlung, was als Nächstes ansteht.
