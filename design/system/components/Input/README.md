# Input

Einzeiliges Eingabefeld mit Beschriftung, Hinweis und Fehlertext.

- Beschriftung immer über dem Feld (`text-label`, `ink-secondary`), nie nur ein Platzhalter.
- Fehlertext sagt, was zu tun ist („Write the year as one number, like 50214“), nicht nur „Invalid“.
- `shortcut` zeigt Tastenkürzel als `Keycap`, nur bei Feldern mit globalem Kürzel (Suche).
- Fokus: Rahmen wird `accent`, Tastatur-Fokus zusätzlich `focus-ring`.
- Der Verbraucher liefert: `label`, `value`/`onChange`, optional `hint`, `error`, `icon`.
