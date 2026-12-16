# Spec M8 Design

Spec für Meilenstein **M8 Design**. Ergebnis der Befragung vom 16.12.2026 (Claude-Sitzung „grill-with-docs“, vier Runden, Grundlage: Roadmap „M8 Design (vorgemerkt)“ und ein Screenshot des Nutzers mit sechs Farbthemen). Spec-Issue #85. Gebaut wird in den Teil-Issues M8.0–M8.4 (#86–#90) auf dem Branch `m8`, der von `main` abzweigt. Begriffe siehe `GLOSSARY.md` (Theme, Accent Color, Title Bar), Gestaltungsregeln siehe `design/system/README.md`.

## Problem Statement

M7 ist abgenommen, beide Autoren schreiben in der echten Welt. Das Programm sieht ordentlich aus, hat aber zwei Lücken:

- **Die Oberfläche wurde nie gründlich überarbeitet.** Der große `/unslop-ui`-Durchgang wurde in M0 und M5 bewusst nach hinten geschoben. Der Nutzer will erst sehen, was der Skill vorschlägt, und dann einzeln entscheiden.
- **Es gibt nur zwei, sehr ähnliche Themes** (Graphite, Ink) und kein helles. Der Nutzer wünscht sich mindestens sechs Themes nach seinem Screenshot: Ember, Obsidian, Paper, Zinc, Chalk, Ink.

Die Farben aus dem Screenshot (je Hintergrund, Fläche, Akzent):

| Theme im Screenshot | Hintergrund | Fläche | Akzent | Entscheidung |
|---|---|---|---|---|
| Ember | `#0c0b0a` | `#1c1917` | `#f06f2b` | neu |
| Obsidian | `#0c0c0c` | `#181818` | `#f5f5f5` | entfällt, **Graphite** bleibt unverändert |
| Zinc | `#18181b` | `#27272c` | `#f4f4f6` | ersetzt das heutige Ink |
| Ink | `#000000` | `#111111` | `#ffffff` | neu (reines Schwarz) |
| Paper | `#f7f6f3` | `#efede8` | `#141413` | neu, hell |
| Chalk | `#e6e6e4` | `#dcdcd9` | `#1a1a1a` | neu, hell |

Der Weiß- bzw. Schwarz-Akzent aus dem Screenshot wird nicht übernommen: Erwähnungen, Links und ausgewählte Zeilen sähen sonst aus wie normaler Text.

## Solution

1. **`/unslop-ui`-Durchgang mit Freigabe pro Änderung.** Claude lässt den Skill über drei typische Bildschirme laufen (Eintragsseite, Dashboard, Settings) und legt eine Liste einzelner Änderungen mit Vorher/Nachher-Bild vor. Der Nutzer entscheidet pro Änderung. Codex baut nur das Freigegebene. Lehnt der Nutzer alles ab, besteht M8 nur aus den Themes.
2. **Sechs Themes:** Graphite (unverändert), Zinc, Ink, Ember, Paper, Chalk. Paper und Chalk sind hell.
3. **„Theme default“ als neue Akzentfarbe und neuer Standard:** Jedes Theme bringt eine Akzentfarbe mit (Ember: Orange, alle anderen: Lapis). Daneben bleiben die sechs Vorschläge und die freie Farbe. Lapis bleibt unverändert.
4. **Theme-Auswahl als Knöpfe mit drei Farbpunkten** (Hintergrund, Fläche, Akzent) und Namen, das gewählte Theme mit der Akzentfarbe umrandet. Sie soll besser aussehen als im Screenshot und wird als Entwurf freigegeben.

**Fertig, wenn:**
- Alle freigegebenen `/unslop-ui`-Änderungen sind im Programm sichtbar (oder es wurde keine freigegeben).
- In Settings → General → Appearance lassen sich alle sechs Themes wählen. Sie wirken sofort überall, auch in der Title Bar, und bleiben nach einem Neustart erhalten.
- Wer vor dem Update Ink eingestellt hatte, sieht danach Zinc.
- Mit „Theme default“ ist der Akzent in Ember orange, in den anderen Themes Lapis.
- In Paper und Chalk sind Text, Links, Erwähnungen, Typ-Icons, Gerüchte/Streitfälle, Fehlermeldungen, Netz, Timeline, Stammbaum und Structure gut lesbar.

## Arbeitsweise in M8

