# Entwürfe

Die ersten drei sind Kopien aus der Design-Fläche „Worldbuilding – Entwürfe“ (Issue #2, freigegeben am 02.12.2026). Sie liegen hier, damit auch Coding-Agenten ohne Zugriff auf die Design-Fläche (Codex) sie lesen können. **Ab M4 entstehen Entwürfe direkt hier** als HTML-Seite plus Bild, gebaut mit dem Design System unter `design/system/`. Wie das geht: [design/system/ENTWUERFE.md](../../design/system/ENTWUERFE.md).

Zu jedem Entwurf gibt es ein Bild im Farbthema Graphite, 1440 px breit. Bei den älteren Bildern aus der Design-Fläche gilt der Stand vom 02.12.2026 mit den unten aufgeführten Änderungen. Die Entwürfe aus M4.1 zeigen Beispieldaten aus Kethra Reach. Für Structure gibt es ein zusätzliches Bild mit hervorgehobenen Linien.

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
