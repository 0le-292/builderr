# Spec M10 Atlas

Spec für Meilenstein **M10 Atlas**. Ergebnis der Befragung vom 18.12.2026 (Claude-Sitzung „grill-with-docs“, vier Runden, Grundlage: Issue #1 „Worldbuilder nach dem MVP“, Abschnitt Atlas). Spec-Issue #111. Gebaut wird in den Teil-Issues M10.0–M10.4 (#112–#116) auf dem Branch `m10`. **Der Branch zweigt erst von `main` ab, wenn M9 gemergt und der VPS-Stack neu bereitgestellt ist**, weil M9 die Welt-Datei ändert (Migration 13) und M10 auch. Nur M10.0 (Entwürfe, keine Datenbank) darf vorher laufen. Begriffe siehe `GLOSSARY.md` (Map, Marker, Atlas, Not on map yet, Place, Place Kind, Image File, Edit Lock, Change Log, Trash, Delete Forever, Present), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001, 0007, 0008 und neu **ADR 0009**).

## Problem Statement

- **Die Welt hat keinen Raum.** Orte stehen als Liste und als Place Tree im Programm, aber niemand sieht, *wo* etwas liegt: welche Planeten nah beieinander sind, wo im Sektor die Grenze verläuft, wo auf dem Planeten die Hauptstadt liegt.
- **Eigene Karten liegen außerhalb.** Sternenkarten, Planetenkarten und Stadtpläne, die die Autoren zeichnen oder erzeugen, haben heute nur als Entry Image oder Inline Image Platz. Dort lassen sich weder Orte darauf markieren noch von einer Karte zur nächsten springen.

## Solution

Jeder **Place** kann eine **Map** haben, ein austauschbares Bild. Auf jeder Map setzen die Autoren **Markers**, die auf Einträge zeigen. Zeigt ein Marker auf einen Place mit eigener Map, führt ein Doppelklick dorthin, so entsteht der Weg Sektor → System → Planet → Stadt ohne extra Verknüpfung. Der **Atlas** zeigt eine Map über die ganze Fläche und ist über die Seitenleiste und über „Map“ auf jeder Ortsseite erreichbar. Marker sind nur Positionen im Bild, keine **Relations** (ADR 0009).

**Fertig, wenn:**
- In Kethra Reach führt der Doppelklick auf Marker von der Sektor-Map über die System-Map und die Planeten-Map bis zur Stadt-Map.
- Nach „Replace image“ auf einer Map stehen alle Marker an derselben relativen Stelle im neuen Bild. Ein Marker lässt sich verschieben, und die neue Stelle bleibt nach einem Neustart erhalten.
- „Not on map yet“ zeigt die Orte direkt im Ort ohne Marker, und einer lässt sich auf die Map ziehen. „Show on map“ springt von einer Eintragsseite zum Marker.
- Ein Place mit Map im Trash nimmt seine Map und die Marker, die auf ihn zeigen, mit. Restore bringt alles zurück.
- Auf dem Test-Server sieht der zweite Autor einen neu gesetzten Marker ohne Neuladen, und die Änderung erscheint auf seinem Dashboard unter „Recently edited“.

## Arbeitsweise in M10

Wie bei M7–M9: **Codex** macht Entwürfe, Bau-Issues, Testwelt und Klick-Liste, **Claude** macht Befragung, Spec, Widerspruchs-Check der Entwürfe und das Abschluss-Review. M10.1 geht nach der Regel „Speichern/Datenverlust“ an **Claude**. Neue Ansichten erst als Entwurf, den der Nutzer freigibt.

| Teil | Inhalt | Wer | Datenbank | Blockiert von |
|---|---|---|---|---|
| M10.0 (#112) | Entwürfe: Atlas mit Markern, Seitenteil, Pfad, Map-Auswahl, „Not on map yet“, leere Ortsseite mit „+ Add map“ | Codex | nein | – (darf vor dem M9-Merge laufen) |
| M10.1 (#113) | Maps und Markers speichern: Welt-Datei, Kartenfassung, Server-Routen, Trash, Delete Forever, Change Log, Edit Lock, Live Connection, Undo | Claude | **ja** (zuerst) | M9-Merge |
| M10.2 (#114) | Atlas-Ansicht: Map zeigen, Zoom, Pfad, Map-Auswahl, Markers setzen/verschieben/löschen, Klick/Doppelklick, „Not on map yet“, „Add marker…“ | Codex | nein | M10.0 (Freigabe), M10.1 |
| M10.3 (#115) | Anbindung: Seitenleiste, „Map“/„+ Add map“ auf der Ortsseite, „Show on map“, „Remove map“ mit Undo, blassere Marker, Dashboard | Codex | nein | M10.2 |
| M10.4 (#116) | Testwelt mit vier Maps, Klick-Liste, Screenshots, Roadmap | Codex | nein | M10.3 |

Danach: Codex-Review über `m10`, Abschluss-Review durch Claude, Abnahme durch den Nutzer (lokal und auf dem Test-Server zu zweit).

## User Stories

**Map anlegen und pflegen**

1. Als Autor möchte ich einem **Place** eine Map geben, über „+ Add map“ auf seiner Seite oder per Ziehen einer Bilddatei in den leeren Atlas dieses Orts.
2. Als Autor möchte ich PNG, JPG, WebP und GIF bis 100 MB verwenden, genau wie bei anderen Bildern.
3. Als Autor möchte ich das Bild einer Map über „Replace image“ austauschen, und alle Markers bleiben an derselben relativen Stelle im Bild (z. B. 34 % von links, 61 % von oben).
4. Als Autor möchte ich eine Map über „Remove map“ entfernen. Das Programm fragt vorher „Remove map and its 12 markers?“, und ich kann es rückgängig machen.
5. Als Autor möchte ich, dass jeder Place höchstens eine Map hat.
6. Als Autor möchte ich auch sehr große Kartenbilder (z. B. 15.000 × 15.000 Pixel) verwenden, ohne dass das Programm ruckelt oder abstürzt.

**Markers**

7. Als Autor möchte ich einen Marker setzen, indem ich einen Ort aus „Not on map yet“ auf die Map ziehe.
8. Als Autor möchte ich über „Add marker…“ einen beliebigen Entry suchen (auch Characters, Events, Vehicles oder Orte von weiter unten) und an der gewählten Stelle als Marker setzen.
9. Als Autor möchte ich einen Marker per Ziehen verschieben und über das Rechtsklick-Menü entfernen, beides mit Undo.
10. Als Autor möchte ich, dass ein Entry auf derselben Map höchstens einen Marker hat. Auf verschiedenen Maps darf er je einen haben.
11. Als Autor möchte ich, dass das Setzen, Verschieben oder Entfernen eines Markers nie eine **Relation** anlegt, ändert oder löscht.
12. Als Autor möchte ich in „Not on map yet“ die Places sehen, die bei der **Present** direkt „located in“ diesem Ort liegen und noch keinen Marker auf dieser Map haben. Tiefer liegende Orte gehören auf die tieferen Maps.

**Atlas ansehen**

13. Als Autor möchte ich den **Atlas** über die Seitenleiste (unter Timeline) öffnen. Er zeigt die zuletzt geöffnete Map oder, beim ersten Mal, die Map des obersten Place mit Map.
14. Als Autor möchte ich auf jeder Ortsseite mit Map einen Knopf „Map“ haben, der den Atlas mit dieser Map öffnet, so wie „Network“ das Netz öffnet.
15. Als Autor möchte ich oben einen Pfad der übergeordneten Orte mit eigener Map sehen (Kethra Sector › Kethra System › Kethra IV) und jeden davon anklicken können.
16. Als Autor möchte ich über eine Auswahl jede Map der World erreichen, auch solche ohne Marker auf einer übergeordneten Map.
17. Als Autor möchte ich die Map zoomen und verschieben, bedient wie im Netz und im Family Tree, von „ganzes Bild passt ins Fenster“ bis etwa zur doppelten Bildgröße.
18. Als Autor möchte ich mit einem Klick auf einen Marker rechts ein schmales Seitenteil sehen: Name, Typ, Entry Image, die ersten Zeilen Text und „Open“.
19. Als Autor möchte ich mit einem Doppelklick auf einen Marker die Map dieses Orts öffnen, oder den Entry, wenn er keine Map hat.
20. Als Autor möchte ich, dass jede geöffnete Map ein eigener Schritt im Verlauf ist, damit Zurück und Vor (auch die Maus-Seitentasten) funktionieren.
21. Als Autor möchte ich, dass Markers von Characters, Organizations, States und Events, deren Lifespan, Existence oder Zeitraum vor der Present endet, blasser erscheinen.

**Von überall zur Map**

22. Als Autor möchte ich auf jeder Eintragsseite und im Rechtsklick-Menü eines Entry „Show on map“ haben. Es öffnet die Map mit dem Marker dieses Entry und hebt ihn hervor. Gibt es mehrere, nimmt es den Marker auf der Map, die im Place Tree am tiefsten liegt. Ohne Marker erscheint „Not on any map yet“.

**Zusammenarbeit und Sicherheit**

23. Als Autor einer Server World möchte ich, dass „Add map“, „Replace image“ und „Remove map“ eine **Edit Lock** auf den Place nehmen, genau wie das Entry Image.
24. Als Autor möchte ich Markers setzen, verschieben und entfernen können, auch wenn der andere Autor gerade am Text dieses Orts schreibt. Markers sperren nicht.
25. Als Autor möchte ich Änderungen des anderen an Maps und Markers ohne Neuladen sehen.
26. Als Autor möchte ich, dass Änderungen an Maps und Markers im **Change Log** beim Place stehen, dem die Map gehört, und damit unter „Recently edited“ und im Activity Calendar erscheinen.
27. Als Autor möchte ich, dass ein Place im **Trash** seine Map und alle Markers, die auf ihn zeigen, ausblendet, und dass Restore alles zurückbringt. Ein Entry im Trash verschwindet als Marker von allen Maps und kommt mit Restore zurück.
28. Als Autor möchte ich, dass **Delete Forever** die Map des Place mit allen Markers darauf löscht und alle Markers, die auf ihn zeigen. Die Bilddatei bleibt im Welt-Ordner.
29. Als Autor möchte ich, dass Maps beim Hochladen, Herunterladen als ZIP und in der Sicherung automatisch dabei sind.

## Implementation Decisions

**Welt-Datei (M10.1, Migration 14)**

- Neue Tabelle `map`: `place_id` (Primärschlüssel, verweist auf `entry`, also eine Map pro Place), `image_id` (verweist auf `image_file`), dazu `created_by`/`created_at`/`updated_by`/`updated_at` mit Autoren-Kennung (ADR 0008).
- Neue Tabelle `marker`: `id`, `map_place_id` (verweist auf `map`), `entry_id` (verweist auf `entry`), `x` und `y` als Anteil an Breite und Höhe des Bildes (0 bis 1, `REAL`), Autor und Zeitpunkt. Eindeutig über `(map_place_id, entry_id)`.
- Nur Entries mit Base Type `place` (auch eigene Typen auf Place) dürfen eine Map haben. Der Server prüft das, nicht nur die Oberfläche.
- `change_log.kind` bekommt den Wert `map`. Weil SQLite eine bestehende `CHECK`-Bedingung nicht ändern kann, baut die Migration die Tabelle `change_log` mit allen Zeilen neu auf. Das muss im Test mit einer gefüllten Welt-Datei aus M9 geprüft werden. `ChangeKind` in `src/shared/change-log.ts` und die Dashboard-Arten wachsen mit.
- Die Migration gilt für lokale Worlds und den Server gleich. Hochladen baut ältere Welt-Dateien wie bisher um.

**Kartenfassung (M10.1)**

- Beim Speichern eines Bildes als Map erzeugt der Server zusätzlich zur vorhandenen Vorschau (1600 px) eine **Kartenfassung**: höchstens 8192 px an der längsten Seite, WebP, im Welt-Ordner neben der Vorschau (z. B. `images/map/<id>`). Ist das Original kleiner, wird nicht vergrößert. Das Original bleibt unverändert.
- Fehlt die Kartenfassung (z. B. Bild als Map aus einer älteren Kopie), erzeugt der Server sie beim ersten Abruf nach.
- Die Kartenfassung wandert wie die Vorschau mit Hochladen, Herunterladen und Sicherung mit. Wird sie dort nicht mitgenommen, erzeugt der Server sie nach (siehe oben).

**Server (M10.1)**

- Routen zum Lesen (alle Maps der World mit Place und Anzahl Markers, eine Map mit ihren Markers samt Name, Typ und Zeitangabe des Entry, Markers eines Entry für „Show on map“) und zum Ändern (Map anlegen, Bild ersetzen, Map entfernen, Marker anlegen, verschieben, entfernen). Alle Regeln im Server.
- **Edit Lock:** Anlegen, Ersetzen und Entfernen einer Map verlangen die Edit Lock auf den Place, wie das Entry Image. Marker-Änderungen verlangen keine. Wer zuletzt speichert, gewinnt.
- **Live Connection:** Jede Änderung an Maps und Markers wird wie Relation-Änderungen an die anderen Programme gemeldet.
- **Change Log:** Jede Änderung schreibt eine Zeile `map` mit `entry_id` = Place der Map, an derselben Stelle wie „zuletzt geändert“. Das Dashboard fasst sie wie andere Arten zusammen. „Zuletzt geändert“ des Place wird mitgesetzt, der Entry hinter einem Marker nicht.
- **Undo:** „Remove map“ (mit allen Markers), Marker entfernen und Marker verschieben sind je ein Undo-Schritt im vorhandenen Undo-Weg.
- **Trash:** Keine Daten werden gelöscht. Lesen blendet Maps von Places im Trash und Markers von Entries im Trash aus. Restore braucht deshalb keine eigene Logik.
- **Delete Forever:** löscht die Zeile in `map` des Place samt Markers darauf und alle Markers mit `entry_id` dieses Entry, in derselben Transaktion. `image_file` bleibt (Regel aus M5).
- **AI Access** liest Maps und Markers nicht.

**Atlas (M10.2, M10.3)**

- Eigene Seite wie Netz und Family Tree, eigener Schritt im Verlauf (Map-Place als Parameter). Zoom und Verschieben über die vorhandenen Diagramm-Bausteine (`ui/diagram-zoom.ts`, `ui/DiagramControls.tsx`).
- Herausgezoomt zeigt der Atlas die Vorschau, ab etwa 100 % Bildschirmgröße die Kartenfassung. Größter Zoom: doppelte Größe der Kartenfassung.
- Marker-Lage wird beim Setzen und Verschieben als Anteil am Bild gespeichert, nie in Pixeln.
- Aussehen der Markers, Beschriftung, Verhalten beim Herauszoomen, Seitenteil, Pfad und Auswahl legt der freigegebene Entwurf aus M10.0 fest (`docs/entwuerfe/`). Farben, Abstände und Schriften nur aus dem Design System, Texte nur aus der Sprachdatei. Alle sechs Themes müssen lesbar sein, auch Paper und Chalk über hellen Kartenbildern.
- **Blasser:** gleiche Regel wie „Ended“ bei Relations, angewandt auf Lifespan, Existence und Event-Zeitraum. Places verblassen nie (sie haben keine Zeitangabe, ADR 0007).
- **„Show on map“:** „am tiefsten im Place Tree“ = der Map-Place mit den meisten übergeordneten Orten über „located in“ bei der Present. Bei Gleichstand der zuletzt geänderte Marker.
- Atlas ohne Maps in der World: leerer Zustand mit kurzem Hinweis, dass Maps auf der Seite eines Place angelegt werden.

**Testwelt (M10.4)**

- Kethra Reach bekommt vier einfache, selbst erzeugte Kartenbilder (keine Bilder aus dem Netz): Sektor, System, Planet, Stadt, mit Markers entlang dieser Kette. Mindestens ein Kartenbild ist größer als 8192 px, damit die Kartenfassung geprüft wird. Ein zweites Bild für den Bildwechsel liegt der Klick-Liste bei.

## Testing Decisions

- **Schnelle Tests (M10.1):** Migration 14 auf einer gefüllten Welt-Datei aus M9 (Change Log bleibt vollständig, `map` erlaubt), eine Map pro Place, Map nur bei Place, ein Marker pro Entry und Map, Lage bleibt nach Bildwechsel gleich, Edit Lock bei Map-Änderungen ja und bei Markers nein, Change Log `map` beim richtigen Entry, Trash blendet aus und Restore bringt zurück, Delete Forever löscht Map und Markers in beide Richtungen und behält `image_file`, keine Relation entsteht oder verschwindet, Kartenfassung höchstens 8192 px und Original unverändert, Nacherzeugen der Kartenfassung, Undo für Remove map.
- **Schnelle Tests (M10.2, M10.3):** „Not on map yet“ (nur direkt darin, bei der Present, ohne Marker auf dieser Map), Auswahl von „Show on map“ bei mehreren Markers, Regel für blassere Markers.
- **Screenshots:** Atlas mit Markers in Graphite und Paper, Seitenteil, Pfad, Map-Auswahl, „Not on map yet“, leerer Atlas, Ortsseite mit „Map“ und „+ Add map“, Rückfrage „Remove map…“, blasser Marker, Dashboard-Zeile.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.
- **Abnahme durch den Nutzer** mit der Klick-Liste `docs/abnahme/m10.md`, lokal und auf dem Test-Server zu zweit.

## Out of Scope

Vorgemerkt unter „Später“ in der Roadmap:

- Kartenchronik: mehrere Maps pro Place (politisch, physisch, nach Datum), Marker mit Zeitraum.
- Flächen, Linien und Grenzen auf der Map.
- Maps an anderen Base Types (z. B. Decksplan eines Vehicle).
- Existence für Places (eigene Idee, auch für die Timeline nützlich, würde ADR 0007 ändern).
- Kacheln für Bilder über 8192 px Kartenfassung hinaus.
- Maps und Markers über AI Access.
- Entfernungen, Routen, Maßstab.

## Further Notes

- Entscheidungen des Nutzers in der Befragung: M10 ist der Atlas; eine Map gehört zu genau einem Place (eine pro Place); Markers sind nur Positionen und legen nie Relations an; kein Zeitraum an Markers, blasser nur bei Einträgen mit Zeitangabe; Abnahme nur in Kethra Reach (Sektor → System → Planet → Stadt), kein Fantasy-Fall; Atlas in der Seitenleiste und „Map“ auf der Ortsseite; Klick zeigt Seitenteil, Doppelklick geht tiefer; Map-Bild sperrt, Markers nicht; ein Marker pro Entry und Map, nur Punkte; „Show on map“ wie „Show on timeline“; Kartenfassung bis 8192 px; Trash und Delete Forever wie bei allem anderen; „Remove map“ mit Anzahl und Undo; „Not on map yet“ nur direkt darin; Change Log beim Place der Map; AI Access ohne Maps.
- Korrigiert in der Befragung: Places haben keine Zeitangabe (ADR 0007), deshalb verblassen sie nicht.
- #110 (Owner/Remove im Members-Fenster) gehört nicht zu M10 und wird als kleiner Fix auf `main` erledigt.
- Glossar: **Map**, **Marker**, **Atlas**, **Not on map yet** neu, **Change Log** um Maps ergänzt.
- ADR 0009: Maps gehören zu Places, Markers sind keine Relations.
