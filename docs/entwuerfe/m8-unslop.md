# M8.0 `/unslop-ui`-Vorschläge

Issue #86, Spec `docs/specs/m8-design.md` (User Stories 1–3, „Implementation Decisions → M8.0“). Grundlage: Eintragsseite (Kethra IV), Dashboard (alle Bereiche) und Settings → General aus Kethra Reach in Graphite, aufgenommen am 16.12.2026 mit dem Stand von `main` (52b37cb).

**So entscheidest du:** Unter jeder Änderung steht ein Kästchen. Kreuze **Ja** oder **Nein** an, direkt hier im Pull Request (Datei bearbeiten) oder als Kommentar („1 ja, 2 nein …“). Jede Änderung ist für sich gebaut, du kannst also beliebig mischen. Was du freigibst, baut Codex in M8.1 überall, wo dasselbe Muster vorkommt, nicht nur auf diesen drei Bildschirmen.

## Entscheidung des Nutzers (16.12.2026, Kommentar in PR #96)

| Nr. | Entscheidung |
|---|---|
| 1 | **Wählbar**, Standard bunt (wie heute). Schalter siehe Nr. 12 |
| 2 | Ja |
| 3 | **Wählbar**, Standard unterstrichen (wie heute). Schalter siehe Nr. 12 |
| 4 | Nein |
| 5 | Ja |
| 6 | Ja, als Teil von 7b |
| 7 | Nein, stattdessen **7b** (Gegenvorschlag des Nutzers, siehe unten) |
| 8 | Ja |
| 9 | **Wählbar**, Standard mit Rahmen (wie heute). Schalter siehe Nr. 12 |
| 10 | Ja |
| 11 | Ja |
| 7b | Ja, mit Anpassung: Bei 3 und 6 Monaten ist der Kalender-Kasten gleich breit (so breit wie der 6-Monats-Kalender), 3 Monate stehen mittig darin. Die Kennzahlen stehen waagerecht und senkrecht mittig rechts vom Kasten, die Bezeichnung direkt hinter der Zahl |
| 12 | Ja, mit Anpassung: mehr Abstand zwischen „Accent color“ und den Schaltern |

Die Schalter für 1, 3 und 9 sind eine kleine neue Funktion. Annahme: Sie gelten pro Autor auf seinem PC, so wie Theme und Akzentfarbe, und die World speichert nichts davon.

## Ergebnis vorweg

Builderr hat **kaum „KI-Look“**. Es gibt keine Farbverläufe, kein Leuchten, keine Emojis, keine Großbuchstaben-Labels und keine schreienden Texte, und das Design System ist sauber durchgezogen. Der Skill arbeitet deshalb im **Feinschliff-Modus**: Richtung, Farben, Schriften und Aufbau bleiben, nur die gefundenen Unruhe-Stellen werden angefasst. Die Liste ist mit **11 Änderungen** kürzer als die erlaubten 15. Ich habe nichts dazuerfunden, nur um die Liste zu füllen.

Die Richtung übernehme ich aus `design/system/README.md`, weil sie schon passt:

- **Produkt:** Zwei Autoren halten eine Welt als verbundene Einträge, Verbindungen und Zeit fest.
- **Charakter:** ruhig, genau, ein wenig archivarisch.
- **Welt:** Archiv und Kartentisch bei Nacht: Papier, Tinte, Karteikarten.
- **Highlights:** der Text der Autoren (Literata) und die Zeichnungen (Netz, Timeline, Stammbaum).
- **Signatur:** Gewissheit als Linienart und unsichere Zeit als Schraffur (bleibt unverändert).

Fast alle Vorschläge folgen derselben Idee: **Rahmen, Linien und Farbe weg von der Bedienung, hin zum Inhalt.** Unter jedem „Warum“ steht bei Bedarf noch kurz, wie es genau aussieht oder was man abwägen sollte.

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
| 11 | General in Abschnitten und Zeilen | Settings | keine (neue Texte, neues Muster) |

**Keine Änderung braucht neue oder umbenannte Design-Variablen.** Für M8.3 ist also nichts zusätzlich in allen Themes zu besetzen. Alle Entwürfe benutzen nur vorhandene Variablen (`var(--…)`) und vorhandene Schriftklassen (`text-*`). Einziges neues Muster ist die Einstellungszeile aus Nr. 11 (siehe „Neue Muster“).

Zum Vergleich gibt es pro Bildschirm ein Bild mit **allen Änderungen zusammen**:

| Eintragsseite (1–5) | Dashboard (6–9) | Settings (10–11) |
|---|---|---|
| ![](m8-unslop-alle-eintragsseite.png) | ![](m8-unslop-alle-dashboard.png) | ![](m8-unslop-alle-settings.png) |

