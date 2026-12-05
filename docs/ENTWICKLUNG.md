# Entwicklung

Kurzer Überblick für Coding-Agenten und Neugierige. Begriffe siehe [GLOSSARY.md](../GLOSSARY.md).

## Aufbau

| Ordner | Was drin ist |
|---|---|
| `src/server/` | Der interne Server (ADR 0001). Kein Electron-Code, läuft auch in reinem Node und später auf dem VPS. |
| `src/server/db/` | Welt-Datei öffnen, Struktur-Versionen (`migrations.ts`). |
| `src/server/entry-store.ts` | Einträge: anlegen, umbenennen, Zweitnamen, Feldwerte, Zusatzfelder, Papierkorb, Favoriten. |
| `src/server/template-store.ts` | Eigene Typen, Vorlagen und Auswahllisten (ADR 0005). |
| `src/server/search.ts` | Suche über Namen, Zweitnamen und Texte (M1.5), mit Rangfolge und Textausschnitt. |
| `src/renderer/src/editor/` | Der Text-Editor (TipTap, ADR 0004): Bausteine, Vorschlagsliste, /-Menü, Erwähnungen, automatisches Speichern. |
| `src/main/` | Electron: startet den Server, öffnet das Fenster, nativer Ordner-Dialog. |
| `src/preload/` | Schmale Brücke Fenster ↔ Desktop (nur Ordner wählen/zeigen). |
| `src/renderer/` | Die Oberfläche (React). Holt alle Daten über den Server. |
| `src/shared/` | Was beide Seiten brauchen: Datentypen, Prüfregeln, Fehlercodes. `text.ts` (Text prüfen, Erwähnungen, Textfassung), `find-entries.ts` (Einträge nach Name/Zweitname finden, Fundstellen markieren). |
| `design/tokens.json` | Export aus dem Design System. `npm run tokens` macht daraus `styles/tokens.css`. |
| `test/` | Schnelle Logik-Tests (unter 1 Sekunde). |
| `scripts/screenshots.mjs` | Startet das echte Programm in der Cloud, klickt alles durch und macht Screenshots. |

## Wichtige Entscheidungen im Code

