# Hinweise für Codex

## Zu Beginn jeder Aufgabe

1. Den Checkout per Fast-Forward auf den neuesten Stand von `main` auf GitHub bringen. Die Codex-Umgebung startet mit einem zwischengespeicherten, oft veralteten Stand. Geht es nicht per Fast-Forward, aufhören und Bescheid sagen. Danach diese Datei neu lesen, falls sie sich geändert hat.
2. Fehlt `.tools/xvfb` oder hat sich `package-lock.json` geändert: `bash scripts/codex-setup.sh`.

**Lies zuerst [CLAUDE.md](CLAUDE.md) und halte dich an alles dort.** Die Regeln gelten für jeden Coding-Agenten, nicht nur für Claude. Für Aufgaben in der Codex-Cloud gilt zusätzlich:

## Was in der Codex-Umgebung anders ist

- **Kein Zugriff auf GitHub-Issues und -Pull-Requests** (nur auf den Code). Der Abschnitt „GitHub aus der Cloud-Sitzung“ in CLAUDE.md gilt hier nicht. Der Text des Issues steht im Prompt. Fehlt dort etwas, frag nach, statt zu raten.
- **Keinen Pull Request selbst anlegen.** Den legt der Nutzer über den Knopf in Codex an.
- **Nur die Paketmanager sind erreichbar**, sonst kein Internet. Alles Nötige installiert `scripts/codex-setup.sh` vorher. Neue Pakete nur, wenn das Issue es verlangt, und dann im Ergebnis erwähnen.
- **Xvfb liegt nicht im System**, sondern unter `.tools/xvfb` im Repo-Ordner (kein root in der Umgebung). Deshalb nie `xvfb-run` direkt aufrufen, sondern immer `bash scripts/xvfb.sh <Befehl>`. Die Einrichtung nicht nachbauen, sondern melden, wenn etwas fehlt.
- **Kein Zugriff auf die Design-Entwürfe** (die liegen bei Claude). Maßgeblich sind `design/tokens.json` und die vorhandenen Bausteine in `src/renderer/`. Braucht ein Issue eine neue Ansicht, die es noch nicht gibt, sag das, statt eine eigene zu erfinden.

## Prüfen, bevor du fertig bist

```
npm test
npm run typecheck
npm run build
bash scripts/xvfb.sh npm run screenshots
```

`npm run screenshots` startet das echte Programm und prüft die Oberfläche. Neue Funktionen bekommen dort ihre Klicks und Prüfungen dazu. Sieh dir die neuen Bilder unter `screenshots/` an, wenn du kannst.

## Datenbank

Ein Issue mit **„Datenbank: ja“** darf eine neue Struktur-Version in `src/server/db/migrations.ts` anhängen. Bei „Datenbank: nein“ wird dort nichts geändert. Muss es doch sein, hör auf und sag Bescheid: Dann läuft vielleicht gerade ein anderes Issue, das ebenfalls die Datenbank ändert.

## Am Ende

Fass auf Deutsch und ohne Fachbegriff-Ballast zusammen, was gebaut wurde, was du nicht prüfen konntest und welche Entscheidungen der Nutzer prüfen sollte. Wie in CLAUDE.md endet jede Aufgabe mit einer Empfehlung, was als Nächstes ansteht.
