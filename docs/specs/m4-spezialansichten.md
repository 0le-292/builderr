# Spec M4 Spezialansichten

Spec für Meilenstein **M4 Spezialansichten**. Ergebnis der Befragung vom 06.12.2026 (Claude-Sitzung „grill-with-docs“). Gebaut wird in den Teil-Issues M4.0–M4.5 auf dem Branch `m4`. Begriffe siehe `GLOSSARY.md` (Family Tree, Place Tree, Place Overview, Structure, Parentage, Married to, Certainty, Ended, Applies at Present, Present, Level), Grundsatzentscheidungen siehe `docs/adr/`. Entwürfe: `docs/entwuerfe/`, wie man sie baut: `design/system/ENTWUERFE.md`.

## Problem Statement

Seit M2 und M3 halten die Autoren fest, wer mit wem verwandt ist, was wo liegt, wer wozu gehört und wann. Sehen können sie das aber nur Eintrag für Eintrag in der Verbindungsliste oder als Netz, in dem alles gleich aussieht. Drei Fragen, die beim Schreiben ständig kommen, beantwortet das Programm nicht auf einen Blick:

- **Wer gehört zu welcher Familie?** Eltern, Ehen, Halbgeschwister, Adoptionen über mehrere Generationen.
- **Was liegt wo?** Galaxie > System > Planet > Region > Stadt > Gebäude, und was gibt es auf diesem Planeten (Städte, Lebensformen, wer hat hier das Sagen)?
- **Wie ist eine Macht aufgebaut?** Imperium > Teilstaat > Behörde, wer leitet was, wer gehört dazu, was kontrolliert und produziert sie.

## Solution

- Ein **Family Tree** (Stammbaum) um einen Character, geöffnet wie das Netz. Generationen nach oben und unten einstellbar, Ehen mit Ring, Abstammungsart an der Linie, Gewissheit als Linienart.
- Der **Place Tree** (Ortsbaum) direkt in der Seitenleiste: Die Gruppe „Places“ zeigt ihre Orte eingerückt nach „located in“.
- Eine **Place Overview** (Ortsübersicht) auf der Seite jedes Ortes: was darin liegt, welche Lebensformen von hier stammen, wer den Ort kontrolliert (auch geerbt von übergeordneten Orten).
- Eine neue Ansicht **Structure** (Aufbau) um einen State oder eine Organization: ein Organigramm über „part of“ und „vassal of“, mit Leitung, Mitgliedern, Gebiet und Produkten.

Alles wird aus vorhandenen Verbindungen berechnet. **Keine Änderung an der Welt-Datei** (keine neue Struktur-Version).

**Fertig, wenn:** Stammbaum, Ortsbaum, Ortsübersicht und Structure der mitgelieferten Testwelt „Kethra Reach“ sind ohne Handarbeit vollständig.

## Arbeitsweise in M4

Entschieden in der Befragung, gilt ab M4:

- **Claude:** Befragungen und Grundsatzentscheidungen (immer), Spec und Issues, ein Widerspruchs-Check aller Entwürfe vor dem Bauen, ein Abschluss-Review über `m4`.
- **Codex:** Entwürfe (HTML-Seite plus Bild im Repo), alle Bau-Issues, erstes Code-Review mit Korrekturen, Testwelt, Klick-Liste, Roadmap.
- **Ein Bau-Issue geht nur dann an Claude**, wenn (1) Codex das Probestück M4.0 nicht besteht (dann die Ansichten M4.2–M4.4), (2) Codex an einem Issue zweimal scheitert (auch nach einer Korrektur passt es nicht) oder (3) es um Speichern oder Datenverlust geht.
- **Der Nutzer** gibt die Entwürfe frei. Beim Design greift er ein, nicht im Code. Am Ende nimmt er ab.
- **Entwurf vor Code:** Jede neue Ansicht entsteht zuerst als Entwurf, der freigegeben wird.
- Ablauf: M4.0 Design System ins Repo (Claude) und Probestück (Codex) → M4.1 Entwürfe → Freigabe und Claude-Check → M4.2 Stammbaum → M4.3 Ortsbaum und Ortsübersicht → M4.4 Structure → M4.5 Testwelt und Klick-Liste → Codex-Review mit Korrekturen → Claude-Abschluss-Review → Abnahme. **M4.2 bis M4.4 nacheinander**, weil alle drei Sprachdatei, Seitenleiste und Rechtsklick-Menü anfassen.