- **Die Oberfläche wird vom internen Server ausgeliefert**, nicht als Datei geladen. Das Fenster öffnet `http://127.0.0.1:<Port>`. Im Server-Modus öffnet der Browser später dieselbe Adresse auf dem VPS.
- **Zugriff nur für das Programm:** Der Server hört nur auf `127.0.0.1`, auf einem zufälligen Port, und verlangt bei jeder Anfrage ein Geheimnis, das Electron selbst anhängt. Andere Programme und Webseiten auf dem PC kommen nicht an die Daten.
- **SQLite aus Node selbst** (`node:sqlite`), kein Zusatzpaket. Damit muss für Windows nichts nachkompiliert werden, und Tests, Programm und späterer Server nutzen exakt dasselbe.
- **Klassisches Journal statt WAL:** Nach jedem Speichern steht alles in der einen `world.sqlite`. Wichtig, weil der Welt-Ordner zwischen den Autoren weitergegeben wird (Handover).
- **Welt-Datei zu neu:** Hat eine Welt eine höhere Struktur-Version, als das Programm kennt, öffnet es sie nicht, statt sie zu beschädigen. Der andere Autor muss dann erst updaten.
- **Fehler als Codes:** Der Server schickt nur Codes (`world_folder_exists`), die Oberfläche holt den Text aus der Sprachdatei.
- **Typen stehen in der Welt-Datei** (Tabelle `entry_type`, ADR 0005). Die zwölf Grundtypen werden beim Anlegen der Struktur eingetragen, ohne eigenen Namen; ihr Name kommt aus der Sprachdatei. Eigene Typen (M1.3) sind weitere Zeilen mit Namen.
- **Papierkorb heißt nur „markiert“:** Ein Eintrag im Papierkorb behält alles (Name, Zweitnamen, später Text). Gesetzt werden nur `trashed_at`/`trashed_by`. Rückgängig direkt nach dem Löschen geht schon, die Papierkorb-Ansicht kommt in M5.
- **„Zuletzt geändert von“** wird nur bei echten Änderungen gesetzt. Speichern ohne Unterschied und Favoriten zählen nicht.
- **Favoriten liegen in der Welt-Datei, je Autor-Name.** So wandern sie mit dem Welt-Ordner (Handover) und funktionieren später im Server-Modus genauso. Folge: Wer seinen Namen ändert, sieht seine alten Favoriten nicht mehr.
- **Zwei Einträge dürfen gleich heißen** (z. B. zwei „John“), weil Links über die ID gehen (ADR 0004). Zweitnamen dürfen innerhalb eines Eintrags nicht doppelt sein und nicht dem Namen entsprechen.
- **Ein-/ausgeklappte Seitenleisten** merkt sich die Installation (`settings.json`), nicht die Welt: Das ist Geschmack des Autors.
- **Felder und Auswahlwerte, die mit der Welt kommen** (Start-Vorlagen, Ortsarten, Organisationskategorien), haben einen Schlüssel und keinen eigenen Namen. Ihr Name kommt aus der Sprachdatei (`fields.*`, `options.*`), bis ein Autor sie umbenennt. Wie bei den Grundtypen: Die deutsche Oberfläche übersetzt sie später mit.
- **Feldwerte** liegen als JSON in `field_value`: Text, Zahl, true/false oder eine Liste von Auswahlwert-IDs. Leere Felder haben keine Zeile. Auswahlfelder speichern IDs, deshalb ist Umbenennen eines Auswahlwerts sicher.
- **Feld aus der Vorlage löschen** (ADR 0005): Jeder Eintrag mit Wert bekommt ein Zusatzfeld mit gleichem Namen, gleicher Art und dem Wert. Einträge ohne Wert verlieren nichts.
- **„Show on all …“ sammelt ein:** Kommt ein Feld in die Vorlage, wandern gleichnamige Zusatzfelder gleicher Art auf anderen Einträgen desselben Typs mit ihrem Wert hinein. So lässt sich ein gelöschtes Vorlagenfeld samt Werten zurückholen.
- **Eigene Typen** starten mit einer Kopie der Vorlage ihres Grundtyps. Ortsarten und Organisationskategorien bleiben gemeinsam, eigene Auswahllisten werden mitkopiert. Gelöscht werden kann ein eigener Typ nur, solange es keine Einträge davon gibt (auch nicht im Papierkorb).
- **Feldart und „mehrere gleichzeitig“** sind nach dem Anlegen fest. Änderbar sind Name und Einheit. Grund: Vorhandene Werte müssten sonst umgerechnet werden.
- **Zahlen eintippen:** „1,200,000“, „1 200 000“ und „0,8“ (Dezimalkomma) werden verstanden. Gespeichert wird die Zahl, angezeigt im Format der Oberflächensprache.
- **Text eines Eintrags** (M1.4) liegt in einer eigenen Tabelle `entry_text`, damit die Eintragsliste nie Texte mitliest. Gespeichert wird das JSON des Editors und eine reine Textfassung für die Suche (ADR 0004).
- **Erwähnungen speichern nur die ID.** Den Namen schaut der Editor beim Anzeigen nach. Die Tabelle `mention` merkt sich bei jedem Speichern, welcher Text welchen Eintrag erwähnt. Wird ein Eintrag umbenannt, baut der Server damit die Textfassungen aller erwähnenden Einträge neu (für die Suche). Das zählt nicht als Änderung dieser Einträge.
- **Erwähnte Einträge im Papierkorb** zeigen weiter ihren Namen (durchgestrichen) und öffnen sich nicht. Gibt es den Eintrag gar nicht mehr, steht „Deleted entry“.
- **Eine Fassung pro Schreibsitzung:** Jedes Speichern mit echter Änderung legt still eine Fassung ab. Speichert derselbe Autor innerhalb von 10 Minuten wieder, wird die letzte Fassung überschrieben statt eine neue angelegt (`REVISION_SESSION_MS`). Grund: Automatisches Speichern läuft beim Tippen etwa jede Sekunde, sonst gäbe es Tausende fast gleiche Fassungen. Die Ansicht früherer Fassungen kommt nach dem MVP.
- **Automatisch speichern:** 0,8 Sekunden nach dem letzten Tastendruck, wenn der Editor den Fokus verliert, beim Wechsel zu einem anderen Eintrag und beim Schließen. Immer nur ein Speichervorgang gleichzeitig; scheitert er, bleibt der Text erhalten, es erscheint ein Hinweis, und alle 5 Sekunden wird es erneut versucht. Wer einen Eintrag öffnet, dessen Speichern noch läuft, bekommt ihn erst danach.
- **Beim Schließen speichern:** Das Programm fragt das Fenster vor dem Schließen „alles gespeichert?“ und schließt erst nach der Antwort, höchstens nach 5 Sekunden. Das `beforeunload` des Browsers reicht dafür nicht: Im Test war das Fenster 15 ms nach dem Schließen weg und die letzten Wörter verloren. Das Screenshot-Skript prüft genau diesen Fall (tippen, sofort schließen, neu starten).
- **Vorschlagsliste:** `@` und `[[` suchen in Namen und Zweitnamen, Groß-/Kleinschreibung und Akzente egal; der eigene Eintrag fehlt. Bei `@` schließt die Liste, wenn ein Leerzeichen getippt wird und nichts mehr passt („meet @ noon“ bleibt Text). Bei `[[` bleibt sie offen; `]]` wählt wie Enter. Ohne Suchtext stehen die zuletzt geänderten Einträge oben. „Create entry …“ öffnet den bekannten Dialog mit dem Namen; der Autor wählt nur den Typ und bleibt auf seiner Seite.
- **Was der Editor kann:** Überschrift und Unterüberschrift (Ebene 2 und 3; Ebene 1 ist der Eintragsname), Listen, Zitat, Trennlinie, Tabelle, Weblinks, fett/kursiv/durchgestrichen/unterstrichen. Bewusst nicht: Code-Blöcke. Die Markdown-Kürzel (`## `, `- `, `> `, `---`) funktionieren beim Tippen. In einer Tabelle bietet das /-Menü Zeilen und Spalten hinzufügen/löschen.
- **Weblinks** haben einen eigenen Text und eine Adresse (`/link`, oder `Ctrl+K` auf markiertem Text bzw. im Link, siehe Suche unten). Eine getippte oder auf markierten Text eingefügte Adresse wird von selbst zum Link. Ein Klick setzt nur den Cursor (zum Bearbeiten) und zeigt die Link-Karte mit Open/Edit/Remove; `Ctrl+Klick` öffnet sofort. Geöffnet wird **immer im normalen Browser** über das Desktop-Programm, nie im Programmfenster. Erlaubt sind nur `http`, `https` und `mailto` (`shared/web-address.ts`), geprüft im Editor **und** noch einmal im Desktop-Teil vor dem Öffnen, denn ein `file:`- oder App-Link könnte Programme auf dem PC starten.
- **Satzzeichen nach Erwähnungen:** Nach einer Erwähnung setzt der Editor ein Leerzeichen. Ein direkt folgendes Satzzeichen ersetzt es („Kethra IV.“ statt „Kethra IV .“).
- **Suchindex** (M1.5): eine SQLite-Volltexttabelle `entry_search` mit Name, Zweitnamen und Textfassung je Eintrag. **Trigger** in der Welt-Datei halten sie aktuell (neuer Eintrag, Umbenennen, Zweitnamen, Text). So kann kein Code-Pfad das Nachpflegen vergessen, auch kein späterer Import. Die Tabelle braucht ganze Zahlen als Zeilennummer, Einträge haben Text-IDs; die Zuordnung steht in `search_key`. Alles darin ist abgeleitet und ließe sich jederzeit neu aufbauen.
- **Wie gesucht wird:** Zerlegung in 3-Buchstaben-Stücke („trigram“). Dadurch findet „schiff“ auch „Raumschiff“ (wichtig für deutsche Wortzusammensetzungen), Groß-/Kleinschreibung und Akzente sind egal. Jedes Suchwort muss irgendwo vorkommen (Name, Zweitname oder Text). Wörter unter 3 Buchstaben kann der Index nicht; besteht die Suche nur aus solchen, werden nur Namen und Zweitnamen durchsucht, und die Suchseite sagt das. Einträge im Papierkorb fehlen.
- **Rangfolge:** genau der Name, dann Name beginnt mit dem ganzen Wort („Kethra Prime“ für „kethra“), dann Name beginnt damit („Kethran Navy“), dann ein Wort im Namen, dann Zweitname, dann nur im Text. Innerhalb davon entscheidet der Index (Name zählt 10-, Zweitname 5-fach). Die Suchseite gruppiert nach Typ; der Typ mit dem besten Treffer steht oben. Höchstens 200 Treffer.
- **Feldwerte werden nicht durchsucht** (noch nicht). Grund: Auswahlwerte speichern IDs, ihre Namen kommen teils aus der Sprachdatei, die der Server nicht kennt.
- **Schnellwechsler** (`Ctrl+K`) sucht im Fenster in der schon geladenen Eintragsliste (wie die Vorschlagsliste), ist dadurch sofort da. Die letzte Zeile „Search all texts …“ öffnet die Suchseite, die den Index auf dem Server fragt (150 ms nach dem letzten Tastendruck).
- **`Ctrl+K` im Text** (wie Notion): Ist Text markiert oder steht der Cursor in einem Weblink, öffnet es wie bisher die Link-Karte. Sonst geht die Taste an das Fenster und öffnet den Schnellwechsler. Einen Link ohne markierten Text legt `/link` an. Über einem anderen Dialog öffnet `Ctrl+K` nichts; ein zweites `Ctrl+K` schließt den Schnellwechsler, `Esc` bringt den Cursor dorthin zurück, wo er war.
- **Jahreszahlen** sind auf ±250 Millionen begrenzt. Grund: ADR 0003 speichert Sekunden seit Jahr 0 als eine Zahl, und JavaScript rechnet ganze Zahlen nur bis etwa 285 Millionen Jahre exakt.

## Befehle (nur in der Cloud-Umgebung)

```
npm ci                 # Pakete installieren
npm test               # Logik-Tests
npm run typecheck      # Typen prüfen
npm run build          # Programm bauen (nach out/)
xvfb-run -a npm run screenshots   # echtes Programm durchklicken, Bilder nach screenshots/
```

Das Windows-Installationsprogramm baut GitHub (`.github/workflows/windows-installer.yml`). Der neueste Stand von `main` liegt immer unter [Releases → latest](https://github.com/0le-292/worldbuilding/releases/tag/latest).
