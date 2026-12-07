# Spec M5 Abschluss

Spec für Meilenstein **M5 Abschluss**, den letzten Meilenstein des MVP. Ergebnis der Befragung vom 07.12.2026 (Claude-Sitzung „grill-with-docs“). Sie ersetzt Issue #75 (Archiv) und den alten M5-Abschnitt der Roadmap. Seit dem Umzug am 07.12.2026 wird im öffentlichen Repo `0le-292/builderr` gearbeitet, das Programm heißt ab M5.0 **Builderr**. Gebaut wird in den Teil-Issues M5.x auf dem Branch `m5`, der von `m4` abzweigt. Begriffe siehe `GLOSSARY.md` (App Update, Auto-Update, Test Build, Title Bar, Entry Image, Inline Image, Image File, Trash, Delete Forever, Handover, Revision), Grundsatzentscheidungen siehe `docs/adr/`. Ablauf mit Branches, Testversionen und Updates für den Nutzer: [docs/UPDATES-UND-BRANCHES.md](../UPDATES-UND-BRANCHES.md).

## Problem Statement

Mit M4 kann das Programm alles, was die Autoren zum Schreiben ihrer Welt brauchen. Vier Dinge fehlen noch, bevor sie wirklich anfangen:

- **Neue Versionen kommen umständlich an.** Jede Version muss man auf GitHub suchen, herunterladen und von Hand installieren. Bei zwei Autoren heißt das: Beide müssen daran denken, sonst öffnet eine ältere Version die Welt des anderen nicht mehr.
- **Gelöschtes ist unsichtbar.** Einträge landen im Papierkorb, aber es gibt keine Stelle, an der man sieht, was dort liegt, es zurückholt oder endgültig loswird.
- **Keine Bilder.** Ein Charakter ohne Porträt, ein Planet ohne Bild, ein Text ohne Skizze: Für eine Welt fehlt das Anschauliche.
- **Das Fenster sieht nicht nach dem Programm aus.** Oben sitzt die graue Windows-Leiste, darunter beginnt die dunkle Oberfläche.

## Solution

- **App Updates:** Das Programm findet neue Versionen selbst, lädt sie herunter und installiert sie beim Neustart. Mit **Auto-Update** sucht es bei jedem Start. Nach einem Update zeigt es, was neu ist. Die Installer liegen als Releases im öffentlichen Repo `0le-292/builderr`.
- **Neuer Name:** Das Programm heißt ab M5.0 **Builderr** (Fenster, Startmenü, Installer).
- **Papierkorb-Seite:** über das Welt-Menü, mit Restore, Delete forever und Empty trash.
- **Bilder:** ein **Entry Image** oben in der rechten Spalte jedes Eintrags und **Inline Images** im Text. Die Bilddateien liegen im Welt-Ordner und wandern beim Handover per ZIP mit.
- **Title Bar:** eine eigene Titelleiste in den Farben der Oberfläche, mit eigenen Fensterknöpfen. Welt-Menü, Back/Forward und die Suche wandern hinein.
- **Einstellungen** in zwei Gruppen: **App** (vorerst „General“ mit Version und Updates) und **World** (der bisherige „General“ heißt jetzt „World“, dann Types, Relations und die Listen).

**Fertig, wenn:** Die früh installierte Version findet die M5-Version als Update, installiert sie nach „Restart now“ und zeigt nach dem Neustart „Update successful“ mit den Neuerungen. In Kethra Reach haben Einträge Entry Images und Inline Images. Ein Eintrag lässt sich aus dem Papierkorb zurückholen, ein anderer endgültig löschen. Die Titelleiste ersetzt die graue Windows-Leiste. Der Welt-Ordner wird gezippt, an anderer Stelle entpackt und geöffnet, und alle Bilder sind noch da. **Damit ist das MVP fertig.**

## Arbeitsweise in M5

Wie ab M4 (Roadmap „Arbeitsweise“), mit zwei Besonderheiten:

- **Updates zuerst und früh auf `main`.** Updates lassen sich nur mit veröffentlichten `main`-Versionen prüfen. Deshalb werden der Release-Weg (M5.0) und die Updates im Programm (M5.1) zuerst gebaut. Sobald M4 auf `main` ist, mergt der Nutzer `m5` mit diesem Stand als **Zwischenstand** nach `main`, installiert die entstehende Version einmal von Hand und prüft in einer Mini-Abnahme, dass Settings → App → General die Version zeigt. Bis dahin werden in `m5` nur M5.0, M5.1 und Entwürfe gemergt. Danach kommt jeder weitere Merge auf `main` beim Nutzer als echtes Update an.
- **Entwürfe in einer Runde** (M5.2, Codex) für alles Neue an der Oberfläche außer dem Update-Ablauf. Claude prüft sie auf Widersprüche, der Nutzer gibt frei. Der Update-Ablauf in M5.1 kommt mit schlichten Hinweisen im vorhandenen Stil aus und wartet nicht auf die Entwürfe.

## User Stories

**App Updates**

1. Als Autor möchte ich in Settings → App → General sehen, welche Version installiert ist, damit ich mit dem anderen Autor abgleichen kann, ob wir dieselbe haben.
2. Als Autor möchte ich dort jederzeit „Check for updates“ drücken können, damit ich eine neue Version nicht erst beim nächsten Start bekomme.
3. Als Autor möchte ich Auto-Update dort ein- und ausschalten, und das Programm soll sich die Einstellung merken.
4. Als Autor möchte ich, dass Auto-Update nach der Installation eingeschaltet ist.
5. Als Autor möchte ich, dass das Programm mit Auto-Update bei jedem Start genau einmal sucht und eine gefundene Version still im Hintergrund lädt, damit ich nicht warten muss.
6. Als Autor möchte ich, dass bei ausgeschaltetem Auto-Update nichts passiert, bis ich selbst suche.
7. Als Autor möchte ich, wenn ein Update heruntergeladen ist, einen Hinweis „Update ready“ mit der neuen Versionsnummer und „Restart now“ sehen, ohne dass meine Arbeit unterbrochen wird.
8. Als Autor möchte ich, dass ein Update nie mitten in der Arbeit installiert wird, sondern nur auf „Restart now“ oder beim nächsten normalen Schließen.
9. Als Autor möchte ich, dass „Restart now“ zuerst alles speichert wie beim normalen Schließen und mich fragt („Close anyway / Keep open“), wenn das nicht klappt, damit ich durch ein Update nie Text verliere.
10. Als Autor möchte ich nach dem Neustart wieder in meiner zuletzt geöffneten Welt landen, wie nach jedem Start.
11. Als Autor möchte ich nach einem Update ein Pop-up „Update successful“ mit der neuen Versionsnummer und einer Liste der Neuerungen sehen, damit ich weiß, was sich geändert hat.
12. Als Autor möchte ich, dass die Neuerungen ohne Handarbeit entstehen, aus den Titeln der Pull Requests seit der letzten Version.
13. Als Autor möchte ich, wenn ein Update bereitliegt, auch einen kleinen Hinweis im Welt-Menü sehen, damit ich es nicht verpasse, wenn ich den ersten Hinweis weggeklickt habe.
14. Als Autor möchte ich auf dem Startbildschirm (keine Welt offen) unten klein die Version mit „Check for updates“ sehen, und „Restart to update“, wenn ein Update bereitliegt.
15. Als Autor möchte ich bei Auto-Update kein Pop-up bekommen, wenn die Suche scheitert (kein Internet), sondern nur in den Einstellungen „Last check failed“ mit Uhrzeit sehen.
16. Als Autor möchte ich bei „Check for updates“ per Klick eine klare Meldung bekommen, ob es ein Update gibt, keins gibt oder die Suche gescheitert ist.
17. Als Autor möchte ich, dass ein abgebrochener Download beim nächsten Start erneut versucht wird.
18. Als Autor möchte ich während eines Downloads in den Einstellungen sehen, wie weit er ist.
19. Als Autor möchte ich eine Testversion aus einem Pull Request neben meiner normalen Installation haben können, damit eine Abnahme meine normale Version nicht ersetzt.
20. Als Autor möchte ich in einer Testversion „Test build – updates off“ statt der Update-Knöpfe sehen, damit sie mir keine ältere `main`-Version als Update anbietet.
21. Als Autor möchte ich Installer immer an derselben Stelle finden (Releases von `0le-292/builderr`), alle alten Versionen inklusive.

**Einstellungen**