## User Stories

**Stammbaum (Family Tree)**

1. Als Autor möchte ich auf der Seite eines Characters den Knopf „Family tree“ drücken und seinen Stammbaum sehen, damit ich die Familie nicht aus der Verbindungsliste zusammensuchen muss.
2. Als Autor möchte ich den Stammbaum auch über Rechtsklick auf einen Character öffnen („Show family tree“), überall, wo es das Rechtsklick-Menü für Einträge gibt.
3. Als Autor möchte ich, dass der Stammbaum eine eigene Seite im Verlauf ist, damit Zurück/Vor wie beim Netz funktioniert.
4. Als Autor möchte ich oben lesen, um wen der Stammbaum geht („Family tree of Ilya Corrin“, mit Typ-Symbol wie „Network of Kira“) und darunter eine Leiste wie im Netz sehen: `Ancestors − 2 +`, `Descendants − 2 +`, „Hide uncertain“ (✓ und Akzentfarbe, wenn an), „Center on…“, rechts in derselben Zeile die Legende.
5. Als Autor möchte ich Vorfahren und Nachkommen getrennt mit „+“ und „−“ erweitern oder verkleinern, mit Reglern, deren Namen ohne Erklärung verständlich sind („Ancestors“, „Descendants“). Zum Start sind es 2 und 2.
6. Als Autor möchte ich mit „Center on…“ eine andere Person suchen und den Stammbaum um sie neu aufbauen, ohne erst ihre Seite zu öffnen.
7. Als Autor möchte ich Eltern über ihren Kindern sehen, verbunden durch Linien. Ein Kind hängt immer an seinen **tatsächlichen** Eltern, auch wenn nur ein Elternteil bekannt ist („other parent unknown“). Für Nachkommen in der gewählten Tiefe und Kinder gezeigter Vorfahren erscheinen alle nach „Hide uncertain“ sichtbaren Eltern eine Generation über dem Kind, ohne die Familie von zusätzlich aufgenommenen Eltern weiterzuverfolgen.
8. Als Autor möchte ich die **Parentage** als Wort an der Linie zum Kind sehen („adopted“, „step“, „foster“). Bei „biological“ steht nichts.
9. Als Autor möchte ich Ehen („married to“) mit Ring und Jahren am Paar sehen und Partnerschaften („partner of“) ohne Ring.
10. Als Autor möchte ich alle Ehen und Partnerschaften einer Person sehen, die Partner links und rechts von ihr, auch nacheinander geschlossene (Harlan: Vesna 50120–50139, dann Mira ab 50142).
11. Als Autor möchte ich, dass beendete Ehen und Partnerschaften (Scheidung oder Tod, also **Ended**) blasser sind, wie im Netz.
12. Als Autor möchte ich Geschwister sehen, auch Halbgeschwister: Die Kinder jedes gezeigten Vorfahren stehen im Stammbaum (Onkel, Tanten, Halbgeschwister), ihre eigenen Nachkommen aber nur, wenn sie in der eingestellten Tiefe liegen.
13. Als Autor möchte ich, dass ein „sibling of“ ohne gemeinsame bekannte Eltern trotzdem erscheint: Beide stehen nebeneinander, verbunden mit einer Klammer-Linie mit dem Wort „sibling“.
14. Als Autor möchte ich die **Certainty** als Linienart sehen (durchgezogen, gestrichelt mit „rumor“, gepunktet mit „disputed“), damit ein gerüchteweiser Vater sofort als Gerücht erkennbar ist.
15. Als Autor möchte ich mit „Hide uncertain“ alle Gerüchte und umstrittenen Verbindungen ausblenden, samt Personen, die nur über sie im Stammbaum wären, so wie in Netz und Timeline.
16. Als Autor möchte ich in jedem Kästchen den Namen und die **Lifespan** sehen („c. 50161 – today“), unsichere Angaben wie überall gekennzeichnet, ohne Lifespan „Undated“.
17. Als Autor möchte ich die Person, um die es geht, hervorgehoben sehen (Akzentrahmen).
18. Als Autor möchte ich mit einem Klick auf ein Kästchen den Eintrag öffnen und mit Rechtsklick das Eintragsmenü bekommen (inklusive „Show family tree“ für diese Person).
19. Als Autor möchte ich den Stammbaum verschieben (Ziehen mit der Maus), wie Timeline und Netz.
20. Als Autor möchte ich, dass sich der Stammbaum Tiefe und „Hide uncertain“ pro Person merkt, auch nach einem Neustart, wie das Netz.
21. Als Autor möchte ich bei einer Person ohne Familien-Verbindungen nur sie selbst und den Hinweis „No family relations yet“ sehen.
22. Als Autor möchte ich, dass eine Person, die über zwei Wege in den Stammbaum gehört (Cousin-Ehe), nur **einmal** erscheint, mit Linien zu beiden Seiten.

