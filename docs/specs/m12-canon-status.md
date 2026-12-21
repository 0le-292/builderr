# Spec M12 Canon Status

Spec für Meilenstein **M12 Canon Status** (GitHub-Meilenstein 16). Ergebnis der Befragung vom 21.12.2026 (Claude-Sitzung, zwei Runden, Grundlage: Idee #220). Gebaut wird in den Teil-Issues M12.0–M12.3 auf dem Branch `m12`, der von `main` abzweigt. M12 wird **vor dem Rest von M11** (#205, #196, #209) gebaut, damit die Gespeicherten Filter (#209) später nach dem Status filtern können. Begriffe siehe `GLOSSARY.md` (neu: **Canon Status**, **Discarded**; außerdem Entry, Trash, Certainty, Change Log, Edit Lock, Dashboard, Needs Work, Appearance, World Mirror, AI Access), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001, 0005, 0008).

## Problem Statement

- **Builderr kennt nur „steht drin“.** Bisher kommt nur Bestätigtes in Builderr, Ideen und Entwürfe liegen im privaten Lore-Repo. Unterwegs schreiben die Autoren aber direkt in der echten Welt und wollen Ideen dort festhalten, ohne dass sie wie beschlossene Fakten aussehen.
- **Die KIs können Entwurf und Kanon nicht unterscheiden.** Der **World Mirror** (M11.1) und **AI Access** (M9) zeigen jeden Eintrag gleich. Eine KI hält damit eine verworfene Idee für Teil der Welt.
- **Verworfene Ideen stören.** Wer eine Idee verwirft, will sie zum Nachlesen behalten, aber nicht mehr in Timeline, Stammbaum oder Atlas sehen. Der **Trash** ist dafür falsch, er ist zum Löschen gedacht.

## Solution

Jeder **Entry** bekommt einen **Canon Status**: **Idea**, **Draft**, **Canon** oder **Discarded**. Er ist eine feste Eigenschaft des Eintrags wie der Name, kein **Field**. Damit gilt er für alle **Base Types** gleich, lässt sich überall filtern und erscheint im **World Mirror** und in **AI Access**.

Das System ist **modular**: Eine Welt-Einstellung schaltet es für alle Autoren der Welt ein oder aus (Standard: an). Jeder Autor entscheidet selbst in **Appearance**, ob das Abzeichen neben den Namen in Listen steht und ob **Discarded**-Einträge in Listen grau erscheinen oder ganz fehlen.

**Fertig, wenn:**
- Nach dem Update steht in einer vorhandenen Welt jeder Eintrag auf Canon, ein neu angelegter Eintrag auf Draft.
- Auf der Eintragsseite steht der Canon Status neben dem Namen und lässt sich ändern, mit Undo. Die Änderung erscheint im **Change Log** und auf dem Dashboard unter „Recently edited“. Auf dem Test-Server sieht der zweite Autor sie ohne Neuladen.
- In der Seitenleiste lässt sich nach Canon Status filtern. Abzeichen in Listen lassen sich in Appearance ausschalten, ohne dass der Status auf der Eintragsseite verschwindet.
- Ein Discarded-Eintrag fehlt in Network, Timeline, Family Tree, Place Tree, Place Overview, Structure, Atlas und Needs Work. In Listen erscheint er grau oder gar nicht, je nach Appearance.
- Der Dashboard-Bereich „Not canon yet“ listet Idea- und Draft-Einträge.
- Im World Mirror steht `canon_status` im Kopf jeder Datei, AI Access liefert den Canon Status mit.
- Schaltet man das System in den Welt-Settings aus, verschwinden Abzeichen, Filter, „Not canon yet“ und der Status in Mirror und AI Access. Discarded-Einträge sind dann wieder überall sichtbar. Neue Einträge werden Canon. Nach dem Wiedereinschalten sind alle alten Werte noch da.

## Entscheidungen aus der Befragung

| # | Frage | Entscheidung |
|---|---|---|
| 1 | Status oder Tags | **Nur der Canon Status.** Freie Tags vielleicht später, ohne Issue und ohne Zeitpunkt. |
| 2 | Wo entstehen Ideen | **Ideen und Entwürfe werden ab jetzt direkt in Builderr geschrieben.** Das Lore-Repo bleibt Notizblock für KI-Chats. Es gilt weiterhin nur Builderr. |
| 3 | Werte | Idea, Draft, Canon, Discarded. Discarded heißt verworfen, aber behalten. Das ist etwas anderes als der Trash. |
| 4 | Wer darf auf Canon setzen | Jeder mit Schreibrecht in der Welt. Das Change Log hält fest, wer es war. Es gelten die üblichen Regeln des **Edit Lock**. |
| 5 | Startwert | Neue Einträge starten auf **Draft**. Der Startwert ist in den Welt-Settings umstellbar. Vorhandene Einträge werden bei der Umstellung **Canon**, denn bisher kam nur Kanon in Builderr. |
| 6 | Ein/Aus | Welt-Einstellung „Use Canon Status“, gilt für alle Autoren der Welt, **Standard an** (auch für vorhandene Welten nach dem Update). |
| 7 | Abzeichen in Listen | Einstellung pro Autor in Appearance, Standard an. Auf der Eintragsseite steht der Status immer, solange das System in der Welt an ist. |
| 8 | System aus | Werte bleiben gespeichert, aber alles ist unsichtbar (Abzeichen, Filter, Dashboard-Bereich, Mirror, AI Access). Neue Einträge werden still auf Canon gesetzt, damit beim Wiedereinschalten nicht alles „Draft“ ist. |
| 9 | Discarded | Fehlt in allen Spezialansichten und in Needs Work. In Listen pro Autor wählbar: grau (Standard) oder ausgeblendet, zusätzlich per Filter zeigbar. Idea und Draft erscheinen überall normal, nur mit Abzeichen. |
| 10 | Meilenstein | Eigener Meilenstein M12, gebaut vor dem Rest von M11. „Welt zu einem Datum“ wird zu M13. |
| 11 | Begriff | **Canon Status** (nicht nur „Status“): Die **Certainty** einer Relation sagt, wie sicher etwas *in der Welt* gilt. Der Canon Status sagt, wie weit *die Autoren* entschieden haben. |

## Arbeitsweise in M12

Wie bei M7–M10: **Codex** macht Entwürfe, Bau-Issues, Testwelt und Klick-Liste, **Claude** macht Befragung, Spec, Widerspruchs-Check der Entwürfe und das Abschluss-Review. M12.1 geht nach der Regel „Speichern/Datenverlust“ an **Claude**, weil die Umstellung die echte Welt auf dem VPS betrifft.

| Teil | Inhalt | Wer | Datenbank | Blockiert von |
|---|---|---|---|---|
| M12.0 | Entwürfe: Abzeichen und Auswahl auf der Eintragsseite, Abzeichen und graue Discarded-Zeilen in Seitenleiste und Suche, Filter in der Seitenleiste, Welt-Settings, Appearance, Dashboard-Bereich „Not canon yet“ | Codex | nein | – |
| M12.1 | Speichern und Regeln: Migration, Welt-Einstellungen, Server-Routen, Change Log, Edit Lock, Live Connection, Undo, Ausblenden in den Spezialansichten und Needs Work, World Mirror, AI Access, Schnittstellen-Nummer | Claude | **ja** | – (parallel zu M12.0) |
| M12.2 | Oberfläche: Eintragsseite, Listen, Suche, Quick Switcher, Vorschlagsliste, Filter, Welt-Settings, Appearance, Dashboard | Codex | nein | M12.0 (Freigabe), M12.1 |
| M12.3 | Testwelt, Klick-Liste mit Screenshots, Mac-Check (höchstens 5 Schritte), Roadmap | Codex | nein | M12.2 |

Danach: Codex-Review über `m12`, Abschluss-Review durch Claude, Abnahme durch den Nutzer per Screenshots und Mac-Check. **Erst nach bestandenem Mac-Check nach `main`**, weil der Merge die echte Welt auf dem VPS umstellt (Unterwegs-Regel).

## User Stories

1. Als Autor möchte ich eine neue Idee direkt in Builderr als Eintrag festhalten, ohne dass mein Mitautor sie für beschlossen hält.
2. Als Autor möchte ich einen Entwurf mit einem Klick auf Canon setzen, wenn wir uns einig sind.
3. Als Autor möchte ich eine verworfene Idee behalten, sie aber nicht mehr in Timeline, Stammbaum und Atlas sehen.
4. Als Autor möchte ich in der Seitenleiste nur Ideen und Entwürfe sehen, um daran weiterzuarbeiten.
5. Als Autor möchte ich auf dem Dashboard sehen, was noch nicht Kanon ist.
6. Als Autor möchte ich selbst entscheiden, ob Abzeichen meine Listen füllen und ob Verworfenes darin grau oder gar nicht erscheint.
7. Als Owner einer Welt, die so ein System nicht braucht, möchte ich es ganz abschalten können.
8. Als Nutzer möchte ich, dass eine KI im Browser über den World Mirror erkennt, welche Einträge nur Ideen oder verworfen sind.
9. Als Autor möchte ich im Change Log sehen, wer etwas auf Canon gesetzt hat.
10. Als Autor möchte ich eine versehentliche Statusänderung rückgängig machen.

## Implementation Decisions

### Speichern (M12.1)

- **Migration 15**: Spalte `canon_status` an `entry`, `TEXT NOT NULL DEFAULT 'canon'`, nur `idea`, `draft`, `canon`, `discarded`. Vorhandene Einträge werden damit Canon. An `world`: `canon_status_enabled INTEGER NOT NULL DEFAULT 1` und `new_entry_canon_status TEXT NOT NULL DEFAULT 'draft'` (nur `idea`, `draft`, `canon`). Change Log erlaubt die neue Art `canon_status`. Der Schritt kommt ans Ende von `MIGRATIONS`, nie einen alten Schritt ändern.
- **Werte im Code**: `CANON_STATUSES = ['idea', 'draft', 'canon', 'discarded']` in `src/shared/api.ts` neben `CERTAINTIES`. `EntrySummary` bekommt `canonStatus`, `WorldInfo` bekommt `canonStatusEnabled` und `newEntryCanonStatus`, `UpdateWorldInput` beide als optionale Felder.
- **Neuer Eintrag**: Ist das System an, bekommt er `newEntryCanonStatus`. Ist es aus, bekommt er `canon`. Das gilt für jeden Weg, einen Eintrag anzulegen (Dialog, Vorschlagsliste im Editor, Family-Tree- und Strukturansichten).
- **Ändern**: eigene Route für den Canon Status eines Entry. Braucht Schreibrecht und den Edit Lock des Eintrags wie andere Änderungen, setzt „zuletzt geändert von“, schreibt einen Change-Log-Eintrag `canon_status` mit altem und neuem Wert, geht über die Live Connection an alle verbundenen Programme und lässt sich per Undo zurücknehmen. Bei ausgeschaltetem System lehnt der Server die Änderung ab.
- **Welt-Settings**: „Use Canon Status“ und „New entries start as“ darf ändern, wer die übrigen Welt-Einstellungen ändern darf. Änderung erscheint als `settings` im Change Log.
- **Schnittstellen-Nummer** steigt von 7 auf 8, weil sich Entries und Welt-Einstellungen ändern. **Nachtrag aus dem Abschluss-Review (21.12.2026):** mit der Oberfläche steigt sie auf 9. M12.1 kam mit PR #233 vorab nach `main`, Version 0.5.62 trägt deshalb schon die 8, zeigt den Canon Status aber nirgends an. Ohne neue Nummer ließe sich ein solches Programm weiter mit dem fertigen Server verbinden und würde neue Entries unbemerkt als Draft anlegen.

### Wo Discarded fehlt (M12.1)

Nur wenn das System an ist. Die Ansichten fragen ihre Daten beim Server ab, deshalb filtert der Server:

- **Network**, **Timeline** (auch Relations), **Family Tree**, **Place Tree**, **Place Overview**, **Structure**, **Atlas** (Marker auf Discarded-Einträge fehlen, „Not on map yet“ ohne sie), **Needs Work**, Kennzahlen auf dem Dashboard.
- Verbindungen und Erwähnungen bleiben gespeichert. Auf der Eintragsseite eines anderen Eintrags erscheint eine Connection zu einem Discarded-Eintrag grau mit Abzeichen, in „Mentioned in“ ebenso. Mentions im Text bleiben normale Links.
- Öffnet man einen Discarded-Eintrag direkt, kann man ihn ganz normal lesen und bearbeiten.

### World Mirror und AI Access (M12.1)

- **World Mirror** (`src/server/mirror-markdown.ts`): Im Kopf jeder Datei `canon_status: idea|draft|canon|discarded`, direkt nach `base_type`. Die README der Welt zählt zusätzlich die Einträge je Canon Status. Discarded-Einträge bleiben im Spiegel, damit die KI verworfene Ideen erkennt. Ist das System aus, fehlen Zeile und Zählung.
- **AI Access** (`src/server/ai-queries.ts`): Jeder gelieferte Entry hat `canonStatus`. Die Suche bekommt einen optionalen Filter nach Canon Status. `docs/ai-access.md` erklärt kurz die vier Werte. Ist das System aus, fehlt das Feld.

### Oberfläche (M12.2, nach freigegebenem Entwurf)

- **Eintragsseite**: kleines Abzeichen neben dem Namen, Klick öffnet die Auswahl der vier Werte. Immer sichtbar, solange das System in der Welt an ist (unabhängig von Appearance).
- **Listen**: Seitenleiste, Favoriten, Suchseite, Quick Switcher, Vorschlagsliste im Editor, Papierkorb. Abzeichen nur, wenn die Appearance-Einstellung an ist. **Canon bekommt kein Abzeichen**, nur Idea, Draft und Discarded, damit die Listen bei einer fertigen Welt ruhig bleiben. Discarded-Zeilen grau oder ausgeblendet je nach Appearance. In der Vorschlagsliste stehen Discarded-Einträge am Ende.
- **Filter in der Seitenleiste**: Auswahl der Canon Status, die gezeigt werden (mehrere möglich, Standard: alle außer ausgeblendeten Discarded). Bleibt pro Autor nach einem Neustart erhalten.
- **Welt-Settings**: Schalter „Use Canon Status“ und Auswahl „New entries start as“ (Idea, Draft, Canon).
- **Appearance** (pro Autor, wie die Schalter aus M8 in `src/shared/accent-colors.ts`): „Show Canon Status in lists“ (Standard an) und „Discarded entries in lists“ mit „Dimmed“ (Standard) und „Hidden“.
- **Dashboard**: neuer Bereich „Not canon yet“ (Idea und Draft, zuletzt geändert zuerst, Klick öffnet den Eintrag), in Customize ein- und ausblendbar, Standard eingeblendet. Fehlt, wenn das System aus ist. „Recently edited“ zeigt Statusänderungen als „Canon Status“.
- Alle Texte aus der Sprachdatei, Farben nur aus Design-Variablen. Jeder der vier Werte bekommt eine Design-Variable für das Abzeichen, passend in allen sechs Themes.

## Testing Decisions

- **Schnelle Tests (M12.1):** Migration 15 auf einer gefüllten Welt-Datei aus M11 (alle Einträge Canon, Change Log vollständig, neue Art erlaubt), Startwert bei an und aus, jeder Weg zum Anlegen, Ändern mit Edit Lock, Schreibrecht und Undo, Ablehnung bei ausgeschaltetem System, Change-Log-Eintrag mit altem und neuem Wert, Ausblenden in jeder genannten Ansicht und in Needs Work nur bei eingeschaltetem System, Mirror-Kopf und README-Zählung an und aus, AI-Access-Feld und -Filter an und aus, Werte überstehen Aus- und Wiedereinschalten.
- **Screenshots (M12.2):** Eintragsseite mit offener Auswahl, Seitenleiste mit Abzeichen und grauem Discarded, Filter, Listen mit ausgeschalteten Abzeichen, Welt-Settings, Appearance, Dashboard mit „Not canon yet“, alles in Graphite und Paper.
- **Mac-Check (M12.3, höchstens 5 Schritte):** nur was Screenshots nicht zeigen, z. B. Statuswechsel mit Undo und Wechsel ans und aus in den Welt-Settings im „Builderr Test“ gegen den Test-Server.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.

## Out of Scope

- Freie Tags (vielleicht später, kein Issue).
- Status für einzelne Textabschnitte oder Felder innerhalb eines Eintrags.
- Abstimmung zu zweit („beide müssen zustimmen“).
- Eigene Darstellung von Idea/Draft in den Spezialansichten (z. B. gestrichelt). Sie erscheinen dort normal.
- Gespeicherte Filter (#209, folgt in M11).
- Weltregeln (#219, eigene Idee).

## Further Notes

- Entscheidungen des Nutzers am 21.12.2026: alle Empfehlungen aus Runde 1 angenommen; das System muss modular sein (Welt-Einstellung, Standard an; Abzeichen in Listen pro Autor abschaltbar, auf der Eintragsseite immer sichtbar); nur Status, keine Tags; eigener Meilenstein statt Unterbrechung von M11; Discarded in Listen grau oder ganz ausgeblendet; M12 vor dem Rest von M11, damit er schnell damit arbeiten kann.
- Selbst ergänzt (Einspruch möglich): Canon bekommt in Listen kein Abzeichen; Discarded fehlt außer in den genannten Ansichten auch in den Dashboard-Kennzahlen; Discarded bleibt im World Mirror; Startwert „New entries start as“ kann nicht Discarded sein.
- Glossar: **Canon Status** und **Discarded** neu, bei **Certainty** der Hinweis auf die Abgrenzung.
- Das Lore-Repo `0le-292/worldbuilding-lore` sollte in README und AGENTS.md vermerken, dass Ideen jetzt auch direkt in Builderr stehen und im World Mirror an `canon_status` zu erkennen sind. Das erledigt Claude in einer Sitzung mit Zugriff auf das Lore-Repo.
- Grundlage: Idee #220, wird beim Abschluss von M12 geschlossen.
