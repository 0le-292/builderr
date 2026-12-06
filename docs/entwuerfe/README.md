# Freigegebene Entwürfe

Die ersten drei sind Kopien aus der Design-Fläche „Worldbuilding – Entwürfe“ (Issue #2, freigegeben am 02.12.2026). Sie liegen hier, damit auch Coding-Agenten ohne Zugriff auf die Design-Fläche (Codex) sie lesen können. **Ab M4 entstehen Entwürfe direkt hier** als HTML-Seite plus Bild, gebaut mit dem Design System unter `design/system/`. Wie das geht: [design/system/ENTWUERFE.md](../../design/system/ENTWUERFE.md).

**Zu jedem Entwurf gibt es ein Bild** (`*.png`, Farbthema Graphite, 1440 px breit), aufgenommen am 06.12.2026 aus der Design-Fläche. **Das Bild zeigt, wie es aussehen soll**; der Quelltext daneben hilft nur beim Nachschlagen von Einzelheiten. Das Bild zeigt den Stand vom 02.12.2026: Was unten unter „Was **nicht** gilt“ steht, ist auch auf dem Bild noch zu sehen und trotzdem nicht zu bauen. Beispieldaten (Namen, Jahreszahlen) sind nur Beispiele.

| Bild | Quelltext | Für |
|---|---|---|
| `eintragsseite.png` | `eintragsseite.dc.html` | Eintragsseite (M1/M2, Zeitblock in M3) |
| `timeline.png` | `timeline.dc.html` | Timeline (M3) |
| `stammbaum.png` | `stammbaum.dc.html` | Stammbaum (M4) |

Die Dateien sind Quelltext der Design-Fläche, kein lauffähiger Programmcode. Sie verweisen auf Bausteine (`Worldbuilding.Button`, `Worldbuilding.EntryLink`, `Worldbuilding.CertaintyMark` …), die es im Programm unter `src/renderer/src/ui/` gibt. Maßgeblich für Farben, Abstände und Schriften sind immer `design/tokens.json` und die vorhandenen Bausteine, nie feste Werte aus diesen Dateien.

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

Der Stammbaum aus M0. In der Befragung zu M4 (06.12.2026, `docs/specs/m4-spezialansichten.md`) geändert: keine Reiter oben; „Hide uncertain“ statt „Show rumors“; Kopfzeile mit „+“/„−“ getrennt für Generationen nach oben und unten; alle Ehen einer Person, beendete blasser; „sibling of“ ohne gemeinsame Eltern als Klammer-Linie. Wird in M4.1 (#69) durch `stammbaum.html` ersetzt. Bis dahin dient er als Vorlage für das Probestück M4.0 (#68), dort ausnahmsweise genau wie im Bild.