**Ortsbaum (Place Tree)**

23. Als Autor möchte ich in der Seitenleiste unter „Places“ die Orte eingerückt nach „located in“ sehen (Galaxie > System > Planet > Region > Stadt > Gebäude), damit ich sehe, was wo liegt.
24. Als Autor möchte ich jede Ebene einzeln auf- und zuklappen, und das Programm soll sich das merken wie bei den Gruppen der Seitenleiste.
25. Als Autor möchte ich, dass die Seitenleiste den Pfad zum gerade geöffneten Ort von selbst aufklappt.
26. Als Autor möchte ich, dass ein Ort dort steht, wo er **bei der Present** liegt: Eine Station, die umgezogen ist, steht unter ihrem heutigen Ort.
27. Als Autor möchte ich, dass Orte ohne „located in“ ganz oben stehen und jede Ebene alphabetisch sortiert ist.

**Ortsübersicht (Place Overview)**

28. Als Autor möchte ich auf der Seite jedes Ortes einen Abschnitt sehen, der aus den Verbindungen berechnet ist, ohne dass ich etwas pflegen muss.
29. Als Autor möchte ich unter **Inside** alle Orte darin sehen, auch tiefer liegende, gruppiert nach **Place Kind** (Regions, Cities, Buildings …). Bei Orten, die nicht direkt darin liegen, steht klein „in Ashfall Region“.
30. Als Autor möchte ich unter **Life forms from here** alle Lebensformen sehen, die hier herkommen („comes from“), auch aus tieferen Orten, dann mit „from Ashfall Region“.
31. Als Autor möchte ich unter **Controlled by** sehen, welche States und Organizations diesen Ort kontrollieren („controls“), mit Zeitraum und Gewissheit.
32. Als Autor möchte ich, dass Kontrolle von oben geerbt wird: Kontrolliert die Kethran Republic Kethra IV, zeigt die Stadt Port Vale „Kethran Republic · via Kethra IV“ gedämpft.
33. Als Autor möchte ich, dass direkte Kontrolle oben steht und die geerbte **nicht** ausblendet: Hält die Free Vale Front den Hafen, zeigt Port Vale beide. Ob die Republik den Hafen verloren hat, entscheiden wir Autoren, nicht das Programm.
34. Als Autor möchte ich beendete Kontrolle blasser sehen, wie in der Verbindungsliste.
35. Als Autor möchte ich mit einem Klick auf einen Namen in der Übersicht den Eintrag öffnen.
36. Als Autor möchte ich, dass leere Teile der Übersicht nicht erscheinen und die ganze Übersicht fehlt, wenn alle drei leer sind.

**Structure (Aufbau)**

