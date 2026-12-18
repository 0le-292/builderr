# Maps gehören zu Places, Markers sind keine Verbindungen

Ab M10 kann jeder **Place** genau eine **Map** haben, ein austauschbares Bild. Auf der **Map** stehen **Markers**, die auf beliebige **Entries** zeigen. Zeigt ein **Marker** auf einen **Place** mit eigener **Map**, führt er zu dieser **Map**. So entsteht der Weg Sektor → System → Planet → Stadt ohne eigene Verknüpfung. Ein **Marker** sagt nur, wo ein **Entry** im Bild liegt. Er legt nie eine **Relation** an, ändert keine und löscht keine.

## Considered Options

- **Map als eigener Entry** (neuer **Base Type** „Map“): frei für jeden Gegenstand, aber jeder Ort gäbe es doppelt, als Planet und als „Karte von Kethra IV“, und die Verbindung zwischen beiden müssten die Autoren selbst pflegen. Der Weg von Karte zu Karte bräuchte eine eigene Verknüpfung pro **Marker**.
- **Maps außerhalb der Entries** mit eigener Kartenliste im Atlas: am freiesten, aber ohne Bezug zu **Place Tree**, Suche, **Trash** und **Change Log**, die alle an **Entries** hängen.
- **Marker legt „located in“ an:** bequem für Orte, aber falsch für **Markers** von Characters, Events oder Wracks, und Verschieben oder Löschen eines **Markers** würde ungewollt die Welt ändern.

## Consequences

- Nur **Places** haben **Maps**. Ein Decksplan eines Vehicle oder mehrere Karten pro Ort (Kartenchronik) brauchen später eine Erweiterung, etwa mehrere **Maps** pro **Place** oder **Maps** an weiteren **Base Types**. Die Tabelle `map` ist dafür über `place_id` angelegt und müsste dann umgebaut werden.
- **Maps** und **Markers** erben das Verhalten von **Entries**: **Trash** blendet sie aus, **Delete Forever** löscht sie, das **Change Log** schreibt sie beim **Place** der **Map**.
- Damit nichts doppelt gepflegt wird, schlägt der Atlas mit „Not on map yet“ die Orte vor, die laut „located in“ direkt im Ort liegen. Die Wahrheit über die Lage bleibt die **Relation**, die **Map** ist nur ihre Darstellung im Bild.
