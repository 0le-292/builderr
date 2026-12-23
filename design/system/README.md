> **Kopie aus der Design-Fläche, Stand 06.12.2026.** Hier stehen die Regeln und Bausteine des Design Systems, damit auch Codex sie lesen kann. Die Schriften liegen beim Programm unter `src/renderer/src/assets/fonts/`. Maßgeblich für die Werte sind **`design/tokens.json`** und die Stile des Programms unter `src/renderer/src/styles/` (beide haben sich seit M0 weiterentwickelt). Deshalb fehlen hier `tokens.json` und `components/bundle.css`. Die Vorschauseiten unter `components/*/preview.html` laufen nur in der Design-Fläche und sind hier nur Beispiel-Code. Wie man damit Entwürfe baut: [ENTWUERFE.md](ENTWUERFE.md).

Ein Desktop-Programm, in dem zwei Autoren eine Welt festhalten: Einträge, ihre Verbindungen und die Zeit. Man sitzt stundenlang darin und schreibt. Die Oberfläche ist deshalb dunkel, ruhig und tritt zurück; Farbe bekommt nur, was etwas bedeutet. Es soll für Sci-Fi genauso passen wie für Fantasy oder eine Familiensaga.

**Charakter:** ruhig, genau, ein wenig archivarisch. **Signatur:** Gewissheit als Linienart (durchgezogen, gestrichelt, gepunktet) und Unsicherheit in der Zeit als Schraffur. Beides taucht überall gleich auf, wo Verbindungen oder Zeit gezeigt werden.

## Grundregeln für den Code

- **Kein Wert fest im Code.** Farben, Abstände, Radien, Größen und Schriften nur über die Variablen aus `tokens.json` (als `var(--name)`), Schriftstile nur über die Klassen `text-*`.
- **Kein UI-Text in Komponenten.** Jeder Text kommt als Prop aus der Sprachdatei. Die Komponenten hier enthalten keinen eigenen Text.
- Presets (hell, Sci-Fi) sind weitere Themes in `tokens.json`: gleiche Namen, andere Werte. Wer einen Namen hart verdrahtet, macht Presets kaputt.

## Sprache in der Oberfläche

- Englisch, Satzanfang groß, sonst klein: „Add relation“, nie „Add Relation“ oder „ADD RELATION“.
- Buttons sind Verben und sagen, was passiert: „Move to trash“, nicht „OK“ oder „Submit“. Dieselbe Aktion heißt überall gleich.
- Keine Ausrufezeichen, keine Emojis, kein Punkt am Ende kurzer Texte. Fehlermeldungen sagen, was zu tun ist.
- Typnamen so, wie der Nutzer sie angelegt hat („Planet“, „Ship class“), nicht der Grundtyp.
- Daten immer mit Ära-Kürzel und Genauigkeit in Worten: „c. 50160 GZ“, „between 50145 and 50155 GZ“, „50171 GZ – today“.

## Farbe

**Sechs Themes.** `data-theme` am äußersten Element wählt die gemeinsam benannten Variablen aus `design/tokens.json`.
- **Graphite** (Standard, entschieden am 02.12.2026): reines Grau ohne Farbstich, tief und kontrastreich, die Seitenleiste dunkler als die Seite. Angelehnt an T3 Code.
- **Zinc** hat einen kühlen Grauton und übernimmt die Einstellungen aus dem früheren Ink.
- **Ink** bietet einen schwarzen Hintergrund. **Ember** verbindet warme Grautöne mit einem orangefarbenen Standardakzent.
- **Paper** und **Chalk** sind hell und haben eigene Farben für Typ-Icons, Gewissheit, Fehler und Zeitmarkierungen.

**Flächen (von hinten nach vorn):** `surface-sunken` (Seitenleiste) → `surface` (Hauptseite) → `surface-raised` (Eingabefelder, Popover, Dialoge). `surface-hover` und `surface-active` für Zustände auf jeder dieser Flächen. Tiefe entsteht durch diese Stufen und Haarlinien (`line`, `line-strong`), nicht durch Schatten. Nur Popover und Dialoge haben `shadow-popover` / `shadow-dialog`.

**Text:** drei Rollen. `ink` für Namen, Werte und Fließtext; `ink-secondary` für Seitenleiste und Dialogtext; `ink-muted` für Zähler, Zeitangaben, Zweitnamen, Platzhalter. `ink-faint` nur für Deaktiviertes. Alle drei lesbaren Rollen haben mindestens 4,5:1 auf den Flächen, die ihre Notiz nennt.