22. Als Autor möchte ich die Einstellungen in zwei Gruppen sehen, **App** und **World**, damit Programm- und Welt-Einstellungen nicht durcheinander stehen.
23. Als Autor möchte ich unter App einen Reiter „General“ haben, in den später weitere Programm-Einstellungen kommen.
24. Als Autor möchte ich die bisherigen Welt-Einstellungen (Name, Era Suffix, Present) unter World → „World“ finden, danach Types, Relations und die Listen wie bisher.
25. Als Autor möchte ich die Einstellungen nur noch über das Welt-Menü öffnen. Der Knopf „Settings“ unten links in der Seitenleiste fällt weg (der Platz bleibt für den Sync-Status aus M6).

**Papierkorb**

26. Als Autor möchte ich im Welt-Menü den Punkt „Trash (3)“ mit der Anzahl der Einträge im Papierkorb sehen.
27. Als Autor möchte ich, dass er eine eigene Seite öffnet, die wie die anderen Seiten im Verlauf liegt (Back/Forward).
28. Als Autor möchte ich dort jeden Eintrag im Papierkorb mit Typ-Symbol, Name, wann und von wem gelöscht sehen, zuletzt gelöschte oben.
29. Als Autor möchte ich einen Eintrag mit „Restore“ zurückholen, mit allen Verbindungen, Erwähnungen, Feldern, Text und Bildern.
30. Als Autor möchte ich einen Eintrag mit „Delete forever“ endgültig löschen, nach einer Nachfrage, die sagt, dass das nicht rückgängig zu machen ist.
31. Als Autor möchte ich mit „Empty trash“ alles auf einmal endgültig löschen, nach einer Nachfrage mit der Anzahl.
32. Als Autor möchte ich, dass beim endgültigen Löschen auch die Verbindungen des Eintrags verschwinden.
33. Als Autor möchte ich, dass Erwähnungen eines endgültig gelöschten Eintrags in anderen Texten als grauer Name ohne Link stehen bleiben, damit kein Text Löcher bekommt.
34. Als Autor möchte ich, dass nichts den Papierkorb von selbst verlässt.
35. Als Autor möchte ich bei leerem Papierkorb einen kurzen Hinweis sehen („Trash is empty“).
36. Als Autor möchte ich einen Eintrag im Papierkorb anklicken und ansehen können (nur lesen), bevor ich ihn zurückhole oder lösche, so wie heute ein Eintrag im Papierkorb angezeigt wird.

**Entry Image**

37. Als Autor möchte ich jedem Eintrag ein Bild geben, das oben in der rechten Spalte steht, z. B. ein Porträt, einen Planeten oder ein Wappen.
38. Als Autor möchte ich, dass das Bild ganz gezeigt wird, nicht beschnitten, in voller Breite der Spalte.
39. Als Autor möchte ich, dass ohne Bild nichts Platz wegnimmt: Die rechte Spalte beginnt dann direkt mit den Feldern.
40. Als Autor möchte ich ein Bild über eine kleine Zeile „+ Add image“ ganz unten in der rechten Spalte hinzufügen, unauffällig wie „+ Add field“.
41. Als Autor möchte ich ein Bild auch hinzufügen, indem ich eine Bilddatei auf die rechte Spalte ziehe.
42. Als Autor möchte ich „Add image“ auch im Rechtsklick-Menü des Eintrags finden.
43. Als Autor möchte ich beim Drüberfahren über das Bild „Replace“ und „Remove“ sehen.
44. Als Autor möchte ich mit einem Klick auf das Bild eine große Ansicht bekommen, die ich mit `Esc` oder Klick schließe.
45. Als Autor möchte ich, dass „Remove“ mit Undo geht, wie andere Änderungen am Eintrag.

**Inline Images**

46. Als Autor möchte ich Bilder in den Text einfügen über das `/`-Menü („Image“), per Ziehen einer Datei in den Text und per Einfügen aus der Zwischenablage (auch ein Screenshot ohne Datei).
47. Als Autor möchte ich für ein Bild im Text eine von drei Größen wählen: small, medium, full width.
48. Als Autor möchte ich, dass ein Bild im Text immer in einer eigenen Zeile steht, ohne Text drumherum.
49. Als Autor möchte ich einem Bild im Text eine Bildunterschrift geben können.
50. Als Autor möchte ich mit einem Klick auf ein Bild im Text dieselbe große Ansicht bekommen wie beim Entry Image.
51. Als Autor möchte ich ein Bild im Text wie anderen Text löschen, verschieben und mit `Ctrl+Z` zurückholen.