---

## 1. Typ-Icons in der Seitenleiste leise

**Warum:** Zwölf bunte Symbole untereinander sind heute die lauteste Stelle im Fenster und ziehen den Blick vom Text weg.

So sieht es aus: Die Symbole sind grau und werden nur beim Überfahren und bei der aufgeklappten Gruppe farbig. Im Inhalt (Text, Listen, Netz) bleiben die Farben. Abwägung: Wer Typen heute über die Farbe findet, muss kurz umlernen.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry.png) | ![](m8-unslop-1.png) |

Entwurf: [m8-unslop-1.html](m8-unslop-1.html) · Variablen: keine neuen (`ink-muted`, `ink-faint`)

- [ ] Ja
- [ ] Nein

## 2. Abstand zwischen Navigation und Typen

**Warum:** Ohne Favoriten gehen „Dashboard“ und „Timeline“ heute nahtlos in die Typen über, ein kleiner Abstand trennt „wohin gehe ich“ von „was gibt es in der Welt“.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry.png) | ![](m8-unslop-2.png) |

Entwurf: [m8-unslop-2.html](m8-unslop-2.html) · Variablen: keine neuen (`space-4`)

- [ ] Ja
- [ ] Nein

## 3. Namen in Listen ohne Dauer-Unterstrich

**Warum:** In langen Listen ist jeder Name unterstrichen, und das sieht aus wie eine Wand aus Linien, obwohl Name und Symbol schon zeigen, dass man klicken kann.

So sieht es aus: Der Strich erscheint beim Überfahren. Im geschriebenen Text der Einträge bleibt er, damit man Erwähnungen dort weiter erkennt. Gilt für alle Listen mit Einträgen: Felder mit Verweisen, Ortsübersicht, Verbindungen, „Mentioned in“, Dashboard-Listen.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry-overview.png) | ![](m8-unslop-3.png) |

Entwurf: [m8-unslop-3.html](m8-unslop-3.html) · Variablen: keine neuen (`accent-text`)

- [ ] Ja
- [ ] Nein

## 4. Rechte Spalte: klare Stufen der Überschriften

**Warum:** Gleichrangige Überschriften wie „Inside“ und „Life forms from here“ sind heute unterschiedlich groß und stehen weiter links als ihre Zeilen.

So sieht es aus: drei klare Stufen (Bereich → Untergruppe → Art), alle an derselben linken Kante, zwischen den Bereichen mehr Luft als innerhalb.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry-overview.png) | ![](m8-unslop-4.png) |

Entwurf: [m8-unslop-4.html](m8-unslop-4.html) · Variablen: keine neuen (`space-2`, `space-3`, `space-4`, `ink-secondary`, Klasse `text-ui-strong`)

- [ ] Ja
- [ ] Nein

## 5. Zeitangaben an einer rechten Kante

**Warum:** „50179 GZ – today“ steht in der Ortsübersicht weiter rechts als dieselbe Angabe unter „Relations“, mit gleichem Rand in allen Listen ergibt sich eine saubere Spalte.

Hintergrund: Unter „Relations“ bleibt Platz für den Bearbeiten-Knopf frei. Diesen Platz bekommt die Ortsübersicht auch.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-entry-relations.png) | ![](m8-unslop-5.png) |

Entwurf: [m8-unslop-5.html](m8-unslop-5.html) · Variablen: keine neuen (`space-2`, `size-control-sm`)

- [ ] Ja
- [ ] Nein

## 6. Dashboard: Kennzahlen ohne Kasten

**Warum:** Die drei Zahlen sind heute so klein wie ihre Beschriftung und stecken in einem eigenen Rahmen, größer und ohne Kasten liest man sie auf einen Blick.

So sieht es aus: Zahl in der Größe der Seitenüberschrift „Dashboard“, Beschriftung klein und grau darunter.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-6.png) |

Entwurf: [m8-unslop-6.html](m8-unslop-6.html) · Variablen: keine neuen (Klasse `text-title`, `space-10`)

- [ ] Ja
- [ ] Nein

## 7. Dashboard: Kalender linksbündig

**Warum:** Der Kalender schwebt heute mittig zwischen leeren Flächen, links unter der Überschrift (wie bei GitHub) gehören Überschrift, Kalender und Legende sichtbar zusammen.

In der 12-Monats-Ansicht ändert sich fast nichts, weil sie die Breite ohnehin füllt.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-7.png) |

Entwurf: [m8-unslop-7.html](m8-unslop-7.html) · Variablen: keine neuen (`space-6`)

- [ ] Ja
- [ ] Nein

## 8. Dashboard: Listen ohne Linie zwischen jeder Zeile

