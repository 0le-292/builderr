# Entwürfe bauen

Wie ein Coding-Agent (vor allem Codex) einen Entwurf für eine neue Ansicht baut. Ein Entwurf ist **eine HTML-Seite mit Beispieldaten plus ein Bild davon**. Er zeigt, wie die Ansicht aussehen soll, bevor jemand Programmcode schreibt. Der Nutzer gibt ihn frei. Erst danach wird gebaut.

## Was du dafür hast

| Was | Wo | Wofür |
|---|---|---|
| Gestaltungsregeln | [README.md](README.md) | Farben, Schrift, Abstände, Gewissheit als Linienart, Zeit als Schraffur, Sprache in der Oberfläche. **Vor jedem Entwurf lesen.** |
| Design-Variablen | `design/tokens.json`, erzeugt als `src/renderer/src/styles/tokens.css` | Die einzigen erlaubten Werte für Farbe, Abstand, Größe, Ecken, Schrift |
| Stile des Programms | `src/renderer/src/styles/components.css` | Dieselben Klassen (`wb-…`), die das Programm benutzt |
| Bausteine | `components/bundle.js` (`window.Worldbuilding`), Schnittstelle in `components/index.d.ts`, je ein README unter `components/<Name>/` | Button, Input, Dialog, Sidebar, EntryHeader, FieldList, RelationList, SuggestionList, TypeTag, EntryLink, CertaintyMark, TimeSpan, Keycap, Icon |
| Startseite | [entwurf-start.html](entwurf-start.html) | Fertiges Gerüst mit Seitenleiste, Kopfzeile und Beispielwelt. Kopieren und ausbauen |
| Freigegebene Entwürfe | `docs/entwuerfe/*.png` und [docs/entwuerfe/README.md](../../docs/entwuerfe/README.md) | So sieht das Programm aus. Neue Entwürfe müssen dazu passen |
| Das echte Programm | Bilder unter `docs/screenshots/` (z. B. `m2.4` Netz, `m3.2` Timeline, `m1.2` Eintragsseite) | Der heutige Stand |

Die alten Entwürfe (`docs/entwuerfe/*.dc.html`) laufen nur in der Design-Fläche. Aus ihrem Quelltext kannst du Einzelheiten nachlesen (Maße, Aufbau), öffnen kannst du sie nicht.

## So gehst du vor

1. Issue, Spec (`docs/specs/…`) und Glossar lesen: Welche Frage beantwortet die Ansicht, welche Daten zeigt sie?
2. Die freigegebenen Bilder ansehen (`docs/entwuerfe/*.png`) und die Screenshots des Programms, die der Ansicht am ähnlichsten sind.
3. `design/system/entwurf-start.html` nach `docs/entwuerfe/<name>.html` kopieren (Dateiname klein, mit Bindestrichen, z. B. `stammbaum.html`) und ausbauen. Die Pfade in der Startseite stimmen von dort aus.
4. Bild aufnehmen: `bash scripts/xvfb.sh node scripts/draft-shot.mjs docs/entwuerfe/<name>.html [Höhe]`. Es entsteht `docs/entwuerfe/<name>.png` (1440 px breit, Graphite). Zeigt das Skript Fehler der Seite, beheben.
5. **Bild öffnen und ansehen.** Mit den freigegebenen Bildern vergleichen: gleiche Seitenleiste, gleiche Kopfzeile, gleiche Abstände, Schriftgrößen und Farbrollen. Abweichungen beheben.
6. Im Ergebnis auflisten: was der Entwurf zeigt, welche Fragen offen sind, **„Abweichungen“** (bewusste Abweichungen von Spec oder bisherigen Entwürfen, mit Grund).

## Regeln

- **Nur Werte aus den Design-Variablen** (`var(--…)`) und Schriftstile über die Klassen `text-*`. Keine Farbcodes, keine Pixel für Abstände. Ausnahme: feste Maße einer Zeichnung (z. B. Kästchenbreite im Stammbaum), dann als Variable oben in der Seite und im Ergebnis erwähnt.
- **Vorhandene Bausteine zuerst.** Was es als Baustein gibt (Button, EntryLink, TypeTag, CertaintyMark …), wird benutzt, nicht nachgebaut. Ein neues Muster nur, wenn keins passt, und dann im Ergebnis unter „Neue Muster“ erklären.
- **Gewissheit und Zeit wie überall:** confirmed durchgezogen, rumor gestrichelt plus Wort, disputed gepunktet plus Wort; unsichere Zeit als Schraffur; „today“ mit Pfeil bis zur Present; Beendetes blasser.
- **Oberfläche Englisch**, Satzanfang groß, sonst klein, Buttons als Verben. Begriffe genau wie im Glossar (`GLOSSARY.md`).
- **Beispieldaten aus der Welt „Kethra Reach“**, passend zu den bisherigen Entwürfen (Ilya Corrin, Kethra IV, Kethran Republic …). Die Daten müssen die schwierigen Fälle zeigen, die die Spec nennt (Gerücht, unbekanntes Ende, mehrere Ehen, mehrere Eltern …), nicht nur den Normalfall.
- **Keine Reiter** oben (Entries / Timeline / Family tree / Network): Es gibt sie im Programm nicht.
- Ein Entwurf ist **kein Programmcode**. Er muss nicht klickbar sein. Zustände (z. B. ausgewähltes Kästchen, aufgeklapptes Seitenteil) zeigst du lieber nebeneinander oder als zweites Bild (`<name>-2.html`).

## Entwürfe für M6 Server-Modus

[Ansichten und Zustände aus Issue #48](../../docs/entwuerfe/README.md#m60-server-modus) mit je einer HTML-Seite und einem Bild. Die Entwürfe übernehmen den Startbildschirm und die Eintragsseite aus M5. Die Übersicht enthält die neuen Muster und offenen Prüfungen.

## Entwürfe für M7 Dashboard & Appearance

[Dashboard-Varianten und Appearance aus Issue #70](../../docs/entwuerfe/README.md#m70-dashboard--appearance) mit je einer HTML-Seite und einem Bild pro Zustand. Die Dashboard-Entwürfe und die eigene Akzentfarbe sind in Graphite aufgenommen. Das zweite Appearance-Bild zeigt Ink mit Brass. **Freigegeben: Dashboard B** (Änderungen links), Appearance unter Version und Auto-update.

## Entwürfe für M8 Design

[`/unslop-ui`-Vorschläge aus Issue #86](../../docs/entwuerfe/m8-unslop.md): elf einzelne Änderungen mit Vorher/Nachher. Diese Entwürfe sind ausnahmsweise ein Schnappschuss der echten Oberfläche plus Vorschlags-CSS (`<style id="vorschlag">`), damit „vorher“ exakt dem Programm entspricht. Neue Entwürfe ab M8.2 bauen wieder auf `entwurf-start.html` auf.