**Akzent:** Eine Farbe für Primär-Buttons, Links im Text beim Überfahren und Hervorhebungen in der Vorschlagsliste. „Theme default“ folgt dem Theme (Orange in Ember, Lapis in den übrigen Themes). Lapis, Violet, Heather, Verdigris, Brass und Moss stehen als feste Vorschläge zur Wahl. Eine eigene Farbe gilt ebenfalls in jedem Theme.
Aus dem gewählten Akzent berechnet die App diese Werte.

- `accent-hover` verschiebt die OKLCH-Helligkeit um 0,05. In dunklen Themes wird die Farbe heller, in hellen dunkler.
- `accent-soft`: die Farbe mit 18 % Deckkraft über `surface`.
- `accent-text` verschiebt die Helligkeit in derselben Richtung, bis die Farbe 4,5:1 auf `surface-raised` erreicht. Für `accent-text-active` gilt dasselbe auf `surface-active`. Bei einer eigenen Farbe erscheint ein Hinweis, wenn sich die Helligkeit für `accent-text` um mehr als 0,15 ändert.
- Für `on-accent` und `on-accent-hover` vergleicht die App den hellen Kandidaten `on-accent-light` mit dem dunklen Kandidaten `on-accent` aus den Design-Variablen. Sie wählt den höheren Kontrast zur jeweiligen Akzentfläche. Bei Bedarf sorgt Weiß oder Schwarz für mindestens 4,5:1.
- `focus-ring` hat einen festen Wert pro Theme.

**Textvergleich (Changes):** `change-added` mit Unterstreichung für hinzugefügte, `change-removed` mit Durchstreichung für entfernte Wörter, nie nur die Farbe. Beide hängen nicht am Akzent.

**Typ-Farben:** sechs Familien, gedämpft und gleich hell. Sie färben nur Icons, nie Flächen oder Text.

| Familie | Token | Grundtypen |
|---|---|---|
| Wesen | `kind-being` | Character, Life Form |
| Orte | `kind-place` | Place |
| Gruppen | `kind-group` | Organization, State |
| Geschehen | `kind-happening` | Event |
| Dinge | `kind-thing` | Vehicle, Item, Technology |
| Ideen | `kind-idea` | Culture, Concept |
| Notiz | `kind-note` | Note (bewusst grau) |

Im Code immer `type-<grundtyp>` benutzen (z. B. `type-vehicle`), nie `kind-*` direkt. So lässt sich eine Familie später aufteilen, ohne Code zu ändern. Eigene Typen erben die Farbe ihres Grundtyps.

**Gewissheit:** Linienart zuerst, Farbe als Unterstützung. confirmed = durchgezogen in `certainty-confirmed`; rumor = gestrichelt in `certainty-rumor` plus das Wort; disputed = gepunktet in `certainty-disputed` plus das Wort. Gerüchte lassen sich im Netz ausblenden.

**Zeit:** bekannte Zeiträume als Balken in `time-span`, unsichere Teile als Schraffur in `time-uncertain`. Offene Grenze („today“) = Balken bis zur **Present**-Linie der Welt mit Pfeilspitze; unbekannte Grenze = gestrichelte Kante. Die Present-Linie selbst ist 1px `time-present` mit Beschriftung oben an der Achse; die Zeit danach liegt auf `surface-sunken`. Gestrichelt bedeutet nur „Gerücht“ oder „unbekannte Grenze“, nie „ungefähr“: ungefähr ist immer Schraffur.

**Gefahr:** `danger` nur für Löschen, Papierkorb und Fehler; als Fläche nur auf dem bestätigenden Button im Dialog.

## Schrift

- **Instrument Sans** (`--font-sans`) für die ganze Oberfläche. Größen über `text-caption` (12), `text-label` (13), `text-ui` (14), `text-ui-strong` (14, 500), `text-section` (15), `text-title` (18).
- **Literata** (`--font-prose`) für das, was die Autoren schreiben: den Eintragsnamen (`text-entry-title`, 34) und den Text im Editor (`text-prose`, 17/28; Überschriften `text-prose-h2`, `text-prose-h3`). Literata wurde für langes Lesen am Bildschirm gezeichnet. So trennt die Schrift sichtbar „Werkzeug“ von „Welt“.
- Gewichte 400 und 500, 600 nur für Eintragsname und Überschriften im Text. Keine Großbuchstaben-Labels, keine Kursive zur Betonung in der Oberfläche (im Text der Autoren natürlich erlaubt).
- Zahlen, Jahreszahlen und Zähler mit `font-variant-numeric: tabular-nums`.
- Fließtext höchstens `width-prose` breit (etwa 70 Zeichen).
- Beide Schriften liegen als Dateien unter `fonts/` (SIL Open Font License) und werden mit der App ausgeliefert. Die App funktioniert ohne Internet.

