# Spec M3 Zeit

Spec für Meilenstein **M3 Zeit**. Ergebnis der Befragung vom 05.12.2026. Spec-Issue #42. Gebaut wird in den Teil-Issues #43 M3.1, #44 M3.2, #45 M3.3 und #46 M3.4. Begriffe siehe `GLOSSARY.md` (Calendar, Era Suffix, Present, World Date, Date Precision, Time Span, Open, Unknown, Lifespan, Existence, Undated, Event, Timeline), Grundsatzentscheidungen siehe ADR 0003 (Zeit als eine Zahl) und ADR 0007 (Zeitangaben fest am Grundtyp). Entwürfe: `docs/entwuerfe/`.

## Problem Statement

Die Autoren können seit M2 festhalten, **was** zwischen den Einträgen gilt, aber nicht **wann**. Wann jemand geboren und gestorben ist, wann ein Staat gegründet wurde, wann ein Krieg war und von wann bis wann jemand Mitglied einer Organisation war, steht höchstens im Fließtext. Man kann nicht sehen, wer zur selben Zeit lebte, wie alt jemand bei einem Ereignis war, und eine Mitgliedschaft, die endete und später wieder begann, lässt sich gar nicht abbilden. Ohne Zeit dürfen die Autoren laut Roadmap noch keine echten Inhalte schreiben.

## Solution

Characters bekommen eine **Lifespan** (Born – Died), Organizations und States eine **Existence** (Founded – Dissolved), Events eine Zeitangabe (ein Zeitpunkt oder ein Zeitraum). Diese Zeitangaben stehen fest oben in der rechten Spalte der Eintragsseite, nicht als normales Feld (ADR 0007). **Relations** bekommen einen optionalen **Time Span**. Jedes Datum kann so genau angegeben werden, wie es bekannt ist (Jahr, Monat, Tag, optional Uhrzeit), mit einer **Date Precision** (exact, circa, between, before, after). Ein Ende kann außerdem **today** (offen bis zur **Present**) oder **unknown** sein.

Eine neue Seite **Timeline** zeigt alles auf einer Zeitachse: Events, Lifespans, Organizations & States und Relations in einklappbaren Gruppen, zoombar von Jahrmillionen bis Monate, mit der Present als Linie, unsicheren Angaben als Schraffur und einem Bereich „Undated“.

**Fertig, wenn:** Eine Lebensspanne, ein Krieg und eine Mitgliedschaft mit Zeitraum erscheinen richtig auf der Timeline. Ab hier dürfen echte Inhalte geschrieben werden.

## User Stories

**Datum eingeben und anzeigen**

1. Als Autor möchte ich ein Datum so genau eingeben, wie ich es kenne: `50214`, `3.50214`, `12.3.50214` oder `12.3.50214 14:30`, damit ich nichts erfinden muss, was ich nicht weiß.
2. Als Autor möchte ich Tag.Monat.Jahr in deutscher Reihenfolge tippen, passend zu den deutschen Zahlen im Programm.
3. Als Autor möchte ich Jahre immer ohne Tausenderpunkt sehen und tippen („50214 GZ“), damit ein Jahr nie mit einem Datum verwechselt wird.
4. Als Autor möchte ich Jahre vor dem Nullpunkt mit Minus eingeben („-3000000“), damit auch die Urgeschichte meiner Welt Platz hat.
5. Als Autor möchte ich, dass ein Datum genau so wieder angezeigt wird, wie genau ich es eingegeben habe (nur Jahr bleibt nur Jahr), immer mit dem **Era Suffix** der Welt.
6. Als Autor möchte ich die Uhrzeit weglassen können; wenn ich sie eingebe, steht sie auf der Eintragsseite und in der Beschriftung, auf der Timeline selbst ist sie nicht wichtig.
7. Als Autor möchte ich die **Date Precision** aus einer Liste wählen (exact, circa, between, before, after), damit ich keine Schreibweise lernen muss.
8. Als Autor möchte ich bei „between“ ein zweites Datum eingeben („between 50175 and 50177“).
9. Als Autor möchte ich eine klare Meldung sehen, wenn ein Datum ungültig ist (31.2., Buchstaben, zweites „between“-Datum vor dem ersten).
10. Als Autor möchte ich, dass Monate, Tage und Schaltjahre wie auf der Erde funktionieren, damit Tage im Jahr stimmen.