**Bilddateien**

52. Als Autor möchte ich, dass jedes Bild beim Einfügen in den Welt-Ordner kopiert wird, damit es beim Zippen dabei ist, auch wenn das Original auf meinem Rechner gelöscht wird.
53. Als Autor möchte ich PNG, JPG, WebP und GIF verwenden, bis 100 MB pro Bild, damit auch hochauflösende PNGs und große Karten gehen.
54. Als Autor möchte ich bei einer zu großen oder falschen Datei eine klare Meldung bekommen, was erlaubt ist.
55. Als Autor möchte ich, dass große Bilder das Programm nicht ruckeln lassen: Es zeigt eine kleinere Anzeige-Kopie, die große Ansicht nutzt das Original.
56. Als Autor möchte ich, dass Bilddateien im Welt-Ordner bleiben, auch wenn ich ein Bild entferne oder einen Eintrag endgültig lösche, weil frühere Revisions sie noch brauchen. Aufräumen kommt mit der späteren Galerie.
57. Als Autor möchte ich, dass beim Handover per ZIP alle Bilder ankommen.

**Title Bar**

58. Als Autor möchte ich statt der grauen Windows-Leiste eine Titelleiste in den Farben der Oberfläche, die sich mit dem Design-Preset mitändert.
59. Als Autor möchte ich darin Welt-Menü, Back/Forward und die Suche (`Ctrl+K`) haben, damit eine Zeile Platz frei wird.
60. Als Autor möchte ich eigene Knöpfe zum Minimieren, Maximieren/Wiederherstellen und Schließen im Stil des Programms.
61. Als Autor möchte ich das Fenster an freien Stellen der Titelleiste verschieben, per Doppelklick maximieren und wiederherstellen und an den Bildschirmrand ziehen, wie gewohnt.
62. Als Autor möchte ich, dass Schließen über den eigenen Knopf genauso speichert und fragt wie bisher.
63. Als Autor möchte ich die Titelleiste auch auf dem Startbildschirm sehen, dort ohne Welt-Menü.

**Testwelt**

64. Als Autor möchte ich zur Abnahme Kethra Reach mit Entry Images bei einigen Characters, Planeten und States, ein paar Inline Images und Einträgen im Papierkorb bekommen.

## Implementation Decisions

**Release-Weg (M5.0)**

- Releases im Repo selbst (`0le-292/builderr`, öffentlich): Installer, `latest.yml`, Blockmap, Neuerungen. Veröffentlicht wird mit dem eingebauten `GITHUB_TOKEN` des Workflows. Kein zweites Repo, kein eigener Zugangsschlüssel, kein Wizard. Das Programm braucht zum Suchen keinen Schlüssel.
- Versionsnummer `0.<Meilenstein>.<Laufnummer>`: Major und Minor stehen in `package.json` (in M5 `0.5.0`), die Laufnummer setzt der Build auf GitHub (`github.run_number`). Ab dem MVP-Ende `1.0.x`.
- Nur Builds von `main` werden veröffentlicht, als eigenes Release `v<Version>`. Alte Releases bleiben.
- **Test Build:** Builds aus Pull Requests nach `main` sind Test Builds (PRs in Meilenstein-Branches bauen keinen Installer). Sie installieren sich als eigenes Programm **„Builderr Test“** (eigene App-ID, eigener Startmenü-Eintrag, eigene Programm-Einstellungen) neben der normalen Installation und suchen keine Updates. Sie liegen unter Checks → Artifacts, 7 Tage lang.
- Neuerungen: Der Build sammelt die Titel der Pull Requests, die seit dem letzten veröffentlichten Release auf `main` gekommen sind (auch die, die vorher in einen Meilenstein-Branch gingen), und legt sie als Release-Notiz ab. Die Titel bleiben wie sie sind (deutsch).
- Das bisherige Release „latest“ und sein Workflow-Schritt fallen weg (ein Tag „latest“ ohne Versionsnummer würde den Updater verwirren). README und Klick-Listen verweisen auf die Releases-Seite.
- **Umbenennung in Builderr:** Produktname, App-ID (`com.ole292.builderr`), Installer-Name (`Builderr-Setup-<Version>.exe`), Fenstertitel und Name in der Sprachdatei. Der vorgeschlagene Ordner für neue Welten heißt „Builderr“ statt „Worldbuilding“. Vorhandene Welten bleiben, wo sie sind. Die Programm-Einstellungen (Autorname, zuletzt geöffnete Welten) beginnen neu, weil das Programm einen neuen Datenordner bekommt; das ist dem Nutzer bekannt. Glossar-Begriffe und Code-Namen (`World`, `Entry` …) bleiben.