37. Als Autor möchte ich auf der Seite eines States oder einer Organization den Knopf „Structure“ drücken und ein Organigramm sehen.
38. Als Autor möchte ich die Structure auch über Rechtsklick öffnen („Show structure“), als eigene Seite im Verlauf.
38a. Als Autor möchte ich oben „Structure of Kethran Republic“ lesen und darunter dieselbe Leiste wie beim Stammbaum, mit den Reglern `Above − 1 +` und `Below − 2 +`.
39. Als Autor möchte ich nach oben sehen, wovon der Eintrag Teil ist („part of“) und wessen Vasall er ist („vassal of“), und nach unten seine Teile und Vasallen, mit „+“/„−“ getrennt für oben und unten (Start: 1 nach oben, 2 nach unten).
40. Als Autor möchte ich mit „Center on…“ einen anderen State oder eine andere Organization wählen.
41. Als Autor möchte ich in jedem Kästchen Typ-Symbol, Name, **Existence**, Kategorien und den Leiter bei der Present sehen („leads“). Bei mehreren Leitern steht der erste, dazu „+2“.
42. Als Autor möchte ich „part of“ als normale Linie sehen und „vassal of“ mit dem Wort „vassal“ an der Linie.
43. Als Autor möchte ich, dass ein Eintrag mit zwei übergeordneten Einträgen (Joint Border Authority, Teil von Kethran Republic und Varn Protectorate) **einmal** erscheint, mit zwei Linien.
44. Als Autor möchte ich mit einem Klick auf ein Kästchen rechts ein Seitenteil öffnen mit **Members** (Characters mit „leads“, „member of“, „works for“, gruppiert nach Role, mit Zeitraum), **Territory** („controls“, mit Zeitraum) und **Products** („produces“).
45. Als Autor möchte ich im Seitenteil die Knöpfe „Open“ (Eintrag öffnen) und „Show relations“ (Netz ab diesem Eintrag, gefiltert auf Diplomacy und Economy).
46. Als Autor möchte ich mit einem Doppelklick auf ein Kästchen den Eintrag öffnen.
47. Als Autor möchte ich Aufgelöstes, Beendetes und Ausgetretenes blasser sehen und mit „Hide uncertain“ Gerüchte ausblenden, wie im Stammbaum.
48. Als Autor möchte ich frühere Leiter im Seitenteil unter Members mit Zeitraum sehen, im Kästchen aber nur den heutigen.
49. Als Autor möchte ich, dass Bündnisse und Kriege **nicht** als Linien im Organigramm stehen (dafür gibt es „Show relations“).
50. Als Autor möchte ich, dass sich die Structure Tiefe und „Hide uncertain“ pro Eintrag merkt, wie Netz und Stammbaum.

**Testwelt**

51. Als Autor möchte ich zur Abnahme eine fertige Welt „Kethra Reach“ bekommen, die ich über „Open world folder“ öffne, damit ich nicht eine halbe Stunde Einträge anlegen muss.
52. Als Autor möchte ich, dass die Testwelt die schwierigen Fälle enthält (siehe unten), damit ich sie beim Testen auch sehe.

## Implementation Decisions

**Allgemein**

- Keine neue Struktur-Version der Welt-Datei. Alles wird im internen Server aus Verbindungen, Zeitangaben und Feldern berechnet und über neue Abfragen an die Oberfläche geliefert (ADR 0001).
- „Bei der Present“ heißt immer **Applies at Present** aus dem Glossar (`relationAppliesAtPresent` in `src/shared/relations.ts`), „blasser“ heißt **Ended** (`relationHasEnded`). Keine eigenen Zeitvergleiche.
- Die Linienart zeigt nur die **Certainty** (wie im Netz, `NetworkLine`-Regeln). Wörter an Linien („adopted“, „vassal“, „sibling“) und Ring-Symbol kommen dazu.
- Papierkorb: Einträge im Papierkorb und ihre Verbindungen kommen nirgends vor.
- Alle Texte aus der Sprachdatei, alle Maße aus den Design-Variablen. Feste Maße einer Zeichnung (Kästchenbreite, Generationsabstand) als Variablen an einer Stelle.
- Stammbaum und Structure: Kopf und Leiste wie im Netz (Titel „… of <Name>“ mit Typ-Symbol, darunter linksbündig zwei Regler, „Hide uncertain“, „Center on…“, Legende rechts). Regler: Name vor dem Regler, Zahl zwischen „−“ und „+“, im schlichten Stil des Netz-Reglers; Stammbaum „Ancestors“/„Descendants“, Structure „Above“/„Below“; beim Überfahren ein Hinweis („Show one more generation of ancestors“, „Show one more level above“ …); bei 0 ist die Zahl gedämpft. Kein eigener „Back“-Knopf: Zurück/Vor gehen wie überall über Maus-Seitentasten und Rechtsklick-Menü (M1.6).
- Linien in Stammbaum und Structure halten mindestens `space-6` Abstand zu Kästchen, zu denen sie nicht gehören. Beim Überfahren eines Kästchens werden seine Linien in der Akzentfarbe hervorgehoben. Jahre eines Paares stehen mittig über der Verbindung zwischen den beiden Kästchen.
- Merken pro Start-Eintrag (Stammbaum, Structure): wie das Netz (`src/server/network-views.ts`) pro Installation, nicht in der Welt. Gemerkt werden Tiefe oben/unten und „Hide uncertain“. Kein Ziehen/Anordnen von Kästchen von Hand (anders als im Netz), deshalb keine Positionen.