**Zeitangaben an Einträgen**

11. Als Autor möchte ich bei einem Character „Born“ und „Died“ angeben (seine **Lifespan**).
12. Als Autor möchte ich bei einer Organization und einem State „Founded“ und „Dissolved“ angeben (ihre **Existence**).
13. Als Autor möchte ich bei einem Event einen Zeitpunkt angeben („Siege of Halcyon Gate, 50184“) oder einen Zeitraum („The Lane Wars“).
14. Als Autor möchte ich den Anfang als Datum oder als „unknown“ angeben, weil alles einmal angefangen hat, ich es aber nicht immer weiß.
15. Als Autor möchte ich das Ende als Datum, „today“ (lebt, besteht oder läuft noch) oder „unknown“ (ist vorbei, ich weiß nicht wann) angeben.
16. Als Autor möchte ich bei einem Event zusätzlich „kein Ende“ wählen, dann ist es ein einzelner Zeitpunkt.
17. Als Autor möchte ich die Zeitangabe als eigenen Abschnitt ganz oben in der rechten Spalte sehen, über den Feldern, z. B. „Born c. 50161 GZ · age c. 53“, „Died —“.
18. Als Autor möchte ich mit einem Klick auf einen Wert die Eingabe öffnen und dort Anfang und Ende ändern oder die Zeitangabe ganz entfernen.
19. Als Autor möchte ich bei einem Character das Alter sehen: „age 53“ bis zur **Present**, „died aged 72“ nach dem Tod, mit „c.“ davor, wenn die Geburt oder der Tod ungenau ist.
20. Als Autor möchte ich, dass der Block wie die rechte Spalte einklappbar ist und im Schreibmodus verschwindet.
21. Als Autor möchte ich, dass ein Ende vor dem Anfang beim selben Ding nicht gespeichert wird und ich eine Meldung bekomme.
22. Als Autor möchte ich Daten nach der **Present** ohne Warnung eingeben können (geplanter Angriff, Prophezeiung).
23. Als Autor möchte ich, dass es keine Prüfungen über mehrere Einträge gibt (Mitgliedschaft vor der Geburt ist erlaubt), weil unsere Welt Gerüchte, falsche Überlieferungen und vielleicht Zeitreisen hat.
24. Als Autor möchte ich, dass nach einer Änderung der Zeitangabe der Eintrag „zuletzt geändert von“ mir zeigt.
25. Als Autor möchte ich, dass das Feld der Life Forms „Lifespan in years“ jetzt „Life expectancy in years“ heißt, damit „Lifespan“ nur noch die Lebensspanne eines Characters meint.

**Zeiträume an Verbindungen**

26. Als Autor möchte ich einer Verbindung im selben Bearbeiten-Fenster wie Gewissheit und Role einen Zeitraum geben (gleiche Eingabe wie bei Einträgen, Ende auch „today“ oder „unknown“).
27. Als Autor möchte ich den Zeitraum klein hinter dem Namen in der Liste sehen: „Kethran Navy · 50179 – 50184 GZ“.
28. Als Autor möchte ich, dass beendete Verbindungen in der Liste bleiben, aber blasser sind, damit Vergangenes nachschlagbar bleibt.
29. Als Autor möchte ich dieselbe Verbindung zwischen denselben zwei Einträgen mehrmals anlegen, wenn sich die Zeiträume nicht überschneiden (ausgetreten und wieder eingetreten).
30. Als Autor möchte ich eine klare Meldung, wenn sich die Zeiträume doch überschneiden.
31. Als Autor möchte ich, dass „nur ein Ziel“ jetzt „nur ein Ziel gleichzeitig“ heißt: Ein State hat zu jeder Zeit eine Hauptstadt, nacheinander aber mehrere.
32. Als Autor möchte ich, dass ein Verweisfeld wie „Capital“ groß das Ziel zeigt, das bei der Present gilt, und darunter klein die früheren mit Zeitraum („earlier: Varn (until 50150 GZ)“).
33. Als Autor möchte ich, dass beendete Verbindungen im **Network** blasser gezeichnet werden.
34. Als Autor möchte ich, dass eine Verbindung ohne Zeitraum zeitlos bleibt, so wie heute alle.