## Abstände, Größen, Ecken

- Alles auf dem 4px-Raster: `space-1` (4) bis `space-16` (64). Innerhalb einer Gruppe kleiner als zwischen Gruppen.
- Zeilen: `size-row` (28) in der Seitenleiste und kompakten Listen, `size-control` (32) für Buttons, Eingaben, Felder und Vorschläge.
- Feste Breiten: `width-sidebar`, `width-prose`, `width-field-label`, `width-dialog`, `width-popover`.
- Ecken verschachtelt: innen = außen minus Innenabstand. `radius-sm` (4) für Tasten und Tags, `radius-md` (6) für Buttons, Felder und Zeilen, `radius-lg` (10) für Popover, `radius-xl` (12) für Dialoge.

## Scrollleisten

- Jede scrollbare Fläche bekommt die Klasse `wb-scroll`: schmale Leiste (`size-scrollbar`), dunkler Griff (`scrollbar-thumb`, beim Überfahren `scrollbar-thumb-hover`), kein heller Windows-Standard.
- Der Griff erscheint nur, solange die Fläche überfahren wird oder gerade scrollt. Fürs Scrollen setzt die App beim `scroll`-Ereignis die Klasse `is-scrolling` und nimmt sie nach etwa 800 ms wieder weg.
- Große Ansichten (Timeline, Stammbaum, Netz) scrollen in beide Richtungen und lassen sich zusätzlich mit gedrückter Maus verschieben (Cursor `grab`, beim Ziehen `grabbing`). Klicks auf Einträge funktionieren weiter, Ziehen beginnt erst nach ein paar Pixeln Bewegung.

## Leisten und Schreibmodus

- Linke Seitenleiste (Einträge) und rechte Spalte der Eintragsseite (Felder, Verbindungen) lassen sich einzeln einklappen. Die Schalter sitzen oben links bzw. oben rechts in der Kopfzeile (`panel-left`, `panel-right`).
- Die rechte Spalte gehört zur Seite: gleiche Fläche `surface`, kein eigener Hintergrund, keine Trennlinie, Abstand `space-12` zum Text. Eingeklappt rückt der Text in die Mitte (`width-prose`).
- **Writing mode** (Schreibmodus, `feather`) blendet beide und die Kopfzeile aus; es bleiben der Text und ein leiser Knopf „Exit writing mode“.
- Keine eigenen Tastenkürzel für Leisten und Schreibmodus (entschieden am 02.12.2026).
- Ob eine Leiste offen ist, merkt sich die App pro Autor.

## Zustände und Bewegung

- Überfahren: Fläche eine Stufe heller (`surface-hover`), Text wechselt auf `ink`.
- Ausgewählt: `surface-active` plus `ink`. Kein farbiger Balken am Rand.
- Tastatur-Fokus: 2px `focus-ring`, 2px Abstand, auf jedem Element, das man anklicken kann.
- Deaktiviert: `ink-faint`, Rahmen `line`, kein Hover.
- Bewegung nur als Rückmeldung: Farbwechsel in 100 ms, Ein- und Ausblenden in 160 ms, eine Kurve (`cubic-bezier(.2, .6, .2, 1)`), Drücken skaliert auf 98 %. Nichts pulsiert, nichts schwebt. Bei „weniger Bewegung“ im System: keine Übergänge.

## Icons

- lucide (ISC-Lizenz), 16px, Strich 1,5px, Farbe immer aus der Textrolle. Keine Emojis.
- Grundtypen: Character `user-round`, Life Form `dna`, Place `map-pin`, Organization `users-round`, State `landmark`, Event `hourglass`, Vehicle `car`, Item `gem`, Technology `cog`, Culture `drama`, Concept `lightbulb`, Note `sticky-note`. Die Dateien liegen unter Assets → Icons.
- Weitere: Favorit `star` / `star-filled` (gefüllt = ist Favorit), Leisten `panel-left` / `panel-right`, Schreibmodus `feather`, alle Gruppen ein-/ausklappen `chevrons-down-up` / `chevrons-up-down`.
- **Ehe** (Beziehungsart „married to“): `ring`. Lucide hat kein Ring-Icon; `ring` ist eine eigene Zeichnung im selben Stil (24er-Raster, Strich 1,5, runde Enden). „partner of“ hat kein Icon.

## Bausteine

Die Komponenten unten (`window.Worldbuilding`, React 18) sind die Vorlage für den Code in M1. Sie zeigen Aufbau, Maße und Zustände; die App baut sie in TypeScript nach und übernimmt die Klassen aus `components/bundle.css`.
