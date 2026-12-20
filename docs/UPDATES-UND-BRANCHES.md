# Branches, Testversionen und Updates: So läuft es ab

Anleitung für den Nutzer, Stand 07.12.2026 (Planung M5, Umzug nach `0le-292/builderr`). Sie erklärt, welcher Branch wofür da ist, welchen Installer du wann nimmst und in welcher Reihenfolge M4 und M5 auf `main` kommen. Einzelheiten zu M5 stehen in der [Spec](specs/m5-abschluss.md), Begriffe im [Glossar](../GLOSSARY.md).

## Zwei Repos

- **`0le-292/builderr`** (öffentlich): Hier wird ab dem 07.12.2026 gearbeitet. Code, Issues, Pull Requests, Installer und Updates.
- **`0le-292/worldbuilding`** (privat): Archiv mit allen alten Issues und Pull Requests (Nummern bis #97). Hier wird nichts mehr gemergt. Ältere Dokumente meinen mit `#Nummer` dieses Archiv.

Das Programm heißt bis M5.0 noch „Worldbuilding“ und danach **„Builderr“**.

## Die Branches

| Branch | Was drin ist | Wer mergt dorthin |
|---|---|---|
| `main` | Der abgenommene Stand. **Nur aus `main` entstehen Updates** (ab dem Zwischenstand, siehe unten). | Du, per Pull Request aus `m4` oder `m5` |
| `m4` | M4 Spezialansichten. Gebaut, Abnahme und Reviews stehen aus. | Du, Korrekturen für M4 |
| `m5` | M5 Abschluss. Zweigt von `m4` ab, **enthält M4 also schon**. | Du, die PRs der M5-Issues |
| alle anderen | Arbeitsstand eines einzelnen Issues. Wird per PR in `m4` oder `m5` gemergt. | niemand, das sind nur Zwischenstände |

**Merke:** Du arbeitest nie selbst auf einem Branch. Du mergst nur Pull Requests, und zwar immer in den Branch, der im PR als Ziel steht (`m4`, `m5` oder `main`).

## Zwei Arten von Windows-Installern (ab M5.0)

| | Normale Version | Testversion (Test Build) |
|---|---|---|
| Heißt im Startmenü | **Builderr** | **Builderr Test** |
| Woher | [Releases von builderr](https://github.com/0le-292/builderr/releases), neuestes Release | Pull Request **nach `main`** → **Checks** → **Windows installer** → **Artifacts** (7 Tage aufgehoben) |
| Entsteht aus | jedem Merge auf `main` | jedem Pull Request nach `main` (PRs in `m4`/`m5` bauen keinen Installer) |
| Sucht Updates | ja | nein („Test build – updates off“) |
| Wofür | zum Arbeiten | für Abnahmen |

Beide lassen sich gleichzeitig installieren, ohne sich zu stören. Zwei Regeln:

- **Abnahmen nur mit der Testwelt** (Kethra Reach), nie mit eurer echten Welt. Eine Testversion kann die Welt-Datei auf eine neue Struktur-Version heben. Danach öffnet die ältere normale Version diese Welt nicht mehr.
- **Nie dieselbe Welt in beiden Programmen gleichzeitig offen haben.**

**Bis M5.0 fertig ist, gilt noch der alte Weg:** Der Installer aus einem Pull Request ersetzt deine installierte Version „Worldbuilding“. Das betrifft die M4-Abnahme. Die alte Installation „Worldbuilding“ kannst du nach dem ersten „Builderr“ deinstallieren. Deine Welten bleiben dabei, wo sie sind.

## Der Ablauf Schritt für Schritt

### Phase 0: Umzug (einmalig, 07.12.2026)

1. Du legst das leere, öffentliche Repo `0le-292/builderr` an. Claude überträgt `main`, `m4` und `m5` mit bereinigten Commit-Adressen und legt die offenen Issues neu an.
2. Codex auf das neue Repo umstellen (siehe Abschnitt „Codex“ unten).

### Phase 1: M4 abschließen

3. **M4 testen** mit der [Klick-Liste](abnahme/m4.md). Der Installer liegt noch im Archiv: [Lauf von PR #84](https://github.com/0le-292/worldbuilding/actions/runs/47817211861), unten unter **Artifacts** `Worldbuilding-Setup` (Stand von `m4`).
4. Was dir auffällt, mit Schrittnummer an Claude geben. Daraus werden Korrektur-Issues, die PRs gehen nach `m4`.
5. Codex-Review und Claude-Abschluss-Review über `m4`, Korrekturen ebenfalls nach `m4`.
6. **PR `m4` → `main` mergen.** M4 ist fertig.
7. Kam danach noch etwas auf `m4` dazu, holt ein PR „`m4` → `m5`“ es nach `m5`. Du mergst ihn.

### Phase 2: Release-Weg und Updates (läuft parallel zu Phase 1)

8. **M5.0** (Release-Weg, Umbenennung in Builderr) und **M5.1** (Updates im Programm) werden gebaut. Die PRs gehen nach `m5`, du mergst sie. Einrichten musst du dafür nichts.
   **Wichtig:** Bis Schritt 9 erledigt ist, mergst du in `m5` **nur** M5.0, M5.1 und die Entwürfe (M5.2). Andere M5-PRs warten, damit der Zwischenstand auf `main` nichts Halbfertiges enthält.
9. **Zwischenstand:** Sobald M4 auf `main` ist (Schritt 6), mergst du den PR **`m5` → `main`**. GitHub baut daraus die erste Version `0.5.<Nummer>` und legt sie unter [Releases](https://github.com/0le-292/builderr/releases) ab.
10. **Ein letztes Mal von Hand installieren:** das neueste Release öffnen, `Builderr-Setup-0.5.<Nummer>.exe` laden und installieren. Beim ersten Start deinen Autorennamen eingeben und deine Welt einmal mit „Open world folder“ öffnen. Mini-Abnahme: **Settings → App → General** zeigt diese Nummer. Ab jetzt kommen neue Versionen von selbst.

### Phase 3: Rest von M5

11. Die Entwürfe aus M5.2 ansehen und freigeben (oder Änderungen sagen).
12. M5.3 bis M5.7 werden gebaut, PRs nach `m5`, du mergst.
13. Codex-Review und Claude-Abschluss-Review über `m5`, Korrekturen nach `m5`.
14. **Abnahme M5** mit der Testversion „Builderr Test“ aus dem PR `m5` → `main` und der Klick-Liste `docs/abnahme/m5.md`.
15. **PR `m5` → `main` mergen.** Dann deine normale Version starten: Sie meldet „Update ready“. **Restart now** drücken. Nach dem Neustart erscheint „Update successful“ mit den Neuerungen. **Damit ist das MVP fertig.**

## Codex

Einmalig nach dem Umzug:

- In Codex die Umgebung auf das Repo `0le-292/builderr` umstellen (oder eine neue Umgebung dafür anlegen) und dort wieder `bash scripts/codex-setup.sh` als Installations- **und** Wartungsskript eintragen.
- Das Skript setzt jetzt die Commit-Identität `Codex <codex@users.noreply.github.com>`. Früher stand dort die Adresse deines Kontos.
- Beim ersten Codex-PR kurz prüfen: Die Prüfung **Checks** muss grün sein. Sie lehnt Pull Requests ab, deren Commits eine echte E-Mail-Adresse tragen.
- Issue-Nummern im Prompt sind ab jetzt die neuen aus `builderr`.

## Häufige Fragen

**Welche Version habe ich?** Settings → App → General (ab M5.1). Auf dem Startbildschirm steht sie unten klein.

**Der andere Autor hat eine ältere Version.** Er startet das Programm einmal: Mit Auto-Update kommt die neue Version von selbst. Sonst Settings → App → General → **Check for updates**. Vor dem Handover (Welt-Ordner zippen und weitergeben) sollten beide dieselbe Version haben, sonst kann die ältere die Welt eventuell nicht öffnen.

**Kann ich zu einer älteren Version zurück?** Ja, alle Versionen bleiben unter Releases. Eine Welt, die schon eine neuere Version geöffnet hat, öffnet die ältere aber eventuell nicht mehr.

**Geht beim Update etwas verloren?** Nein. Vor dem Installieren speichert das Programm wie beim normalen Schließen. Klappt das nicht, fragt es „Close anyway / Keep open“. Deine Welten liegen in ihren Ordnern und werden vom Update nicht angefasst.

**Ist im öffentlichen Repo etwas Privates?** Nein, das wurde vor dem Umzug geprüft: keine Zugangsdaten, keine echten Namen, keine persönlichen Pfade. Die Commit-Adressen wurden ersetzt. Eure echte Welt liegt nie im Repo.

## Builderr auf dem Intel-Mac (ab macOS 13)

Kein offizieller Mac-Support: Die App ist unsigniert, es gibt keinen Mac-Release und keine automatischen Updates. Jeder Merge auf `main` baut aber ein normales Builderr für den Intel-Mac (**Mac Build**), mit dem du in der echten Welt schreiben kannst.

### Herunterladen

1. Öffne angemeldet auf GitHub [Actions → macOS (Intel)](https://github.com/0le-292/builderr/actions/workflows/macos.yml).
2. Wähle den obersten grünen Lauf mit **`main`** (nicht „Pull request“) und lade unten unter **Artifacts** `Builderr-Mac-x64` herunter. Der Download bleibt 90 Tage liegen.
3. Die Datei ist zweimal gepackt. Doppelklicke, bis `Builderr.app` erscheint (Safari packt die erste Hülle oft schon selbst aus).
4. Ziehe `Builderr.app` nach „Programme“. Eine ältere Builderr.app dort ersetzt du einfach.

Pull Requests liefern `Builderr-Test-Mac-x64` („Builderr Test“). Das verbindet sich nur mit dem Test-Server, nie mit der echten Welt, und liegt 7 Tage bereit.

### Erster Start unter Sequoia (macOS 15)

Unter Sequoia hilft Rechtsklick → Öffnen nicht mehr. So geht es:

1. Doppelklicke Builderr in „Programme“. macOS meldet, dass es die App nicht prüfen kann. Klicke **Fertig** (nicht „In den Papierkorb“).
2. Öffne **Systemeinstellungen → Datenschutz & Sicherheit** und scrolle nach unten. Bei „Builderr wurde blockiert …“ klicke **Trotzdem öffnen** und gib dein Mac-Passwort ein. Der Knopf erscheint nur etwa eine Stunde nach dem Startversuch.
3. Beim nächsten Start fragt macOS noch einmal. Klicke **Trotzdem öffnen**. Danach startet Builderr normal.

Bestätige das nur für den Download aus dem eigenen Workflow. Nach jedem neuen Download fragt macOS eventuell wieder.

**Plan B, falls macOS „ist beschädigt“ meldet** (dann gibt es kein „Trotzdem öffnen“): Öffne das Programm **Terminal**, füge diese eine Zeile ein und drücke Enter. Danach startet Builderr per Doppelklick.

```
xattr -dr com.apple.quarantine /Applications/Builderr.app
```

### Bedienung

Oben am Bildschirmrand hat Builderr die üblichen Mac-Menüs (Builderr, Bearbeiten, Fenster). Kopieren, Einfügen, Rückgängig und Beenden gehen mit ⌘C, ⌘V, ⌘Z und ⌘Q. Beim Beenden speichert Builderr wie beim Schließen über das × oben rechts.

### Nach einem Server-Update

Erscheint beim Verbinden **„Please update Builderr“**, beende Builderr und lade die neueste Version wie oben unter „Herunterladen“. Welche du hast, steht auf dem Startbildschirm: Die letzte Zahl der Version ist die Laufnummer des Mac-Workflows. Windows zählt getrennt, Mac 0.5.12 und Windows 0.5.12 sind also nicht derselbe Stand.

### Mac-Check nach dem Merge

1. Öffne Builderr aus „Programme“ (beim ersten Mal wie oben unter „Erster Start“).
2. Verbinde dich mit dem echten Server und melde dich an.
3. Öffne deine Welt und darin einen Eintrag.
4. Schreibe einen Satz, markiere ihn, kopiere ihn mit ⌘C, füge ihn mit ⌘V noch einmal ein und mache das mit ⌘Z rückgängig.
5. Beende Builderr mit ⌘Q, starte es neu und prüfe im Eintrag, ob der Satz noch da ist.