**Timeline**

35. Als Autor möchte ich die Timeline über einen Eintrag „Timeline“ in der Seitenleiste unter „Search“ öffnen.
36. Als Autor möchte ich, dass die Timeline Teil des Verlaufs ist (Zurück/Vor).
37. Als Autor möchte ich die Gruppen Events, Lifespans, Organizations & States und Relations sehen, jede einzeln einklappbar und alle auf einmal („Collapse all“ / „Expand all“). Eingeklappt zeigt eine Gruppe ihre Balken klein in einer Zeile.
38. Als Autor möchte ich in jeder Gruppe eine Zeile pro Ding, nach Anfang sortiert (früheste oben); ein unbekannter Anfang sortiert nach dem bekannten Ende, sonst ans Ende der Gruppe.
39. Als Autor möchte ich links in jeder Zeile den Namen mit Typ-Symbol und die Zeitangabe als Text sehen; bei Verbindungen „Ilya Corrin, member of Kethran Navy“.
40. Als Autor möchte ich einen bekannten Zeitraum als vollen Balken, unsichere Teile (circa, between, before, after) als Schraffur, einen Zeitpunkt als kurzen Strich, ein offenes Ende als Pfeil bis zur Present und ein unbekanntes Ende als gestrichelte Kante sehen, mit einer Legende darüber.
41. Als Autor möchte ich die **Present** als Linie mit Beschriftung sehen und alles danach leicht abgedunkelt.
42. Als Autor möchte ich stufenlos mit `Ctrl` + Mausrad zoomen, von Jahrmillionen bis Monate, mit passender Achsenbeschriftung (Millionen, Jahrtausende, Jahre, Monate).
43. Als Autor möchte ich Knöpfe als Sprungmarken: Fit all (alles passt ins Bild), Millennia, Centuries, Decades, Years.
44. Als Autor möchte ich die Timeline mit der Maus ziehen und in beide Richtungen scrollen; die Namensspalte bleibt dabei links stehen.
45. Als Autor möchte ich, dass die Timeline beim Öffnen die Present im Blick hat.
46. Als Autor möchte ich per Klick auf einen Namen den Eintrag öffnen.
47. Als Autor möchte ich unter der Timeline einen Bereich „Undated“ mit allen Characters, Events, Organizations und States ohne Zeitangabe sehen, mit Anzahl; ein Klick öffnet den Eintrag (kein Ziehen auf die Timeline).
48. Als Autor möchte ich einen Eintrag hervorheben: seine Zeile, seine Verbindungen mit Zeitraum und die Events, an denen er beteiligt war („took part in“), erscheinen in der Akzentfarbe; oben steht „Highlighted: Name“ mit Knopf zum Aufheben.
49. Als Autor möchte ich auf der Eintragsseite und im Rechtsklick-Menü eines Eintrags „Show on timeline“ wählen: Die Timeline öffnet sich, hebt den Eintrag hervor und scrollt zu ihm.
50. Als Autor möchte ich Verbindungen mit Gewissheit „rumor“ oder „disputed“ mit dem kleinen Wort davor sehen und mit „Hide uncertain“ ausblenden können.
51. Als Autor möchte ich, dass nur Verbindungen mit Zeitraum auf der Timeline erscheinen, zeitlose nicht.
52. Als Autor möchte ich, dass Einträge im Papierkorb und ihre Verbindungen nicht auf der Timeline erscheinen.
53. Als Autor möchte ich Ereignisse nach der Present im abgedunkelten Bereich sehen.

