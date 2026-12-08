# Roadmap

Stand: 2026-12-07 (M1, M2 und M3 abgenommen, M4 Spezialansichten abgenommen und Review-Korrekturen abgeschlossen). Seit 07.12.2026 im öffentlichen Repo `0le-292/builderr`; Issue-/PR-Nummern bis #97 in älteren Zeilen meinen das private Archiv `0le-292/worldbuilding`. Begriffe siehe [GLOSSARY.md](../GLOSSARY.md), Grundsatzentscheidungen siehe [docs/adr/](adr/).

## Aktueller Stand

| | |
|---|---|
| Aktueller Meilenstein | **M5 Abschluss** auf `m5` ([Spec](specs/m5-abschluss.md), Issue #3). M4 Spezialansichten abgenommen und am 07.12.2026 nach `main` übernommen (PR #26, Review-Bericht [docs/reviews/m4.md](reviews/m4.md)). M0 Design abgeschlossen am 02.12.2026, M1 Fundament abgenommen am 05.12.2026, M2 Verbindungen und M3 Zeit abgenommen am 06.12.2026 |
| Erledigt in M1 | M1.1 Programmgerüst (Issue #3): Programm startet, Name beim ersten Start, Welt anlegen/öffnen, zuletzt geöffnete Welt öffnet sich von selbst, Welt-Einstellungen (Name, Ära-Kürzel, Present), Windows-Installer über GitHub<br>M1.2 Einträge (Issue #4): Einträge anlegen, umbenennen, in den Papierkorb (mit Rückgängig), alle 12 Grundtypen, Seitenleiste nach Typ, Favoriten pro Autor, Zweitnamen, „zuletzt geändert von“, Eintragsseite nach Entwurf, Seitenleisten einklappbar (wird gemerkt), Schreibmodus<br>M1.3 Vorlagen, Felder und eigene Typen (Issue #5): Start-Vorlagen für alle Grundtypen, Feldarten Text/Zahl (mit Einheit)/Ja-Nein/Auswahl, „+ Add field“ am Eintrag mit „Show on all …“, Zusatzfelder umbenennen/übernehmen/löschen, Einstellungsseite mit Allgemein, Typen und Vorlagen (umbenennen, sortieren, löschen, anlegen), eigene Typen, Ortsarten, Organisationskategorien; gelöschte Vorlagenfelder bleiben als Zusatzfeld erhalten<br>M1.4 Editor mit Erwähnungen (Issue #6): TipTap-Editor in der Textspalte, /-Menü (Überschrift, Listen, Zitat, Trennlinie, Tabelle samt Zeilen/Spalten), Weblinks mit eigenem Text (öffnen im normalen Browser), `@` und `[[` mit Vorschlagsliste über Namen und Zweitnamen, neuen Eintrag direkt aus der Liste anlegen, Erwähnungen über ID (Umbenennen ändert alle Erwähnungen mit), Klick öffnet den Eintrag, automatisches Speichern (auch beim Schließen), eine stille Fassung pro Schreibsitzung, Textfassung für die Suche<br>M1.5 Suche und Schnellwechsel (Issue #7): Suchindex in der Welt-Datei über Namen, Zweitnamen und Text (findet Wortteile, Akzente und Groß-/Kleinschreibung egal, 5.000 Einträge in wenigen Millisekunden), Schnellwechsler mit `Ctrl+K` (im Text nur ohne Markierung, sonst Weblink), Suchseite mit Treffern nach Typ gruppiert und Textausschnitt<br>M1.6 Nachbesserungen aus der Abnahme (Issues #21–#24): Rechtsklick-Menü im Stil des Programms (Text mit Rechtschreibvorschlägen, Eintrag, Weblink, leere Fläche; per Tastatur bedienbar), Verlauf mit Zurück/Vor über die Maus-Seitentasten und das Rechtsklick-Menü, Zahlen im deutschen Format mit Vorschau beim Tippen, Suche findet Feldwerte („Climate: Cold desert“) |
| Erledigt in M2 | M2.1 Speichern und Regeln (Issue #33): Welt-Datei Struktur-Version 7 mit Gruppen, Beziehungsarten und Verbindungen, Startliste (8 Gruppen, 34 Arten) und Start-Verweisfelder (Species, Homeworld, Located in, Capital) auch in Welten aus M1, alle Regeln im Server (erlaubte Grundtypen, keine Doppel, keine Kreise, nur ein Ziel mit Ersetzen, Papierkorb, zuletzt geändert bei beiden Einträgen, Undo), Einstellungen „Relations“ (Gruppen und Arten pflegen, Liste der Verstöße, Löschen mit Anzahl). Verweisfelder bis M2.3 ausgeblendet<br>M2.2 Eintragsseite (Issue #34): Verbindungen anlegen, bearbeiten (Gewissheit, Role, Abstammungsart) und löschen mit Undo, nach Gruppen und Richtung sortiert, abgeleitete Geschwister, „Mentioned in“<br>M2.3 Verweisfelder (Issue #35): Species, Homeworld, Located in, Capital und eigene Verweisfelder zeigen Verbindungen im Formular, Gegenrichtung beim anderen Eintrag, Nachfrage vor dem Ersetzen<br>M2.4 Netz (Issue #36): Netz ab einem Eintrag (Knopf „Network“, Rechtsklick „Show in network“, eigene Seite im Verlauf), Nachbarn per Klick aufklappen, Doppelklick öffnet, Knoten ziehen, zoomen, automatische Anordnung, Linienart nach Gewissheit, Beschriftung beim Drüberfahren, „Hide uncertain“, Filter nach Gruppe, Erwähnungen als dünne Linien<br>Nachbesserung aus der Abnahme (Issue #53): Ebenen im Netz mit „+“/„−“, aufgeklappte Einträge, Schalter und Anordnung bleiben nach einem Neustart erhalten, „Reset“ fängt neu an |
| Erledigt in M3 | M3.1 Zeitangaben an Einträgen (Issues #43, #52): eigener Kalender (Jahr 0, negative Jahre bis ±250 Mio., Schaltjahre, kein Tausenderpunkt), Datum so genau wie bekannt (Jahr, Monat, Tag, Uhrzeit), Genauigkeit exact/circa/between/before/after, Lifespan mit Alter bei Characters, Existence bei Organizations und States, Zeitpunkt oder Zeitraum bei Events, „Life expectancy in years“, Welt-Datei Struktur-Version 8 und 9<br>Present auf Monat oder Tag genau (Issue #56)<br>M3.2 Timeline (Issue #44): eigene Seite über die Seitenleiste, Gruppen Events, Lifespans, Organizations & States, einklappbar, Zoom Years bis Millennia und Fit all, `Ctrl`/`Shift` + Mausrad, Ziehen, Schraffur für unsichere Angaben, Pfeil bis zur Present, abgedunkelte Zukunft, Hervorheben mit „Show on timeline“ (Eintragsseite und Rechtsklick), Bereich „Undated“, Verlauf<br>M3.3 Verbindungen mit Zeitraum (Issue #45): Zeitraum an Verbindungen, dieselbe Verbindung mehrmals ohne Überschneidung (Grenzen dürfen sich berühren), „nur ein Ziel gleichzeitig“ mit Ersetzen, Verweisfelder mit aktuellem Ziel und „earlier: …“, beendete Verbindungen blasser in Liste und Netz, Struktur-Version 10<br>M3.4 Verbindungen auf der Timeline (Issue #46): Gruppe Relations, „Hide uncertain“, Hervorhebung schließt Verbindungen ein<br>M3.5 Korrekturen aus dem Review (Issue #62), Teil Claude: Pfeil bei Zeiträumen, die nach der Present beginnen, „Show on timeline“ bei allen Einträgen (springt zur eigenen Zeile, zur Verbindung oder zu Undated, sonst „Nothing dated yet“), Achse und Present-Linie auch ohne datierte Zeilen; `main` (#53) in `m3` geholt |
| Code-Review M3 | Am 06.12.2026 zweimal geprüft (Claude PR #61, Codex PR #60, `docs/reviews/m3.md`), alle Befunde in **Issue #62** behoben (PR #64 Timeline, PR #65 Speichern, Hauptstadt-Regeln, Felder nach Undo, Zahlen). Entscheidungen des Nutzers: Im Übergabejahr gilt die neue Hauptstadt; ein unbekannter Anfang reicht unbegrenzt zurück; beim Schließen ohne Speichern fragt das Programm „Close anyway / Keep open“; Zahlen bleiben auf ±1 Billiarde begrenzt |
| Erledigt in M4 | M4.0 und M4.1 (#68, #69): Probestück und Entwürfe für Family Tree, Place Tree, Place Overview und Structure<br>M4.2 (#70): Family Tree mit Generationen, Ehen, Abstammung und Gewissheit, dazu die Testwelt „Kethra Reach“<br>M4.3 (#71): Place Tree bei der Present und Place Overview mit enthaltenen Orten, Lebensformen und direkter sowie geerbter Kontrolle<br>M4.4 (#72): Structure für States und Organizations mit Leitung, Members, Territory, Products und „Show relations“ ins gefilterte Netz<br>M4.5 (#73): [Testwelt als ZIP](abnahme/kethra-reach.zip) und [Klick-Liste mit Screenshots](abnahme/m4.md)<br>Review-Korrekturen: weitere bekannte Eltern im Family Tree und weitere übergeordnete Einträge in Structure ([#18](https://github.com/0le-292/builderr/issues/18)), lesbare Linienbeschriftungen und vollständige Ortsübersicht außerhalb von Inside ([#19](https://github.com/0le-292/builderr/issues/19)), gemeinsame Verwaltung der Spezialansichten und des Diagrammausschnitts ([#20](https://github.com/0le-292/builderr/issues/20)), Konflikt mit `main` gelöst und Abschlussdokumentation aktualisiert ([#21](https://github.com/0le-292/builderr/issues/21)). |
| Erledigt in M5 | Release-Weg und Updates, Einstellungen, Titelleiste, Papierkorb sowie Entry Images und Inline Images sind auf `m5` umgesetzt. Die [Testwelt](abnahme/kethra-reach.zip) und [Klick-Liste](abnahme/m5.md) bereiten die Abnahme vor (Issue #12). |
| Nächster Schritt | M5-Reviews und Abnahme mit Builderr Test; danach PR `m5` → `main` und das echte Update prüfen. |
| Vorgemerkt | Rechtschreibung auf Windows prüfen (in der Cloud nicht testbar) |
| Echte Inhalte schreiben erlaubt | ja, seit Abschluss von M3 (06.12.2026) |

## Arbeitsweise

- **Große Meilensteine mit sichtbarem Ergebnis.** Kein Meilenstein ist „ein Button“.
- **Aufteilung Claude/Codex (ab M4):** Claude macht Befragungen und Grundsatzentscheidungen (immer), Spec und Issues, einen Widerspruchs-Check der Entwürfe und das Abschluss-Review. Codex macht Entwürfe, Bau-Issues, das erste Review, Testwelt und Klick-Liste. Ein Bau-Issue geht nur an Claude, wenn Codex das Probestück eines Meilensteins nicht besteht (dann die Ansichten), an einem Issue zweimal scheitert oder es um Speichern/Datenverlust geht. Neue Ansichten immer erst als Entwurf (`design/system/ENTWUERFE.md`), den der Nutzer freigibt.
- **Coding-Agenten bauen und testen in der Cloud**, nie auf dem PC des Nutzers. Tests bleiben schlank: schnelle automatische Tests für die Logik und Screenshots der Oberfläche statt stundenlanger Testläufe.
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
Spec: Issue #67 und `docs/specs/m4-spezialansichten.md` (Befragung vom 06.12.2026). Umsetzung auf dem Branch `m4` mit Codex, nacheinander: #68 M4.0 Probestück → #69 M4.1 Entwürfe → Freigabe durch den Nutzer und Widerspruchs-Check durch Claude → #70 M4.2 Stammbaum und Testwelt → #71 M4.3 Ortsbaum und Ortsübersicht → #72 M4.4 Structure → #73 M4.5 Testwelt-Datei, Klick-Liste, Roadmap → Codex-Review → Claude-Abschluss-Review → Abnahme. Keine Änderung an der Welt-Datei.
- **Family Tree** um einen Character: geöffnet wie das Netz, Generationen oben/unten mit „+“/„−“, alle Ehen mit Ring und Zeitraum (beendete blasser), Kinder an ihren tatsächlichen Eltern, Abstammungsart an der Linie, „sibling of“ als Klammer, „Hide uncertain“, Klick öffnet den Eintrag.
- **Place Tree** in der Seitenleiste (Gruppe „Places“ nach „located in“ bei der Present). **Place Overview** auf jeder Ortsseite: Inside, Life forms from here, Controlled by (geerbt mit „via …“).
- **Structure** um States und Organizations: Organigramm über „part of“ und „vassal of“, Leiter im Kästchen, Seitenteil mit Members, Territory, Products, „Show relations“ ins gefilterte Netz.
- **Fertig, wenn:** Stammbaum, Ortsbaum, Ortsübersicht und Structure der mitgelieferten Testwelt „Kethra Reach“ sind ohne Handarbeit vollständig.

### M5 Abschluss
Spec: [docs/specs/m5-abschluss.md](specs/m5-abschluss.md) (Befragung vom 07.12.2026, ersetzt #75 im Archiv), Spec-Issue #3. Ablauf für den Nutzer: [Branches, Testversionen und Updates](UPDATES-UND-BRANCHES.md). Umsetzung auf dem Branch `m5` (zweigt von `m4` ab).
- **App Updates:** Das Programm findet, lädt und installiert neue Versionen selbst (Auto-Update, an/aus), „Update successful“ mit Neuerungen nach dem Neustart. Installer als Releases in diesem Repo, Versionsnummer `0.5.<Laufnummer>`, Testversionen aus Pull Requests nach `main` als eigenes Programm „Builderr Test“. Wird zuerst gebaut und als **Zwischenstand** früh nach `main` gemergt.
- **Neuer Name Builderr** für das Programm (ab M5.0).
- **Einstellungen** in zwei Gruppen App und World.
- **Papierkorb-Seite** über das Welt-Menü mit Restore, Delete forever und Empty trash.
- **Bilder:** Entry Image oben in der rechten Spalte, Inline Images im Text (small/medium/full width, Bildunterschrift), Dateien im Welt-Ordner, bis 100 MB.
- **Title Bar** in den Farben der Oberfläche mit eigenen Fensterknöpfen, Welt-Menü, Back/Forward und Suche.
- Gestrichen gegenüber dem alten Plan: Export/Import im Programm (Handover per ZIP von Hand), großer `/unslop-ui`-Durchgang (nach M6).
- **Fertig, wenn:** Die früh installierte Version findet die M5-Version als Update, installiert sie nach „Restart now“ und zeigt „Update successful“. In Kethra Reach gibt es Entry Images und Inline Images, ein Eintrag lässt sich aus dem Papierkorb zurückholen und einer endgültig löschen, die Titelleiste ersetzt die Windows-Leiste, und ein gezippter, woanders entpackter Welt-Ordner zeigt alle Bilder. **Damit ist das MVP fertig.**

## Nach dem MVP

### M6 Server-Modus
- Derselbe Server läuft auf einem VPS, Login für die Autoren, das Programm und der Browser verbinden sich dorthin.
- Bearbeitungssperre: Wer einen Eintrag bearbeitet, sperrt ihn für die anderen.
- Den Bildfehler beim Kopieren eines Inline Image aus einer anderen Welt prüfen (Randfall aus M5).

### Später (ungeordnet)
- Design-Durchgang mit `/unslop-ui` (nach M6, Vorschläge zum Vergleichen), weitere Design-Presets (hell, Sci-Fi), deutsche Oberfläche
- Galerie für Bilder (inklusive Aufräumen), Bilder zuschneiden und per Ziehen vergrößern, Bilder in Stammbaum, Netz und Ortsbaum
- Ansicht früherer Fassungen
- Eigene Kalender
- Interaktive Karten
- Live gemeinsam tippen
- Zusammenführen beim Import
- Zeitregler im Netz („Netz im Jahr 50150“)
- Feldart „Date“ für einfache Daten ohne Timeline (ADR 0007)
- Uhrzeit auf der Timeline, Zoom feiner als Monate