**Updates im Programm (M5.1)**

- Updates über `electron-updater` aus den Releases von `0le-292/builderr`. Ob das unsignierte Programm Updates ohne Signatur-Prüfung annimmt, prüft das Issue zuerst und meldet es, falls nicht.
- Auto-Update ist eine Programm-Einstellung in `settings.json` (`src/server/app-settings.ts`), Start: an. Gemerkt werden außerdem Zeitpunkt und Ergebnis der letzten Suche und die Version vor einem Update (für „Update successful“).
- Die Update-Logik (Zustände: idle, checking, downloading mit Fortschritt, ready, failed; Regeln wie „eine Suche pro Start“, „Fehler bei Auto-Update still“) steckt in einem eigenen Baustein ohne Electron, mit schnellen Tests. Electron und `electron-updater` hängen nur als dünne Anbindung daran.
- „Restart now“ und das Installieren beim Schließen nehmen **den normalen Schließen-Weg** (`win.on('close')` in `src/main/index.ts` mit `before-close.ts`): erst speichern, bei Fehlern „Close anyway / Keep open“. Erst danach wird installiert.
- Neuerungen kommen aus der Release-Notiz. Nach dem Neustart vergleicht das Programm die gemerkte Version mit der laufenden und zeigt einmal „Update successful“.
- Einstellungen: Gruppen **App** und **World** in der Reiterleiste links. Der bisherige Reiter „General“ heißt „World“. Neu: App → „General“. Schlicht im vorhandenen Stil, die Entwürfe aus M5.2 dürfen ihn später verfeinern.
- Hinweis „Update ready“ im vorhandenen Stil (wie die Undo-Meldung), Hinweis im Welt-Menü und Zeile auf dem Startbildschirm.

**Papierkorb (M5.4)**

- Neue Abfragen im internen Server: Einträge im Papierkorb auflisten (mit `trashed_at`/`trashed_by`), endgültig löschen, Papierkorb leeren. Wiederherstellen gibt es schon (`restore`).
- Delete forever entfernt den Eintrag mit Feldwerten, Zeitangabe, Zweitnamen, Favoriten, Revisions und allen Verbindungen. Erwähnungen speichern heute nur die ID (`src/shared/text.ts`), eine unbekannte ID zeigt `MentionView` als „is-missing“. Deshalb schreibt der Server beim endgültigen Löschen den letzten Namen als zusätzliches Attribut in jede Erwähnung des Eintrags in anderen Texten. Das zählt nicht als Änderung („zuletzt geändert von“ bleibt), erzeugt keine Revision, und die Textfassung für die Suche enthält danach diesen Namen. Die Oberfläche zeigt eine solche Erwähnung als grauen Namen ohne Link.
- Keine neue Struktur-Version nötig (Datenbank: nein).
- Der Knopf „Settings“ unten links fällt in M5.3 weg, der Punkt „Trash (n)“ kommt in M5.4 ins Welt-Menü.

**Bilder (M5.5, M5.6)**

- **Datenbank: ja** (M5.5): Tabelle für Image Files (ID, Dateiname im Welt-Ordner, Originalname, Art, Größe, Breite, Höhe, angelegt von/am) und eine Spalte für das Entry Image am Eintrag.
- Dateien liegen im Welt-Ordner unter `images/`, mit der ID als Dateiname, daneben die Anzeige-Kopie (`images/preview/`, längste Seite 1600 px). Die Welt-Datei speichert nur Verweise, keine Bilddaten.
- Bilder werden über den internen Server ausgeliefert (ADR 0001), nicht als Datei geladen. So funktionieren sie im Server-Modus (M6) ohne Umbau.
- Inline Images stehen im Editor-JSON als eigener Baustein mit Image-File-ID, Größe und Bildunterschrift (ADR 0004). Die Bildunterschrift zählt für die Suche als Text.
- Erlaubt: PNG, JPG, WebP, GIF bis 100 MB. Keine SVG (könnte Code enthalten).
- Image Files werden im MVP nie gelöscht.
- Ziehen auf die Spalte und in den Text, Einfügen aus der Zwischenablage: Das Programm schickt die Datei an den Server, der sie prüft, kopiert und die Anzeige-Kopie baut.

