# Roadmap

Stand: 2026-12-06 (M1 und M2 abgenommen, Nachbesserung #53 fürs Netz auf `main` und in `m3` geholt; M3 Zeit gebaut auf `m3`, Korrektur-Runde #62: Teil Claude fertig, Teil Codex offen, danach Abnahme). Begriffe siehe [GLOSSARY.md](../GLOSSARY.md), Grundsatzentscheidungen siehe [docs/adr/](adr/).

## Aktueller Stand

| | |
|---|---|
| Aktueller Meilenstein | **M3 Zeit**, gebaut, Abnahme steht aus (M0 Design abgeschlossen am 02.12.2026, M1 Fundament abgenommen am 05.12.2026, M2 Verbindungen abgenommen am 06.12.2026) |
| Erledigt in M1 | M1.1 Programmgerüst (Issue #3): Programm startet, Name beim ersten Start, Welt anlegen/öffnen, zuletzt geöffnete Welt öffnet sich von selbst, Welt-Einstellungen (Name, Ära-Kürzel, Present), Windows-Installer über GitHub<br>M1.2 Einträge (Issue #4): Einträge anlegen, umbenennen, in den Papierkorb (mit Rückgängig), alle 12 Grundtypen, Seitenleiste nach Typ, Favoriten pro Autor, Zweitnamen, „zuletzt geändert von“, Eintragsseite nach Entwurf, Seitenleisten einklappbar (wird gemerkt), Schreibmodus<br>M1.3 Vorlagen, Felder und eigene Typen (Issue #5): Start-Vorlagen für alle Grundtypen, Feldarten Text/Zahl (mit Einheit)/Ja-Nein/Auswahl, „+ Add field“ am Eintrag mit „Show on all …“, Zusatzfelder umbenennen/übernehmen/löschen, Einstellungsseite mit Allgemein, Typen und Vorlagen (umbenennen, sortieren, löschen, anlegen), eigene Typen, Ortsarten, Organisationskategorien; gelöschte Vorlagenfelder bleiben als Zusatzfeld erhalten<br>M1.4 Editor mit Erwähnungen (Issue #6): TipTap-Editor in der Textspalte, /-Menü (Überschrift, Listen, Zitat, Trennlinie, Tabelle samt Zeilen/Spalten), Weblinks mit eigenem Text (öffnen im normalen Browser), `@` und `[[` mit Vorschlagsliste über Namen und Zweitnamen, neuen Eintrag direkt aus der Liste anlegen, Erwähnungen über ID (Umbenennen ändert alle Erwähnungen mit), Klick öffnet den Eintrag, automatisches Speichern (auch beim Schließen), eine stille Fassung pro Schreibsitzung, Textfassung für die Suche<br>M1.5 Suche und Schnellwechsel (Issue #7): Suchindex in der Welt-Datei über Namen, Zweitnamen und Text (findet Wortteile, Akzente und Groß-/Kleinschreibung egal, 5.000 Einträge in wenigen Millisekunden), Schnellwechsler mit `Ctrl+K` (im Text nur ohne Markierung, sonst Weblink), Suchseite mit Treffern nach Typ gruppiert und Textausschnitt<br>M1.6 Nachbesserungen aus der Abnahme (Issues #21–#24): Rechtsklick-Menü im Stil des Programms (Text mit Rechtschreibvorschlägen, Eintrag, Weblink, leere Fläche; per Tastatur bedienbar), Verlauf mit Zurück/Vor über die Maus-Seitentasten und das Rechtsklick-Menü, Zahlen im deutschen Format mit Vorschau beim Tippen, Suche findet Feldwerte („Climate: Cold desert“) |
| Erledigt in M2 | M2.1 Speichern und Regeln (Issue #33): Welt-Datei Struktur-Version 7 mit Gruppen, Beziehungsarten und Verbindungen, Startliste (8 Gruppen, 34 Arten) und Start-Verweisfelder (Species, Homeworld, Located in, Capital) auch in Welten aus M1, alle Regeln im Server (erlaubte Grundtypen, keine Doppel, keine Kreise, nur ein Ziel mit Ersetzen, Papierkorb, zuletzt geändert bei beiden Einträgen, Undo), Einstellungen „Relations“ (Gruppen und Arten pflegen, Liste der Verstöße, Löschen mit Anzahl). Verweisfelder bis M2.3 ausgeblendet<br>M2.2 Eintragsseite (Issue #34): Verbindungen anlegen, bearbeiten (Gewissheit, Role, Abstammungsart) und löschen mit Undo, nach Gruppen und Richtung sortiert, abgeleitete Geschwister, „Mentioned in“<br>M2.3 Verweisfelder (Issue #35): Species, Homeworld, Located in, Capital und eigene Verweisfelder zeigen Verbindungen im Formular, Gegenrichtung beim anderen Eintrag, Nachfrage vor dem Ersetzen<br>M2.4 Netz (Issue #36): Netz ab einem Eintrag (Knopf „Network“, Rechtsklick „Show in network“, eigene Seite im Verlauf), Nachbarn per Klick aufklappen, Doppelklick öffnet, Knoten ziehen, zoomen, automatische Anordnung, Linienart nach Gewissheit, Beschriftung beim Drüberfahren, „Hide uncertain“, Filter nach Gruppe, Erwähnungen als dünne Linien<br>Nachbesserung aus der Abnahme (Issue #53): Ebenen im Netz mit „+“/„−“, aufgeklappte Einträge, Schalter und Anordnung bleiben nach einem Neustart erhalten, „Reset“ fängt neu an |
| Erledigt in M3 (Branch `m3`) | M3.1 Zeitangaben an Einträgen (Issues #43, #52): eigener Kalender (Jahr 0, negative Jahre bis ±250 Mio., Schaltjahre, kein Tausenderpunkt), Datum so genau wie bekannt (Jahr, Monat, Tag, Uhrzeit), Genauigkeit exact/circa/between/before/after, Lifespan mit Alter bei Characters, Existence bei Organizations und States, Zeitpunkt oder Zeitraum bei Events, „Life expectancy in years“, Welt-Datei Struktur-Version 8 und 9<br>Present auf Monat oder Tag genau (Issue #56)<br>M3.2 Timeline (Issue #44): eigene Seite über die Seitenleiste, Gruppen Events, Lifespans, Organizations & States, einklappbar, Zoom Years bis Millennia und Fit all, `Ctrl`/`Shift` + Mausrad, Ziehen, Schraffur für unsichere Angaben, Pfeil bis zur Present, abgedunkelte Zukunft, Hervorheben mit „Show on timeline“ (Eintragsseite und Rechtsklick), Bereich „Undated“, Verlauf<br>M3.3 Verbindungen mit Zeitraum (Issue #45): Zeitraum an Verbindungen, dieselbe Verbindung mehrmals ohne Überschneidung (Grenzen dürfen sich berühren), „nur ein Ziel gleichzeitig“ mit Ersetzen, Verweisfelder mit aktuellem Ziel und „earlier: …“, beendete Verbindungen blasser in Liste und Netz, Struktur-Version 10<br>M3.4 Verbindungen auf der Timeline (Issue #46): Gruppe Relations, „Hide uncertain“, Hervorhebung schließt Verbindungen ein<br>M3.5 Korrekturen aus dem Review (Issue #62), Teil Claude: Pfeil bei Zeiträumen, die nach der Present beginnen, „Show on timeline“ bei allen Einträgen (springt zur eigenen Zeile, zur Verbindung oder zu Undated, sonst „Nothing dated yet“), Achse und Present-Linie auch ohne datierte Zeilen; `main` (#53) in `m3` geholt |
| Code-Review M3 | Am 06.12.2026 zweimal geprüft (Claude PR #61, Codex PR #60, `docs/reviews/m3.md`). Alle Befunde stehen in **Issue #62**. Entscheidungen des Nutzers: Im Übergabejahr gilt die neue Hauptstadt; ein unbekannter Anfang reicht unbegrenzt zurück („unknown – today“ blockiert eine andere gleichzeitige Verbindung). Offen (Teil Codex): Textverlust nach Verlassen einer Seite, Hauptstadt-Regeln, doppelte Felder nach Undo, `1e-101` wird 0, Zeitregeln an einer Stelle |
| Nächster Schritt | PR Teil Claude (#62) nach `m3` mergen → **Teil Codex von #62** auf dem neuen `m3` → Claude prüft den Codex-PR → Pull Request `m3` → `main` und **Abnahme M3** mit der Klick-Liste [docs/abnahme/m3.md](abnahme/m3.md) und dem Installer aus diesem Pull Request |
| Vorgemerkt | Rechtschreibung auf Windows prüfen (in der Cloud nicht testbar) |
| Echte Inhalte schreiben erlaubt | ab Abschluss von M3 |

## Arbeitsweise

- **Große Meilensteine mit sichtbarem Ergebnis.** Kein Meilenstein ist „ein Button“.
- **Claude baut und testet in der Cloud**, nie auf dem PC des Nutzers. Tests bleiben schlank: schnelle automatische Tests für die Logik und Screenshots der Oberfläche statt stundenlanger Testläufe.
- **Der Nutzer testet nur am Ende eines Meilensteins**, anhand einer kurzen Klick-Liste mit Screenshots. Das Windows-Installationsprogramm wird auf GitHub gebaut und dort heruntergeladen.
- **Jede Sitzung endet mit einer Empfehlung**, was als Nächstes ansteht und was der Nutzer tun soll.
- Aufgaben stehen als **GitHub-Issues** im jeweiligen Meilenstein.

## MVP

### M0 Design (kein Code)
- Design System: ruhig und dunkel (Richtung Notion/Obsidian Dark), eine frei wählbare Akzentfarbe, alle Farben, Abstände und Schriften zentral als Variablen. Presets sind damit von Anfang an möglich.
- Entwürfe für Eintragsseite, Timeline und Stammbaum. Danach Durchgang mit `/unslop-ui`.
- **Fertig, wenn:** Der Nutzer hat Design System und die drei Entwürfe freigegeben.

### M1 Fundament
- Programm installieren und starten. Welt anlegen, öffnen und zuletzt geöffnete Welt merken.
- Einträge anlegen, umbenennen und in den Papierkorb legen. Grundtypen und eigene Typen. Vorlagen mit Startfeldern, Zusatzfelder per „+“ mit Haken „bei allen anzeigen“. Zweitnamen.
- Editor (TipTap) mit `[[`- und `@`-Vorschlagsliste. Links über ID, Umbenennen ist sicher. Fassungen werden still mitgespeichert.
- Suche über Namen, Zweitnamen und Text. Seitenleiste nach Typ, oben die Favoriten des Autors (Stern am Eintrag).
- Linke Seitenleiste und rechte Spalte der Eintragsseite (Felder, Verbindungen) einklappbar, Schreibmodus. Keine eigenen Tastenkürzel dafür. Eigene, dunkle Scrollleisten.
- Einstellungen: Vorlagen, eigene Typen, Ära-Kürzel. Jeder Eintrag merkt sich, wer ihn zuletzt geändert hat.
- Oberfläche Englisch, alle Texte aus einer Sprachdatei.
- **Fertig, wenn:** Der Nutzer kann eine kleine Testwelt mit ~10 verlinkten Einträgen anlegen, das Programm schließen, neu öffnen, und alles ist noch da.

### M2 Verbindungen
Spec: Issue #32 (Befragung vom 05.12.2026). Umsetzung: #33 M2.1 Speichern und Regeln (Datenbank: ja, zuerst) → #34 M2.2 Eintragsseite → #35 M2.3 Verweisfelder; #36 M2.4 Netz parallel zu #34/#35.
- Beziehungsarten mit Startliste in acht Gruppen (Family, Personal, Organization, Places, Economy, Diplomacy, Events, General), gerichtet oder beidseitig, erlaubte Grundtypen je Seite, Regeln „keine Kreise“ und „nur ein Ziel“. Arten und Gruppen in den Einstellungen anpassbar. „married to“ neben „partner of“; „parent of“ mit Abstammungsart (biological, adopted, step, foster).
- Verbindungen auf der Eintragsseite anlegen, mit Gewissheit (confirmed / rumor / disputed) und optionaler Role. Geschwister werden aus gemeinsamen Eltern abgeleitet. Verweisfelder (Species, Homeworld, Located in, Capital) sind Verbindungen.
- Liste „mentioned in“ aus den Erwähnungen im Text.
- Netz-Ansicht ab einem Eintrag, Nachbarn per Klick aufklappbar, Filter nach Gruppe. Gerüchte gestrichelt, Streitfälle gepunktet, beides ausblendbar.
- **Fertig, wenn:** Ein Charakter zeigt seine Familie, Organisation und Heimat. Der Planet zeigt automatisch die Gegenrichtung.

### M3 Zeit
Spec: Issue #42 und `docs/specs/m3-zeit.md` (Befragung vom 05.12.2026). Umsetzung auf dem Branch `m3`: #43 M3.1 Zeitangaben an Einträgen (Codex, Datenbank: ja, zuerst) → #44 M3.2 Timeline (Claude, neue Ansicht) und #45 M3.3 Verbindungen mit Zeitraum (Codex, Datenbank: ja, erst nach der M2-Abnahme) parallel → #46 M3.4 Verbindungen auf der Timeline (Codex, baut auf der Timeline aus #44 auf). Danach Code-Review über `m3` und Klick-Liste mit Claude.
- Kalender (gregorianisch, Jahr 0, negative Jahre, kein Tausenderpunkt). Datum so genau wie bekannt (Jahr, Monat, Tag, optional Uhrzeit), Datumsgenauigkeit exact, circa, between, before, after. Welt-Einstellung **Present**: „today“ endet dort.
- Feste Zeitangaben (ADR 0007): **Lifespan** bei Characters (mit Alter), **Existence** bei Organizations und States, Zeitpunkt oder Zeitraum bei Events. Anfang: Datum oder unknown; Ende: Datum, today oder unknown.
- Zeiträume an Verbindungen. Dieselbe Verbindung mehrmals, wenn sich die Zeiträume nicht überschneiden; „nur ein Ziel gleichzeitig“; Verweisfelder zeigen das aktuelle Ziel und „earlier: …“; beendete Verbindungen blasser in Liste und Netz.
- Timeline über die Seitenleiste: Gruppen Events, Lifespans, Organizations & States, Relations; Zoom von Jahrmillionen bis Monate (`Ctrl` + Mausrad, Knöpfe), unsichere Angaben als Schraffur, Present-Linie, Hervorheben, „Show on timeline“, „Hide uncertain“, Bereich „Undated“.
- **Fertig, wenn:** Eine Lebensspanne, ein Krieg und eine Mitgliedschaft mit Zeitraum erscheinen richtig auf der Timeline. **Ab hier dürfen echte Inhalte geschrieben werden.**

### M4 Spezialansichten
- Stammbaum aus den Familien-Verbindungen: Ehen mit Ring und Zeitraum, Kinder an ihren tatsächlichen Eltern, Abstammungsart an der Linie, Gerüchte ausblendbar, Klick öffnet den Eintrag.
- Ortsbaum aus „located in“ (Galaxie bis Gebäude). Auf der Planetenseite: Städte, Lebensformen, Staaten.
- Aufbau von Staaten (Gebiet über Zeit, zugehörige Organisationen, Teilstaaten) und Organisationen (Kategorien, Mitglieder, Produkte).
- **Fertig, wenn:** Stammbaum und Ortsbaum der Testwelt sind ohne Handarbeit vollständig.

### M5 Abschluss
- Ein Bild pro Eintrag. Export der Welt als ZIP, Import immer als neue Welt. Papierkorb mit Wiederherstellen.
- Design-Feinschliff mit `/unslop-ui`.
- **Fertig, wenn:** Eine exportierte Welt lässt sich auf einem zweiten Rechner importieren und ist vollständig. **Damit ist das MVP fertig.**

## Nach dem MVP

### M6 Server-Modus
- Derselbe Server läuft auf einem VPS, Login für die Autoren, das Programm und der Browser verbinden sich dorthin.
- Bearbeitungssperre: Wer einen Eintrag bearbeitet, sperrt ihn für die anderen.

### Später (ungeordnet)
- Weitere Design-Presets (hell, Sci-Fi), deutsche Oberfläche
- Ansicht früherer Fassungen
- Eigene Kalender
- Interaktive Karten
- Live gemeinsam tippen
- Zusammenführen beim Import
- Zeitregler im Netz („Netz im Jahr 50150“)
- Feldart „Date“ für einfache Daten ohne Timeline (ADR 0007)
- Uhrzeit auf der Timeline, Zoom feiner als Monate
