# Autoren haben überall eine feste Kennung, die Welt führt eine Autorenliste

Bis M5 stand an jeder Änderung (zuletzt geändert, Fassungen, Favoriten, Papierkorb) der Name des **Author** als Text. Mit dem **Server Mode** gibt es **Accounts**, deren **Writer Name** sich ändern kann, und Welten wandern in beide Richtungen: hochladen und als ZIP herunterladen. Deshalb merkt sich ab M6 jede Änderung nur die Kennung des **Author**, und jede **World** enthält eine **Author List** (Kennung → Name). Lokal erzeugt das Programm beim ersten Start eine Kennung; auf dem Server ist es die Kennung des **Account**. Beim Hochladen ordnet man jede lokale Kennung einem **Account** zu, beim Herunterladen stehen die aktuellen **Writer Names** in der Liste, sodass auch ein Programm ohne Server die richtigen Namen zeigt.

## Considered Options

- **Name als Text behalten** (Stand bis M5): Eine Umbenennung ließe alte Angaben falsch stehen, und zwei Autoren mit demselben Namen wären nicht zu unterscheiden.
- **Kennungen nur auf dem Server, lokal weiter Namen**: Eine heruntergeladene **Server World** enthielte Kennungen, die ein lokales Programm keinem Namen zuordnen kann. Zwei Schreibweisen in derselben Welt-Datei hätten jede Abfrage verdoppelt.

## Consequences

Die Umstellung braucht einen Umbau der Welt-Datei (M6.1), der vorhandene Namen in Einträge der **Author List** verwandelt. Favoriten und Fassungen hängen danach an der Kennung, nicht mehr am Namen.
