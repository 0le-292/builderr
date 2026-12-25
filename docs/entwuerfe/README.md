# Entwürfe

Die ersten drei sind Kopien aus der Design-Fläche „Worldbuilding – Entwürfe“ (Issue #2, freigegeben am 02.12.2026). Sie liegen hier, damit auch Coding-Agenten ohne Zugriff auf die Design-Fläche (Codex) sie lesen können. **Ab M4 entstehen Entwürfe direkt hier** als HTML-Seite plus Bild, gebaut mit dem Design System unter `design/system/`. Wie das geht: [design/system/ENTWUERFE.md](../../design/system/ENTWUERFE.md).

Zu jedem Entwurf gibt es ein 1440 px breites Bild. Die älteren Entwürfe sind in Graphite aufgenommen. Bei den älteren Bildern aus der Design-Fläche gilt der Stand vom 02.12.2026 mit den unten aufgeführten Änderungen. Die Entwürfe aus M4.1 zeigen Beispieldaten aus Kethra Reach. Für Structure gibt es ein zusätzliches Bild mit hervorgehobenen Linien.

| Bild | Quelltext | Für |
|---|---|---|
| [eintragsseite.png](eintragsseite.png) | `eintragsseite.dc.html` | Eintragsseite (M1/M2, Zeitblock in M3) |
| [timeline.png](timeline.png) | `timeline.dc.html` | Timeline (M3) |
| [stammbaum.png](stammbaum.png) | [stammbaum.html](stammbaum.html) | Family tree um Ilya Corrin (M4.1) |
| [ort.png](ort.png) | [ort.html](ort.html) | Place tree und Place overview auf Kethra IV (M4.1) |
| [ort-2.png](ort-2.png) | [ort-2.html](ort-2.html) | Direkte und geerbte Kontrolle auf Port Vale (M4.1) |
| [structure.png](structure.png) | [structure.html](structure.html) | Structure der Kethran Republic mit ausgewählter Kethran Navy (M4.1) |
| [structure-2.png](structure-2.png) | [structure-2.html](structure-2.html) | Structure mit „Above − 0 +“ beim Überfahren der Joint Border Authority (M4.1) |
| [structure-3.png](structure-3.png) | [structure-3.html](structure-3.html) | Structure mit der Joint Border Authority als Organisation im Mittelpunkt (M4.1) |
| [m5-title-bar.png](m5-title-bar.png) | [m5-title-bar.html](m5-title-bar.html) | Titelleiste mit offener Welt und auf dem Startbildschirm (M5.2) |
| [m5-title-bar-2.png](m5-title-bar-2.png) | [m5-title-bar-2.html](m5-title-bar-2.html) | Titelleiste bei 900 px Fensterbreite, Zugflächen markiert (M5.2) |
| [m5-welt-menue.png](m5-welt-menue.png) | [m5-welt-menue.html](m5-welt-menue.html) | Welt-Menü mit Papierkorb-Zähler und Update-Hinweis (M5.2) |
| [m5-papierkorb.png](m5-papierkorb.png) | [m5-papierkorb.html](m5-papierkorb.html) | Papierkorb mit Liste, Leseansicht, leerem Zustand und beiden Nachfragen (M5.2) |
| [m5-entry-image.png](m5-entry-image.png) | [m5-entry-image.html](m5-entry-image.html) | Entry Image mit und ohne Bild, Ablage auf der rechten Spalte, Verarbeitung und Rückmeldungen (M5.2) |
| [m5-entry-image-2.png](m5-entry-image-2.png) | [m5-entry-image-2.html](m5-entry-image-2.html) | Großes Entry Image im ganzen Fenster (M5.2) |
| [m5-entry-image-3.png](m5-entry-image-3.png) | [m5-entry-image-3.html](m5-entry-image-3.html) | Hochformat bei Ilya Corrin (M5.2) |
| [m5-inline-image.png](m5-inline-image.png) | [m5-inline-image.html](m5-inline-image.html) | Inline Images in drei Größen mit Bildunterschrift, Größenauswahl, `/`-Menü, Einfügemarke und Verarbeitung (M5.2) |
| [m5-inline-image-2.png](m5-inline-image-2.png) | [m5-inline-image-2.html](m5-inline-image-2.html) | Großes Inline Image mit Bildunterschrift im ganzen Fenster (M5.2) |
| [m5-update-popup.png](m5-update-popup.png) | [m5-update-popup.html](m5-update-popup.html) | Update-Erfolg nach dem Neustart in der zuletzt geöffneten Welt (M5.2) |
| [m5-update-popup-2.png](m5-update-popup-2.png) | [m5-update-popup-2.html](m5-update-popup-2.html) | Update-Erfolg mit 15 Neuerungen in einer scrollbaren Liste (M5.2) |

Die `*.dc.html` stammen aus der Design-Fläche. Die Seiten ab M4.1 lassen sich direkt im Browser öffnen und verwenden die Bausteine aus `design/system/` und die Stile des Programms. Die Bilder zeigen die Beispielzustände für die Freigabe.

## M11.2 Linkvorschläge, Mention Text und Changes

Entwürfe zu [#243](https://github.com/0le-292/builderr/issues/243) nach der [Spec](../specs/m11-2-linkvorschlaege-changes.md). Der Abgleich durch Claude ist erledigt (23.12.2026), die Korrekturen sind eingearbeitet.

**Markierung (Entscheidung vom 23.12.2026)**

**A ist der Standard, B und C sind in Appearance wählbar.** Die grauen Punkte von A fallen auch bei fünf Treffern im Absatz wenig auf. B verwendet die Akzentfarbe für die Punkte. C hinterlegt zusätzlich zu den grauen Punkten das Wort. Die Schriftfarbe bleibt bei allen drei Varianten gleich. Zum Vergleich stehen in jedem Absatz „Port Vale“ als normale Mention, „The Courier“ als Mention mit eigenem Text für Ilya Corrin und „mistt“ als Schreibfehler. Eine Mention mit eigenem Text sieht aus wie jede andere, der Name des Ziels steht im Tooltip.

| Ansicht | Bild | Quelle | Höhe für `draft-shot.mjs` |
|---|---|---|---:|
| Markierungen A, B und C | [Graphite](m11-marks.png) | [m11-marks.html](m11-marks.html) | 1668 |
| Markierungen A, B und C | [Paper](m11-marks-paper.png) | [m11-marks-paper.html](m11-marks-paper.html) | 1668 |
| Zwei Ziele für „Kael“ | [Graphite](m11-popup.png) | [m11-popup.html](m11-popup.html) | 804 |
| Rechtsklick und Eingabe für „The Courier“ | [Graphite](m11-mention.png) | [m11-mention.html](m11-mention.html) | 1010 |
| „Not linked“ zu und auf, mit gesperrtem Treffer | [Graphite](m11-not-linked.png) | [m11-not-linked.html](m11-not-linked.html) | 2229 |
| Changes von Ilya Corrin, Vergleich mit der vorigen Fassung | [Graphite](m11-changes.png) | [m11-changes.html](m11-changes.html) | 1000 |
| Changes von Ilya Corrin, Vergleich mit der vorigen Fassung | [Paper](m11-changes-paper.png) | [m11-changes-paper.html](m11-changes-paper.html) | 1000 |
| Changes im kleinsten Fenster (900 Pixel breit) | [Graphite](m11-changes-narrow.png) | [m11-changes-narrow.html](m11-changes-narrow.html) | 1250 |
| Changes von Ilya Corrin, Vergleich mit der vorigen Fassung · Großansicht | [Graphite](m11-changes-detail.png) | [m11-changes-detail.html](m11-changes-detail.html) | 3597 |
| Changes von Ilya Corrin, Vergleich mit der vorigen Fassung · Großansicht | [Paper](m11-changes-paper-detail.png) | [m11-changes-paper-detail.html](m11-changes-paper-detail.html) | 3597 |
| Geretteter Text im Vergleich mit dem aktuellen, Herkunft nach Restore | [Graphite](m11-revisions.png) | [m11-revisions.html](m11-revisions.html) | 1000 |
| Geretteter Text im Vergleich mit dem aktuellen, Herkunft nach Restore · Großansicht | [Graphite](m11-revisions-detail.png) | [m11-revisions-detail.html](m11-revisions-detail.html) | 4289 |
| Seitenleiste mit und ohne Favorites sowie ohne Canon Status | [Graphite](m11-sidebar.png) | [m11-sidebar.html](m11-sidebar.html) | 814 |
| Seitenleiste mit und ohne Favorites sowie ohne Canon Status | [Paper](m11-sidebar-paper.png) | [m11-sidebar-paper.html](m11-sidebar-paper.html) | 814 |
| Seitenleiste mit und ohne Favorites sowie ohne Canon Status · Großansicht | [Graphite](m11-sidebar-detail.png) | [m11-sidebar-detail.html](m11-sidebar-detail.html) | 5396 |
| Seitenleiste mit und ohne Favorites sowie ohne Canon Status · Großansicht | [Paper](m11-sidebar-paper-detail.png) | [m11-sidebar-paper-detail.html](m11-sidebar-paper-detail.html) | 5396 |
| Schalter und Auswahl der Markierung in Appearance | [Graphite](m11-appearance.png) | [m11-appearance.html](m11-appearance.html) | 897 |

Die Seiten nutzen [gemeinsame Beispieldaten und Bausteine](m11.js) und [Stile](m11.css). Für eine neue Aufnahme die Höhe aus der Tabelle verwenden, z. B. `bash scripts/xvfb.sh node scripts/draft-shot.mjs docs/entwuerfe/m11-marks.html 1668`.

### Neue Muster

- Beim Klick bekommt die Punktlinie den Akzent. Der Cursor bleibt im Wort. **Im Popup ist nichts vorausgewählt.** Enter verlinkt erst, wenn man vorher mit den Pfeiltasten ein Ziel gewählt hat. Sonst schließt Enter wie jedes Weiterschreiben das Popup.
- „Change text…“ und „Use entry name“ ergänzen das bestehende Rechtsklick-Menü direkt unter „Open“. „Use entry name“ erscheint nur bei eigenem Text. Die Eingabe nutzt das kleine Formular der Web Links (`link-card-form`), mit „Text for <Name>“ über dem Feld.
- „Not linked“ übernimmt den Pfeil von „Mentioned in“. Der Ausschnitt hebt den ersten Treffer pro Text wie in der Suche hervor. Bei einer Sperre stehen Schloss und Autor neben den Aktionen. Nur „Link“ ist dann gesperrt.
- Unter „Changes“ wählt man links eine Textfassung. Rechts sind hinzugefügte Wörter unterstrichen und entfernte durchgestrichen, beide leicht hinterlegt. Das gilt auch für eine ganze Mention. Tarin ersetzt „Kael Varos“ durch „Kael Corrin“. Die dünne Linie unter „Port Vale“ zeigt eine unveränderte Mention.
- **Eigene Farben für Hinzugefügt und Entfernt.** `--change-added` und `--change-removed` hängen nicht an der Akzentfarbe. Sie stehen seit M11.5 pro Theme in `design/tokens.json`, die Entwürfe nutzen weiter ihre Kopie in [m11.css](m11.css). Der Hintergrund unterscheidet hinzugefügten Text von Web Links.
- In schmalen Fenstern wird die Liste schmaler (38 %, höchstens `width-popover`), beide Spalten bleiben nebeneinander. Untereinander stünde der Vergleich weit unter der angeklickten Zeile.
- Im [Beispiel zu „Restore“](m11-revisions.png) hat Mara den Text vom 12. Dezember wiederhergestellt. „Restored from …“ nennt die Herkunft. Alle früheren Änderungen bleiben sichtbar. Ausgewählt ist Tarins geretteter Text („Not applied“). „Compare with current“ vergleicht ihn mit Maras wiederhergestelltem Text. „Restore“ würde Tarins Text übernehmen.
- Unter dem Canon-Status-Filter ist etwas Abstand (`space-3`), damit er ohne Favorites nicht wie ein Entry Type wirkt.
- „Link suggestions“ steht unter „Editor“ in Appearance und ist anfangs an. Der Schalter gilt pro Autor für die Markierungen und die Liste „Not linked“. Darunter wählt „Suggestion style“ die Markierung, jeder Knopf trägt seine eigene. Ist der Schalter aus, sind die drei Knöpfe gesperrt.

### Abweichungen

Die Bilder zu Markierung, Popup, Mention Text, „Not linked“, Seitenleiste und Appearance vergrößern Ausschnitte für die Freigabe am Handy. Changes steht im Programmfenster. Die Großansichten zeigen dessen Spalten untereinander, im Programm stehen sie immer nebeneinander. Bei Appearance ist nur der Abschnitt mit den Schaltern abgebildet. Theme und Akzentfarbe bleiben darüber. Die Trennlinie unter Atlas übernimmt die Abstände der Linie unter Favorites.

## M12.0 Canon Status

Vorschläge für [#228](https://github.com/0le-292/builderr/issues/228) nach der [Spec](../specs/m12-canon-status.md). Die Seiten teilen sich [Beispieldaten und Bausteine](m12.js) sowie [Stile](m12.css). Alle Bilder sind mit der Standardhöhe von `scripts/draft-shot.mjs` aufgenommen.

| Bild | Quelle | Ansicht |
|---|---|---|
| [entry](m12-entry.png) | [HTML](m12-entry.html) | Ilya Corrin mit Draft, gemischter Seitenleiste und grauer Connection zu Mira |
| [menu](m12-menu.png) | [HTML](m12-menu.html) | Auswahl am Namen mit allen vier Werten |
| [plain](m12-plain.png) | [HTML](m12-plain.html) | Listenabzeichen aus, Draft am Namen und Discarded bei der Connection bleiben |
| [filter](m12-filter.png) | [HTML](m12-filter.html) | Seitenleiste auf Idea und Draft gefiltert |
| [search](m12-search.png) | [HTML](m12-search.html) | Suche nach Corrin |
| [switcher](m12-switcher.png) | [HTML](m12-switcher.html) | Quick Switcher mit Treffern für Corrin |
| [world](m12-world.png) | [HTML](m12-world.html) | Weltweite Einstellung und Startwert Draft |
| [appearance](m12-appearance.png) | [HTML](m12-appearance.html) | Persönliche Listenoptionen unter Appearance |
| [dashboard](m12-dashboard.png) | [HTML](m12-dashboard.html) | Not canon yet nach letzter Änderung und Canon Status unter Recently edited |
| [dashboard-customize](m12-dashboard-customize.png) | [HTML](m12-dashboard-customize.html) | Not canon yet in Customize |
| [entry-paper](m12-entry-paper.png) | [HTML](m12-entry-paper.html) | Paper mit gemischter Seitenleiste und Connections |
| [menu-paper](m12-menu-paper.png) | [HTML](m12-menu-paper.html) | Paper mit offener Auswahl |
| [plain-paper](m12-plain-paper.png) | [HTML](m12-plain-paper.html) | Paper ohne Abzeichen in der Seitenleiste |
| [themes](m12-themes.png) | [HTML](m12-themes.html) | Alle vier Abzeichen und Listen in den sechs Themes |

### Neue Muster

- Rechts neben dem Namen steht der Status als kleiner Button mit Pfeil. Der ganze Button öffnet die Einfachauswahl. Bei langen Namen folgt er dem Textumbruch. Das Menü öffnet sich direkt darunter. Fehlt unten Platz, öffnet es sich darüber. Am rechten Rand rückt es nach links. Der Haken zeigt den aktuellen Wert. In Listen entfällt der Pfeil und Canon bleibt ohne Abzeichen. Die Schrift benennt den Wert auch ohne Farbe. Die vier Farbvariablen im Entwurf verwenden Brass, Lapis, Verdigris und gedämpfte Schrift aus dem Design System.
- Der Filter unter Atlas zeigt die Auswahl in der Seitenleiste. Mehrere Häkchen sind möglich. Im Beispiel bleiben Harlan und Ilya sichtbar.
- Die persönlichen Listenoptionen stehen unter „Lists“. Ohne Abzeichen bleibt Mira grau. Unter „Relations“ behält Mira das Abzeichen gemäß Spec. Linienart und Farbe zeigen weiterhin die Gewissheit der Verbindung.
- „Not canon yet“ folgt auf „Recently edited“. Im Beispiel steht Ilya vor Harlan, weil ihr Eintrag zuletzt geändert wurde.

## M10.0 Atlas

[Issue #112](https://github.com/0le-292/builderr/issues/112) · [Spec, User Stories 1–22](../specs/m10-atlas.md) · [ADR 0009](../adr/0009-maps-gehoeren-zu-places-marker-sind-keine-verbindungen.md)

Die fünfzehn Entwürfe zeigen Kethra Reach. Die HTML-Seiten teilen sich [Aufbau und Beispieldaten](m10-atlas.js), [Stile](m10-atlas.css) und eine [Reliefzeichnung](m10-relief.js). Die beiden Beispielbilder haben dieselbe Küste. Die hellere Karte ist ein eigenes Beispiel für Paper. Ein Theme-Wechsel im Programm lässt das Bild des Autors unverändert. Deshalb zeigen zwei Entwürfe das helle Bild auch unter Graphite und Chalk.

| Ansicht | Bild | Quelltext |
|---|---|---|
| Kethra IV in Graphite mit markiertem Port Vale | [PNG](m10-atlas.png) | [HTML](m10-atlas.html) |
| Alle zwölf Marker bei „Fit to view“ | [PNG](m10-overview.png) | [HTML](m10-overview.html) |
| Derselbe Ausschnitt in Paper auf hellem Kartenbild | [PNG](m10-paper.png) | [HTML](m10-paper.html) |
| Graphite auf hellem Kartenbild | [PNG](m10-light-map.png) | [HTML](m10-light-map.html) |
| Chalk auf hellem Kartenbild | [PNG](m10-chalk.png) | [HTML](m10-chalk.html) |
| Drei Marker an einer Stelle bei „Fit to view“, Liste im Seitenteil | [PNG](m10-stack.png) | [HTML](m10-stack.html) |
| „All maps“ mit allen vier Karten der World | [PNG](m10-maps.png) | [HTML](m10-maps.html) |
| Port Vale nach dem Klick auf den Marker | [PNG](m10-marker.png) | [HTML](m10-marker.html) |
| „Not on map yet“ mit drei Orten und „Add marker…“ | [PNG](m10-places.png) | [HTML](m10-places.html) |
| Atlas einer World ohne Karten | [PNG](m10-empty.png) | [HTML](m10-empty.html) |
| Port Vale mit eigener Karte | [PNG](m10-place.png) | [HTML](m10-place.html) |
| Port Vale vor dem Anlegen der Stadtkarte | [PNG](m10-add.png) | [HTML](m10-add.html) |
| Bild für Port Vale ablegen oder auswählen | [PNG](m10-drop.png) | [HTML](m10-drop.html) |
| „Replace image“ und „Remove map“ | [PNG](m10-actions.png) | [HTML](m10-actions.html) |
| Rückfrage für Kethra IV mit zwölf Markern | [PNG](m10-remove.png) | [HTML](m10-remove.html) |

### Neue Muster

- **Pfad und Auswahl.** Im Pfad stehen nur übergeordnete Orte mit Karte. Deshalb folgt Port Vale direkt auf Kethra IV, obwohl die Stadt in der Ashfall Region liegt. „All maps“ zeigt sämtliche Karten der World in alphabetischer Reihenfolge, auch ohne Marker auf einer anderen Karte.
- **Marker.** Die Mitte des Kreises gibt die Position an. Das Typ-Symbol und der Name liegen auf deckenden Flächen. Der Akzentring kennzeichnet die Auswahl. Hinter dem Ring liegt ein schmales Band in der Flächenfarbe des Themes, damit er auf hellen und dunklen Bildern sichtbar bleibt. Ein kleines Kartensymbol oben rechts am Kreis zeigt eine eigene Karte. Es sitzt am Kreis und nicht am Namen, damit es auch bei „Fit to view“ ohne Namen zu sehen ist. „The Lane Wars“ endete 50189 GZ und erscheint deshalb blasser. Orte behalten ihre Farbe.
- **Zoom.** „Fit to view“ passt das ganze Bild in die verfügbare Breite und Höhe ein. Die Prozentanzeige folgt der tatsächlichen Bildgröße. Symbol und Schrift bleiben gleich groß. Ab 100 % stehen die Namen bei den Markern, soweit sie sich nicht überdecken. Darunter bleibt nur der Name der Auswahl stehen. Beim Überfahren oder Tastaturfokus erscheint der jeweilige Name zusätzlich. Der Tastaturfokus erhält einen eigenen Ring, auch auf der Auswahl. Das lässt sich in der HTML-Übersicht ausprobieren.
- **Gruppen.** Überdecken sich die Kreise mehrerer Marker bei der aktuellen Zoomstufe, steht nur einer davon auf der Karte, links daneben die Zahl der übrigen („+2“). Sichtbar bleibt zuerst die Auswahl, dann Orte mit eigener Karte, dann andere Orte, dann alle übrigen Einträge, bei Gleichstand der zuletzt geänderte Marker. Ein Klick auf die Gruppe öffnet rechts „3 markers here“ mit allen Einträgen und „Zoom in“. Ein Klick auf einen Eintrag der Liste wählt seinen Marker aus. Beispiel: Kael Corrin und die Free Vale Front stehen neben Port Vale. Bei „Fit to view“ bilden sie eine Gruppe, bei 100 % stehen sie getrennt. Ihre Namen bleiben dann ausgeblendet, weil sie den Namen von Port Vale überdecken würden, und erscheinen beim Überfahren.
- **Klick und Doppelklick.** „Show on map“ hebt Port Vale auf Kethra IV hervor. Ein Klick auf den Marker öffnet rechts die Vorschau. „Open“ führt zum Eintrag, „Map“ zur Stadtkarte. Ein Doppelklick öffnet die eigene Karte oder, wenn sie fehlt, den Eintrag. Auf der Ortsseite steht „Map“ (bzw. „+ Add map“) direkt neben „Network“, weil beide eine eigene Ansicht dieses Orts öffnen. „Show on timeline“ und „Show on map“ folgen danach, weil sie den Ort in einer anderen Ansicht suchen.
- **„Show on map“.** Die Aktion steht auf der Eintragsseite und im Kontextmenü des Eintrags. Bei mehreren Treffern gewinnt die tiefste Karte im Ortsbaum, bei Gleichstand der zuletzt geänderte Marker. Ohne Treffer erscheint „Not on any map yet“. Auch vor dem Anlegen der Stadtkarte hat Port Vale schon einen Marker auf Kethra IV.
- **Marker setzen.** Ashfall Region, Blackglass Reach und Halcyon Gate liegen bei der Present direkt in Kethra IV und haben dort noch keinen Marker. Die Griffe zeigen, dass sich die Orte auf die Karte ziehen lassen. „Add marker…“ durchsucht alle Einträge. Nach der Auswahl legt ein Klick auf die Karte die Position fest. Zum Verschieben zieht man den Marker, zum Entfernen öffnet man per Rechtsklick sein Menü. Beide Schritte lassen sich rückgängig machen. Ein Marker ändert keine Verbindungen.
- **Kartenbild.** „+ Add map“ auf der Ortsseite führt zur leeren Fläche des Orts. Dort lässt sich eine Datei ablegen oder über „Choose file…“ auswählen. Das Menü neben „Fit to view“ enthält die Aktionen für das Bild. „Remove map“ zählt alle Marker auf dieser Karte, auch außerhalb des Ausschnitts.

### Abweichungen und Freigabe

Keine Abweichungen von der Spec. Kael Corrin und die Free Vale Front ersetzen Cinderbank und Neri Asko, damit Kethra IV weiter zwölf Marker hat. Die festen Maße von 2400 × 1735 gelten nur für die Beispielzeichnung. Kethra Sector ergänzt für den geforderten Pfad die bisherige Beispielwelt. „The Lane Wars“ stammt aus dem Timeline-Entwurf für M8.2.

Zur Freigabe bitte insbesondere die Beschriftung beim Herauszoomen und die Unterscheidung zwischen „Map“ und „Show on map“ prüfen.

**Überdeckte Marker (entschieden von Ole, 18.12.2026):** Überdecken sich Marker bei der aktuellen Zoomstufe, bilden sie eine Gruppe mit Zahl.

**Freigegeben von Ole am 18.12.2026.** Claude hat die Muster oben mit der Spec und den Routen aus M10.1 abgeglichen und keinen Widerspruch gefunden. Was die Ansicht vom Server braucht, liefert M10.1: das Kartensymbol über `MapMarker.hasMap`, das Verblassen über `timeSpan` und die Present, die Reihenfolge in Gruppen über `baseType`, `hasMap` und `updatedAt`, Pfad und „Not on map yet“ aus dem Place Tree zusammen mit `/maps`.

## M8.2 Themes und Theme-Auswahl

Die Entwürfe für [Issue #88](https://github.com/0le-292/builderr/issues/88) verwenden in allen sechs Themes denselben Ausschnitt von Port Vale. Die Eintragsseite zeigt ein Inline Image, Typ-Icons, ein Gerücht und einen für den Entwurf ergänzten Streitfall. Die Timeline in Paper zeigt Schraffur, die gestrichelte Kante eines unbekannten Endes und den Pfeil bis zur Present.

| Ansicht | Bild | Quelltext |
|---|---|---|
| Theme-Auswahl in Graphite | [PNG](m8-theme-picker.png) | [HTML](m8-theme-picker.html) |
| Theme-Auswahl in Paper | [PNG](m8-theme-picker-paper.png) | [HTML](m8-theme-picker-paper.html) |
| Port Vale in Graphite | [PNG](m8-themes-graphite.png) | [HTML](m8-themes-graphite.html) |
| Port Vale in Zinc | [PNG](m8-themes-zinc.png) | [HTML](m8-themes-zinc.html) |
| Port Vale in Ink | [PNG](m8-themes-ink.png) | [HTML](m8-themes-ink.html) |
| Port Vale in Ember | [PNG](m8-themes-ember.png) | [HTML](m8-themes-ember.html) |
| Port Vale in Paper | [PNG](m8-themes-paper.png) | [HTML](m8-themes-paper.html) |
| Port Vale in Chalk | [PNG](m8-themes-chalk.png) | [HTML](m8-themes-chalk.html) |
| Timeline in Paper | [PNG](m8-timeline-paper.png) | [HTML](m8-timeline-paper.html) |

**Neues Muster.** Sechs gleich große Theme-Knöpfe in zwei Reihen mit je drei Farbpunkten für Hintergrund, Fläche und Akzent. Der Akzentrahmen markiert die Auswahl. Zinc in Graphite und Chalk in Paper zeigen den Zustand beim Überfahren. „Theme default“ eröffnet die Akzentreihe. Lapis behält als Farbpunkt seinen Originalwert. In Paper und Chalk bekommt der Rahmen denselben dunkleren Blauton wie Akzenttext.

Die abweichenden Farbwerte stehen oben in den jeweiligen HTML-Seiten. Die Freigabe und der Widerspruchs-Check durch Claude stehen vor M8.3 an.

## M8.0 `/unslop-ui`-Vorschläge

Elf einzelne Änderungen für Eintragsseite, Dashboard und Settings → General, jede mit Vorher-Bild (`m8-unslop-vorher-*.png`), Nachher-Entwurf (`m8-unslop-<nr>.html` und `.png`) und Kästchen für die Entscheidung: [m8-unslop.md](m8-unslop.md). Dazu je ein Gesamtbild pro Bildschirm (`m8-unslop-alle-*.png`). Anders als die übrigen Entwürfe sind diese Seiten ein Schnappschuss der echten Oberfläche plus Vorschlags-CSS (Begründung in der Liste unter „Abweichungen“).

## M7.0 Dashboard & Appearance

Entwürfe für [Issue #70](https://github.com/0le-292/builderr/issues/70) nach der [M7-Spec](../specs/m7-dashboard-appearance.md). Alle Bilder sind 1440 px breit. Kethra Reach liefert die Beispiel-Einträge. Die Änderungen, Lücken und Aktivitätstage der beiden Beispiel-Autoren sind für die Entwürfe gesetzt.

### Dashboard

Variante A gibt dem Activity Calendar die ganze Breite. Darunter stehen Recently edited links und Who’s Here sowie Needs Work rechts. Variante B stellt Recently edited direkt unter den Seitentitel. Die Kennzahlen und die übrigen Bereiche stehen in einer festen rechten Spalte.

| Zustand | A · Kalender über die ganze Breite | B · Änderungen links |
|---|---|---|
| Server World mit Edit Lock und Kalender-Tooltip | [PNG](m7-dashboard-a.png) · [HTML](m7-dashboard-a.html) | [PNG](m7-dashboard-b.png) · [HTML](m7-dashboard-b.html) |
| Customize offen, Needs Work ausgeblendet | [PNG](m7-dashboard-a-customize.png) · [HTML](m7-dashboard-a-customize.html) | [PNG](m7-dashboard-b-customize.png) · [HTML](m7-dashboard-b-customize.html) |
| Local World ohne Who’s Here | [PNG](m7-dashboard-a-local.png) · [HTML](m7-dashboard-a-local.html) | [PNG](m7-dashboard-b-local.png) · [HTML](m7-dashboard-b-local.html) |
| Server World mit „Only you right now“ | [PNG](m7-dashboard-a-alone.png) · [HTML](m7-dashboard-a-alone.html) | [PNG](m7-dashboard-b-alone.png) · [HTML](m7-dashboard-b-alone.html) |
| Leere Local World | [PNG](m7-dashboard-a-empty.png) · [HTML](m7-dashboard-a-empty.html) | [PNG](m7-dashboard-b-empty.png) · [HTML](m7-dashboard-b-empty.html) |

Die gefüllten Ansichten zeigen je 20 zusammengefasste Änderungen mit „Show more“. Needs Work ist in diesen Beispielen aktiviert. Die offene Customize-Liste zeigt die Voreinstellung mit Needs Work aus. Die vier aktiven Kalenderstufen zeigen die Zahl unterschiedlicher bearbeiteter Einträge. Im Tooltip steht die Zahl je Autor.

### Appearance in Settings → General

| Zustand | Bild | HTML |
|---|---|---|
| Graphite mit eigener Farbe, Hex-Feld und Hinweis zur Lesbarkeit | [PNG](m7-appearance.png) | [HTML](m7-appearance.html) |
| Ink mit Brass, sichtbar bis in die Titelleiste | [PNG](m7-appearance-2.png) | [HTML](m7-appearance-2.html) |

**Neue Muster.** Der Activity Calendar verwendet ein Wochenraster mit einer gemeinsamen Farbskala und einem Tooltip pro Tag. Unter Appearance wählt jedes der sechs benannten Farbfelder direkt die jeweilige Farbe aus. Das siebte Feld ist der Einstieg in die System-Farbauswahl. Bei eigener Farbe steht das Hex-Feld darunter.

**Abweichungen.** Der Tooltip und der Hinweis zur Lesbarkeit sind als feste Zustände gezeichnet. Die HTML-Entwürfe zeigen Beispielwerte für die Akzent-Töne. Die Berechnung und der System-Farbwähler folgen in M7.3.

**Freigabe (14.12.2026).** Der Nutzer hat **Dashboard B** gewählt. Variante A bleibt nur als Vergleich im Ordner. In Settings → General stehen Version, Auto-update und „Check for updates“ oben, Appearance folgt darunter nach einer Trennlinie. Die beiden Appearance-Bilder sind entsprechend neu aufgenommen.

**Widerspruchs-Check (Claude).** Keine Widersprüche zur Spec, die den Bau blockieren. Vorgaben für M7.2 und M7.3:

- **Who’s Here ohne Edit Lock.** Der Entwurf zeigt nur „Tarin Sol is editing Ilya Corrin“. Nach User Story 14 erscheint auch ein Autor, der die World offen hat, ohne einen Eintrag zu sperren. Dann steht nur der Writer Name in der Zeile, ohne „is editing“ und ohne Schloss. Mehrere Autoren stehen untereinander.
- **Needs Work** ist in den gefüllten Bildern sichtbar, die Voreinstellung bleibt aber „aus“ (User Story 17–19, Customize-Bild).
- **Customize-Liste** darf beim Öffnen den Umschalter des Kalenders überdecken, sie schließt bei Klick daneben und mit `Esc`.
- **Eigene Farbe.** Ist „Custom“ ausgewählt, zeigt das siebte Feld die gewählte Farbe statt des Plus-Zeichens. Das Plus steht nur, solange noch keine eigene Farbe gewählt wurde.

## M6.0 Server-Modus

Entwürfe für [Issue #48](https://github.com/0le-292/builderr/issues/48) nach der [M6-Spec](../specs/m6-server-modus.md). Jedes Bild zeigt einen Zustand mit Beispieldaten im Thema Graphite.

### Startbildschirm und Welt-Menüs

| Zustand | Bild | HTML |
|---|---|---|
| My worlds ohne verbundenen Server | [PNG](m6-my-worlds-local.png) | [HTML](m6-my-worlds-local.html) |
| My worlds mit lokalen und Server-Welten | [PNG](m6-my-worlds-server.png) | [HTML](m6-my-worlds-server.html) |
| Startbildschirm bei nicht erreichbarem Server | [PNG](m6-my-worlds-unreachable.png) | [HTML](m6-my-worlds-unreachable.html) |
| Verschobene lokale Welt und ihr Server-Original | [PNG](m6-my-worlds-moved.png) | [HTML](m6-my-worlds-moved.html) |
| Menü der lokalen Welt mit „Upload to server…“ | [PNG](m6-menu-local.png) | [HTML](m6-menu-local.html) |
| Menü der Server-Welt für den Owner | [PNG](m6-menu-owner.png) | [HTML](m6-menu-owner.html) |
| Menü der Server-Welt für ein Member | [PNG](m6-menu-member.png) | [HTML](m6-menu-member.html) |

### Verbinden und Serverkonto

| Zustand | Bild | HTML |
|---|---|---|
| Server-Adresse eingeben | [PNG](m6-connect-address.png) | [HTML](m6-connect-address.html) |
| Fehlermeldung im Adressschritt | [PNG](m6-connect-unreachable.png) | [HTML](m6-connect-unreachable.html) |
| Anmelden mit E-Mail und Passwort | [PNG](m6-sign-in.png) | [HTML](m6-sign-in.html) |
| Falsche E-Mail oder falsches Passwort | [PNG](m6-sign-in-error.png) | [HTML](m6-sign-in-error.html) |
| Registrierung mit vorgeschlagenem Writer Name | [PNG](m6-register.png) | [HTML](m6-register.html) |
| Registrierung mit bereits verwendeter E-Mail | [PNG](m6-register-email.png) | [HTML](m6-register-email.html) |
| Writer Name ändern oder vom Server abmelden | [PNG](m6-server-account.png) | [HTML](m6-server-account.html) |
| Versionshinweis für einen zu alten Server | [PNG](m6-server-needs-update.png) | [HTML](m6-server-needs-update.html) |
| Versionshinweis für eine zu alte Builderr-Version | [PNG](m6-please-update-builderr.png) | [HTML](m6-please-update-builderr.html) |

### Welten anlegen und hochladen

| Zustand | Bild | HTML |
|---|---|---|
| Welt anlegen ohne verbundenen Server | [PNG](m6-create-no-server.png) | [HTML](m6-create-no-server.html) |
| Welt lokal anlegen mit verbundenem Server | [PNG](m6-create-local.png) | [HTML](m6-create-local.html) |
| Welt auf dem Server anlegen | [PNG](m6-create-on-server.png) | [HTML](m6-create-on-server.html) |
| Zwei Namen zuordnen und einen Namen stehen lassen | [PNG](m6-upload-map.png) | [HTML](m6-upload-map.html) |
| Fortschritt beim Hochladen | [PNG](m6-upload-progress.png) | [HTML](m6-upload-progress.html) |
| Ergebnis mit Wechsel zur Server-Welt | [PNG](m6-upload-finished.png) | [HTML](m6-upload-finished.html) |
| Fehler beim Hochladen mit erneutem Versuch | [PNG](m6-upload-failed.png) | [HTML](m6-upload-failed.html) |

### Members

| Zustand | Bild | HTML |
|---|---|---|
| Owner, vorhandene Members und Suche | [PNG](m6-members.png) | [HTML](m6-members.html) |
| Gefundenes Konto hinzufügen | [PNG](m6-members-search.png) | [HTML](m6-members-search.html) |
| Entfernen eines Members bestätigen | [PNG](m6-members-remove.png) | [HTML](m6-members-remove.html) |
| Aktualisierte Liste nach dem Entfernen | [PNG](m6-members-removed.png) | [HTML](m6-members-removed.html) |

### Bearbeitungssperre und Verbindung

| Zustand | Bild | HTML |
|---|---|---|
| Fremd gesperrter Eintrag mit „Take over“ | [PNG](m6-entry-locked.png) | [HTML](m6-entry-locked.html) |
| Eintrag nach der Übernahme durch den anderen Autor | [PNG](m6-entry-taken-over.png) | [HTML](m6-entry-taken-over.html) |
| Geöffnete lokale Welt nach dem Verschieben | [PNG](m6-entry-moved.png) | [HTML](m6-entry-moved.html) |
| Sync Status „Saved“ | [PNG](m6-sync-saved.png) | [HTML](m6-sync-saved.html) |
| Sync Status „Saving…“ | [PNG](m6-sync-saving.png) | [HTML](m6-sync-saving.html) |
| Sync Status „No connection“ und weiterhin offener Text | [PNG](m6-sync-offline.png) | [HTML](m6-sync-offline.html) |
| Nachfrage beim Schließen mit ungespeichertem Text | [PNG](m6-sync-close.png) | [HTML](m6-sync-close.html) |
| Konflikt nach Wiederverbindung mit „Copy“ für die eigene Fassung | [PNG](m6-sync-revision.png) | [HTML](m6-sync-revision.html) |

### Neue Muster

- **My worlds.** Eine Welt öffnet sich über ihren Namen. Das Menü rechts hat einen eigenen Knopf. Lokale Welten behalten den Ordnerpfad. Server-Welten zeigen Server und Owner. Die verschobene lokale Welt bleibt in der Liste, zeigt ihren neuen Ort und öffnet sich zum Lesen. Das Server-Original steht als eigener Eintrag daneben.
- **Serverkonto.** Nach der Adresse öffnet sich „Sign in“ mit einem Wechsel zu „Create account“. Nach dem Verbinden ist „Server account“ am Startbildschirm der Ort für Writer Name und Abmelden. „Writing as Mara“ am Start bleibt der lokale Name. In der Server-Welt steht „Writing as Mara Vale“.
- **Ziel und Autorenzuordnung.** „Location“ im Anlegen-Dialog wechselt zwischen Rechner und Server. Beim Hochladen steht für jeden bisherigen Namen die Zuordnung in derselben Zeile. „Keep as name“ bleibt ausdrücklich auswählbar.
- **Members.** Ein gefundener Account erscheint mit „Add member“ direkt unter der Suche. Die bestehende Liste bleibt sichtbar. Entfernen braucht eine Bestätigung, weil der Account danach den Zugriff verliert.
- **Edit Lock und Sync Status.** Der Hinweis unter dem Eintragskopf hält den Text sichtbar und nennt den anderen Autor. „Take over“ ist rot umrandet. Bei einer Bearbeitungssperre bleibt „Add relation“ verfügbar. Der Sync Status sitzt unter dem Autorennamen in der Seitenleiste. Ohne Verbindung steht dort, welche Änderungen warten müssen.
- **Wiederverbindung.** Wenn der andere Autor den Eintrag inzwischen geändert hat, zeigt die Seite dessen aktuellen Stand und bietet „Copy“ für den eigenen, als Fassung geretteten Text an. Wenn sich der Eintrag zwischenzeitlich nicht geändert hat, führt das normale Speichern zurück zu „Saved“. Die beiden Zustände nutzen dieselbe Position unten links.

### Abweichungen und offene Prüfungen

- Die Nachfrage beim Schließen zeigt den bestehenden Wortlaut der beiden Aktionen in einem Builderr-Dialog. Das echte Programm nutzt dafür bisher einen Systemdialog. M6.5 kann den Systemdialog weiterverwenden und den Grund „No connection“ im Hinweistext nennen.
- Die Platzierung von „Server account“ und der Wiederverbindungs-Hinweis mit „Copy“ stehen zur Freigabe. Der Widerspruchs-Check durch Claude und die Freigabe des Nutzers folgen vor dem Bau.

## Neue Muster in M5.2

- **Titelleiste.** Die Zeile nutzt die Seitenfläche des Presets. Welt-Menü und Verlauf stehen links, die Suche in der Mitte, Seitenaktionen und Fensterknöpfe rechts. Unter 1152 px erscheint „Writing mode“ als Symbol mit Tooltip, auch die Suche wird schmaler. Gestrichelte Rahmen markieren nur im Entwurf die Zugflächen bei 900 px. Auf dem Startbildschirm erscheinen die Fensterknöpfe in der Leiste. „Settings“ wandert von der Seitenleiste ins Welt-Menü.
- **Papierkorb.** Neben dem Namen stehen die relative Löschzeit mit genauem Datum als Tooltip und der Autor. „Restore“ und „Delete forever“ sind in der Liste und in der neuen Leseansicht erreichbar. Beide Ansichten führen zur gleichen Löschbestätigung. Die Leseprobe zeigt mit „Dockmaster Rell“ eine graue Erwähnung eines früher endgültig gelöschten Eintrags. Die Papierkorb-Einträge sind fiktiv.
- **Bilder.** Das Entry Image nutzt bis zur Höhe einer Spaltenbreite die rechte Spalte. Hochformat bleibt vollständig und steht mittig. „+ Add image“ folgt auf Fields, Place overview und Relations. Inline Images beginnen links auf einer eigenen Zeile und belegen ein Drittel, zwei Drittel oder die ganze Textbreite. Die Größenauswahl steht am ausgewählten Bild. Beim Ziehen ist die ganze rechte Spalte hervorgehoben, im Text markiert eine Linie die Einfügestelle. „Adding image…“ belegt während der Verarbeitung den Platz des Bildes. Die vier Motive aus Kethra Reach wurden für die Entwürfe erzeugt.
- **Große Ansicht.** Das Bild nutzt das Fenster bis auf einen Rand und behält sein Seitenverhältnis. Beide Bildarten teilen sich diese Ansicht mit `Esc` und Schließen. Beim Entry Image steht der Eintragsname in der Leiste, beim Inline Image die Bildunterschrift, falls vorhanden.
- **Updates.** Das Welt-Menü hält den Hinweis mit Version und „Restart now“ bereit. Auf dem Startbildschirm erscheint bei einem bereiten Update „Restart to update“, sonst „Check for updates“. Im Erfolgsdialog scrollt bei langen Release-Notizen nur die Liste. Die Beispiele verwenden vorhandene PR-Titel und Titel der geplanten Bau-Issues. Titel mit „Entwürfe“ entfallen in den Release-Notizen.

## timeline.dc.html

Die Timeline für M3. Was gilt:

- Kopfbereich: Titel „Timeline“, daneben klein „Present 50214 GZ“. Rechts das Feld „Highlighted: Name“ mit Knopf zum Aufheben und die Zoom-Knöpfe.
- Darunter eine Legende: Known (voller Balken), Uncertain (Schraffur), Until the present (Balken mit Pfeil bis zur Present-Linie), Unknown end (Schraffur mit gestrichelter Kante), Single date (kurzer Strich).
- Zeitachse: links eine feste Namensspalte (300 px), die beim waagerechten Scrollen stehen bleibt. Oben eine feste Leiste mit „Collapse all“ / „Expand all“ und der Achsenbeschriftung. Senkrechte Hilfslinien je Achsenstrich. Rechts der Present-Linie ist die Fläche abgedunkelt (`surface-sunken`).
- Gruppen mit Pfeil, Name und Anzahl. Eingeklappt zeigt eine Gruppe ihre Balken klein in einer Zeile. Ausgeklappt eine Zeile pro Ding: links Name (mit Typ-Symbol) und Zeitangabe als Text, rechts die Balken. Verbindungen zeigen vorne die Gewissheit.
- Hervorgehobene Zeilen sind in der Akzentfarbe statt in `time-span`.
- Ziehen mit der Maus verschiebt in beide Richtungen; beim Öffnen und beim Zoomwechsel steht die Present im Blick.
- Unten der Bereich „Undated“ mit Anzahl und Einträgen als Kärtchen.

Was **nicht** gilt (in der Befragung zu M3 geändert, siehe `docs/specs/m3-zeit.md`):

- Die Reiter oben (Entries / Timeline / Family tree / Network) gibt es nicht. Die Timeline öffnet man über die Seitenleiste.
- Kein Ziehen aus „Undated“ auf die Timeline; der Hinweistext dazu entfällt.
- Zoom-Knöpfe: zusätzlich „Fit all“, außerdem stufenloser Zoom mit `Ctrl` + Mausrad.
- Es gibt vier Gruppen: Events, Lifespans, Organizations & States, Relations. Dazu der Schalter „Hide uncertain“.

## eintragsseite.dc.html

Die Eintragsseite (gebaut in M1/M2). Für M3 wichtig: In der Liste der Verbindungen steht der Zeitraum klein hinter dem Namen (`span`, z. B. „50185 GZ – today“), unsichere Zeiträume gedämpft. Die Zeitangabe des Eintrags (dort noch als Feld „Born“) steht in M3 stattdessen als eigener Block oben in der rechten Spalte, über den Feldern (ADR 0007).

## stammbaum.dc.html

Ersetzt durch [stammbaum.html](stammbaum.html). Bis zur Freigabe bleibt das [ursprüngliche Bild aus M0](https://github.com/0le-292/builderr/blob/8909d5453430d3304a0b3f10298735c3389638d8/docs/entwuerfe/stammbaum.png) die Referenz. Das [Probestück aus M4.0](stammbaum-probe.png) dokumentiert den Nachbau aus #68.

## Neue Muster in M4.1

- **Family tree und Structure.** Beide Seiten nutzen den Kopf des Netzes. Links stehen zwei Regler mit dem Namen vor den Knöpfen und der Zahl zwischen „−“ und „+“. Im Stammbaum heißen sie „Ancestors“ und „Descendants“. In Structure heißen sie für States und Organizations „Above“ und „Below“. Beim Überfahren erklären die Knöpfe ihre Wirkung. Bei 0 ist die Zahl gedämpft, wie in `structure-2.html`. Die Legende steht rechts in derselben Zeile. Die Linienart zeigt die Gewissheit. Eine Gerüchtlinie trägt zusätzlich „Rumor“. Worte und Ring kennzeichnen die Art der Verbindung. Beim Überfahren eines Kästchens färben sich seine Linien in der Akzentfarbe. Ein Rahmen markiert den Start-Eintrag, eine hellere Fläche das ausgewählte Kästchen in Structure.
- **Place tree.** Eine eingerückte Ortszeile hat einen eigenen Pfeil zum Aufklappen. Der Name öffnet den Eintrag. Bestehende Seitenleistenzeilen liefern Farbe, Höhe und Auswahlzustand.
- **Place overview und Structure-Seitenteil.** Vorhandene Verbindungszeilen zeigen bei Bedarf die Herkunft neben dem Namen, etwa „in Ashfall Region“ und „via Kethra IV“. Historische und geerbte Zeilen nutzen gedämpfte Farben. Die Ortsübersicht steht nach den Feldern in der rechten Spalte. In Structure steht das Seitenteil neben der Zeichnung, solange ein Kästchen ausgewählt ist.

## Offene Fragen und Abweichungen

| Entwurf | Offene Frage | Abweichung und Grund |
|---|---|---|
| Family tree | Sind die Elternlinien zu Ilya in der neuen Zeichnung eindeutig? | Die Paarzeiträume stehen mittig über den Verbindungslinien. Die waagerechten Positionen und der eigene Anschluss der gestrichelten Gerüchtlinie sind für dieses Bild von Hand gesetzt. |
| Kethra IV | Ortsbaum und Ortsübersicht freigegeben. | Das größere Bild zeigt auch die Lebensformen und die Kontrolle weiter unten. Die Verschiebung der Station ist im Text und ihre Lage bei der Present im Ortsbaum sichtbar. |
| Port Vale | Ortsbaum und Ortsübersicht freigegeben. | Das Bild endet nach der Ortsübersicht. Es zeigt auch die frühere Kontrolle durch das Varn Protectorate, weil derselbe Zeitraum auf Kethra IV steht und laut Spec ebenfalls geerbt wird. |
| Structure | Seitenteil freigegeben. Sind die beiden Linien zur Joint Border Authority gut zu verfolgen? | Die waagerechten Positionen und die Spur zwischen Kethran Navy und Varn Protectorate sind von Hand gesetzt. Das Zusatzbild zeigt beide Linien in der Akzentfarbe. Im Kasten steht der Existence-Zeitraum auf einer Zeile. |

## M13.0 Server Settings und „Can read“

Vorschläge für [#257](https://github.com/0le-292/builderr/issues/257) nach der [Spec](../specs/m13-server-verwaltung.md). Die [Review-Hinweise](https://github.com/0le-292/builderr/pull/264#issuecomment-8068614220) sind eingearbeitet. Nachprüfung und Freigabe stehen aus. Die statischen Seiten teilen sich [Beispieldaten und Bausteine](m13.js) sowie [Stile](m13.css). Die Ausschnitte zeigen dieselben Ansichten fürs Handy.

| Bild | Detail | Quelle | Ansicht |
|---|---|---|---|
| [start](m13-start.png) | [Ausschnitt](m13-start-detail.png) | [HTML](m13-start.html) | Start mit eingeklapptem „Recently deleted“ |
| [start-open](m13-start-open.png) | [Ausschnitt](m13-start-open-detail.png) | [HTML](m13-start-open.html) | Restzeit und Wiederherstellung |
| [start-menu](m13-start-menu.png) | [Ausschnitt](m13-start-menu-detail.png) | [HTML](m13-start-menu.html) | Menü der Serverwelt unter „My worlds“ |
| [worlds](m13-worlds.png) | [Ausschnitt](m13-worlds-detail.png) | [HTML](m13-worlds.html) | Worlds mit offenem Menü und gelöschter Welt |
| [worlds-closed](m13-worlds-closed.png) | [Ausschnitt](m13-worlds-closed-detail.png) | [HTML](m13-worlds-closed.html) | Beide Listen ohne Menü samt Restzeit und „Restore“ |
| [delete](m13-delete.png) | [Ausschnitt](m13-delete-detail.png) | [HTML](m13-delete.html) | Löschen nach Eingabe des Namens |
| [delete-no-local](m13-delete-no-local.png) | [Ausschnitt](m13-delete-no-local-detail.png) | [HTML](m13-delete-no-local.html) | Löschen ohne lokale Moved World |
| [members](m13-members.png) | [Ausschnitt](m13-members-detail.png) | [HTML](m13-members.html) | Schreib- und Leserechte der Mitglieder |
| [members-closed](m13-members-closed.png) | [Ausschnitt](m13-members-closed-detail.png) | [HTML](m13-members-closed.html) | Members einschließlich deaktiviertem Konto ohne offenes Menü |
| [choose-owner](m13-choose-owner.png) | [Ausschnitt](m13-choose-owner-detail.png) | [HTML](m13-choose-owner.html) | Aktive Konten für die Übergabe auswählen |
| [owner](m13-owner.png) | [Ausschnitt](m13-owner-detail.png) | [HTML](m13-owner.html) | Bestätigung der Übergabe |
| [accounts](m13-accounts.png) | [Ausschnitt](m13-accounts-detail.png) | [HTML](m13-accounts.html) | Rechte, letzter Admin, Registrierung und deaktiviertes Konto |
| [accounts-closed](m13-accounts-closed.png) | [Ausschnitt](m13-accounts-closed-detail.png) | [HTML](m13-accounts-closed.html) | Konten ohne Menü, Hinweis für den letzten Admin |
| [deactivate](m13-deactivate.png) | [Ausschnitt](m13-deactivate-detail.png) | [HTML](m13-deactivate.html) | Deaktivierung bestätigen |
| [blocked](m13-blocked.png) | [Ausschnitt](m13-blocked-detail.png) | [HTML](m13-blocked.html) | Deaktivierung durch eigene Welten verhindert |
| [sign-in](m13-sign-in.png) | [Ausschnitt](m13-sign-in-detail.png) | [HTML](m13-sign-in.html) | Anmeldung bei geschlossener Registrierung |
| [account](m13-account.png) | [Ausschnitt](m13-account-detail.png) | [HTML](m13-account.html) | Serverkonto |
| [change-password](m13-change-password.png) | [Ausschnitt](m13-change-password-detail.png) | [HTML](m13-change-password.html) | Eigenes Passwort ändern |
| [reset](m13-reset.png) | [Ausschnitt](m13-reset-detail.png) | [HTML](m13-reset.html) | Zurücksetzen bestätigen |
| [temporary](m13-temporary.png) | [Ausschnitt](m13-temporary-detail.png) | [HTML](m13-temporary.html) | Einmalige Anzeige des vorläufigen Passworts |
| [set-password](m13-set-password.png) | [Ausschnitt](m13-set-password-detail.png) | [HTML](m13-set-password.html) | Pflichtwechsel nach der Anmeldung |
| [backups](m13-backups.png) | [Ausschnitt](m13-backups-detail.png) | [HTML](m13-backups.html) | Letzter Erfolg und vorhandene Sicherungen |
| [backups-failed](m13-backups-failed.png) | [Ausschnitt](m13-backups-failed-detail.png) | [HTML](m13-backups-failed.html) | Fehlgeschlagene Sicherung |
| [backups-running](m13-backups-running.png) | [Ausschnitt](m13-backups-running-detail.png) | [HTML](m13-backups-running.html) | Laufende Sicherung |
| [entry](m13-entry.png) | [Ausschnitt](m13-entry-detail.png) | [HTML](m13-entry.html) | Eintrag mit Favorit und festem Status |
| [entry-menu](m13-entry-menu.png) | [Ausschnitt](m13-entry-menu-detail.png) | [HTML](m13-entry-menu.html) | „Changes“ als einzige Aktion im Eintragsmenü |
| [atlas](m13-atlas.png) | [Ausschnitt](m13-atlas-detail.png) | [HTML](m13-atlas.html) | Atlas mit Navigation und Zoom |
| [atlas-places](m13-atlas-places.png) | [Ausschnitt](m13-atlas-places-detail.png) | [HTML](m13-atlas-places.html) | „Not on map yet“ als reine Leseliste |
| [settings](m13-settings.png) | [Ausschnitt](m13-settings-detail.png) | [HTML](m13-settings.html) | Welteinstellungen als Werte |
| [downgrade](m13-downgrade.png) | [Ausschnitt](m13-downgrade-detail.png) | [HTML](m13-downgrade.html) | Wechsel von „Can edit“ zu „Can read“ mit ungespeichertem Text |
| [access-lost](m13-access-lost.png) | [Ausschnitt](m13-access-lost-detail.png) | [HTML](m13-access-lost.html) | Zugriff entzogen und ungespeicherten Text kopieren |
| [worlds-paper](m13-worlds-paper.png) | [Ausschnitt](m13-worlds-paper-detail.png) | [HTML](m13-worlds-paper.html) | Worlds |
| [worlds-closed-paper](m13-worlds-closed-paper.png) | [Ausschnitt](m13-worlds-closed-paper-detail.png) | [HTML](m13-worlds-closed-paper.html) | Worlds ohne Menü |
| [delete-paper](m13-delete-paper.png) | [Ausschnitt](m13-delete-paper-detail.png) | [HTML](m13-delete-paper.html) | Löschen |
| [entry-paper](m13-entry-paper.png) | [Ausschnitt](m13-entry-paper-detail.png) | [HTML](m13-entry-paper.html) | Eintrag |
| [atlas-paper](m13-atlas-paper.png) | [Ausschnitt](m13-atlas-paper-detail.png) | [HTML](m13-atlas-paper.html) | Atlas |
| [settings-paper](m13-settings-paper.png) | [Ausschnitt](m13-settings-paper-detail.png) | [HTML](m13-settings-paper.html) | Welteinstellungen |

### Weltmenü unter „My worlds“

| Recht | Sichtbare Aktionen |
|---|---|
| Owner oder Server Admin | Download as ZIP, Members…, Make owner…, Delete… |
| Can edit | Nur Download as ZIP |
| Can read | Keine Aktionen. Auch der Menüknopf „…“ entfällt. |

„Server settings“ erscheint nur für Admins. „Recently deleted“ erscheint nur bei eigenen gelöschten Welten und ist zunächst eingeklappt.

Beim Löschen ist „Download as ZIP“ immer verfügbar. Der separate Hinweis auf die veraltete, schreibgeschützte Moved World erscheint nur, wenn sie auf diesem Rechner liegt. Die Bilder zeigen den bereits richtig eingegebenen Namen. Erst dann ist „Delete world“ aktiv.

„Make owner…“ an einer Welt führt über [die Suche](m13-choose-owner.png) zur [Bestätigung](m13-owner.png). Zur Wahl stehen aktive Konten außer dem aktuellen Owner. Bei einem aktiven Member ist die Person bereits gewählt, daher folgt direkt die Bestätigung. Der bisherige Owner erhält „Can edit“. Deaktivierte Members wie Sen Rook bleiben mit „Deactivated“ sichtbar und können entfernt werden. „Make owner…“ entfällt bei ihnen.

### Hinweise bei geändertem Zugriff

In diesen vier Fällen schließt sich die Welt. Der Startbildschirm zeigt den Grund. Wenn Text ungespeichert ist, folgt wie in [access-lost](m13-access-lost.png) der Zusatz „Copy your unsaved text before you dismiss this message.“ mit auswählbarem Text und „Copy text“.

| Anlass | Titel | Erklärung |
|---|---|---|
| Zugriff entzogen | You no longer have access to Kethra Reach | Your access to Kethra Reach on Kethra Hub was removed. |
| Welt gelöscht | Kethra Reach was deleted | The owner or a server admin can restore this world on Kethra Hub within 30 days. |
| Konto deaktiviert | Your account was deactivated | Contact a server admin to reactivate your account on Kethra Hub. |
| Abgemeldet, etwa nach einem Passwort-Reset | You were signed out of Kethra Hub | Sign in again to open your worlds on this server. |

Beim [Wechsel von „Can edit“ zu „Can read“](m13-downgrade.png) bleibt die Welt offen. Bis zum Schließen des Hinweises lässt sich ungespeicherter Text kopieren. Der Hinweis wechselt danach zu „You can read this world“.

Leser behalten Favoriten, „Writing mode“, „Changes“, „Writing as …“ und den Sync-Status. „Not on map yet“ zeigt die Orte ohne Ziehen und Hinzufügen. In den World Settings zeigen **General**, **Types and templates**, **Relations**, **Place kinds** und **Organization categories** ausschließlich Werte, ohne Knöpfe zum Ändern.

### Neue Muster

- Die drei Serverbereiche teilen sich das Settings-Layout mit der Serverauswahl oben. Die Menüs öffnen unter ihrem Knopf. Die Mitgliederliste scrollt bei Bedarf und lässt unter der letzten Zeile Platz für das offene Menü.
- Eine Trennlinie setzt „Delete…“, „Deactivate…“ und „Remove“ von den übrigen Menüpunkten ab. Nur „Delete…“ ist rot, unabhängig von seiner Position. Die Nachfrage nennt die betroffene Welt oder Person und beschreibt die Folgen.
- Bei gesperrter Registrierung bietet „Sign in“ nur „Back“ und „Sign in“. Nach einem Reset ist das vorläufige Passwort einmal sichtbar. Das neue Passwort muss sich vom bisherigen unterscheiden.

### Abweichungen

- Der Startbereich ist um `--width-field-label` breiter als in M6, damit alle fünf Aktionen bei voller Fensterbreite in eine Zeile passen.
- Die Liste der Sicherungen ist fürs Bild gekürzt. Sie zeigt drei tägliche Sicherungen von standardmäßig 14. Die letzten drei manuellen Sicherungen werden separat aufbewahrt.
- Beim Wechsel zu „Can read“ mit ungespeichertem Text zeigt der Sync-Status „Unsaved text“, damit „Saved“ keine erfolgreiche Speicherung dieses Textes suggeriert.
- Keine inhaltlichen Abweichungen von der Spec. Die Oberfläche entsteht nach Freigabe in #260 und #261.

Aufnahme mit `bash scripts/xvfb.sh node scripts/draft-shot.mjs docs/entwuerfe/m13-<name>.html <Höhe>`. Höhe 1240 bei downgrade, 1040 bei allen entry-, atlas- und settings-Ansichten in beiden Themes, 820 bei accounts, accounts-closed, blocked, deactivate, reset, temporary, access-lost, beiden members- und allen backups-Ansichten, sonst 720.
