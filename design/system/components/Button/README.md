# Button

Löst eine Aktion aus; die Beschriftung ist ein Verb im Satzanfang-Stil („Move to trash“, nicht „OK“).

- **primary** höchstens einmal pro Ansicht, für das, wofür die Ansicht da ist („New entry“). Füllung `accent`, Text `on-accent`.
- **secondary** ist der Normalfall, **ghost** für Aktionen in Listen und Werkzeugleisten („Add field“).
- **danger** nur zum Bestätigen in einem `Dialog`, nie direkt in der Oberfläche.
- Icon-only nur mit `aria-label` (aus der Sprachdatei).
- Der Verbraucher liefert: Beschriftung (aus der Sprachdatei), `onClick`, optional `icon`.
- Gleiche Aktion, gleicher Name im ganzen Ablauf: Button „Move to trash“ → Meldung „Moved to trash“.
