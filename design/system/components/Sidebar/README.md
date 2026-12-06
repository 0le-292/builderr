# Sidebar

Linke Leiste: Welt-Umschalter, Suche, Einträge nach Typ gruppiert, unten Papierkorb und Einstellungen.

- Hintergrund `surface-sunken`, rechts eine Haarlinie `line`, Breite `width-sidebar`.
- Zeilen `size-row` hoch, Abstand 0, Ecken `radius-md`. Ausgewählter Eintrag: `surface-active` und `ink`, ohne Akzentfarbe.
- Typ-Icons in der Farbe ihrer Familie (`type-*`), Zahlen rechtsbündig in `ink-muted`, tabellarische Ziffern.
- Eigene Typen erscheinen unter ihrem Grundtyp, mit dessen Icon und Farbe.
- Der Verbraucher liefert: Weltname, Abschnitte mit Zählern und Einträgen, alle Texte aus der Sprachdatei.
- **Favorites** stehen ganz oben, über den Typen: Kopfzeile mit Stern, darunter die Einträge mit Typ-Icon. Favoriten gehören dem jeweiligen Autor; ohne Favoriten fällt der Abschnitt weg.
- Die Liste scrollt in einer `wb-scroll`-Fläche. Eingeklappt wird die ganze Leiste von der App (Schalter `panel-left` oben links), nicht vom Baustein.
