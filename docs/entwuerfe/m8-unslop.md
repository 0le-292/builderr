# M8.0 `/unslop-ui`-Vorschläge

Issue #86, Spec `docs/specs/m8-design.md` (User Stories 1–3, „Implementation Decisions → M8.0“). Grundlage: Eintragsseite (Kethra IV), Dashboard (alle Bereiche) und Settings → General aus Kethra Reach in Graphite, aufgenommen am 16.12.2026 mit dem Stand von `main` (52b37cb).

**So entscheidest du:** Unter jeder Änderung steht ein Kästchen. Kreuze **Ja** oder **Nein** an, direkt hier im Pull Request (Datei bearbeiten) oder als Kommentar („1 ja, 2 nein …“). Jede Änderung ist für sich gebaut, du kannst also beliebig mischen. Was du freigibst, baut Codex in M8.1 überall, wo dasselbe Muster vorkommt, nicht nur auf diesen drei Bildschirmen.

## Ergebnis vorweg

Builderr hat **kaum „KI-Look“**. Es gibt keine Farbverläufe, kein Leuchten, keine Emojis, keine Großbuchstaben-Labels und keine schreienden Texte, und das Design System ist sauber durchgezogen. Der Skill arbeitet deshalb im **Feinschliff-Modus**: Richtung, Farben, Schriften und Aufbau bleiben, nur die gefundenen Unruhe-Stellen werden angefasst. Die Liste ist mit **11 Änderungen** kürzer als die erlaubten 15. Ich habe nichts dazuerfunden, nur um die Liste zu füllen.

Die Richtung übernehme ich aus `design/system/README.md`, weil sie schon passt:

- **Produkt:** Zwei Autoren halten eine Welt als verbundene Einträge, Verbindungen und Zeit fest.
- **Charakter:** ruhig, genau, ein wenig archivarisch.
- **Welt:** Archiv und Kartentisch bei Nacht: Papier, Tinte, Karteikarten.
- **Highlights:** der Text der Autoren (Literata) und die Zeichnungen (Netz, Timeline, Stammbaum).
- **Signatur:** Gewissheit als Linienart und unsichere Zeit als Schraffur (bleibt unverändert).

Fast alle Vorschläge folgen derselben Idee: **Rahmen, Linien und Farbe weg von der Bedienung, hin zum Inhalt.**

## Übersicht

| Nr. | Änderung | Bildschirm | Neue Design-Variablen |
|---|---|---|---|
| 1 | Typ-Icons in der Seitenleiste leise | Seitenleiste | keine |
| 2 | Abstand zwischen Navigation und Typen | Seitenleiste | keine |
| 3 | Namen in Listen ohne Dauer-Unterstrich | Eintragsseite, Dashboard | keine |
| 4 | Rechte Spalte: klare Stufen der Überschriften | Eintragsseite | keine |
| 5 | Zeitangaben an einer rechten Kante | Eintragsseite | keine |
| 6 | Kennzahlen ohne Kasten | Dashboard | keine |
| 7 | Kalender linksbündig | Dashboard | keine |
| 8 | Listen ohne Linie zwischen jeder Zeile | Dashboard | keine |
| 9 | Bereiche ohne Rahmen | Dashboard | keine |
| 10 | Settings-Navigation mit leisen Gruppennamen | Settings | keine |
| 11 | General in Abschnitten und Zeilen | Settings | keine (zwei neue Texte) |

**Keine Änderung braucht neue oder umbenannte Design-Variablen.** Für M8.3 ist also nichts zusätzlich in allen Themes zu besetzen. Alle Entwürfe benutzen nur vorhandene Variablen (`var(--…)`) und vorhandene Schriftklassen (`text-*`).

Zum Vergleich gibt es pro Bildschirm ein Bild mit **allen Änderungen zusammen**:

| Eintragsseite (1–5) | Dashboard (6–9) | Settings (10–11) |
|---|---|---|
| ![](m8-unslop-alle-eintragsseite.png) | ![](m8-unslop-alle-dashboard.png) | ![](m8-unslop-alle-settings.png) |

---

## 1. Typ-Icons in der Seitenleiste leise

**Warum:** Zwölf bunte Symbole untereinander sind heute die lauteste Stelle des Fensters und ziehen den Blick vom Text weg. Grau, nur beim Überfahren und bei der aufgeklappten Gruppe farbig, wird die Leiste ruhig, und die Farbe bleibt dort, wo Einträge im Inhalt auftauchen (Text, Listen, Netz).

Abwägung: Wer Typen heute über die Farbe findet, muss kurz umlernen. Name und Symbol bleiben gleich.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry.png) | ![](m8-unslop-1.png) |

