# Spec M11 Linkvorschläge und Changes

Spec für den Rest von Meilenstein **M11 Schreib-Helfer** (GitHub-Meilenstein 14), nach M11.1 World Mirror. Ergebnis der Befragung vom 23.12.2026 (Claude-Sitzung „grill-with-docs“, drei Runden, Grundlage: Ideen #205 und #196). Gebaut wird in M11.2–M11.6 auf dem Branch `m11`. Begriffe siehe `GLOSSARY.md` (neu: **Mention Text**, **Link Suggestion**, **Changes**, **Not applied**; außerdem Mention, Alias, Revision, Writing Session, Change Log, Edit Lock, Take Over, Canon Status, Discarded), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0004 mit Ergänzung vom 23.12.2026, ADR 0008).

## Problem Statement

- **Namen im Text bleiben unverlinkt.** Oft bekommt ein Begriff erst später einen eigenen **Entry**, oder der Autor schreibt einfach weiter, ohne `@` zu benutzen. Diese Stellen fehlen dann in „Mentioned in“ und im **Network**.
- **Eine Mention zerstört den Satz.** Sie zeigt immer den vollen Namen. Aus „Der Baron schwieg“ wird „Der Kael Varos schwieg“.
- **Frühere Stände sind gespeichert, aber unsichtbar.** Textfassungen gibt es seit M1, ansehen kann man sie nirgends. Text, den der Server nur als **Revision** gerettet hat, ist nach dem Hinweis im Moment des Konflikts nicht mehr erreichbar.
- **Das Change Log kennt nur „jemand hat etwas geändert“.** Bei Namen, **Aliases**, **Fields**, Zeitangaben und **Relations** fehlen der alte und der neue Wert. Nur der **Canon Status** hat sie.
- **Seitenleiste:** Die Seiten der Welt (Dashboard, Timeline, Atlas) und die **Entries** gehen seit M12 ohne Abstand ineinander über.

## Solution

1. **Link Suggestions:** Builderr markiert im Text Namen anderer Entries, die keine Mention sind. Ein Klick öffnet ein kleines Popup zum Verlinken. **Nichts wird je automatisch verlinkt.** Die Gegenrichtung steht als eingeklappte Zeile unter „Mentioned in“.
2. **Mention Text:** Eine Mention darf ein eigenes Wort zeigen („Baron“), bei jeder Mention änderbar.
3. **Changes:** Eine Seite pro Entry mit allen Änderungen, dem Vergleich von Textfassungen und „Restore“ für Texte.
4. **Seitenleiste:** Trennlinie unter „Atlas“, der Canon-Status-Filter steht darunter.

**Fertig, wenn:**
- In einem Text steht „Kael“ ohne Mention, und es gibt Kael Varos und Kael Corrin. Jede Stelle ist dezent markiert, das Popup bietet beide an. Nach der Wahl steht dort weiter „Kael“, jetzt als Mention.
- „Don't suggest in this entry“ entfernt die Markierung dieses Namens im ganzen Entry, für beide Autoren und auch nach einem Neustart.
- Auf der Seite von Kael Varos steht unter „Mentioned in“ die Zeile „Not linked (n)“. „Link“ verlinkt dort die Stelle im anderen Text, mit Undo. Schreibt dort gerade jemand anderes, ist der Knopf gesperrt.
- Ein Autor schaltet Link Suggestions für sich aus: Markierungen und „Not linked“ sind weg, beim anderen Autor nicht.
- Rechtsklick auf eine Mention bietet „Change text…“ und „Use entry name“. Über `@` und den Alias gewählt, zeigt die Mention den Alias.
- „Changes“ im „…“-Menü listet, wer wann was geändert hat, bei Namen, Aliases, Fields, Zeitangaben, Relations und Canon Status mit altem und neuem Wert. Textfassungen zeigen den Vergleich.
- „Restore“ macht einen alten Text zum aktuellen, der bisherige bleibt als Revision erhalten, Undo nimmt es zurück.
- Ein nur geretteter Text steht als „Not applied“ in der Liste, der Hinweis beim Konflikt führt direkt dorthin.

## Entscheidungen aus der Befragung

| # | Frage | Entscheidung |
|---|---|---|
| 1 | Gerettete Fassung wurde überschrieben | Vorab auf `main` behoben (PR #240). |
| 2 | Richtung | Beide: Namen im offenen Text und fremde Texte, die den offenen Entry nennen. Keine Liste über die ganze Welt. **Pro Autor abschaltbar.** |
| 3, 14 | Text einer Mention | Darf vom Namen abweichen, bei **jeder** Mention änderbar. Über einen Alias gewählt, bleibt der Alias stehen. Wird der Entry umbenannt, bleibt ein eigener Mention Text stehen. |
| 4 | Treffer | Name, Aliases und bei Characters der Vorname allein, jeweils auch mit Genitiv-Endung. **Nie automatisch verlinken.** |
| 5 | Protokoll | Ab M11 alte und neue Werte. Ältere Änderungen erscheinen ohne Werte, das ist in Ordnung und kein Grund zur Eile. |
| 6 | Wiederherstellen | Nur Texte. Andere Werte stellt man von Hand zurück. |
| 7 | Gespeicherte Filter (#209) | Raus aus M11, wieder Idee ohne Meilenstein. |
| 8 | Seitenleiste | Trennlinie unter „Atlas“, Canon-Status-Filter unter die Linie. |
| 9, 17, 18 | Wo stehen Vorschläge | **Im Text markiert, mit Popup beim Klick**, nicht in der rechten Spalte (die ist schon zu voll). Dezente gepunktete Linie, erst nach kurzer Tipp-Pause, nicht im Writing Mode. |
| 10 | Wie oft | Jede Stelle wird markiert, auch wenn der Text den Entry schon an anderer Stelle erwähnt. |
| 11 | Ausblenden | „Don't suggest in this entry“ gilt für diesen Namen im ganzen Entry und für beide Autoren. |
| 12 | Mehrdeutig, Discarded | Popup zeigt alle passenden Entries. **Discarded** und **Trash** bleiben ganz außen vor, Idea und Draft zählen normal. |
| 13 | In anderen Texten verlinken | Ja, einzeln, mit Undo, gesperrt bei fremder **Edit Lock**. Kein „Link all“. |
| 15 | Frühere Stände | Seite „Changes“ pro Entry im „…“-Menü. Keine Liste über die ganze Welt, dafür gibt es „Recently edited“. Kein Git im Hintergrund: Zusammenführen paralleler Stände ist wegen der Edit Lock nicht nötig. |
| 16 | Gerettete Texte | Als „Not applied“ sichtbar, Konflikthinweis führt dorthin. |
| 19 | Gegenrichtung | Eingeklappte Zeile „Not linked (n)“ unter „Mentioned in“, fehlt ohne Treffer. |
| Entwürfe | Aussehen der Markierung | Graue Punkte als Standard, dazu Punkte in der Akzentfarbe und hinterlegtes Wort zur Auswahl in Appearance. |
| Entwürfe | Mention mit eigenem Text | Sieht aus wie jede andere Mention, keine eigene Linie. |
| 20–22 | Ablauf | Aufteilung siehe unten, alles in einem Stück und erst nach dem Mac-Check nach `main`. |

## Arbeitsweise

| Teil | Inhalt | Wer | Datenbank | Blockiert von |
|---|---|---|---|---|
| M11.2 | Entwürfe: Markierung, Popup, „Change text…“, „Not linked“, „Changes“, Seitenleiste, Schalter | Codex | nein | – |
| M11.3 | Speichern und Regeln: Migration 16, alte/neue Werte, Mention Text, Treffer finden, Ausblenden, Fassungen lesen und wiederherstellen, Schnittstellen-Nummer | Claude | **ja** | – (parallel zu M11.2) |
| M11.4 | Oberfläche Link Suggestions und Mention Text | Codex | nein | M11.2 (Freigabe), M11.3 |
| M11.5 | Oberfläche Changes und Seitenleiste | Codex | nein | M11.2 (Freigabe), M11.3 |
| M11.6 | Testwelt, Klick-Liste, Mac-Check, Roadmap | Codex | nein | M11.4, M11.5 |

M11.3 geht nach der Regel „Speichern/Datenverlust“ an Claude. M11.4 und M11.5 dürfen parallel laufen, berühren aber beide `EntryPage.tsx` und die Sprachdatei: Wer als Zweites fertig ist, holt `m11` vorher in seinen Branch. Danach Codex-Review, Abschluss-Review durch Claude, Abnahme per Screenshots und Mac-Check.

## User Stories

1. Als Autor möchte ich beim Schreiben sehen, welche Namen schon einen Entry haben, und sie mit zwei Klicks verlinken.
2. Als Autor möchte ich, dass mein Satz nach dem Verlinken unverändert dasteht.
3. Als Autor möchte ich einen falschen Vorschlag (die Blume „Rose“) in einem Text dauerhaft loswerden.
4. Als Autor möchte ich zu einem neuen Entry sofort alle alten Stellen finden, die ihn schon nennen, und sie dort verlinken, ohne jeden Text zu öffnen.
5. Als Autor möchte ich Link Suggestions für mich ausschalten, ohne dass mein Mitautor sie verliert.
6. Als Autor möchte ich den angezeigten Text jeder Mention ändern und wieder auf den Namen zurücksetzen.
7. Als Autor möchte ich sehen, was mein Mitautor an einem Entry geändert hat, mit altem und neuem Wert.
8. Als Autor möchte ich einen früheren Text lesen, vergleichen und zurückholen, ohne den heutigen zu verlieren.
9. Als Autor möchte ich einen offline geschriebenen Text, der nicht übernommen wurde, auch Tage später wiederfinden.
10. Als Autor möchte ich in der Seitenleiste auf einen Blick sehen, wo die Seiten der Welt aufhören und die Entries anfangen.

## Implementation Decisions

### Speichern (M11.3)

- **Migration 16**, ans Ende von `MIGRATIONS`, alte Schritte nie ändern:
  - `change_log.details TEXT` (JSON, sonst `NULL`) für alte und neue Werte. `old_value`/`new_value` bleiben für `canon_status`.
  - `entry_revision.applied INTEGER NOT NULL DEFAULT 1` (0 = **Not applied**) und `entry_revision.restored_from INTEGER` (Verweis auf die wiederhergestellte Revision, `ON DELETE SET NULL`).
  - `ignored_link_suggestion (entry_id, name)`: `entry_id` mit `ON DELETE CASCADE`, `name` in der Vergleichsform (siehe „Treffer finden“), dazu Autor und Zeitpunkt.
- **`applied` für vorhandene Fassungen:** 0 nur, wenn die Revision keine Zeile im Change Log hat **und** nicht älter ist als die erste Zeile des Change Log. Revisions aus der Zeit vor dem Change Log (M6) haben nie eine Zeile und gelten als angewendet. `keepRevision` (PR #240) fragt danach `applied` statt des Change Log ab.
- **`details`** hält fest, was geändert wurde, mit alten und neuen Werten. Zu jeder Kennung (Field, Option, Entry, Relation Type) steht der Name zum Zeitpunkt der Änderung dabei, damit die Zeile lesbar bleibt, wenn etwas davon später gelöscht wird. Eingebaute Namen als Schlüssel, damit die Oberfläche sie übersetzen kann. Erfasst werden:
  - Name, Aliases, Zeitangaben (**Lifespan**, **Existence**, Event)
  - Fields: Wert, Extra Field angelegt, umbenannt, gelöscht (mit letztem Wert)
  - Relations: angelegt, geändert (Zeitraum, Certainty, Role, Parentage), gelöscht; je eine Zeile bei beiden Entries aus deren Sicht
  - Bilder, Maps und Markers bleiben ohne Werte („Image changed“).
- **Restore:** eigene Route, braucht Schreibrecht und Edit Lock, geht durch dieselben Regeln wie das Speichern von Text. Restore legt **immer eine neue Revision** an, auch innerhalb derselben **Writing Session**. Sonst würde die laufende Revision überschrieben und der bisherige Text wäre weg (derselbe Fehler wie in PR #240). Undo stellt genauso die vorherige Fassung wieder her.
- **Delete Forever** trägt den letzten Namen auch in Revisions ein, die den gelöschten Entry erwähnen. Sonst zeigt ein alter Text dort nur „deleted entry“.
- **`INTERFACE_VERSION`** von 9 auf 10: Das neue Programm braucht die neuen Routen des Servers. Bei der Gelegenheit den Netz-Filter auf `groupIds` vereinheitlichen (`groupId` entfällt), gespeicherte Netze beim Lesen umwandeln.

### Mention Text (M11.3 speichern, M11.4 Oberfläche)

- Gespeichert im vorhandenen Attribut `label` des Mention-Knotens (bisher immer leer). `null` heißt: aktueller Name des Entry. Programme vor M11 behalten das Attribut beim Speichern und zeigen weiter den Namen.
- Prüfung am Server: eine Zeile, 1 bis 200 Zeichen, sonst abgelehnt. Gleicht der Text dem aktuellen Namen, wird `null` gespeichert, damit die Mention spätere Umbenennungen mitmacht.
- Der Mention Text gilt überall, wo Text gezeigt oder gelesen wird: Editor, Lesen, Kopieren, Suche und Ausschnitte (`plainText`), World Mirror (`[Baron](…)`), AI Access. „Mentioned in“ und Network hängen an der Kennung und bleiben gleich.
- Bei einem Entry im Trash oder nach Delete Forever bleibt der Mention Text stehen, sonst der letzte Name.
- **Rechtsklick auf eine Mention:** „Change text…“ (kleines Eingabefeld an der Stelle) und „Use entry name“ (nur bei eigenem Text). Der Tooltip zeigt immer den Namen des Entry. Im Text sieht eine Mention mit eigenem Text aus wie jede andere.
- **`@` und `[[`:** Hat die **Suggestion List** den Entry über einen Alias gefunden, wird der Alias zum Mention Text. Über den Namen gefunden, bleibt `label` leer.

### Treffer finden (M11.3)

Eine gemeinsame Funktion in `src/shared/` für beide Richtungen, ohne React und ohne Datenbank:

- **Gesucht** werden Name und Aliases aller Entries außer dem eigenen, dem Trash und Discarded. Bei Characters (auch eigene Typen auf Character) mit mindestens zwei Wörtern zusätzlich das erste Wort des Namens. Ist der Canon Status in der Welt aus, zählt Discarded normal mit.
- **Ganze Wörter**, Akzente egal. **Groß- und Kleinschreibung muss stimmen**, sonst träfe die Figur „Rose“ jedes englische „rose“. Ausnahme: Bei Namen aus mehreren Wörtern darf der erste Buchstabe klein sein („the Courier“ für „The Courier“).
- **Genitiv:** angehängtes `s`, `'s`, `’s` oder ein Apostroph nach `s`. Die Endung gehört zur Markierung und zum Mention Text („Kaels“).
- **Mindestlänge** 2 Zeichen für Namen und Aliases, 3 für den Vornamen.
- **Der längste Treffer gewinnt:** In „Kethra System“ wird nicht zusätzlich „Kethra“ markiert.
- Nicht gesucht wird in Mentions, **Web Links** und Bildunterschriften. Ein Name darf über unterschiedlich formatierte Textteile gehen, aber nicht über Absätze.
- Mehrere Entries zum selben Wort ergeben **eine** Link Suggestion mit mehreren Zielen, sortiert wie die Suggestion List.
- **Ausgeblendete Namen** fallen in beiden Richtungen weg. „Kael“ ausgeblendet betrifft auch „Kaels“, aber nicht „Kael Varos“.
- Schnell genug für 5.000 Entries und einen langen Text beim Tippen (Ziel: unter 20 ms pro Durchlauf in einem Test festgehalten).

**Gegenrichtung am Server:** Kandidaten über den Suchindex holen, dann mit derselben Funktion im Text prüfen. Höchstens eine Zeile pro Text mit Ausschnitt um die erste Stelle. Texte im Trash und von Discarded-Entries zählen nicht.

**Verlinken in einem anderen Text:** eigene Route mit Entry, Ziel und gefundenem Wort. Der Server verlinkt die erste passende Stelle, behandelt es wie das Speichern dieses Texts (Revision, Change Log, „last edited by“, Live Connection) und lehnt ab, wenn jemand anderes die Edit Lock hält oder die Stelle nicht mehr da ist. Er behält danach keine Edit Lock. Undo entfernt genau diese Mention wieder.

**Ausblenden:** braucht Schreibrecht, aber keine Edit Lock, und zählt nicht als Änderung des Entry (kein Change Log, „last edited by“ bleibt). Geht über die Live Connection an andere Programme. „Reset ignored suggestions“ hebt alle Ausblendungen eines Entry auf.

### Oberfläche Link Suggestions (M11.4, nach freigegebenem Entwurf)

- **Markierung** als Dekoration im Editor, nie Teil des gespeicherten Texts. Dezente gepunktete Linie, klar anders als eine Mention (Icon, durchgezogene Linie) und als die Rechtschreibprüfung (rote Welle). Erscheint etwa 1 Sekunde nach dem letzten Tastendruck. Fehlt im **Writing Mode** und wenn der Text nur lesbar ist.
- **Popup** beim Klick auf eine markierte Stelle: eine Zeile „Link to <Name>“ pro Ziel mit Typ-Icon (und Abzeichen nach Appearance), darunter „Don't suggest in this entry“. Der Cursor landet trotzdem im Wort. Klick daneben, `Esc` oder Weiterschreiben schließt nur das Popup. **Nichts ist vorausgewählt:** Enter verlinkt nur, wenn vorher mit den Pfeiltasten ein Ziel gewählt wurde. Dieselben Punkte stehen im Rechtsklick-Menü der Stelle, damit es auch ohne Maus geht.
- Verlinken ersetzt das Wort durch eine Mention mit dem geschriebenen Wort als Mention Text. `Ctrl+Z` nimmt es zurück. Es wird kein zusätzliches Leerzeichen eingefügt.
- „Don't suggest in this entry“ zeigt eine Meldung mit Undo. „Reset ignored suggestions“ steht im „…“-Menü, nur wenn es etwas zurückzusetzen gibt.
- **„Not linked (n)“** unter „Mentioned in“, eingeklappt, fehlt bei 0. Aufgeklappt pro Text: Name (öffnet den Entry), Ausschnitt mit markiertem Wort, „Link“, „Don't suggest“. Hält jemand anderes die Edit Lock, ist „Link“ gesperrt und nennt den Autor.
- **Schalter „Link suggestions“** pro Autor in Appearance (Standard an), schaltet Markierungen und „Not linked“ zusammen. „Change text…“ bleibt davon unberührt.
- **Auswahl „Suggestion style“** direkt darunter, ebenfalls pro Autor: „Muted dots“ (Standard), „Accent dots“, „Shaded dots“. Gespeichert wie „Discarded entries in lists“ in den Programm-Einstellungen, ohne Änderung an der Welt-Datei. Gesperrt, solange „Link suggestions“ aus ist.

### Oberfläche Changes (M11.5, nach freigegebenem Entwurf)

- Eigene Seite im **History**, geöffnet über „Changes“ im „…“-Menü des Entry. Lesen darf jeder, der die Welt öffnen darf.
- **Links die Liste**, neueste zuerst, seitenweise. Aufeinanderfolgende Änderungen desselben Autors innerhalb einer Writing Session bilden einen Block. Zeilen mit Werten zeigen „alt → neu“, ältere ohne Werte nur die Art („Field changed“).
- **Rechts der Vergleich** bei Textfassungen: Standard gegen die Fassung davor, umschaltbar „Compare with current“. Wortweise, Hinzugefügtes und Entferntes farbig **und** unterstrichen bzw. durchgestrichen, damit es nicht nur an der Farbe hängt. Die beiden Farben sind eigene Design-Variablen und unabhängig von der Akzentfarbe. Mentions zählen als Wort. Ändert sich nur die Formatierung oder ein Bild, steht das als Hinweis da.
- Liste und Vergleich stehen auch im kleinsten Fenster (900 Pixel breit) nebeneinander, die Liste wird dann schmaler.
- **„Restore“** an jeder Textfassung außer der aktuellen, gesperrt bei fremder Edit Lock oder nur lesbarer Welt, danach Meldung mit Undo. Die neue Fassung nennt, woher sie stammt („Restored from 12 Dec, 18:40“).
- **„Not applied“** als Abzeichen an geretteten Fassungen. Der Hinweis beim Konflikt (`entry_changed_offline`, `entry_locked`, `entry_trashed`) bekommt „View in Changes“, soweit der Entry geöffnet werden kann.
- Canon-Status-Zeilen fehlen, wenn das System in der Welt aus ist (wie in „Recently edited“).

### Seitenleiste (M11.5)

- Trennlinie unter „Atlas“, gleiche Linie und Abstände wie unter „Favorites“. Der Canon-Status-Filter steht direkt darunter, dann mit etwas Abstand Favorites und die Entry Types. Ist der Canon Status aus, folgt nach der Linie direkt die Liste.
- Ursache des fehlenden Abstands: `.wb-sidebar-top:has(.canon-filter) { padding-block-end: 0; }` in `app.css` (M12). Die Regel entfällt.

## Testing Decisions

- **Schnelle Tests (M11.3):** Migration 16 auf einer gefüllten Welt aus M12 (Revisions vor dem Change Log gelten als angewendet, gerettete nicht), alle Zeilen und Texte unverändert; `details` für jede erfasste Art, auch nach dem Löschen des Fields oder Ziels lesbar; Mention Text speichern, prüfen, Umbenennen, Trash, Delete Forever (auch in Revisions), Suche, World Mirror, AI Access; Treffer mit Vorname, Genitiv, Groß/klein, längstem Treffer, Mehrdeutigkeit, Discarded, Ausblenden in beiden Richtungen, Tempo; Verlinken in fremdem Text mit Edit Lock und Undo; Restore innerhalb derselben Writing Session verliert keinen Text.
- **Ausdrücklich testen: Ohne einen Klick ändert sich kein gespeicherter Text.** Öffnen, Markieren und Schließen eines Entry erzeugt weder Revision noch Change Log.
- **Screenshots (M11.4, M11.5):** Markierung und Popup mit zwei Zielen, „Change text…“, „Not linked“ zu und auf, gesperrter „Link“, Schalter aus, alle drei Markierungen, Changes mit Werten, Vergleich, „Not applied“ und „Restored from“, Seitenleiste mit und ohne Favorites und mit ausgeschaltetem Canon Status, alles in Graphite und Paper.
- **Mac-Check (M11.6, „Builderr Test“ gegen den Test-Server):**
  1. Auf ein markiertes „Kael“ klicken und verlinken: Im Text steht weiter „Kael“.
  2. „Don't suggest in this entry“, Programm neu starten: Der Name bleibt unmarkiert.
  3. Per `@` über einen Alias verlinken, dann per Rechtsklick den Text der Mention ändern.
  4. Ein Field ändern: „Changes“ zeigt den alten und den neuen Wert.
  5. Einen alten Text wiederherstellen und das per Undo zurücknehmen.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.

## Out of Scope

- Automatisches Verlinken und „Link all“.
- Gespeicherte Filter und eine Filter-Suche (#209).
- Eine Liste aller Link Suggestions oder aller Änderungen über die ganze Welt.
- Wiederherstellen anderer Werte als Text. Vergleich von Bildern und Maps.
- Weitere Wortformen als der Genitiv (z. B. Plural), Tippfehler, Nachnamen allein.
- Vorschläge, für einen unbekannten Namen einen neuen Entry anzulegen.

## Further Notes

- **Selbst ergänzt (Einspruch möglich):** Groß- und Kleinschreibung zählt; ein ausgeblendeter Name betrifft nur dieses Wort, nicht den Entry dahinter; „Not linked“ hat ebenfalls „Don't suggest“; der Schalter steht in Appearance; Delete Forever pflegt auch Revisions; die Schreibweise im Netz-Filter wird bei der neuen Schnittstellen-Nummer vereinheitlicht.
- **Beim Bau von M11.3 ergänzt (Einspruch möglich):**
  - „The“, „Der“, „Die“ und „Das“ zählen nie als Vorname. Sonst wäre durch einen Character „The Courier“ jedes „The“ am Satzanfang markiert.
  - Der eigene Name und ein ausgeblendeter Name verdecken weiter die kürzeren darin: Im Text von Kael Varos wird in „Kael Varos“ nicht „Kael“ (Kael Corrin) markiert.
  - Ein Apostroph kann ein Wort verlängern: „Don't“ ist nicht Don Vale, „O'Neil“ nicht Neil. Der Genitiv und „Kael'll“, „Kael'd“ zählen weiter. Ein schließendes Anführungszeichen nach einem Namen auf „s“ gehört nicht zum Namen.
  - Kann ein Wort zwei Namen meinen („Varos“: Varos oder Genitiv von Varo), blendet „Don't suggest in this entry“ beide aus.
  - Weiterschreiben nach „Restore“ beginnt eine neue Revision, auch innerhalb der Writing Session. „Restored from“ stimmt dadurch immer.
  - Migration 16: Eine Revision, die gerade der Text des Entry ist, gilt immer als angewendet.
  - Verschwindet eine Relation, weil der andere Entry endgültig gelöscht wird, bekommt der übrig gebliebene Entry eine Zeile und gilt als geändert, wie beim Löschen der Relation selbst (entschieden 23.12.2026).
  - Wird eine Option in den Einstellungen gelöscht, bekommt jeder Entry, der sie hatte, eine Zeile mit altem und neuem Wert und gilt als geändert (entschieden 23.12.2026). Ein Text, an dem gerade jemand schreibt, wird deshalb nie abgelehnt.
  - Bekommt ein Extra Field beim Zurückholen aus dem Trash einen anderen Namen („Rank (restored)“), steht auch das in Changes.
  - Die Meldung mit Undo nach „Restore“ steht nur, solange „Changes“ offen ist. Sonst könnte Undo ersetzen, was der Autor im Editor gerade neu schreibt. Der vorige Text bleibt in der Liste und lässt sich dort wiederherstellen.
  - Undo nach „Link“ geht nur, solange die Mention noch an ihrer Stelle steht. Sonst meldet der Server, dass sich der Text geändert hat.
- **Beim Abschluss-Review ergänzt:** „Not applied“ entsteht nur aus Text, der ohne Kenntnis der fremden Änderung geschrieben wurde. Wer nach einer Unterbrechung den neuen Stand schon sieht und dann weiterschreibt, speichert normal.
- **Für M11.4:** Entspricht das verlinkte Wort genau dem Namen, setzt der Editor `label` selbst auf `null`. Der Server speichert zwar `null`, der offene Editor erfährt davon aber nichts und würde nach einer Umbenennung den alten Namen als eigenen Text speichern.
- **Nach dem Merge nach `main`:** Beide Autoren müssen aktualisieren. Unterwegs heißt das: Mac-Build einmal von Hand neu laden.
- **Testwelt:** In Kethra Reach haben bisher nur drei Entries Text. M11.6 braucht mehrere kurze Texte mit unverlinkten Namen, beiden Kaels, einem Alias, Genitiv und mehreren Fassungen.
- #205 und #196 werden beim Abschluss von M11 geschlossen.