## Implementation Decisions

**Kalender (reine Rechenregeln, eigener Baustein in `shared`, ohne Server und Oberfläche)**

- Ein **World Date** ist nach ADR 0003 eine ganze Zahl: Tage seit dem 1.1. des Jahres 0 mal 86.400 plus Sekunden des Tages. Es gibt ein Jahr 0, davor sind Jahre negativ. Gregorianische Schaltjahrregel für alle Jahre, auch negative. Nie `Date` aus JavaScript, nie Datumsfunktionen der Datenbank.
- Neben der Zahl wird gespeichert, **wie fein** das Datum angegeben wurde: `year`, `month`, `day` oder `minute`. Ein Datum mit nur Jahr steht auf dem 1.1. dieses Jahres, wird aber nur als Jahr angezeigt.
- Erlaubter Bereich: ±250.000.000 Jahre. Darüber würde die Zahl in JavaScript ungenau. Außerhalb: Fehler `date_out_of_range`.
- Eingabe: `Jahr`, `Monat.Jahr`, `Tag.Monat.Jahr`, jeweils optional ` HH:MM` nach einem Tag. Jahr mit optionalem Minus, ohne Tausenderpunkt. `0` ist gültig. Eine führende Null im Jahr und `-0` sind ungültig. Leerzeichen am Rand egal. Ungültiges (31.2., 13. Monat, 24:00, Text) → `date_invalid`.
- Anzeige: so fein wie eingegeben, Tag und Monat ohne führende Null, Uhrzeit mit, Jahr ohne Tausenderpunkt, dahinter das **Era Suffix** (wenn gesetzt). Beispiele: `50214 GZ`, `3.50214 GZ`, `12.3.50214 14:30 GZ`, `-3000000 GZ`.
- Mit Genauigkeit: `c. 50161 GZ`, `before 50140 GZ`, `after 50186 GZ`, `between 50175 and 50177 GZ`. Zeitraum: `50098 – 50170 GZ` (gleiches Suffix nur einmal am Ende), `c. 50161 GZ – today`, `50164 GZ – unknown`. Alle Wörter aus der Sprachdatei.
- Jede Grenze hat einen **Bereich** für die Timeline: exact = das Datum selbst (bei nur Jahr der 1.1. dieses Jahres, wie im Entwurf), circa = ±2 Einheiten der Feinheit (Jahr → ±2 Jahre, Monat → ±2 Monate, Tag und Minute → ±2 Tage), between = von erstem bis zweitem Datum, before/after = offener Bereich auf einer Seite (die Timeline zeichnet ihn als auslaufende Schraffur mit fester Breite in Bildpunkten, unabhängig vom Zoom).
- Für Sortierung und Vergleiche hat jede Grenze einen **Bezugswert**: exact, circa, before, after = das Datum; between = das erste Datum.

**Time Span (gemeinsame Form für Einträge und Verbindungen)**