Die **Welt-Datei ändert sich nicht.** Claude macht die `/unslop-ui`-Vorschläge (der Skill steht nur Claude zur Verfügung), den Widerspruchs-Check der Entwürfe und das Abschluss-Review mit Lesbarkeitsprüfung. **Codex baut alles.** Ein Bau-Issue geht nur an Claude, wenn Codex zweimal daran scheitert.

| Teil | Inhalt | Wer | Datenbank | Blockiert von |
|---|---|---|---|---|
| M8.0 | `/unslop-ui`-Vorschläge für Eintragsseite, Dashboard, Settings als Liste einzelner Änderungen mit Vorher/Nachher | Claude, Entscheidung durch den Nutzer | nein | – |
| M8.1 | Freigegebene `/unslop-ui`-Änderungen bauen | Codex | nein | M8.0 (Entscheidung) |
| M8.2 | Entwürfe: Theme-Auswahl und die Eintragsseite in allen sechs Themes | Codex, Freigabe durch den Nutzer, Widerspruchs-Check durch Claude | nein | M8.0 (Entscheidung) |
| M8.3 | Sechs Themes, Theme default, Akzent-Berechnung für helle Themes, neue Theme-Auswahl | Codex | nein | M8.1, M8.2 (Freigabe) |
| M8.4 | Screenshots in allen Themes, Klick-Liste, Roadmap | Codex | nein | M8.3 |

M8.1 und M8.2 laufen parallel. Entscheidet der Nutzer, dass keine `/unslop-ui`-Änderung gebaut wird, wird M8.1 als „not planned“ geschlossen.

Danach: Codex-Review über `m8`, Abschluss-Review durch Claude, Abnahme durch den Nutzer.

**Warum erst `/unslop-ui`, dann Themes:** Der Durchgang kann neue Design-Variablen einführen oder vorhandene umbenennen. Würden die Themes vorher gebaut, müssten alle sechs nachgezogen werden.

## User Stories

**`/unslop-ui`**

1. Als Nutzer möchte ich jede vorgeschlagene Änderung einzeln mit Vorher/Nachher-Bild sehen, damit ich pro Änderung Ja oder Nein sagen kann.
2. Als Nutzer möchte ich, dass jede Änderung in einem Satz begründet ist („Warum“), ohne Fachbegriffe.
3. Als Nutzer möchte ich, dass nur Änderungen gebaut werden, die ich freigegeben habe, und dass die übrige Oberfläche dazu passend nachgezogen wird (gleiches Muster an allen Stellen, nicht nur auf den drei Beispiel-Bildschirmen).

**Themes**

4. Als Autor möchte ich unter Settings → General → Appearance zwischen Graphite, Zinc, Ink, Ember, Paper und Chalk wählen.
5. Als Autor möchte ich jedes Theme als Knopf mit drei Farbpunkten (Hintergrund, Fläche, Akzent) und Namen sehen, damit ich vor dem Klick erkenne, wie es aussieht. Das gewählte ist mit der Akzentfarbe umrandet.
6. Als Autor möchte ich, dass ein Theme sofort wirkt, auch in der Title Bar, im Netz, in der Timeline, im Stammbaum und in Structure, und nach einem Neustart erhalten bleibt. Die World speichert davon nichts.
7. Als Autor, der vor M8 Ink eingestellt hatte, möchte ich nach dem Update Zinc sehen, das dem alten Ink am nächsten kommt.
8. Als Autor möchte ich in Paper und Chalk alles genauso gut lesen können wie in den dunklen Themes, auch Typ-Icons, Gerüchte, Streitfälle, Fehlermeldungen und die Schraffur unsicherer Zeitangaben.

**Accent Color**

9. Als Autor möchte ich als erste Wahl „Theme default“ haben, die Akzentfarbe des Themes (Ember: Orange, sonst Lapis), und sie ist Standard.
10. Als Autor möchte ich weiterhin einen der sechs Vorschläge oder eine eigene Farbe wählen können. Diese Wahl gilt dann in jedem Theme.
11. Als Autor möchte ich, dass eine eigene Farbe auch in hellen Themes lesbar bleibt: Das Programm dunkelt dort ab, statt aufzuhellen, und zeigt den Hinweis, wenn es die Farbe stark verändern musste.

## Implementation Decisions

