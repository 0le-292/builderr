# Wartezeit bei Suche und Linkvorschlägen

Beim Klick auf „Search all texts“ im Schnellwechsler erschien die Trefferliste in der Testwelt Kethra Reach nach 43 ms. Vorher dauerte es rund 176 ms. Die Suche startet jetzt beim Öffnen der Suchseite sofort. Nur beim Tippen im Suchfeld wartet sie weiter 150 ms auf die nächste Eingabe. Im Test mit „Kethra“ ging eine einzige Anfrage an den Server. Löschen vor Ablauf der Pause verhinderte die Anfrage.

## Gemessene Wartezeit im Fenster

Vergleich der gebauten App mit [main vor der Änderung](https://github.com/0le-292/builderr/commit/0a30df30dbfc9ba91b49c8eaeccf702348c827ef). Jede Zeile beschreibt eine einzelne Aktion. Die Prozentwerte lassen sich nicht zu einem Wert für die ganze App addieren.

| Aktion | Aktive Einträge | Vorher | Jetzt | Zeit gespart |
|---|---:|---:|---:|---:|
| Schnellwechsler → „Search all texts“, Corrin | 72 | 176 ms | 43 ms | 76 % |
| Schnellwechsler → „Search all texts“, Kethra | 72 | 177 ms | 43 ms | 76 % |
| Suchfeld, „hafen“ | 5.000 | 335 ms | 229 ms | 32 % |
| Suchfeld, „hafen kethra“ | 5.000 | 435 ms | 232 ms | 47 % |
| Suchfeld, „number 4321“ im deutschen Datensatz | 5.000 | 176 ms | 172 ms | 2 % |
| Suchfeld, „empire“ | 5.000 | 246 ms | 205 ms | 17 % |
| Suchfeld, „empire trade“ | 5.000 | 393 ms | 254 ms | 35 % |
| Suchfeld, „number 4321“ im englischen Datensatz | 5.000 | 174 ms | 172 ms | 1 % |

Die größten Gewinne beim Tippen gab es für häufige Suchbegriffe. Die App erstellt Textausschnitte erst nach dem Sortieren für höchstens 200 angezeigte Treffer. Zuvor konnten es bis zu 1.000 sein. Bei einfachen lateinischen Texten kann sie die Fundstellen direkt im normalisierten Text ermitteln. Bei komplexeren Zeichen bleibt die Zuordnung zur ursprünglichen Textposition erhalten.

## Rechenzeit einzelner Funktionen

| Aufgabe | Vorher | Jetzt | Zeit gespart |
|---|---:|---:|---:|
| „Not linked“ ohne Kandidaten, Harlan Corrin | 30,25 ms | 0,79 ms | 97 % |
| „Not linked“ mit Treffern, Kael Corrin | 35,91 ms | 32,64 ms | 9 % |
| Sechs Namenssuchen von „k“ bis „kethra“ zusammen | 8,45 ms | 4,70 ms | 44 % |
| Aktivitätskalender für zwölf Monate, Europe/Berlin | 107,06 ms | 81,33 ms | 24 % |

Die ersten drei Zeilen gelten für 5.000 aktive Einträge, der Kalender für Kethra Reach mit 20.000 zusätzlichen Änderungen. „Not linked“ prüft zuerst den Namen, mögliche Vornamen und Zweitnamen des Ziels. Nur wenn Texte infrage kommen, bereitet die App alle Namen für den genauen Vergleich vor. In der kleinen Welt kostete die Abfrage mit Treffern etwa gleich viel wie bisher (1,51 statt 1,47 ms). Bei der Namenssuche überspringt die App die Wortaufteilung für Namen ohne Treffer. Im Kalender kann sie den lokalen Tag meist direkt als Datumsschlüssel übernehmen.

## So wurde gemessen

- Linux in der Cloud, Node 24, Electron unter Xvfb, lokaler Server. Beide Fenster waren bereits offen. Die Ergebnisse können je nach Gerät, Serververbindung und Systemlast abweichen. Der allgemeine Oberflächentest lief zeitweise parallel.
- Für jeden Suchfall zwei Aufwärmrunden, dann elf Messpaare mit wechselnder Reihenfolge. Die Tabelle zeigt den Median pro Version. Start war das Drücken der Maustaste oder die Eingabe des vollständigen Suchbegriffs. Ende war der zweite Animationsframe nach Einfügen der Treffer. IDs, Texte und Reihenfolge der angezeigten Treffer stimmten in allen Paaren überein.
- Basis war die [Testwelt Kethra Reach](../abnahme/kethra-reach.zip). Für die großen Tests kamen jeweils 4.928 Notizen hinzu. Im deutschen Datensatz enthielt etwa jede dritte Notiz „Hafen von Kéthra“. Im englischen Datensatz wiederholen sich zehn Wörter wie im [Suchtest](../../test/search.test.ts). Die häufigen Anfragen lieferten jeweils 200 sichtbare Treffer, „number 4321“ nur einen.
- Für einzelne Funktionen vier Aufwärmrunden und 21 Messpaare mit Prüfung der Ergebnisse. Der Kalendervergleich verteilt die zusätzlichen Änderungen im Abstand von 25 Minuten über knapp ein Jahr.