Entwurf: [m8-unslop-1.html](m8-unslop-1.html) · Variablen: keine neuen (`ink-muted`, `ink-faint`)

- [ ] Ja
- [ ] Nein

## 2. Abstand zwischen Navigation und Typen

**Warum:** Ohne Favoriten gehen „Dashboard“ und „Timeline“ heute nahtlos in die Typen über, als wären „Timeline“ und „Characters“ dasselbe. Ein kleiner Abstand trennt „wohin gehe ich“ von „was gibt es in der Welt“.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry.png) | ![](m8-unslop-2.png) |

Entwurf: [m8-unslop-2.html](m8-unslop-2.html) · Variablen: keine neuen (`space-4`)

- [ ] Ja
- [ ] Nein

## 3. Namen in Listen ohne Dauer-Unterstrich

**Warum:** In langen Listen ist jeder Name unterstrichen, das sieht aus wie eine Wand aus Linien. Name und Typ-Symbol zeigen schon, dass man klicken kann. Der Unterstrich erscheint beim Überfahren in der Akzentfarbe und bleibt im Fließtext, wo er Erwähnungen vom übrigen Text unterscheidet.

Gilt für alle Listen mit Einträgen: Felder mit Verweisen, Ortsübersicht, Verbindungen, „Mentioned in“, Dashboard-Listen.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry-overview.png) | ![](m8-unslop-3.png) |

Entwurf: [m8-unslop-3.html](m8-unslop-3.html) · Variablen: keine neuen (`accent-text`)

- [ ] Ja
- [ ] Nein

## 4. Rechte Spalte: klare Stufen der Überschriften

**Warum:** Heute sind „Inside“ und „Life forms from here“ unterschiedlich groß, obwohl sie gleichrangig sind, und die Überschriften stehen ein Stück weiter links als die Zeilen darunter. Danach gibt es drei eindeutige Stufen (Bereich → Untergruppe → Art), alle mit derselben linken Kante, und zwischen den Bereichen mehr Luft als innerhalb.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry-overview.png) | ![](m8-unslop-4.png) |

Entwurf: [m8-unslop-4.html](m8-unslop-4.html) · Variablen: keine neuen (`space-2`, `space-3`, `space-4`, `ink-secondary`, Klasse `text-ui-strong`)

- [ ] Ja
- [ ] Nein

## 5. Zeitangaben an einer rechten Kante

**Warum:** „50179 GZ – today“ steht in der Ortsübersicht weiter rechts als dieselbe Angabe in „Relations“ darunter, weil dort Platz für den Bearbeiten-Knopf frei bleibt. Gleicher Platz in allen Listen ergibt eine saubere Spalte, die man von oben nach unten lesen kann.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry-relations.png) | ![](m8-unslop-5.png) |

Entwurf: [m8-unslop-5.html](m8-unslop-5.html) · Variablen: keine neuen (`space-2`, `size-control-sm`)

- [ ] Ja
- [ ] Nein

## 6. Dashboard: Kennzahlen ohne Kasten

**Warum:** Die drei Zahlen sind heute so groß wie ihre Beschriftung und stecken in einem eigenen Rahmen. Als große Zahl mit leiser Beschriftung darunter liest man sie auf einen Blick, und ein Kasten weniger macht die Seite ruhiger.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-6.png) |

Entwurf: [m8-unslop-6.html](m8-unslop-6.html) · Variablen: keine neuen (Klasse `text-title`, `space-10`)

- [ ] Ja
- [ ] Nein

## 7. Dashboard: Kalender linksbündig

**Warum:** Der Kalender schwebt heute mittig mit großen leeren Flächen links und rechts, während die Überschrift links steht. Links ausgerichtet (wie bei GitHub) gehören Überschrift, Kalender und Legende sichtbar zusammen. In der 12-Monats-Ansicht ändert sich fast nichts, weil sie die Breite ohnehin füllt.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-7.png) |

Entwurf: [m8-unslop-7.html](m8-unslop-7.html) · Variablen: keine neuen (`space-6`)

- [ ] Ja
- [ ] Nein

## 8. Dashboard: Listen ohne Linie zwischen jeder Zeile

**Warum:** Eine Linie unter jeder Zeile plus ein Unterstrich unter jedem Namen ergibt viele waagerechte Striche. Ohne Linien und mit einer hellen Fläche beim Überfahren (wie bei den Verbindungen auf der Eintragsseite) sieht die Liste aus wie der Rest des Programms. Im Bild ist die dritte Zeile beispielhaft überfahren.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard-scroll.png) | ![](m8-unslop-8.png) |

Entwurf: [m8-unslop-8.html](m8-unslop-8.html) · Variablen: keine neuen (`surface-hover`, `radius-md`, `space-2`)