**M8.0 `/unslop-ui`-Vorschläge (Claude)**

- Grundlage sind die Bildschirme Eintragsseite (mit Feldern, Verbindungen, Inline Image), Dashboard (alle Bereiche) und Settings → General, jeweils in Graphite aus Kethra Reach.
- Ergebnis: `docs/entwuerfe/m8-unslop.md` mit einer nummerierten Liste von Änderungen. Jede Änderung hat einen kurzen Titel, einen Satz „Warum“, ein Vorher-Bild (Screenshot des Programms) und ein Nachher-Bild (Entwurf nach `design/system/ENTWUERFE.md`, Dateien `docs/entwuerfe/m8-unslop-<nr>.html` und `.png`), dazu ein Kästchen für die Entscheidung. Ähnliche Kleinigkeiten werden zu einer Änderung zusammengefasst, damit die Liste überschaubar bleibt (Richtwert: höchstens 15 Änderungen).
- Neue oder umbenannte Design-Variablen nennt jede Änderung ausdrücklich, damit M8.3 sie in allen Themes besetzt.
- Der Nutzer entscheidet im Issue oder im PR durch Ankreuzen. Claude fasst die Entscheidung im Issue M8.1 zusammen.

**M8.1 Freigegebene Änderungen bauen (Codex)**

- Nur die freigegebenen Nummern aus `docs/entwuerfe/m8-unslop.md`. Jede Änderung gilt für alle Stellen mit demselben Muster, nicht nur für die drei Beispiel-Bildschirme.
- Neue Design-Variablen kommen nach `design/tokens.json` (erzeugt `tokens.css` und `design.generated.ts` über `npm run tokens`), zunächst für Graphite und das bisherige Ink.
- Keine Änderung an Begriffen, Abläufen oder Daten. Ist eine Änderung nur mit einer neuen Funktion möglich, wird sie zurückgestellt und im PR genannt.

**M8.2 Entwürfe (Codex)**

- Theme-Auswahl in Appearance: Knöpfe mit drei Farbpunkten und Namen, Zustand ausgewählt und Überfahren, in Graphite und in Paper. Mindestens so ruhig und sauber wie die übrigen freigegebenen Entwürfe, deutlich besser als der Screenshot (gleich hohe Knöpfe, gleichmäßiges Raster, kein Umbruch mit einzelnem Knopf in der letzten Zeile).
- Die Eintragsseite (Kethra Reach, mit Typ-Icons, Gerücht, Streitfall, Inline Image) einmal in jedem der sechs Themes, dazu die Timeline in Paper. Damit gibt der Nutzer die Farbwerte frei, bevor sie gebaut werden.
- Die Farbwerte der neuen Themes stehen im Entwurf als Variablen oben in der Seite, damit M8.3 sie übernimmt.

**M8.3 Themes (Codex)**

