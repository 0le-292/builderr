# Branches, Testversionen und Updates: So läuft es ab

Anleitung für den Nutzer, Stand 07.12.2026 (Planung M5). Sie erklärt, welcher Branch wofür da ist, welchen Installer du wann nimmst und in welcher Reihenfolge M4 und M5 auf `main` kommen. Einzelheiten zu M5 stehen in der [Spec](specs/m5-abschluss.md), Begriffe im [Glossar](../GLOSSARY.md).

## Die Branches

| Branch | Was drin ist | Wer mergt dorthin |
|---|---|---|
| `main` | Der abgenommene Stand. **Nur aus `main` entstehen Updates** (ab dem Zwischenstand, siehe unten). | Du, per Pull Request aus `m4` oder `m5` |
| `m4` | M4 Spezialansichten. Gebaut, Abnahme und Reviews stehen aus. | Du, Korrekturen für M4 |
| `m5` | M5 Abschluss. Zweigt von `m4` ab, **enthält M4 also schon**. | Du, die PRs der M5-Issues |
| `m5-…`, `codex/…` | Arbeitsstand eines einzelnen Issues. Wird per PR in `m5` gemergt. | niemand, das sind nur Zwischenstände |

Alte Branches wie `m1/…`, `m2/…`, `m3-…`, `design/…` oder `codex-…` sind erledigte Arbeitsstände. Du kannst sie ignorieren.

**Merke:** Du arbeitest nie selbst auf einem Branch. Du mergst nur Pull Requests, und zwar immer in den Branch, der im PR als Ziel steht (`m4`, `m5` oder `main`).

## Zwei Arten von Installern (ab M5.0)

| | Normale Version | Testversion (Test Build) |
|---|---|---|
| Heißt im Startmenü | **Worldbuilding** | **Worldbuilding Test** |
| Woher | [worldbuilding-releases](https://github.com/0le-292/worldbuilding-releases/releases), neuestes Release | Pull Request **nach `main`** → **Checks** → **Windows installer** → **Artifacts** (7 Tage aufgehoben) |
| Entsteht aus | jedem Merge auf `main` | jedem Pull Request nach `main` (PRs in `m4`/`m5` bauen keinen Installer, um Speicher und Windows-Minuten zu sparen) |
| Sucht Updates | ja | nein („Test build – updates off“) |
| Wofür | zum Arbeiten | für Abnahmen |

Beide lassen sich gleichzeitig installieren, ohne sich zu stören. Zwei Regeln:

- **Abnahmen nur mit der Testwelt** (Kethra Reach), nie mit eurer echten Welt. Eine Testversion kann die Welt-Datei auf eine neue Struktur-Version heben. Danach öffnet die ältere normale Version diese Welt nicht mehr.
- **Nie dieselbe Welt in beiden Programmen gleichzeitig offen haben.**

**Bis M5.0 fertig ist, gilt noch der alte Weg:** Der Installer aus einem Pull Request ersetzt deine installierte Version. Das betrifft die M4-Abnahme heute.

## Der Ablauf Schritt für Schritt

### Phase 1: M4 abschließen

1. **M4 testen** mit der [Klick-Liste](abnahme/m4.md) (liegt auf `m4`). Den Installer gibt es schon, du musst nichts bauen lassen: [Lauf von PR #84](https://github.com/0le-292/worldbuilding/actions/runs/47817211861) öffnen, unten unter **Artifacts** liegt `Worldbuilding-Setup` (Stand von `m4`). Falls er fehlt: GitHub → **Actions** → **Windows installer** → **Run workflow** → Branch **`m4`**, nach etwa 10 Minuten im Lauf unter **Artifacts**.
2. Was dir auffällt, mit Schrittnummer an Claude geben. Daraus werden Korrektur-Issues, die PRs gehen nach `m4`.
3. Codex-Review und Claude-Abschluss-Review über `m4`, Korrekturen ebenfalls nach `m4`.
4. **PR `m4` → `main` mergen.** M4 ist fertig.
5. Kam nach dem 07.12. noch etwas auf `m4` dazu, holt ein PR „`m4` → `m5`“ es nach `m5`. Du mergst ihn.

### Phase 2: Release-Weg und Updates (läuft parallel zu Phase 1)

6. **Einmalig einrichten:** Mit dem Skript oder der Klick-Anleitung aus Issue M5.0 legst du das öffentliche Repo `worldbuilding-releases` und den Zugangsschlüssel an. Dauert etwa 10 Minuten.
7. **M5.0** (Release-Weg) und **M5.1** (Updates im Programm) werden gebaut. Die PRs gehen nach `m5`, du mergst sie.
   **Wichtig:** Bis Schritt 8 erledigt ist, mergst du in `m5` **nur** M5.0, M5.1 und die Entwürfe (M5.2). Andere M5-PRs warten, damit der Zwischenstand auf `main` nichts Halbfertiges enthält.
8. **Zwischenstand:** Sobald M4 auf `main` ist (Schritt 4), mergst du den PR **`m5` → `main`**. GitHub baut daraus die erste Version `0.5.<Nummer>` und legt sie in `worldbuilding-releases` ab.
9. **Ein letztes Mal von Hand installieren:** in `worldbuilding-releases` das neueste Release öffnen, `Worldbuilding-Setup-0.5.<Nummer>.exe` laden und installieren. Mini-Abnahme: **Settings → App → General** zeigt diese Nummer. Ab jetzt kommen neue Versionen von selbst.

### Phase 3: Rest von M5

10. Die Entwürfe aus M5.2 ansehen und freigeben (oder Änderungen sagen).
11. M5.3 bis M5.7 werden gebaut, PRs nach `m5`, du mergst.
12. Codex-Review und Claude-Abschluss-Review über `m5`, Korrekturen nach `m5`.
13. **Abnahme M5** mit der Testversion aus dem PR `m5` → `main` und der Klick-Liste `docs/abnahme/m5.md`.
14. **PR `m5` → `main` mergen.** Dann deine normale Version starten: Sie meldet „Update ready“. **Restart now** drücken. Nach dem Neustart erscheint „Update successful“ mit den Neuerungen. **Damit ist das MVP fertig.**

## Häufige Fragen

**Welche Version habe ich?** Settings → App → General (ab M5.1). Auf dem Startbildschirm steht sie unten klein.

**Der andere Autor hat eine ältere Version.** Er startet das Programm einmal: Mit Auto-Update kommt die neue Version von selbst. Sonst Settings → App → General → **Check for updates**. Vor dem Handover (Welt-Ordner zippen und weitergeben) sollten beide dieselbe Version haben, sonst kann die ältere die Welt eventuell nicht öffnen.

**Kann ich zu einer älteren Version zurück?** Ja, alle Versionen bleiben in `worldbuilding-releases`. Eine Welt, die schon eine neuere Version geöffnet hat, öffnet die ältere aber eventuell nicht mehr.

**Was passiert mit „Releases → latest“ im privaten Repo?** Das fällt mit M5.0 weg. Installer gibt es dann nur noch in `worldbuilding-releases`.

**Geht beim Update etwas verloren?** Nein. Vor dem Installieren speichert das Programm wie beim normalen Schließen. Klappt das nicht, fragt es „Close anyway / Keep open“. Deine Welten liegen in ihren Ordnern und werden vom Update nicht angefasst.