**Stammbaum (M4.2)**

- Gilt für Einträge mit Base Type Character (auch eigene Typen darauf). Knopf „Family tree“ neben „Network“ auf der Eintragsseite, Rechtsklick „Show family tree“, Seite im Verlauf.
- Verbindungen: „parent of“ (mit Parentage), „married to“, „partner of“, „sibling of“. Andere Gruppen kommen nicht vor.
- Wer gezeigt wird: die Start-Person; Vorfahren über „parent of“ bis zur Tiefe oben; Nachkommen bis zur Tiefe unten; die Kinder jedes gezeigten Vorfahren (ohne deren Nachkommen); alle Ehe- und Partner der gezeigten Personen (ohne deren Familien); „sibling of“-Partner gezeigter Personen, die nicht schon über gemeinsame Eltern dastehen. Jede Person höchstens einmal.
- Tiefe oben und unten je 0 bis 20, Start 2/2.
- Anordnung: eine Zeile pro Generation, Eltern über Kindern, Partner nebeneinander. Die genaue Anordnung (Kreuzungen klein halten) ist Sache der Umsetzung; Grundlage ist der freigegebene Entwurf aus M4.1.
- Kind mit genau einem bekannten Elternteil: Linie direkt vom Elternteil, Wort „other parent unknown“.
- „Hide uncertain“: blendet Verbindungen mit Certainty rumor/disputed aus und danach alle Personen, die nicht mehr mit der Start-Person verbunden sind.
- Klick auf ein Kästchen öffnet den Eintrag (so in der Roadmap festgelegt), Rechtsklick das Eintragsmenü.

**Ortsbaum (M4.3)**

- In der Gruppe der Seitenleiste für den Base Type Place. Die Gruppe enthält alle Einträge mit Base Type Place (auch eigener Typen darauf) als Baum über „located in“, das **bei der Present gilt**. Gruppen eigener Ortstypen bleiben flache Listen wie bisher (Orte erscheinen dort zusätzlich).
- Liegt ein Ort in einem Ort im Papierkorb, steht er oben. Gibt es bei der Present kein „located in“ (Zeitraum vorbei oder in der Zukunft), steht er ebenfalls oben.
- Auf-/Zugeklappt wird pro Ort gemerkt, wie die Gruppen der Seitenleiste (`/api/app/layout`). Der Pfad zum geöffneten Ort klappt beim Öffnen auf.

**Ortsübersicht (M4.3)**

- Auf der Eintragsseite jedes Eintrags mit Base Type Place, in der rechten Spalte. Ort und Aussehen legt der Entwurf aus M4.1 fest.
- **Inside:** alle Orte, die über „located in“ (bei der Present) direkt oder tiefer darin liegen, gruppiert nach dem Wert des Felds **Place Kind**, ohne Wert unter „Other“. Gruppen in der Reihenfolge der Auswahlliste. Bei nicht direkten Orten der direkte übergeordnete Ort als „in …“. Je Gruppe höchstens 10, darunter „Show N more“.
- **Life forms from here:** Lebensformen mit „comes from“ auf diesen Ort oder einen Ort aus Inside, bei Letzterem „from …“. Alle Zeiträume, beendete blasser.
- **Controlled by:** „controls“ auf diesen Ort (direkt), darunter „controls“ auf jeden übergeordneten Ort (Kette über „located in“ bei der Present), gedämpft mit „via …“. Mit Zeitraum und Gewissheit, beendete blasser. Direkte Kontrolle blendet geerbte nie aus.

**Structure (M4.4)**