- `design/tokens.json`: Themes `graphite` (unverändert), `zinc`, `ink`, `ember`, `paper`, `chalk` mit allen Farbvariablen, die heute pro Theme gesetzt sind, plus den neuen aus M8.1. `npm run tokens` erzeugt `tokens.css` und `design.generated.ts` (`THEMES`, `THEME_SURFACE`, `THEME_ACCENTS`, `THEME_ACCENT_CONTRAST`).
- Ausgangswerte: Hintergrund und Fläche aus der Tabelle oben (`surface` bzw. `surface-raised`), die übrigen Stufen (`surface-sunken`, `-hover`, `-active`, `line`, `line-strong`, Scrollleiste) daraus abgeleitet wie bei Graphite. Ink: `surface-sunken` reines Schwarz. Ember: warme Grautöne (leichter Braunstich) auch bei Linien und Text.
- **Helle Themes (Paper, Chalk):** `color-scheme: light`. Eigene, dunklere Werte für `kind-*`, `certainty-rumor`, `certainty-disputed`, `danger`, `danger-soft`, `on-danger`, `time-span`, `time-uncertain`, Kalenderstufen und Schatten. `ink`, `ink-secondary`, `ink-muted` mit mindestens 4,5:1 auf `surface`, `surface-raised` und `surface-sunken`. Typ-Icons mindestens 3:1 auf ihrer Fläche.
- **Wechsel Ink → Zinc:** Die Programm-Einstellungen (`src/server/app-settings.ts`) bekommen eine Kennzahl für den Stand des Aussehens (z. B. `appearanceVersion: 2`). Fehlt sie und steht `theme` auf `ink`, wird daraus `zinc` (das alte Ink). Erst danach meint `ink` das neue, schwarze Theme. Unbekannte Werte fallen auf Graphite zurück.
- **Theme default:** Neue Variante `{ kind: 'theme' }` in `Accent` (`src/shared/accent-colors.ts`), Standard für neue Einstellungen. Jedes Theme hat in `design/tokens.json` eine Akzentfarbe (`ember`: Orange nach dem freigegebenen Entwurf, Ausgang `#f06f2b`; alle anderen: Lapis). Einstellungen ohne gespeicherten Akzent oder mit dem bisherigen Standard aus der Zeit vor M8 (Lapis, nie geändert) werden zu „Theme default“. Ist nicht unterscheidbar, ob Lapis bewusst gewählt wurde, gilt: Lapis gespeichert → „Theme default“ (sieht außer in Ember gleich aus).
- **Akzent-Berechnung für helle Themes:** Die Formeln in `design/system/README.md` werden so verallgemeinert, dass sie in beide Richtungen arbeiten: `accent-text` wird aufgehellt (dunkle Themes) bzw. abgedunkelt (helle Themes), bis 4,5:1 auf `surface-raised` erreicht sind. `accent-hover` ändert die Helligkeit um 0,05 in Richtung mehr Kontrast. `on-accent` ist der dunkle oder helle Ton mit mehr Kontrast auf der Farbe (mindestens 4,5:1). `focus-ring` pro Theme fest. Der Hinweis erscheint, wenn `accent-text` die Helligkeit um mehr als 0,15 **verändern** musste. README entsprechend anpassen.
- **Theme-Auswahl** nach dem freigegebenen Entwurf aus M8.2 ersetzt den heutigen Umschalter in `AppearanceSettings.tsx`. Die drei Punkte kommen aus den Variablen des jeweiligen Themes, nicht aus fest eingetragenen Farben. „Theme default“ steht als erstes Feld vor den sechs Vorschlägen.
- Neue Texte nur in `src/renderer/src/i18n/en.json`.

**Allgemein**

- Keine Farben, Abstände oder Schriften fest im Code (heute sind es außerhalb von `tokens.css` null, das bleibt so).
- Keine Änderung an `src/server/db/migrations.ts`.

## Testing Decisions

- **Schnelle Tests:** Kontrast für `ink`, `ink-secondary`, `ink-muted` (4,5:1) und Typ-Icons (3:1) in allen sechs Themes direkt aus `design/tokens.json`; Akzent-Berechnung (`accent-text` und `on-accent` mindestens 4,5:1) für „Theme default“, alle sechs Vorschläge und sehr dunkle/helle eigene Farben in allen sechs Themes; Wechsel Ink → Zinc und Rückfall bei ungültigen Einstellungen.
- **Screenshots** (`scripts/screenshots-appearance.mjs` erweitern): Appearance mit der neuen Auswahl; Eintragsseite, Netz, Timeline, Stammbaum, Structure und Dashboard in allen sechs Themes; Title Bar in Paper und Ink.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.
- **Abnahme durch den Nutzer** mit der Klick-Liste `docs/abnahme/m8.md`.

## Out of Scope

- **Styles** (Hintergrundbild mit durchscheinenden Flächen wie in T3 Code, animierter Hintergrund): später, eigener Meilenstein. Entschieden: pro **Author**, nicht pro World, und abschaltbar.
- Weitere Themes (z. B. Sci-Fi), eigene Themes, Themes pro World.
- Ein Weiß- oder Schwarz-Akzent.
- Änderungen an Lapis.
- Funktionen aus #81 und #83 (M9).

## Further Notes

- Entscheidungen des Nutzers in der Befragung: M8 = `/unslop-ui` (Freigabe pro Änderung) plus sechs Themes, neue Funktionen in M9 danach; Graphite bleibt, Zinc ersetzt Ink, Ink wird reines Schwarz; „Theme default“ als Standard, Lapis unverändert; Theme-Auswahl mit drei Farbpunkten, schöner als im Screenshot; Styles später und pro Autor.
- Glossar: **Theme** nennt jetzt die sechs Themes, **Accent Color** kennt „Theme default“.
- Kein ADR: nichts davon ist schwer umkehrbar.
