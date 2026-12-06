# Dialog

Fragt vor einer Aktion nach, die man nicht nebenbei auslösen soll (Papierkorb, endgültig löschen, Welt schließen).

- Titel ist die Frage mit dem Namen des Eintrags: „Move Kethra IV to the trash?“.
- Text sagt die Folgen in Zahlen: „Its 14 relations stay in place.“ Keine Entschuldigungen, keine Ausrufezeichen.
- Buttons rechts: „Cancel“ zuerst, die bestätigende Aktion zuletzt, mit demselben Verb wie im Titel.
- Hintergrund `scrim`, Fläche `surface-raised`, Ecken `radius-xl`, Schatten `shadow-dialog`.
- Der Verbraucher liefert: `title`, Inhalt, `actions`, das Öffnen/Schließen (Esc schließt, Fokus bleibt im Dialog).