**Warum:** Eine Linie unter jeder Zeile plus ein Strich unter jedem Namen ergibt viele waagerechte Striche, ohne Linien sieht die Liste aus wie die Verbindungen auf der Eintragsseite.

So sieht es aus: Die Zeile unter der Maus wird etwas heller (im Bild die dritte Zeile).

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard-scroll.png) | ![](m8-unslop-8.png) |

Entwurf: [m8-unslop-8.html](m8-unslop-8.html) · Variablen: keine neuen (`surface-hover`, `radius-md`, `space-2`)

- [ ] Ja
- [ ] Nein

## 9. Dashboard: Bereiche ohne Rahmen

**Warum:** Die Seite besteht heute aus vier Kästen, mit Überschrift und Abstand statt Rahmen wirkt sie so ruhig wie die rechte Spalte der Eintragsseite.

Abwägung: Die Grenze zwischen „Recently edited“ und „Needs Work“ zeigt dann nur noch der Abstand. Zusammen mit 8 wird die Seite sehr offen, siehe Gesamtbild oben.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-9.png) |

Entwurf: [m8-unslop-9.html](m8-unslop-9.html) · Variablen: keine neuen (`space-8`, `space-10`)

- [ ] Ja
- [ ] Nein

## 10. Settings-Navigation mit leisen Gruppennamen

**Warum:** „App“ und „World“ sehen heute aus wie anklickbare Punkte (deshalb steht „World“ scheinbar zweimal da), als kleine graue Gruppennamen ist sofort klar, was Überschrift und was Seite ist.

Dazu reicht die Trennlinie über die ganze Höhe, statt mitten im Bild aufzuhören.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-settings.png) | ![](m8-unslop-10.png) |

Entwurf: [m8-unslop-10.html](m8-unslop-10.html) · Variablen: keine neuen (Klasse `text-label`, `space-1`, `space-6`)

- [ ] Ja
- [ ] Nein

## 11. General in Abschnitten und Zeilen

**Warum:** Heute ist jede Einstellung anders angeordnet und nur „Appearance“ hat eine Überschrift, mit gleich gebauten Abschnitten (Bezeichnung links, Einstellung rechts) wächst die Seite später ordentlich mit, auch mit der Theme-Auswahl aus M8.2.

„Check for updates“ steht dann direkt neben der Versionsnummer.

**Achtung, diese Änderung ändert Texte** (als einzige): neu sind „Updates“ (Abschnitt) und „Version“ (Bezeichnung). „Installed version 0.5.0“ wird zu „0.5.0“, und „Auto-update“ wandert vom Kästchen in die linke Spalte. Begriffe aus dem Glossar, Abläufe und Daten bleiben gleich. Neues Muster, siehe unten.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-settings.png) | ![](m8-unslop-11.png) |

Entwurf: [m8-unslop-11.html](m8-unslop-11.html) · Variablen: keine neuen (`width-field-label`, `space-1` bis `space-8`, `line`, `divider-width`)

- [ ] Ja
- [ ] Nein

## 7b. Dashboard: Kennzahlen rechts neben dem Kalender (Gegenvorschlag zu 7)

**Warum:** Neben dem Kalender war viel leerer Platz, und die Kennzahlen daneben füllen ihn, statt eine eigene Zeile zu belegen.

So sieht es aus: Rechts neben dem Kalender stehen die drei Kennzahlen untereinander (große Zahl wie Nr. 6, ohne Kasten). Bei **3 und 6 Monaten** ist der Kalender-Kasten gleich breit, nämlich so breit wie der 6-Monats-Kalender (Kästchen `space-5`, Abstand `space-1`), damit beim Umschalten nichts springt. 3 Monate stehen mittig darin. Die Kennzahlen stehen waagerecht und senkrecht mittig im Platz rechts vom Kasten. Die Bezeichnung steht direkt hinter der Zahl („61 Entries“), die Zahlen rechtsbündig untereinander, die Bezeichnungen in einer Spalte. Bei 12 Monaten bleibt die Bezeichnung unter der Zahl, weil dort wenig Platz ist. Bei **12 Monaten** nimmt der Kalender die ganze Breite neben den Kennzahlen, und die Kästchen werden kleiner, bis alles hineinpasst (rauszoomen). Eine Scrollleiste gibt es nicht.

| Vorher (6 months) | Nachher (6 months) |
|---|---|
| ![](m8-unslop-vorher-dashboard.png) | ![](m8-unslop-7b.png) |

| Vorher (12 months) | Nachher (12 months) |
|---|---|
| ![](m8-unslop-vorher-dashboard-12.png) | ![](m8-unslop-7b-2.png) |

| Nachher (3 months) |
|---|
| ![](m8-unslop-7b-3.png) |