- Anfang: `{ kind: 'date', date, precision, date2? }` oder `{ kind: 'unknown' }`.
- Ende: wie Anfang, zusätzlich `{ kind: 'open' }` (Oberfläche: „today“). Nur bei Events darf das Ende fehlen (Zeitpunkt).
- `date2` nur bei `between`, muss nach `date` liegen, sonst `date_invalid`.
- Für die Prüfung **Ende vor Anfang** werden die Bezugswerte der beiden datierten Grenzen desselben Zeitraums auf die gröbere Feinheit gekürzt. Ist das Ende danach vor dem Anfang, gilt `time_span_end_before_start`. `3.50214` bis `50214` ist erlaubt. `12.3.50214` bis `2.50214` ergibt den Fehler.
- **Present** (#56): ein **World Date** mit der Feinheit Jahr, Monat oder Tag. Eingabe und Anzeige folgen denselben Kalenderregeln wie bei Zeitangaben. Beim Öffnen einer alten Welt wird das bisherige Present-Jahr zum Weltdatum mit Jahresfeinheit.

**Zeitangaben an Einträgen (M3.1, eine neue Struktur-Version)**

- Neue Tabelle für die Zeitangabe eines Eintrags (höchstens eine pro Eintrag), mit den Spalten für Anfang und Ende (Art, Zahl, Feinheit, Genauigkeit, zweite Zahl). Fehlt die Zeile, ist der Eintrag **Undated**.
- Erlaubt nur für die **Base Types** Character, Organization, State und Event (eigene Typen zählen als ihr Base Type). Sonst `time_not_allowed`.
- Bei Character, Organization und State ist ein Ende Pflicht, sobald es eine Zeitangabe gibt. Standard beim ersten Eingeben: `open` (lebt / besteht noch).
- Eintrag lesen liefert die Zeitangabe mit. Setzen und Entfernen über den internen Server, mit „zuletzt geändert von“.
- Alter: volle Jahre von der Geburt bis zur Present oder bis zum Tod. Haben beide Angaben einen Monat, zählt der Geburtsmonat. Sind beide auch tagesgenau, zählt der Geburtstag. Bei einer Jahresangabe zählt die Differenz der Jahre (#56). Ob die Figur bei der Present bereits tot ist, entscheidet der Vergleich von Tod und Present mit der gröberen Feinheit. Ein Tod mit `between` zählt dabei ab dem ersten Datum. Liegt der Tod später, gilt das aktuelle Alter, und nur die Geburt entscheidet über „c.“ (#52). Für die Berechnung des Alters werden bei `between` beide Daten verwendet. Bei Geburt und Tod mit `between` werden alle vier Kombinationen geprüft. Ergeben sie dasselbe Alter, erscheint es mit „c.“. Bei unterschiedlichen Ergebnissen oder unbekannter Geburt bleibt das Alter ausgeblendet. Andere ungenaue Grenzen der Altersberechnung führen ebenfalls zu „c.“.
- Der Anzeigetext des Start-Felds `life-form.lifespan` wird in der Sprachdatei zu „Life expectancy in years“. Gespeichert wird nichts anders.
- Eingabe-Bausteine (Datumsfeld mit Genauigkeitsliste, Anfang/Ende-Auswahl) werden so gebaut, dass M3.3 sie im Bearbeiten-Fenster der Verbindung wiederverwendet.

**Verbindungen mit Zeitraum (M3.3, eine neue Struktur-Version)**

- Die Tabelle der **Relations** bekommt dieselben Spalten für Anfang und Ende (alle leer = zeitlos). Weil die Eindeutigkeit „Art + Paar“ heute fest in der Tabelle steht, muss sie neu aufgebaut werden. Die Eindeutigkeit prüft danach der Server.
- Neue Regel „nicht überschneiden“ (ersetzt `relation_duplicate` für Verbindungen mit Zeitraum): Gleiche Art und gleiches Paar (beidseitig in fester Reihenfolge wie bisher) sind mehrfach erlaubt, wenn sich die Zeiträume nicht überschneiden. Eine zeitlose Verbindung überschneidet sich mit allem. Verglichen werden die Bezugswerte; eine unbekannte Grenze blockiert nie (nur bekannte Grenzen werden verglichen), ein offenes Ende reicht bis unendlich. Treffen Ende und Anfang zweier Zeiträume auf demselben Bezugswert zusammen, ist das ein erlaubter Wechsel. Haben beide Zeiträume denselben Anfang und dasselbe Ende an diesem einen Zeitpunkt, überschneiden sie sich weiterhin. Fehler: `relation_overlap` mit der betroffenen Verbindung.
- „Nur ein Ziel“ wird „nur ein Ziel gleichzeitig“: Eine Quelle darf mehrere Verbindungen dieser Art haben, wenn sich ihre Zeiträume nach derselben Regel nicht überschneiden. Bei Überschneidung bleibt es beim bisherigen Fehler `relation_single_target` mit Rückfrage „Replace?“ (ersetzen löscht die alte Verbindung wie bisher). Die Prüfung beim Einschalten der Regel in den Einstellungen (`relation_rule_violated`) zählt ebenfalls nur gleichzeitige Verbindungen.
- „Keine Kreise“ und abgeleitete Geschwister bleiben ohne Zeitbezug.
- „Beendet“ ist eine Verbindung, deren Ende `unknown` ist oder vor der Present liegt. Für ein datiertes Ende gilt `compareAtCommonGranularity(ende, present) < 0`.
- „Beginnt nach der Present“ gilt für einen datierten Anfang mit `compareAtCommonGranularity(anfang, present) > 0`. Jeder Vergleich verwendet die gröbere Feinheit der jeweiligen Grenze und der Present.
- „Gilt bei der Present“ setzt voraus, dass der Anfang spätestens bei der Present liegt und das Ende frühestens bei ihr. `unknown` als Anfang zählt als davor und `open` als Ende als danach. PR #58 legt diese Regel fest. PR #57 setzt sie für Verbindungen mit Zeitraum (M3.3, #45) um.

| Present | Ende der Verbindung | Ergebnis |
|---|---|---|
| `3.50214` | `2.50214` | beendet |
| `3.50214` | `3.50214` | gilt noch |
| `3.50214` | `50214` | gilt noch (nur Jahr: dasselbe Jahr) |
| `50214` | `12.50213` | beendet |

- Zeitraum setzen, ändern und entfernen über das Ändern einer Verbindung, mit „zuletzt geändert von“ bei beiden Einträgen und Undo wie bisher.
- Verbindungen auf der Eintragsseite: Zeitraum klein hinter dem Namen, beendete blasser. Mehrere gleiche Verbindungen zum selben Eintrag stehen einzeln, nach Anfang sortiert.
- Ein **Reference Field** zeigt die Ziele, die bei der Present gelten, oder das zuletzt gültige. Darunter stehen die übrigen Ziele klein mit Name und Zeitraum. Vergangene Ziele tragen den Zusatz „earlier:“. Ohne Zeiträume bleibt alles wie in M2.
- **Network**: gleiche Art und gleiches Paar bleibt eine Linie. Sie wird blasser gezeichnet, wenn keine der Verbindungen bei der Present gilt.

**Timeline (M3.2 und M3.4, keine Struktur-Version)**

- Der interne Server liefert die Timeline in einer Antwort: Gruppen `events`, `lifespans`, `organizations-states`, `relations`, darin die Zeilen fertig sortiert (Regel aus Story 38), jede mit Eintrag bzw. Verbindung, Zeitangabe und Gewissheit (bei Verbindungen); dazu die Liste **Undated** und die Present. Papierkorb ausgeschlossen. Die Gruppe `relations` kommt mit M3.4.
- Die Present-Linie, offene Enden und die Abgrenzung des zukünftigen Bereichs liegen am gespeicherten Present-Datum (#56).
- Für das Hervorheben liefert der Server zu einem Eintrag: seine Verbindungen mit Zeitraum und die Events, bei denen er „took part in“ ist.
- **Timeline-Maßstab** als eigener Baustein ohne Oberfläche: Datum → Position bei gegebenem Zoom (Bildpunkte pro Jahr), Achsenstriche mit Beschriftung je Zoom (Millionen, Jahrtausende, Jahrhunderte, Jahrzehnte, Jahre, Monate), Zoom-Grenzen (kleinster Zoom: so dass Fit all passt, mindestens ein Jahrtausend; größter: ein Monat ungefähr 60 Bildpunkte). Knöpfe wie im Entwurf: Millennia 0,6 / Centuries 3 / Decades 7 / Years 40 Bildpunkte pro Jahr, dazu Fit all.
- Aussehen nach dem freigegebenen Entwurf `docs/entwuerfe/timeline.dc.html` (siehe `docs/entwuerfe/README.md`), aber ohne die Reiter oben (die gibt es im Programm nicht) und ohne Ziehen aus „Undated“. Farben nur aus den Design-Variablen `time-span`, `time-uncertain`, `time-present`, `accent`, `surface-sunken`.
- Die Seite ist ein neuer Eintrag im Verlauf (`timeline`, optional mit hervorgehobenem Eintrag). „Show on timeline“ öffnet sie mit Hervorhebung.
- Mausrad ohne Taste scrollt senkrecht, `Shift` + Mausrad waagerecht, `Ctrl` + Mausrad zoomt um die Mausposition.

**Fehlercodes neu**: `date_invalid`, `date_out_of_range`, `time_span_end_before_start`, `time_not_allowed`, `relation_overlap`. Meldungstexte in der Sprachdatei.

## Testing Decisions

- Getestet wird nur von außen sichtbares Verhalten, nie der innere Aufbau.
- **Kalender-Baustein**: Eingabe → Zahl → Anzeige bleibt gleich (alle Feinheiten, negative Jahre, Era Suffix leer und gesetzt), Schaltjahre (29.2. in 50000 gültig, in 50100 nicht, in 0 gültig), Grenzen des Bereichs, ungültige Eingaben, Bereiche und Bezugswerte je Genauigkeit, Alter. Vorbild für Aufbau: `test/validation.test.ts`.
- **Interner Server** (wie `test/relations.test.ts`): Zeitangabe setzen, lesen, entfernen; nicht erlaubter Typ; Ende vor Anfang; Undated; Verbindungen mit Zeitraum; Überschneidung erlaubt/verboten; „nur ein Ziel gleichzeitig“; Regelprüfung beim Einschalten; Reference Field aktuell/früher; Timeline-Antwort mit Gruppen, Sortierung, Papierkorb, Hervorheben-Daten. Bestehende M2-Welten öffnen (Struktur-Versionen laufen durch, Verbindungen bleiben erhalten).
- **Timeline-Maßstab** (wie `test/network-layout.test.ts`): Positionen, Achsenbeschriftung je Zoom, Zoom-Grenzen, Fit all.
- **Oberfläche**: neue Klicks und Prüfungen im Screenshot-Skript für Zeitblock, Bearbeiten-Fenster, Timeline (Gruppen, Zoom-Knöpfe, Hervorheben, Undated).
- Keine langen Testläufe; alles läuft in der Cloud-Umgebung.

## Out of Scope

- Feldart „Date“ in Vorlagen (ADR 0007).
- Zeitangaben für andere Grundtypen als Character, Organization, State, Event.
- Uhrzeit auf der Timeline; Zoom feiner als Monate.
- Eigene Kalender, zweites Ära-Kürzel für Jahre vor 0.
- Ziehen aus „Undated“ auf die Timeline.
- Prüfungen über mehrere Einträge (z. B. Mitgliedschaft vor der Geburt).
- Suche und Filter auf der Timeline (außer Gruppen, Hide uncertain, Hervorheben).
- Zeitregler im Network (vorgemerkt unter „Später“).
- Daten im Suchindex.
- Stammbaum mit Ehe-Zeiträumen (M4).

## Further Notes

- Umsetzung auf dem Branch `m3`. Pull Requests der Teil-Issues gehen nach `m3`, am Ende `m3` nach `main`.
- M3.3 baut die Verbindungstabelle aus M2 um und startet erst nach der M2-Abnahme (Issue #32 geschlossen), damit Nachbesserungen an M2 nicht doppelt gemacht werden.
- Der Bereich ±250 Millionen Jahre ist eine Folge von ADR 0003 (Sekunden in einer JavaScript-Zahl). Reicht er nicht, braucht es eine neue ADR, bevor M3.1 startet.