**Title Bar (M5.3)**

- Rahmenloses Fenster mit eigenen Knöpfen (keine Windows-Knöpfe, kein Anordnen-Menü beim Drüberfahren). Ziehen und Doppelklick über Zugbereiche der Titelleiste.
- Farben, Abstände und Schriften nur aus Design-Variablen, damit Presets sie mitändern.
- Welt-Menü, Back/Forward und Suche ziehen aus Seitenleiste und Kopfzeile in die Titelleiste. Genaue Anordnung legt der freigegebene Entwurf fest.

**Allgemein**

- Alle Texte aus der Sprachdatei, alle Maße aus Design-Variablen.
- M5.3 und M5.4 nacheinander (beide ändern Welt-Menü und Seitenleiste). M5.5/M5.6 dürfen parallel dazu laufen.

## Testing Decisions

Getestet wird an wenigen, hohen Nahtstellen:

- **Server-Abfragen** wie bisher (Vorbild `test/entries.test.ts`): Papierkorb auflisten, endgültig löschen (Verbindungen weg, Erwähnungen bleiben), leeren; Bild hochladen (Art, Größe, Kopie in `images/`, Anzeige-Kopie), Entry Image setzen/entfernen mit Undo, Bild-Verweise im Text, Bilder überleben Delete forever.
- **Update-Baustein ohne Electron** mit nachgemachtem Updater: Zustände, eine Suche pro Start, Auto-Update aus, stille Fehler, erneuter Download nach Abbruch, „Update successful“ genau einmal, Test Build sucht nie.
- **Versionsnummer und Neuerungen** als kleines Skript mit eigenen Tests (Nummer aus `package.json` plus Laufnummer, PR-Titel aus Merge-Commits).
- Oberfläche per `npm run screenshots`. Titelleiste, Einstellungen, Papierkorb und Bilder bekommen Klicks und Prüfungen dazu.
- Der echte Update-Lauf (Download, Installation, Neustart) lässt sich nur auf Windows prüfen: in der Mini-Abnahme nach dem Zwischenstand und in der M5-Abnahme.

## Out of Scope

- Welt-Export/-Import als ZIP im Programm. Die Autoren zippen den Welt-Ordner selbst (Handover), Sync-Dienste nutzen sie nicht.
- Galerie, Bilder aufräumen, Bilder zuschneiden, Größe per Ziehen ändern, Text um Bilder fließen lassen.
- Bilder in Stammbaum, Netz, Ortsbaum, Suche oder Schnellwechsler.
- Der große Design-Durchgang mit `/unslop-ui`: nach M6, mit Vorschlägen zum Vergleichen.
- Code-Signatur des Installers.
- Anordnen-Menü von Windows 11 beim Drüberfahren über „Maximieren“.

## Further Notes

- In der Befragung von Claude festgelegt und dem Nutzer genannt: Test Builds installieren sich als eigenes Programm „Builderr Test“ (damit eine Abnahme die normale Installation nicht ersetzt); Anzeige-Kopie 1600 px; Bilder per Server ausgeliefert; keine SVG.
- Umzug am 07.12.2026: Das Repo ist öffentlich, damit GitHub Actions nichts kosten (vorher war das Kontingent erschöpft). Das alte Repo `0le-292/worldbuilding` bleibt privat als Archiv. Commits nur mit neutralen Adressen (Prüfung in „Checks“, Codex-Identität in `scripts/codex-setup.sh`).
- Eine World mit Bildern braucht eine höhere Struktur-Version. Ältere Programmversionen öffnen sie dann nicht mehr (Regel „Welt-Datei zu neu“). Mit Auto-Update ist das kein Problem, beim Handover sollten beide Autoren aber dieselbe Version haben (Settings → App → General).
- Echte Inhalte schreiben die Autoren erst nach dem MVP.
