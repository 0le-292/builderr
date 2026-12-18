# Roadmap

Stand: 2026-12-17 (M1 bis M8 abgenommen, M9 Family Name & AI Access bereit für die Reviews). Seit 07.12.2026 im öffentlichen Repo `0le-292/builderr`; Issue-/PR-Nummern bis #97 in älteren Zeilen meinen das private Archiv `0le-292/worldbuilding`. Begriffe siehe [GLOSSARY.md](../GLOSSARY.md), Grundsatzentscheidungen siehe [docs/adr/](adr/).

## Aktueller Stand

| | |
|---|---|
| Aktueller Meilenstein | **M9 Family Name & AI Access** auf `m9` ([Spec](specs/m9-family-name-ai-access.md)). Abgenommen: M0 Design (02.12.2026), M1 Fundament (05.12.2026), M2 Verbindungen und M3 Zeit (06.12.2026), M4 Spezialansichten (07.12.2026), M5 Abschluss mit fertigem MVP (08.12.2026), M6 Server-Modus (14.12.2026, echte Welt auf dem VPS), M7 Dashboard & Appearance (Abnahme-PR #80, 14.12.2026), M8 Design (Abnahme-PR #101) |
| Erledigt in M1 | M1.1 Programmgerüst (Issue #3): Programm startet, Name beim ersten Start, Welt anlegen/öffnen, zuletzt geöffnete Welt öffnet sich von selbst, Welt-Einstellungen (Name, Ära-Kürzel, Present), Windows-Installer über GitHub<br>M1.2 Einträge (Issue #4): Einträge anlegen, umbenennen, in den Papierkorb (mit Rückgängig), alle 12 Grundtypen, Seitenleiste nach Typ, Favoriten pro Autor, Zweitnamen, „zuletzt geändert von“, Eintragsseite nach Entwurf, Seitenleisten einklappbar (wird gemerkt), Schreibmodus<br>M1.3 Vorlagen, Felder und eigene Typen (Issue #5): Start-Vorlagen für alle Grundtypen, Feldarten Text/Zahl (mit Einheit)/Ja-Nein/Auswahl, „+ Add field“ am Eintrag mit „Show on all …“, Zusatzfelder umbenennen/übernehmen/löschen, Einstellungsseite mit Allgemein, Typen und Vorlagen (umbenennen, sortieren, löschen, anlegen), eigene Typen, Ortsarten, Organisationskategorien; gelöschte Vorlagenfelder bleiben als Zusatzfeld erhalten<br>M1.4 Editor mit Erwähnungen (Issue #6): TipTap-Editor in der Textspalte, /-Menü (Überschrift, Listen, Zitat, Trennlinie, Tabelle samt Zeilen/Spalten), Weblinks mit eigenem Text (öffnen im normalen Browser), `@` und `[[` mit Vorschlagsliste über Namen und Zweitnamen, neuen Eintrag direkt aus der Liste anlegen, Erwähnungen über ID (Umbenennen ändert alle Erwähnungen mit), Klick öffnet den Eintrag, automatisches Speichern (auch beim Schließen), eine stille Fassung pro Schreibsitzung, Textfassung für die Suche<br>M1.5 Suche und Schnellwechsel (Issue #7): Suchindex in der Welt-Datei über Namen, Zweitnamen und Text (findet Wortteile, Akzente und Groß-/Kleinschreibung egal, 5.000 Einträge in wenigen Millisekunden), Schnellwechsler mit `Ctrl+K` (im Text nur ohne Markierung, sonst Weblink), Suchseite mit Treffern nach Typ gruppiert und Textausschnitt<br>M1.6 Nachbesserungen aus der Abnahme (Issues #21–#24): Rechtsklick-Menü im Stil des Programms (Text mit Rechtschreibvorschlägen, Eintrag, Weblink, leere Fläche; per Tastatur bedienbar), Verlauf mit Zurück/Vor über die Maus-Seitentasten und das Rechtsklick-Menü, Zahlen im deutschen Format mit Vorschau beim Tippen, Suche findet Feldwerte („Climate: Cold desert“) |
| Erledigt in M2 | M2.1 Speichern und Regeln (Issue #33): Welt-Datei Struktur-Version 7 mit Gruppen, Beziehungsarten und Verbindungen, Startliste (8 Gruppen, 34 Arten) und Start-Verweisfelder (Species, Homeworld, Located in, Capital) auch in Welten aus M1, alle Regeln im Server (erlaubte Grundtypen, keine Doppel, keine Kreise, nur ein Ziel mit Ersetzen, Papierkorb, zuletzt geändert bei beiden Einträgen, Undo), Einstellungen „Relations“ (Gruppen und Arten pflegen, Liste der Verstöße, Löschen mit Anzahl). Verweisfelder bis M2.3 ausgeblendet<br>M2.2 Eintragsseite (Issue #34): Verbindungen anlegen, bearbeiten (Gewissheit, Role, Abstammungsart) und löschen mit Undo, nach Gruppen und Richtung sortiert, abgeleitete Geschwister, „Mentioned in“<br>M2.3 Verweisfelder (Issue #35): Species, Homeworld, Located in, Capital und eigene Verweisfelder zeigen Verbindungen im Formular, Gegenrichtung beim anderen Eintrag, Nachfrage vor dem Ersetzen<br>M2.4 Netz (Issue #36): Netz ab einem Eintrag (Knopf „Network“, Rechtsklick „Show in network“, eigene Seite im Verlauf), Nachbarn per Klick aufklappen, Doppelklick öffnet, Knoten ziehen, zoomen, automatische Anordnung, Linienart nach Gewissheit, Beschriftung beim Drüberfahren, „Hide uncertain“, Filter nach Gruppe, Erwähnungen als dünne Linien<br>Nachbesserung aus der Abnahme (Issue #53): Ebenen im Netz mit „+“/„−“, aufgeklappte Einträge, Schalter und Anordnung bleiben nach einem Neustart erhalten, „Reset“ fängt neu an |
| Erledigt in M3 | M3.1 Zeitangaben an Einträgen (Issues #43, #52): eigener Kalender (Jahr 0, negative Jahre bis ±250 Mio., Schaltjahre, kein Tausenderpunkt), Datum so genau wie bekannt (Jahr, Monat, Tag, Uhrzeit), Genauigkeit exact/circa/between/before/after, Lifespan mit Alter bei Characters, Existence bei Organizations und States, Zeitpunkt oder Zeitraum bei Events, „Life expectancy in years“, Welt-Datei Struktur-Version 8 und 9<br>Present auf Monat oder Tag genau (Issue #56)<br>M3.2 Timeline (Issue #44): eigene Seite über die Seitenleiste, Gruppen Events, Lifespans, Organizations & States, einklappbar, Zoom Years bis Millennia und Fit all, `Ctrl`/`Shift` + Mausrad, Ziehen, Schraffur für unsichere Angaben, Pfeil bis zur Present, abgedunkelte Zukunft, Hervorheben mit „Show on timeline“ (Eintragsseite und Rechtsklick), Bereich „Undated“, Verlauf<br>M3.3 Verbindungen mit Zeitraum (Issue #45): Zeitraum an Verbindungen, dieselbe Verbindung mehrmals ohne Überschneidung (Grenzen dürfen sich berühren), „nur ein Ziel gleichzeitig“ mit Ersetzen, Verweisfelder mit aktuellem Ziel und „earlier: …“, beendete Verbindungen blasser in Liste und Netz, Struktur-Version 10<br>M3.4 Verbindungen auf der Timeline (Issue #46): Gruppe Relations, „Hide uncertain“, Hervorhebung schließt Verbindungen ein<br>M3.5 Korrekturen aus dem Review (Issue #62), Teil Claude: Pfeil bei Zeiträumen, die nach der Present beginnen, „Show on timeline“ bei allen Einträgen (springt zur eigenen Zeile, zur Verbindung oder zu Undated, sonst „Nothing dated yet“), Achse und Present-Linie auch ohne datierte Zeilen; `main` (#53) in `m3` geholt |
| Code-Review M3 | Am 06.12.2026 zweimal geprüft (Claude PR #61, Codex PR #60, `docs/reviews/m3.md`), alle Befunde in **Issue #62** behoben (PR #64 Timeline, PR #65 Speichern, Hauptstadt-Regeln, Felder nach Undo, Zahlen). Entscheidungen des Nutzers: Im Übergabejahr gilt die neue Hauptstadt; ein unbekannter Anfang reicht unbegrenzt zurück; beim Schließen ohne Speichern fragt das Programm „Close anyway / Keep open“; Zahlen bleiben auf ±1 Billiarde begrenzt |
| Erledigt in M4 | M4.0 und M4.1 (#68, #69): Probestück und Entwürfe für Family Tree, Place Tree, Place Overview und Structure<br>M4.2 (#70): Family Tree mit Generationen, Ehen, Abstammung und Gewissheit, dazu die Testwelt „Kethra Reach“<br>M4.3 (#71): Place Tree bei der Present und Place Overview mit enthaltenen Orten, Lebensformen und direkter sowie geerbter Kontrolle<br>M4.4 (#72): Structure für States und Organizations mit Leitung, Members, Territory, Products und „Show relations“ ins gefilterte Netz<br>M4.5 (#73): [Testwelt als ZIP](abnahme/kethra-reach.zip) und [Klick-Liste mit Screenshots](abnahme/m4.md)<br>Review-Korrekturen: weitere bekannte Eltern im Family Tree und weitere übergeordnete Einträge in Structure ([#18](https://github.com/0le-292/builderr/issues/18)), lesbare Linienbeschriftungen und vollständige Ortsübersicht außerhalb von Inside ([#19](https://github.com/0le-292/builderr/issues/19)), gemeinsame Verwaltung der Spezialansichten und des Diagrammausschnitts ([#20](https://github.com/0le-292/builderr/issues/20)), Konflikt mit `main` gelöst und Abschlussdokumentation aktualisiert ([#21](https://github.com/0le-292/builderr/issues/21)). |
| Erledigt in M5 | Release-Weg und Updates, Einstellungen, Titelleiste, Papierkorb sowie Entry Images und Inline Images sind auf `m5` umgesetzt. Die [Testwelt](abnahme/kethra-reach.zip) und [Klick-Liste](abnahme/m5.md) dienten der Abnahme (Issue #12). Am 08.12.2026 ohne Beanstandung abgenommen, das Update auf die M5-Version kam beim Nutzer an. |
| Erledigt in M6 | Autoren-Kennung und Change Log, Konten und Rechte, Docker-Stack mit Sicherungen und Test-Image, My worlds mit Hoch- und Herunterladen sowie Live-Aktualisierung, Edit Lock und Take Over, Kopieren von Inline Images zwischen Welten ([Klick-Liste](abnahme/m6.md)). Abgenommen, echte Welt auf dem VPS. |
| Erledigt in M7 | Dashboard mit Recently edited, Activity Calendar, Kennzahlen, Who’s Here und Needs Work. Customize und Kalenderdauer bleiben pro Autor gespeichert. In Appearance stehen Graphite, Ink, sechs Akzentfarben und eine eigene Farbe zur Wahl. [Kethra Reach](abnahme/kethra-reach.zip) enthält rund vier Monate Beispielaktivität von zwei Autoren. Die [Klick-Liste](abnahme/m7.md) deckt Dashboard, Appearance und den Test zu zweit ab (#70–#74). Abgenommen mit PR #80; aus der Abnahme: Activity Calendar nach dem Vorbild von GitHub (ganze Wochen, ein Jahr ohne Scrollen). |
| Erledigt in M8 | Freigegebene Designänderungen an Eintragsseite, Dashboard und Settings, sechs Themes (Graphite, Zinc, Ink, Ember, Paper, Chalk) und „Theme default“ mit Orange in Ember und Lapis in den übrigen Themes. Altes Ink wechselt zu Zinc. [Klick-Liste](abnahme/m8.md) und [Screenshots](screenshots/m8.4/) liegen für die Abnahme bereit (Issues #86–#90). |
| Erledigt in M9 | AI Access liest die geöffnete Welt. Der Owner kann den Zugriff für die Welt sperren ([Anleitung](ai-access.md), #92–#93). Beim Ändern des Family Name lassen sich Verwandte auswählen. Gesperrte Einträge werden übersprungen, ein Undo stellt alle geänderten Namen wieder her (#94). [Kethra Reach](abnahme/kethra-reach.zip) enthält drei Generationen der Familie Varos. Die [Klick-Liste mit Screenshots](abnahme/m9.md) führt durch die Abnahme zu zweit und mit Claude Desktop (#95). |
| Nächster Schritt | Codex-Review über `m9`, danach Claude-Abschluss-Review. Anschließend M9 mit Builderr Test, Test-Server und Claude Desktop anhand der [Klick-Liste](abnahme/m9.md) abnehmen. |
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
Spec: [docs/specs/m6-server-modus.md](specs/m6-server-modus.md) (Befragung vom 08.12.2026), Grundsatz: [ADR 0008](adr/0008-autoren-mit-fester-kennung.md). Umsetzung auf dem Branch `m6`: M6.0 Entwürfe (Codex) und M6.1 Autoren-Kennung und Change Log (Codex, Datenbank: ja, zuerst) → M6.2 Konten und Rechte (Claude) und M6.3 Docker-Stack, Backups, Test-Image (Codex) parallel → M6.4 Programm verbindet sich (Claude) → M6.5 Gleichzeitig arbeiten (Claude) → M6.6 Bildfehler, Test-Stack, Klick-Liste (Codex) → Reviews → Abnahme.
- Das **Minimum, mit dem beide gleichzeitig an einer Welt arbeiten**: Server als Docker-Stack in Portainer auf dem VPS, nur über Tailscale. Konten (Writer Name, E-Mail, Passwort), das erste wird Server Admin, keine Mails, kein Admin-Bereich.
- Start-Bildschirm „My worlds“ mit lokalen und Server-Welten, „Connect to server“, „Upload to server…“ (Namen den Konten zuordnen, lokaler Ordner danach nur lesen), „Download as ZIP“, „Members…“ für den Owner.
- Edit Lock ab der ersten Änderung, „Take over“ ohne Textverlust, Ende nach 2 Minuten ohne Verbindung. Änderungen des anderen erscheinen von selbst, Sync Status unten links.
- Tägliche Sicherung um 03:00 in einen Ordner auf dem VPS (vor dem VPS-Backup um 04:00), Sicherung vor jedem Server-Update, nächtliche Updates per Watchtower, sofort per „Pull and redeploy“.
- Autoren mit fester Kennung und Change Log in jeder Welt (ADR 0008). Test-Server für Abnahmen. Bildfehler beim Kopieren eines Inline Image aus einer anderen Welt.
- **Fertig, wenn:** Beide Autoren arbeiten gleichzeitig an der hochgeladenen Welt auf dem VPS, sehen die Änderungen des anderen, können einen gesperrten Eintrag ohne Verlust übernehmen, und nach einem Server-Update liegt eine Sicherung bereit (Einzelheiten in der Spec).

### M7 Dashboard & Appearance
Spec: [docs/specs/m7-dashboard-appearance.md](specs/m7-dashboard-appearance.md) (Befragung vom 14.12.2026, Grundlage Issue #1). Umsetzung auf dem Branch `m7`, **alles mit Codex**: M7.0 Entwürfe → Freigabe und Widerspruchs-Check → M7.1 Daten fürs Dashboard (sofort möglich) → M7.2 Dashboard-Ansicht; M7.3 Appearance nach M7.0 parallel → M7.4 Testwelt und Klick-Liste → Codex-Review → Claude-Abschluss-Review → Abnahme. Keine Änderung an der Welt-Datei.
- **Dashboard** als Startseite jeder Welt, ganz oben in der Seitenleiste: Recently edited (mit Autor und Art der Änderung, zusammengefasst), Activity Calendar (3/6/12 Monate), Kennzahlen, Who's Here (Server-Welten), Needs Work. Bereiche pro Autor ein- und ausblendbar, live bei Server-Welten.
- **Appearance:** Theme (Graphite, Ink) und Accent Color (sechs Vorschläge oder frei, abgeleitete Töne berechnet) pro Autor.
- **Fertig, wenn:** Kethra Reach öffnet sich auf dem Dashboard mit Aktivität, Who's Here zeigt auf dem Test-Server den anderen Autor und seinen gesperrten Eintrag, und Theme und Akzentfarbe bleiben nach einem Neustart erhalten (Einzelheiten in der Spec).

### M8 Design
Spec: [docs/specs/m8-design.md](specs/m8-design.md) (Befragung vom 16.12.2026). Umsetzung auf dem Branch `m8`: M8.0 `/unslop-ui`-Vorschläge (Claude) → Entscheidung des Nutzers pro Änderung → M8.1 Freigegebenes bauen und M8.2 Entwürfe Themes parallel (Codex) → M8.3 Themes (Codex) → M8.4 Screenshots, Klick-Liste, Roadmap → Codex-Review → Claude-Abschluss-Review mit Lesbarkeitsprüfung → Abnahme. Keine Änderung an der Welt-Datei.
- **`/unslop-ui`** über Eintragsseite, Dashboard und Settings als Liste einzelner Änderungen mit Vorher/Nachher. Gebaut wird nur, was der Nutzer freigibt.
- **Sechs Themes:** Graphite (unverändert), Zinc (ersetzt das alte Ink), Ink (reines Schwarz), Ember (warm, Orange), Paper und Chalk (hell). Auswahl als Knöpfe mit drei Farbpunkten.
- **Accent Color „Theme default“** als neuer Standard (Ember: Orange, sonst Lapis). Die Akzent-Berechnung funktioniert auch in hellen Themes.
- **Fertig, wenn:** Die freigegebenen Änderungen sind sichtbar, alle sechs Themes wirken überall und bleiben nach einem Neustart, frühere Ink-Nutzer sehen Zinc, und Paper und Chalk sind überall gut lesbar (Einzelheiten in der Spec).

### M9 Family Name & AI Access
Spec: [docs/specs/m9-family-name-ai-access.md](specs/m9-family-name-ai-access.md) (Befragung vom 16.12.2026, Grundlage #81 und #83). Umsetzung auf dem Branch `m9`, alles mit Codex: M9.1 AI Access Zugang und Welt-Einstellung (Datenbank: ja, zuerst) → M9.2 AI Access Einstellungen, Hilfsprogramm für Claude Desktop, Anleitung; M9.3 Family Name parallel → M9.4 Testwelt, Klick-Liste, Roadmap → Reviews → Abnahme.
- **Family Name:** Beim Umbenennen eines Characters mit geändertem letztem Wort bietet das Programm an, Verwandte (über Family-Relations erreichbar, gleicher Family Name) mitzuändern. Standard „Only <Name>“, ein Undo, gesperrte Verwandte werden übersprungen.
- **AI Access:** Die eigene KI des Autors liest die geöffnete World über das Programm (nur lesen, Standard aus, Zugangsschlüssel, optional von anderen Geräten im Tailnet). Der Owner kann es pro World verbieten. Hilfsprogramm für Claude Desktop. ChatGPT- und Claude-Webseiten gehören nicht dazu.
- **Fertig, wenn:** Familien-Umbenennen in Kethra Reach samt Undo und übersprungener Edit Lock funktioniert, und Claude Desktop beantwortet über AI Access Fragen zu Kethra Reach (Einzelheiten in der Spec).

### M10 Atlas
Spec: [docs/specs/m10-atlas.md](specs/m10-atlas.md) (Befragung vom 18.12.2026, Grundlage Issue #1), Spec-Issue #111, Grundsatz: [ADR 0009](adr/0009-maps-gehoeren-zu-places-marker-sind-keine-verbindungen.md). **Branch `m10` zweigt erst nach dem M9-Merge und dem VPS-Redeploy von `main` ab**, nur die Entwürfe dürfen vorher laufen: M10.0 Entwürfe (Codex) → Freigabe und Widerspruchs-Check → M10.1 Maps und Markers speichern (Claude, Datenbank: ja, zuerst) → M10.2 Atlas-Ansicht (Codex) → M10.3 Anbindung an Ortsseite, Seitenleiste, Show on map, Dashboard (Codex) → M10.4 Testwelt, Klick-Liste, Roadmap (Codex) → Codex-Review → Claude-Abschluss-Review → Abnahme.
- **Map:** Jeder Place kann ein austauschbares Kartenbild haben (eine Map pro Place, bis 100 MB, automatische Kartenfassung bis 8192 px). Beim Bildwechsel bleiben die Markers an ihrer relativen Stelle.
- **Markers** zeigen auf beliebige Einträge, sind nur Positionen und legen nie Verbindungen an. Ein Marker pro Eintrag und Map. Doppelklick auf einen Ort mit eigener Map öffnet sie (Sektor → System → Planet → Stadt). „Not on map yet“ schlägt die Orte direkt darin vor.
- **Atlas** in der Seitenleiste und über „Map“ auf jeder Ortsseite, mit Pfad, Map-Auswahl, Zoom, Seitenteil beim Klick, „Show on map“ von jedem Eintrag aus. Marker von beendeten Characters, Organizations, States und Events blasser.
- Server-Modus: Map-Bild sperrt den Ort, Markers sperren nicht und erscheinen live. Trash, Delete Forever, Change Log und Dashboard wie bei allem anderen.
- **Fertig, wenn:** In Kethra Reach führt der Weg über vier Maps bis zur Stadt, ein Bildwechsel behält die Markers, und auf dem Test-Server sieht der zweite Autor einen neuen Marker live (Einzelheiten in der Spec).

### Später (ungeordnet)
- **Styles** pro Autor und abschaltbar: Hintergrundbild mit durchscheinenden Flächen (wie T3 Code), animierter Hintergrund (Befragung vom 16.12.2026: pro Autor, nicht pro Welt)
- Nach M6, Ausbau des Server-Modus: Admin-Bereich (Konten, „darf Welten anlegen“, Backups, alle Welten herunterladen), Rolle „nur lesen“, Einladungslinks und Mails, öffentlicher Betrieb mit HTTPS und 2FA, Browser-Zugang
- Weitere Themes (z. B. Sci-Fi), deutsche Oberfläche
- Aus Issue #1: Canvas, Weltkalender und die Ideenliste
- Galerie für Bilder (inklusive Aufräumen), Bilder zuschneiden und per Ziehen vergrößern, Bilder in Stammbaum, Netz und Ortsbaum
- Ansicht früherer Fassungen
- Eigene Kalender
- Ausbau des Atlas (nach M10): Kartenchronik mit mehreren Maps pro Ort und Markers mit Zeitraum, Flächen und Grenzen, Maps an Vehicles (Decksplan), Kacheln für riesige Bilder, Entfernungen und Routen, Maps über AI Access
- Existence für Places („wann gab es diese Stadt?“, würde ADR 0007 ändern)
- Live gemeinsam tippen
- Zusammenführen beim Import
- Zeitregler im Netz („Netz im Jahr 50150“)
- Feldart „Date“ für einfache Daten ohne Timeline (ADR 0007)
- Uhrzeit auf der Timeline, Zoom feiner als Monate
