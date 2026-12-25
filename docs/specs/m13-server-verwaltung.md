# Spec M13 Server-Verwaltung

Spec für Meilenstein **M13 Server-Verwaltung** (GitHub-Meilenstein 15). Ergebnis der Befragung vom 25.12.2026 (Claude-Sitzung „grill-with-docs“, drei Runden, Grundlage: Idee #189). Gebaut wird in den Teil-Issues M13.0–M13.5 auf dem Branch `m13`, der von `main` abzweigt. Begriffe siehe `GLOSSARY.md` (neu: **World Access**, **Deleted World**, **Deactivated Account**, **Server Settings**; geändert: **Server Admin**, **Owner**, **Member**; außerdem Account, Sign-in, Edit Lock, Live Connection, World Mirror, Moved World, Interface Version), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001 und 0008).

## Problem Statement

M6 war bewusst nur das Minimum, mit dem zwei Autoren loslegen konnten. Seitdem fehlt:

- **Welten lassen sich nicht löschen.** Jeder kann Welten anlegen und hochladen, aber niemand wird eine wieder los, auch der **Server Admin** nicht.
- **Das eigene Passwort lässt sich nicht ändern.** Ein neues gibt es nur über die Container-Konsole in Portainer.
- **Konten lassen sich nicht verwalten.** Wer den Server erreicht, kann sich ein Konto anlegen, und niemand kann es ihm wieder nehmen.
- **Es gibt nur „darf schreiben“.** „Nur lesen“ war schon bei der M6-Planung gewünscht. Die Server-Datenbank kennt die Rolle, sie wird aber nirgends benutzt.
- **Ob die Sicherung geklappt hat, steht nur im Container-Log.** Wie man eine Sicherung zurückspielt, steht nirgends.

## Solution

Eine Seite **Server Settings**, erreichbar vom Start-Bildschirm und nur für **Server Admins** sichtbar, mit drei Bereichen:

- **Worlds:** alle Welten mit **Owner**, Größe und letzter Änderung. Herunterladen, Owner wechseln, löschen, wiederherstellen.
- **Accounts:** alle Konten mit ihren Rechten. Passwort zurücksetzen, deaktivieren, wieder aktivieren, neue Registrierungen abschalten.
- **Backups:** wann zuletzt gesichert wurde und ob es geklappt hat, dazu „Back up now“.

Rechte gibt es auf zwei Ebenen: pro **Account** („Server Admin“, „Can create worlds“) und pro **World** (**Owner**, „Can edit“, „Can read“).

**Fertig, wenn:**
- Ein zweites Konto öffnet Kethra Reach mit „Can read“, sieht alles, findet keinen Knopf zum Ändern, und der Server lehnt jede Änderung auch dann ab, wenn sie am Programm vorbei geschickt wird.
- Der Owner löscht eine Welt nach Eintippen des Namens. Sie verschwindet bei allen Members und aus dem **World Mirror** und lässt sich 30 Tage lang vollständig zurückholen, mit denselben Members.
- Nach „Reset password“ kommt die Person mit dem angezeigten Passwort hinein, aber erst weiter, wenn sie ein eigenes gesetzt hat.
- Ein deaktiviertes Konto kommt sofort nicht mehr hinein. Sein Name steht weiter an allem, was es geschrieben hat.
- Der letzte Server Admin kann sich weder das Recht nehmen noch deaktiviert werden.
- „Back up now“ legt eine Sicherung an, ohne eine tägliche Sicherung zu verdrängen. Eine damit nach der Anleitung zurückgespielte Welt ist vollständig.
- Vorhandene Server behalten nach dem Update alle Konten, Welten und Members, und alle Members dürfen weiter schreiben.

## Entscheidungen aus der Befragung

| # | Frage | Entscheidung |
|---|---|---|
| 1 | Nächster Meilenstein | **Server-Verwaltung.** „Welt zu einem Datum“ (#201, #198, #210) wird wieder zu Ideen, bis die echte Welt etwa 10 Einträge mit Zeitangabe hat (Stand 24.12.2026: keiner). Danach folgen als M14 die Schreibwerkzeuge. |
| 2 | Bereiche | Worlds, Accounts, Backups. Der Zeitplan der Sicherungen bleibt nur in Portainer, damit es keine zwei Stellen dafür gibt. |
| 3 | Rechte pro Konto | „Server Admin“ (mehrere möglich, mindestens einer bleibt) und „Can create worlds“ (Standard an, gilt auch fürs Hochladen). |
| 4 | Rechte pro Welt | Owner, „Can edit“, „Can read“. Nichts Feineres, etwa pro Eintrag. Wer bearbeiten darf, darf wie bisher auch den **Trash** endgültig leeren. |
| 5 | „Can read“ | Sieht alles, auch Ideas und Discarded, ändert nichts, kein „Download as ZIP“. Eigene Favoriten und Ansichten gehen. Nur Teile einer Welt zeigen bleibt Idee #208. |
| 6 | Welt löschen | Owner und Server Admin, Name eintippen, 30 Tage aufgehoben. Zurückholen können beide. |
| 7 | Owner wechseln | Ja, durch Owner oder Server Admin. Der bisherige Owner behält „Can edit“. |
| 8 | Konto entfernen | Nur **deaktivieren**, wiederherstellbar. Echtes Löschen mit späterem Neuanlegen ergäbe dieselbe Person doppelt (ADR 0008). Nachteil: Die E-Mail-Adresse bleibt auf dem Server. |
| 9 | Passwort | Jeder ändert seins selbst. Der Admin setzt zurück, sieht ein zufälliges Passwort genau einmal, die Person muss es beim nächsten Anmelden ändern. Der Portainer-Befehl bleibt als Notweg. |
| 10 | Registrierung | Lässt sich abschalten. |
| 11 | Sicherung zurückspielen | Kein Knopf im Programm, dafür eine geprüfte Anleitung. |
| 12 | Ort | Eigene Seite „Server settings“ vom Start-Bildschirm aus. Eigenes Passwort im vorhandenen Konto-Fenster. Rechte pro Welt unter „Members…“. |
| 13 | Aufteilung | Claude baut den Server-Teil, Codex Entwürfe, Oberfläche, Testwelt und Klick-Liste. |

## Arbeitsweise in M13

| Teil | Inhalt | Wer | Server-Datenbank | Blockiert von |
|---|---|---|---|---|
| M13.0 (#257) | Entwürfe: Server Settings mit drei Bereichen, Löschen und Zurückholen, Members mit Rechten, Konto-Fenster, erzwungener Passwortwechsel, Welt mit „Can read“ | Codex | nein | – |
| M13.1 (#258) | Server: Rechte und Konten | Claude | **ja** | – (parallel zu M13.0) |
| M13.2 (#259) | Server: Welten löschen, Owner wechseln, Sicherungen, Anleitung zum Zurückspielen | Claude | nein (Spalten kommen mit M13.1) | M13.1 |
| M13.3 (#260) | Oberfläche: Server Settings, Start-Bildschirm, Members, Konto-Fenster | Codex | nein | M13.0 (Freigabe), M13.1, M13.2 |
| M13.4 (#261) | Oberfläche: Welt mit „Can read“, Hinweise bei entzogenem Zugriff | Codex | nein | M13.0 (Freigabe), M13.1 |
| M13.5 (#262) | Testdaten, Klick-Liste mit Screenshots, Mac-Check, Roadmap | Codex | nein | M13.3, M13.4 |

M13.3 und M13.4 dürfen parallel laufen. Beide ändern die Sprachdatei: Wer als Zweites fertig ist, holt vorher `m13` in seinen Branch.

Danach Codex-Review, Abschluss-Review durch Claude, Mac-Check, dann alles **in einem Stück** nach `main`. **Die Welt-Datei ändert sich nicht**, `src/server/db/migrations.ts` bleibt unberührt. Es ändert sich nur die Server-Datenbank (`src/server/standalone/db.ts`).

## User Stories

1. Als Owner möchte ich eine hochgeladene Welt wieder löschen, ohne den Server Admin zu fragen.
2. Als Owner möchte ich eine versehentlich gelöschte Welt selbst zurückholen.
3. Als Owner möchte ich jemandem Lesezugriff geben, ohne dass er etwas verändern kann.
4. Als Owner möchte ich eine Welt an einen anderen Autor übergeben.
5. Als Leser möchte ich eine Welt ganz normal durchsuchen und alle Ansichten benutzen, mit meinen eigenen Favoriten.
6. Als Autor möchte ich mein Passwort selbst ändern.
7. Als Server Admin möchte ich sehen, welche Welten und Konten es auf dem Server gibt und wie viel Platz sie brauchen.
8. Als Server Admin möchte ich ein vergessenes Passwort zurücksetzen, ohne Portainer zu öffnen und ohne das endgültige Passwort zu kennen.
9. Als Server Admin möchte ich ein Konto deaktivieren, ohne dass sein Name aus der Welt verschwindet.
10. Als Server Admin möchte ich neue Registrierungen abschalten, sobald alle dabei sind.
11. Als Server Admin möchte ich im Programm sehen, ob die letzte Sicherung geklappt hat, und vor größeren Änderungen selbst eine anlegen.
12. Als Server Admin möchte ich eine Anleitung, mit der ich im Ernstfall eine Welt oder den ganzen Server zurückspielen kann.

## Implementation Decisions

### Server-Datenbank (M13.1)

- Ein neuer Schritt am Ende von `MIGRATIONS` in `src/server/standalone/db.ts`, der vorhandene bleibt unverändert:
  - `account`: `can_create_worlds` (Standard 1), `must_change_password` (Standard 0), `deactivated_at` (leer).
  - `world`: `deleted_at` (leer).
  - Eine Server-Einstellung „neue Registrierungen erlaubt“ (Standard an).
- `member.role` kennt `write` und `read` schon. Vorhandene Members bleiben `write`.
- `INTERFACE_VERSION` steigt von 10 auf 11: Ein älteres Programm kennt weder den erzwungenen Passwortwechsel noch „Can read“.

### Rechte (M13.1)

- **Lesen ist die Grundregel, Schreiben die Ausnahme.** An der Stelle, durch die jede Anfrage an eine Welt läuft (`/api/worlds/:id/*` in `src/server/standalone/app.ts`), lehnt der Server bei „Can read“ jede Methode außer `GET` und `HEAD` mit `forbidden` ab. Erlaubt bleibt nur eine **kurze feste Liste**: eigene Favoriten, eigene Ansichten (Network, Family Tree, Structure) und das Lebenszeichen der Live Connection. Eine später ergänzte Route ist damit von selbst gesperrt.
- Umgekehrt ist `GET …/download` für „Can read“ gesperrt.
- Ein Leser bekommt nie einen **Edit Lock** und kann nicht „Take over“.
- **AI Access** geht mit „Can read“, solange der Owner es für die Welt erlaubt.
- Wer „Members…“ verwaltet, setzt dort den **World Access**. Neue Members starten mit „Can edit“ wie bisher.
- „Can create worlds“ gilt für Anlegen und Hochladen. Beim Hochladen prüft der Server schon beim ersten Teilstück, nicht erst am Ende.
- Ein Server Admin darf wie bisher alles in jeder Welt.
- **Sofort wirksam:** Wird ein Zugriff verringert oder entzogen, enden die Edit Locks dieses Kontos in der Welt, und die Live Connection meldet es dem betroffenen Programm.

### Konten (M13.1)

- **Eigenes Passwort ändern:** altes und neues Passwort. Alle anderen **Sign-ins** des Kontos enden, der aktuelle bleibt.
- **Zurücksetzen:** zufälliges Passwort, nur in dieser einen Antwort, nie im Log. Alle Sign-ins des Kontos enden. Bis zum Passwortwechsel beantwortet der Server nur das eigene Konto, den Passwortwechsel und das Abmelden, alles andere mit einem eigenen Fehlercode. `builderr reset-password` in der Konsole verhält sich genauso.
- **Deaktivieren:** Alle Sign-ins enden sofort, Anmelden geht nicht mehr. Erst bei richtigem Passwort nennt die Antwort den Grund, sonst ließe sich ausprobieren, welche Konten es gibt. Mitgliedschaften bleiben gespeichert und gelten nach dem Aktivieren wieder.
- Gehört dem Konto noch eine nicht gelöschte Welt, lehnt der Server das Deaktivieren ab und nennt die Welten. Erst den Owner wechseln.
- **Falle:** `accounts.all()` füllt auch die **Author Lists** der Welten (`refreshWriterNames`, `writeNames`). Deaktivierte Konten müssen dort enthalten bleiben und nur in der Suche unter „Members…“ und bei der Wahl eines neuen Owners fehlen.
- **Mindestens ein aktiver Server Admin** bleibt immer, geprüft in derselben Transaktion wie die Änderung.
- **Registrierung aus:** `POST /api/accounts` wird abgelehnt. Gibt es noch gar kein Konto, geht es immer, sonst wäre ein frischer Server unbenutzbar.

### Welten löschen und übergeben (M13.2)

- Löschen setzt nur `deleted_at`. Ordner und Mitgliedschaften bleiben. Ab dann ist die Welt für alle `world_not_found`, auch für Server Admins, außer in den Listen zum Zurückholen.
- Reihenfolge beim Löschen: erst neue Anfragen abweisen, dann die verbundenen Programme benachrichtigen, dann die Welt-Datei schließen.
- Der Server prüft den eingetippten Namen selbst, nicht nur das Programm.
- **Endgültig:** Beim Start und einmal täglich entfernt der Server Welten, die länger als 30 Tage gelöscht sind, samt Ordner und Zeile. Schlägt das bei einer Welt fehl, geht es mit den anderen weiter, und der nächste Lauf versucht es erneut.
- **Sicherungen** nehmen gelöschte Welten weiter mit, solange der Ordner da ist.
- **World Mirror** (`src/server/standalone/world-mirror.ts`): Die Abfrage liest heute alle Zeilen von `world`. Gelöschte Welten müssen dort fehlen. Beim nächsten Lauf verschwindet ihr Ordner aus dem Spiegel, in der GitHub-Historie des privaten Repos bleibt er. Nach dem Zurückholen kommt er wieder.
- **Owner wechseln:** an ein aktives Konto. Der bisherige Owner wird Member mit „Can edit“, der neue verschwindet aus den Members.
- Eine zurückgeholte Welt, deren Owner inzwischen deaktiviert ist, gehört dem Server Admin, der sie zurückholt.

### Sicherungen (M13.2)

- Der Bereich nennt den letzten erfolgreichen Lauf, den letzten Fehlschlag und die vorhandenen Sicherungen mit Datum und Größe. Das Ergebnis des letzten Laufs übersteht einen Neustart.
- **„Back up now“** läuft nie gleichzeitig mit einer anderen Sicherung.
- **Falle:** Heute zählt jede Sicherung zu `BACKUP_KEEP` (Standard 14). Wer 14-mal klickt, hätte alle täglichen Sicherungen verdrängt. Sicherungen von Hand zählen deshalb getrennt, der Server behält die letzten drei.
- **Anleitung** in `deploy/README.md`: eine einzelne Welt zurückspielen, den ganzen Server zurückspielen. Jeweils mit gestopptem Container, richtigen Dateirechten (UID/GID 1000) und dem Hinweis, den heutigen Stand vorher beiseitezulegen. Ein automatischer Test führt dieselben Datei-Schritte aus und vergleicht Einträge, Bilder, Konten und Members.

### Oberfläche Server Settings (M13.3, nach freigegebenem Entwurf)

- Knopf „Server settings“ auf dem Start-Bildschirm, nur wenn das Konto auf mindestens einem verbundenen Server **Server Admin** ist. Bei mehreren Servern wählt man oben den Server.
- **Welt löschen** im Menü der Welt unter „My worlds“ (Owner und Server Admin) und unter Worlds. Das Fenster nennt den Namen, die 30 Tage und wer den Zugriff verliert, bietet „Download as ZIP“ an und verlangt den Namen. Liegt auf diesem Rechner noch die **Moved World** dazu, sagt es, dass sie nur lesbar und auf altem Stand ist.
- **Zurückholen:** Server Admin unter Worlds, Owner in „My worlds“ in einem eingeklappten Abschnitt „Recently deleted“ mit den restlichen Tagen. Ohne gelöschte Welt fehlt der Abschnitt.
- **Members…** bekommt pro Person „Can edit“ oder „Can read“ und „Make owner…“ mit Nachfrage.
- **Konto-Fenster** bekommt „Change password…“. Nach einem Reset erscheint nach dem Anmelden zuerst „Set a new password“.
- „Connect to server“ sagt bei abgeschalteter Registrierung, dass nur Anmelden geht.

### Oberfläche „Can read“ (M13.4, nach freigegebenem Entwurf)

- Das Programm hat für die **Moved World** schon einen Nur-lesen-Zustand (`readOnly` in `WorldShell.tsx`). „Can read“ nutzt denselben Weg. Unterschiede: eigener Hinweistext („You can read this world“ statt „Moved to …“), Favoriten gehen, die Welt aktualisiert sich live.
- Alle Ansichten durchgehen, auch Atlas, Timeline, Settings, Trash, Changes und das Rechtsklick-Menü. Knöpfe zum Ändern fehlen, statt eine Fehlermeldung auszulösen. World-Settings zeigen die Werte, ohne dass man sie ändern kann. Link Suggestions sind für Leser aus.
- **Zugriff entzogen, Welt gelöscht oder Konto deaktiviert, während sie offen ist:** zurück zum Start-Bildschirm mit einem Hinweis, was passiert ist. Wechselt „Can edit“ zu „Can read“, bleibt die Welt offen und wird nur lesbar. Noch nicht gespeicherter Text lässt sich in beiden Fällen aus dem Hinweis kopieren.
- Alle Texte aus der Sprachdatei, Farben nur aus Design-Variablen, passend in allen sechs Themes.

## Testing Decisions

- **Schnelle Tests (M13.1):** Datenbank aus M11 mit Konten, Welten und Members umstellen, ohne Verlust. Mit „Can read“ **jede** im Server angemeldete schreibende Route durchgehen und `forbidden` erwarten, außer der festen Liste. Die Routen kommen aus dem Server selbst, nicht aus einer von Hand gepflegten Aufzählung. Dazu Download gesperrt, Edit Lock endet beim Herabstufen, letzter Server Admin geschützt, Passwortwechsel und Reset mit den richtigen Sign-ins, gesperrte Routen vor dem Passwortwechsel, Deaktivieren und Aktivieren mit erhaltenem Namen in der Author List, Registrierung aus und frischer Server.
- **Schnelle Tests (M13.2):** Löschen und Zurückholen mit Members, falscher Name, offene Welt beim Löschen, Entfernen nach 30 Tagen mit gestellter Uhr, World Mirror ohne gelöschte Welt, Owner-Wechsel, Sicherung von Hand verdrängt keine tägliche, zwei Sicherungen gleichzeitig, Zurückspielen nach Anleitung.
- **Screenshots (M13.3, M13.4):** drei Bereiche der Server Settings, Löschen, „Recently deleted“, Members mit Rechten, erzwungener Passwortwechsel, Eintragsseite, Atlas und Settings mit „Can read“, alles in Graphite und Paper.
- **Mac-Check (M13.5), höchstens 5 Schritte**, allein machbar mit dem „Builderr Test“ und einem zweiten Testkonto auf dem Test-Server:
  1. Zweites Konto registrieren, abmelden, als Server Admin anmelden und ihm in Kethra Reach „Can read“ geben.
  2. Sein Passwort zurücksetzen, damit anmelden, neues Passwort setzen.
  3. Als zweites Konto Kethra Reach öffnen: lesen und suchen geht, ändern nicht.
  4. Wieder als Server Admin eine Wegwerf-Welt anlegen, löschen und zurückholen.
  5. „Back up now“ drücken, die neue Sicherung erscheint in der Liste.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.

## Out of Scope

- Einladungslinks, Mails, 2FA, öffentlicher Betrieb und Browser-Zugang (#190).
- Zeitplan und Anzahl der Sicherungen im Programm einstellen (bleibt in Portainer).
- Sicherung per Knopf zurückspielen.
- Konten endgültig löschen.
- Rechte pro Eintrag, Teile einer Welt für Testleser (#208).
- Eigenes Protokoll für Verwaltungsaktionen.
- Server-Update aus dem Programm heraus („Pull and redeploy“ und Watchtower reichen).

## Further Notes

- **Selbst ergänzt (Einspruch möglich):** Sicherungen von Hand zählen getrennt, der Server behält drei davon; gelöschte Welten lassen sich nicht vor Ablauf der 30 Tage endgültig entfernen; der Portainer-Befehl verlangt danach ebenfalls ein neues Passwort; eine zurückgeholte Welt eines deaktivierten Owners geht an den Server Admin; Link Suggestions sind für Leser aus; „Recently deleted“ für Owner auf dem Start-Bildschirm.
- Mit der Zusammenfassung am 25.12.2026 bestätigt: Rückkehr zum Start-Bildschirm bei entzogenem Zugriff, „Download as ZIP“ vor dem Löschen, Verschwinden aus dem World Mirror, „Can edit“ für den bisherigen Owner, Deaktivieren erst ohne eigene Welt.
- „Deaktiviert“ statt „gesperrt“: Gesperrt sind im Glossar Einträge mit **Edit Lock**.
- Grundlage: Idee #189, wird beim Abschluss von M13 geschlossen.
- **Beim Bau von M13.1 ergänzt:**
  - Ein Server Admin darf immer Welten anlegen, auch wenn „Can create worlds“ bei ihm aus ist. Die Einstellung gilt wieder, sobald er kein Server Admin mehr ist. In den Server Settings steht deshalb die Einstellung selbst.
  - Ein neues Passwort muss sich vom bisherigen unterscheiden. Sonst ließe sich das zurückgesetzte, das der Server Admin kennt, einfach behalten.
  - Endet eine Anmeldung (Abmelden, Reset, Passwortwechsel, Deaktivieren), endet auch die Live Connection. Der Reset über die Konsole wirkt darauf nach höchstens 10 Sekunden, auf alle anderen Anfragen sofort.
  - Deaktivierte Members bleiben in „Members…“ sichtbar und als deaktiviert erkennbar. Neu hinzufügen lassen sie sich nicht.
  - Wird „Can create worlds“ während eines Uploads entzogen, bricht er ab und die Welt auf dem Rechner bleibt bearbeitbar.
  - Rechte werden direkt vor dem Schreiben noch einmal geprüft, nicht nur beim Eintreffen der Anfrage. Sonst könnte eine offen gehaltene Anfrage den Entzug überleben.
  - Wer eine Welt nur liest, kommt nicht in ihre Author List. Erst ein eigener Favorite trägt ihn ein, weil dieser auf sie verweist.
- **Beim Bau von M13.2 ergänzt:**
  - Löschen und Übergeben gehen auch bei einer beschädigten Welt-Datei. Statt des Namens zeigt der Server dann ihre Kennung, und die wird auch eingetippt. Sonst bliebe eine solche Welt für immer liegen, und ihr Owner ließe sich nie deaktivieren.
  - Eine zurückgeholte Welt eines deaktivierten Owners geht nach derselben Regel über wie beim Wechsel: Er bleibt Member mit „Can edit“ und hat das wieder, falls sein Konto aktiviert wird.
  - Nach 30 Tagen bleibt eine Welt bis zum nächsten täglichen Lauf in der Liste („0 Tage“) und lässt sich so lange noch zurückholen. Der Lauf wartet, bis eine laufende Sicherung fertig ist.
  - „Back up now“ antwortet sofort, die Sicherung läuft im Hintergrund weiter. Wird währenddessen die tägliche fällig, folgt sie direkt danach, statt auszufallen.
  - Eine beschädigte Welt-Datei lässt wie bisher die ganze Sicherung fehlschlagen, damit es auffällt. Ist die Welt gelöscht, sichert der Server ihre Dateien unverändert mit. Sonst gäbe es bis zu 30 Tage lang gar keine Sicherungen, und auch ein Update käme nicht durch.
  - Beim Start entfernt der Server Reste von Sicherungen, die mitten im Lauf abgebrochen wurden.
  - Kam die Antwort auf ein Hochladen nicht an und wurde die Welt auf dem Server inzwischen gelöscht, gilt der Umzug trotzdem als abgeschlossen. Die Welt lässt sich ja zurückholen.
  - Sicherungen vor einem Update zählen wie bisher zu `BACKUP_KEEP` und gelten in der Liste nicht als von Hand gemacht.
  - Die eigenen Ansichten (Anordnung in Network, Family Tree, Structure) stehen nicht in den Sicherungen. Die Anleitung übernimmt sie aus dem bisherigen Stand.