Entwürfe: [m8-unslop-7b.html](m8-unslop-7b.html), [m8-unslop-7b-2.html](m8-unslop-7b-2.html), [m8-unslop-7b-3.html](m8-unslop-7b-3.html) · Variablen: keine neuen (`space-5`, Klasse `text-title`)

- [ ] Ja
- [ ] Nein

## 12. Schalter für 1, 3 und 9 in Appearance

**Warum:** Wer die ruhigere Fassung von 1, 3 oder 9 möchte, schaltet sie hier um, und ohne Umschalten bleibt alles wie heute.

So sieht es aus: drei Zeilen unter „Accent color“ (mit zusätzlichem Abstand `space-4` davor) im Aufbau von Nr. 11, jeweils mit einem Kästchen wie bei „Auto-update“, alle standardmäßig an. Neue Texte: „Sidebar“ / „Colored type icons“, „Lists“ / „Underline entry names“, „Dashboard“ / „Frames around sections“. Das Bild zeigt 10 und 11 mit eingebaut.

| Vorher | Nachher |
|---|---|
| ![](m8-unslop-vorher-settings.png) | ![](m8-unslop-12.png) |

Entwurf: [m8-unslop-12.html](m8-unslop-12.html) · Variablen: keine neuen

- [ ] Ja
- [ ] Nein

---

## Bewusst nicht vorgeschlagen

- **Typfarben im Inhalt** (Erwähnungen, Listen, Netz): Dort tragen sie Bedeutung und helfen beim Lesen. Nur die Seitenleiste ist betroffen (Nr. 1).
- **Literata, Größen der Eintragsseite, Gewissheitslinien, Schraffur:** Das ist die Handschrift des Programms und kein KI-Merkmal.
- **„New entry“ als farbiger Hauptknopf:** Die Akzentfarbe bleibt selten. Der Knopf ist auch so gut zu finden.
- **Zeilenhöhe der Seitenleiste (28 px)** statt der vom Skill empfohlenen 32–36 px: Bei zwölf Typen plus Ortsbaum wäre die Leiste sonst deutlich länger. Für ein Schreibprogramm ist dicht hier richtig.
- **Ein Bild oder eine Grafik für den Start:** Der Skill empfiehlt sie für Landingpages, nicht für Arbeitsbildschirme. Die Highlights von Builderr sind der Text und die Zeichnungen.

## Neue Muster

- **Einstellungszeile (Nr. 11):** Bezeichnung links in `ink-secondary`, so breit wie `width-field-label`, Einstellung rechts, Zeilenabstand `space-1`. Abschnitte bekommen eine Überschrift (`text-section`), zwischen Abschnitten eine Haarlinie. Im Entwurf heißen die Klassen vorläufig `draft-row`, `draft-row-label`, `draft-row-value`, `draft-section-title`. Warum nicht die Feldliste der Eintragsseite (`wb-field-row`): Die ist für Werte gedacht, die man anklickt und bearbeitet, mit heller Fläche beim Überfahren und fester Zeilenhöhe. Einstellungen enthalten Knöpfe und Farbfelder und sollen beim Überfahren nicht aufleuchten. Gleiche Maße wie dort (Breite der Bezeichnung, Abstand) halten beides optisch verwandt.

## Abweichungen von `design/system/ENTWUERFE.md`

- Die Entwürfe sind **nicht aus `entwurf-start.html` nachgebaut**, sondern ein **Schnappschuss der echten Oberfläche**. Jede Seite lädt die Stile direkt aus `src/renderer/src/styles/` und trägt den Vorschlag nur im `<style id="vorschlag">` (bei 4, 6, 8, 10 und 11 dazu ein kleines Skript, das Klassen tauscht oder Elemente umstellt). Grund: Für einen Vorher/Nachher-Vergleich muss „vorher“ exakt das Programm sein. Mit einem Nachbau sähe man Unterschiede, die gar nicht vorgeschlagen sind. Für Codex steht damit der Kern jeder Änderung schon als CSS da.
- Die Bilder sind 1440 × 900 statt 1440 × 1000 groß, wie die Screenshots des Programms.
- Die Platzhalter-Bilder der Einträge kommen aus der Abnahme-Welt (`m8-unslop-bilder/`).
- Nr. 1 setzt im Entwurf `!important`, weil die Typfarbe im Programm direkt am Element steht. In M8.1 setzt das Programm die Farbe stattdessen nur beim Überfahren und bei aufgeklappter Gruppe.
- Die Gesamtbilder (`m8-unslop-alle-*`) enthalten dasselbe CSS wie die Einzelentwürfe. Gilt nach der Entscheidung nur ein Teil, zählen die Einzelentwürfe.