- Gilt für Base Type State und Organization. Knopf „Structure“ auf der Eintragsseite, Rechtsklick „Show structure“, Seite im Verlauf.
- Nach oben: Ziele von „part of“ und „vassal of“. Nach unten: Quellen von „part of“ und „vassal of“ auf den Eintrag. Tiefe oben 0–20 (Start 1), unten 0–20 (Start 2). Jeder Eintrag höchstens einmal; mehrere übergeordnete = mehrere Linien. Für jeden innerhalb der gewählten Tiefe unterhalb des Starteintrags gezeigten Eintrag erscheinen auch alle nach „Hide uncertain“ sichtbaren übergeordneten Einträge mit eigener Linie darüber, ohne von zusätzlich aufgenommenen Einträgen aus weiterzusuchen.
- Kästchen: Typ-Symbol, Name, Existence (wie auf der Eintragsseite), Werte des Felds Organization Category, Leiter: Characters mit „leads“ auf den Eintrag, die bei der Present gelten; mehrere: alphabetisch der erste plus „+N“.
- Seitenteil für das ausgewählte Kästchen: Members (alle „leads“, „member of“, „works for“ von Characters, gruppiert nach Role; ohne Role nach Beziehungsart), Territory („controls“), Products („produces“), jeweils mit Zeitraum, Gewissheit, beendete blasser. Knöpfe „Open“ und „Show relations“.
- „Show relations“ öffnet das Netz ab diesem Eintrag mit den Gruppen Diplomacy und Economy eingeschaltet und allen anderen aus. Das wird als Zustand dieses Netzes gespeichert, als hätte der Autor die Filter selbst gesetzt.

**Testwelt (M4.5)**

- Ein Skript baut die Welt „Kethra Reach“ über den internen Server (keine Handarbeit an der Datenbank). Dieselben Daten nutzt `npm run screenshots` für die M4-Bilder.
- Ergebnis als ZIP des Welt-Ordners unter `docs/abnahme/kethra-reach.zip`, neu zu erzeugen, wenn sich die Struktur-Version ändert.
- Pflichtinhalt: drei Generationen mit Halbgeschwistern, einer Adoption, einem Gerücht-Vater, zwei nacheinander geschlossenen Ehen (eine geschieden), einem „sibling of“ ohne Eltern, einer Cousin-Ehe; Orte von der Galaxie bis zum Gebäude, eine umgezogene Station, eine Lebensform aus einer Region; Kethran Republic kontrolliert Kethra IV, die Free Vale Front hält Port Vale; ein State mit Teilstaat, Behörden, einem Vasallen und der Joint Border Authority mit zwei übergeordneten Einträgen; Leiter heute und früher, Mitglieder mit Role, Produkte.

## Testing Decisions

- Schnelle automatische Tests für die Berechnung im Server: wer im Stammbaum steht (Tiefe, Kinder der Vorfahren, Partner, sibling, Cousin-Ehe einmal, Hide uncertain), Ortsbaum bei der Present (Umzug, Papierkorb), Inside/Life forms/Controlled by (geerbt, direkt plus geerbt), Structure (mehrere Eltern, Leiter bei der Present, Tiefe). Vorbild: `test/network.test.ts`, `test/timeline.test.ts`.
- Die Oberfläche wird per `npm run screenshots` mit der Testwelt geprüft, mit Prüfungen auf die wichtigsten Elemente. Keine langen Testläufe.
- Entwürfe werden mit `scripts/draft-shot.mjs` fotografiert und mit den freigegebenen Bildern verglichen.

## Out of Scope

- Stichtag (wie sah die Familie, das Reich, der Planet im Jahr X aus) – nach dem MVP.
- Eigene Ansicht für Bündnisse und Handel zwischen Mächten (Tabelle „wer mit wem“) – nach dem MVP (#63). Bis dahin „Show relations“ ins Netz.
- Eingeführte Arten („kommt hier vor, stammt aber nicht von hier“) – braucht eine neue Beziehungsart, nach dem MVP.
- Characters auf der Ortsübersicht („wer kommt von hier“) – nicht verlangt.
- Kästchen von Hand anordnen im Stammbaum und in Structure.
- Karten und Atlas (#63).

## Further Notes

- Der alte Stammbaum-Entwurf (`docs/entwuerfe/stammbaum.png`) gilt bis zur Freigabe des neuen, außer: keine Reiter oben, „Show rumors“ wird „Hide uncertain“, „+“/„−“ für die Tiefe.
- In der Befragung selbst festgelegt und dem Nutzer genannt: Merken pro Start-Eintrag wie im Netz; erster Leiter plus „+N“; Gruppen eigener Ortstypen bleiben flach.