- [ ] Ja
- [ ] Nein

## 9. Dashboard: Bereiche ohne Rahmen

**Warum:** Heute hat jeder Bereich einen eigenen Rahmen, die Seite besteht aus vier Kästen. Mit Überschrift und Abstand statt Rahmen wirkt das Dashboard wie die Eintragsseite, deren rechte Spalte auch ohne Rahmen auskommt.

Abwägung: Die Grenze zwischen „Recently edited“ und „Needs work“ zeigt dann nur noch der Abstand. Zusammen mit 8 wird die Seite sehr offen, siehe Gesamtbild oben.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-9.png) |

Entwurf: [m8-unslop-9.html](m8-unslop-9.html) · Variablen: keine neuen (`space-8`, `space-10`)

- [ ] Ja
- [ ] Nein

## 10. Settings-Navigation mit leisen Gruppennamen

**Warum:** „App“ und „World“ sehen heute aus wie anklickbare Punkte und sind sogar größer als diese, deshalb steht „World“ scheinbar zweimal untereinander. Als kleine graue Gruppennamen dicht über ihren Punkten ist sofort klar, was Überschrift und was Seite ist. Die Trennlinie reicht über die ganze Höhe, statt mitten im Bild aufzuhören.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-settings.png) | ![](m8-unslop-10.png) |

Entwurf: [m8-unslop-10.html](m8-unslop-10.html) · Variablen: keine neuen (Klasse `text-label`, `space-1`, `space-6`)

- [ ] Ja
- [ ] Nein

## 11. General in Abschnitten und Zeilen

**Warum:** Heute hat „Appearance“ eine Überschrift, der Teil mit der Version aber nicht, und jede Einstellung ist anders angeordnet. Danach sind beide Abschnitte gleich gebaut: Überschrift, dann Zeilen mit der Bezeichnung links und der Einstellung rechts. „Check for updates“ steht direkt neben der Versionsnummer, zu der er gehört. So wächst die Seite später ordentlich mit, auch mit der neuen Theme-Auswahl aus M8.2.

Neue Texte für die Sprachdatei: „Updates“ (Abschnitt), „Version“ (Bezeichnung). „Installed version 0.5.0“ wird dafür zu „0.5.0“. Die Bedienung bleibt gleich, kein Begriff ändert sich.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-settings.png) | ![](m8-unslop-11.png) |

Entwurf: [m8-unslop-11.html](m8-unslop-11.html) · Variablen: keine neuen (`width-field-label`, `space-1` bis `space-8`, `line`, `divider-width`)

- [ ] Ja
- [ ] Nein

---

## Bewusst nicht vorgeschlagen

- **Typfarben im Inhalt** (Erwähnungen, Listen, Netz): Dort tragen sie Bedeutung und helfen beim Lesen. Nur die Seitenleiste ist betroffen (Nr. 1).
- **Literata, Größen der Eintragsseite, Gewissheitslinien, Schraffur:** Das ist die Handschrift des Programms und kein KI-Merkmal.
- **„New entry“ als farbiger Hauptknopf:** Die Akzentfarbe bleibt selten. Der Knopf ist auch so gut zu finden.
- **Zeilenhöhe der Seitenleiste (28 px)** statt der vom Skill empfohlenen 32–36 px: Bei zwölf Typen plus Ortsbaum wäre die Leiste sonst deutlich länger. Für ein Schreibprogramm ist dicht hier richtig.
- **Ein Bild oder eine Grafik für den Start:** Der Skill empfiehlt sie für Landingpages, nicht für Arbeitsbildschirme. Die Highlights von Builderr sind der Text und die Zeichnungen.

## Abweichungen von `design/system/ENTWUERFE.md`

- Die Entwürfe sind **nicht aus `entwurf-start.html` nachgebaut**, sondern ein **Schnappschuss der echten Oberfläche**. Jede Seite lädt die Stile direkt aus `src/renderer/src/styles/` und trägt den Vorschlag nur im `<style id="vorschlag">` (bei 4, 6, 8, 10 und 11 dazu ein kleines Skript, das Klassen tauscht oder Elemente umstellt). Grund: Für einen Vorher/Nachher-Vergleich muss „vorher“ exakt das Programm sein. Mit einem Nachbau sähe man Unterschiede, die gar nicht vorgeschlagen sind. Für Codex steht damit der Kern jeder Änderung schon als CSS da.
- Die Bilder sind 1440 × 900 statt 1440 × 1000 groß, wie die Screenshots des Programms.
- Die Platzhalter-Bilder der Einträge kommen aus der Abnahme-Welt (`m8-unslop-bilder/`).
