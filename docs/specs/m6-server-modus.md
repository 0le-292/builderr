# Spec M6 Server-Modus

Spec für Meilenstein **M6 Server-Modus**, den ersten Meilenstein nach dem MVP. Ergebnis der Befragung vom 08.12.2026 (Claude-Sitzung „grill-with-docs“, zwei Runden auf Grundlage der Fragenliste des Nutzers). Gebaut wird in den Teil-Issues M6.x auf dem Branch `m6`, der von `main` abzweigt. Begriffe siehe `GLOSSARY.md` (Server Mode, Account, Writer Name, Server Admin, Owner, Member, Local World, Server World, Author List, Edit Lock, Take Over, Sync Status, Change Log, Test Server), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001 und ADR 0008).

## Problem Statement

Mit M5 ist das MVP fertig, und die beiden Autoren wollen ihre Welt wirklich schreiben. Bis jetzt gilt der **Handover**: Es schreibt immer nur, wer gerade den Welt-Ordner hat, und der Ordner wird von Hand als ZIP weitergegeben. Das heißt:

- **Nur einer kann schreiben.** Will der andere etwas nachtragen, muss er warten oder den Ordner anfordern.
- **Der Ordner wandert von Hand.** Wer vergisst, ihn zurückzugeben, arbeitet am alten Stand weiter, und es entstehen zwei Fassungen der Welt.
- **Es gibt keine gemeinsame Sicherung.** Jede Kopie liegt auf irgendeinem PC.
- **„Wer hat was geändert“ ist dünn.** Gespeichert sind nur der letzte Bearbeiter je Eintrag und die Autoren der Textfassungen, als Name im Text. Für die Ideen aus Issue #1 (Zuletzt bearbeitet, Aktivitätskalender) reicht das nicht, und was jetzt nicht gespeichert wird, ist später verloren.

## Solution

M6 ist das **Minimum, mit dem beide gleichzeitig auf einer Welt arbeiten können**. Alles, was darüber hinausgeht, kommt später (siehe „Out of Scope“).

- **Server als Docker-Stack** auf dem Layer7-VPS des Nutzers, eingerichtet über Portainer, erreichbar nur über Tailscale. Derselbe Server wie im Programm (ADR 0001), ergänzt um Konten.
- **Konten:** Registrieren mit Writer Name, E-Mail und Passwort, Anmelden im Programm. Das erste Konto wird **Server Admin**. Keine Mails.
- **Welten auf dem Server:** Jedes Konto darf Welten anlegen oder hochladen und wird ihr **Owner**. Der Owner fügt **Members** hinzu, die schreiben dürfen.
- **Start-Bildschirm „My worlds“** mit lokalen und Server-Welten, „Connect to server“, Hochladen, Herunterladen als ZIP und Members.
- **Gleichzeitig arbeiten:** **Edit Lock** pro Eintrag mit **Take Over**, Änderungen des anderen erscheinen von selbst, **Sync Status** unten links.
- **Sicherheit der Daten:** tägliche Sicherung in einen Ordner auf dem VPS (eine Stunde vor dem VPS-Backup), Sicherung vor jedem Server-Update, nächtliche Updates per Watchtower.
- **Autoren mit fester Kennung** (ADR 0008) und **Change Log** in jeder Welt, lokal wie auf dem Server.
- **Test-Server** für Abnahmen.

**Fertig, wenn:** Der Server läuft als Stack in Portainer, nur über Tailscale erreichbar. Beide Autoren haben ein Konto. Kethra Reach (oder die echte Welt) ist hochgeladen, die alten Namen sind den Konten zugeordnet, und der lokale Ordner öffnet sich nur noch zum Lesen. Beide haben die Welt gleichzeitig offen: Was der eine an Verbindungen anlegt, sieht der andere nach wenigen Sekunden. Einen Eintrag, an dem der eine schreibt, sieht der andere gesperrt, kann ihn per „Take over“ übernehmen, und dabei geht kein Satz verloren. Nach einem Neustart des Containers mit neuer Version liegt eine Sicherung im Backup-Ordner, und die Welt öffnet sich wie vorher. „Download as ZIP“ ergibt eine Welt, die sich lokal mit den richtigen Autorennamen öffnet.

## Arbeitsweise in M6

Wie ab M4 (Roadmap „Arbeitsweise“). Weil M6 viel mit Speichern und Datenverlust zu tun hat, bekommt Claude mehr Bau-Issues als in M4/M5:

| Teil | Inhalt | Wer | Datenbank |
|---|---|---|---|
| M6.0 | Entwürfe für alles Neue an der Oberfläche | Codex, Freigabe durch den Nutzer, Widerspruchs-Check durch Claude | nein |
| M6.1 | Autoren-Kennung und Author List (ADR 0008), Change Log | Codex, Review durch Claude | ja (zuerst) |
| M6.2 | Konten, Anmelden, Owner/Members, Rechte im Server | Claude | ja (Server-Datenbank, nach M6.1) |
| M6.3 | Docker-Image, Stack-Datei, Watchtower, Backups, Test-Image pro PR | Codex | nein |
| M6.4 | Programm verbindet sich: Start-Bildschirm, Hochladen mit Zuordnung, Herunterladen | Claude (wandert zu Codex, wenn das Claude-Limit knapp ist) | nein |
| M6.5 | Edit Lock, Take Over, Live-Aktualisierung, Sync Status, Verbindungsabbruch | Claude | nein |
| M6.6 | Bildfehler aus M5, Test-Stack mit Kethra Reach, Klick-Liste, Roadmap | Codex | nein |

M6.0 und M6.1 können parallel laufen. M6.2 und M6.3 können parallel laufen, sobald M6.1 gemergt ist. M6.4 baut auf M6.0, M6.2 und M6.3 auf, M6.5 auf M6.4. Danach wie gewohnt Codex-Review, Claude-Abschluss-Review und Abnahme.

Ab M6.3 hat jeder Pull Request zusätzlich ein **Test-Image** des Servers. Der Nutzer betreibt dafür in Portainer einen zweiten Stack `builderr-test` (siehe „Test-Server“). Abnahmen des Servers laufen nur dort.

## User Stories

**Server einrichten und betreiben**

1. Als Server Admin möchte ich den Server als Stack in Portainer einrichten, indem ich eine fertige Stack-Datei aus dem Repo einfüge und zwei, drei Werte anpasse, damit ich nichts selbst bauen muss.
2. Als Server Admin möchte ich in der Stack-Datei festlegen, auf welcher Adresse der Server erreichbar ist (die Tailscale-Adresse des VPS), damit er nicht offen im Internet steht.
3. Als Server Admin möchte ich in der Stack-Datei festlegen, wo die Welten und wo die Sicherungen auf dem VPS liegen, damit mein nächtliches VPS-Backup beide Ordner mitnimmt.
4. Als Server Admin möchte ich in der Stack-Datei Uhrzeit, Häufigkeit und Anzahl der Sicherungen einstellen können (Start: täglich um 03:00, 14 behalten), damit die Sicherung vor meinem VPS-Backup (04:00) fertig ist.
5. Als Server Admin möchte ich, dass der Server jede Welt so sichert, dass die Sicherung nie halb geschrieben ist, auch wenn gerade jemand schreibt.
6. Als Server Admin möchte ich, dass sich der Server jede Nacht selbst auf die neueste Version bringt (Watchtower im Stack, abschaltbar), damit er zum Programm passt, das sich nach jedem Merge aktualisiert.
7. Als Server Admin möchte ich nach einem fertigen Meilenstein in Portainer „Pull and redeploy“ drücken und sofort die neue Version haben, ohne auf die Nacht zu warten.
8. Als Server Admin möchte ich, dass der Server beim Start mit einer neuen Version zuerst alle Welten sichert und erst dann die Welt-Dateien umbaut, egal wie das Update kam.
9. Als Server Admin möchte ich ein vergessenes Passwort mit einem Befehl in der Container-Konsole (Portainer → Console) zurücksetzen können.
10. Als Server Admin möchte ich im Container-Log sehen, wann gesichert wurde und ob dabei etwas schiefging.

**Konten und Anmelden**

11. Als Autor möchte ich im Programm „Connect to server“ wählen, die Adresse eingeben und mich anmelden oder registrieren.
12. Als Autor möchte ich mich mit Writer Name, E-Mail und Passwort registrieren. Das Programm schlägt meinen bisherigen Namen als Writer Name vor.
13. Als erster Autor auf einem frischen Server möchte ich automatisch Server Admin werden.
14. Als Autor möchte ich angemeldet bleiben, bis ich mich abmelde, damit ich nicht bei jedem Start ein Passwort eingeben muss.
15. Als Autor möchte ich meinen Writer Name ändern können, und alle „zuletzt geändert von“ zeigen danach den neuen Namen.
16. Als Autor möchte ich eine verständliche Meldung bekommen, wenn E-Mail oder Passwort falsch sind oder der Server nicht erreichbar ist.

**Start-Bildschirm „My worlds“**

17. Als Autor möchte ich unter „My worlds“ meine lokalen Welten und die Welten aller verbundenen Server in einer Liste sehen. Server-Welten zeigen statt des Pfads „on <Server> · Owner: <Writer Name>“.
18. Als Autor möchte ich mit „Create world“ wählen, ob die Welt lokal oder auf einem verbundenen Server entsteht.
19. Als Autor möchte ich bei einer lokalen Welt im „…“-Menü „Upload to server…“ wählen.
20. Als Autor möchte ich beim Hochladen jeden Namen, der in der Welt vorkommt, einem Konto auf dem Server zuordnen (oder als reinen Namen stehen lassen), damit „zuletzt geändert von“, Fassungen und Favoriten danach zu den richtigen Konten gehören.
21. Als Autor möchte ich, dass sich die lokale Welt nach dem Hochladen nur noch zum Lesen öffnet und sagt, auf welchem Server sie jetzt liegt, damit niemand versehentlich an einer zweiten Fassung weiterschreibt.
22. Als Autor möchte ich bei einer Server-Welt „Download as ZIP“ wählen, und das ZIP öffnet sich nach dem Entpacken als normale lokale Welt mit den richtigen Autorennamen.
23. Als Owner möchte ich bei einer Server-Welt „Members…“ öffnen, ein Konto über Writer Name oder E-Mail suchen und hinzufügen oder entfernen.
24. Als Autor möchte ich oben rechts weiter „Writing as <Name>“ für lokale Welten sehen; in Server-Welten gilt mein Writer Name.

**Gleichzeitig arbeiten**

25. Als Autor möchte ich, dass ein Eintrag erst gesperrt wird, wenn ich etwas daran ändere (Text, Felder, Zweitnamen, Bild), und wieder frei ist, wenn ich die Seite verlasse. Lesen sperrt nie.
26. Als Autor möchte ich bei einem fremd gesperrten Eintrag sehen, wer gerade schreibt, und den Eintrag trotzdem lesen können.
27. Als Autor möchte ich bei einem fremd gesperrten Eintrag einen rot hervorgehobenen Knopf „Take over“ haben.
28. Als Autor, dessen Eintrag übernommen wird, möchte ich, dass alles, was ich geschrieben habe, gespeichert bleibt. Text, der noch unterwegs war, landet als eigene Fassung. Meine Seite wechselt auf nur lesen mit „<Name> has taken over“.
29. Als Autor möchte ich, dass meine Sperre von selbst endet, wenn mein Programm 2 Minuten lang keine Verbindung zum Server hat (Absturz, WLAN weg), damit der andere nicht ausgesperrt bleibt.
30. Als Autor möchte ich Verbindungen, Einstellungen, Vorlagen und Beziehungsarten jederzeit ändern können, ohne Sperre. Sie werden sofort gespeichert.
31. Als Autor möchte ich, dass Änderungen des anderen (neue Einträge, Verbindungen, Texte, Felder, Papierkorb, Einstellungen) nach wenigen Sekunden bei mir erscheinen, ohne Neuladen, in Seitenleiste, Eintragsseite und allen Ansichten.
32. Als Autor möchte ich unten links den Sync Status sehen: „Saved“, „Saving…“ oder „No connection“.
33. Als Autor möchte ich bei einem Verbindungsabbruch im offenen Text weitertippen können. Gespeichert wird, sobald die Verbindung zurück ist.
34. Als Autor möchte ich, dass bei „No connection“ alles andere (neue Einträge, Verbindungen, Felder anderer Einträge) gesperrt ist, mit einem Hinweis warum.
35. Als Autor möchte ich beim Schließen mit ungespeichertem Text wie in M3 „Close anyway / Keep open“ gefragt werden.
36. Als Autor möchte ich, dass Text, den ich ohne Verbindung geschrieben habe, nie den Text des anderen überschreibt (Regel siehe „Implementation Decisions“, Abschnitt „Gleichzeitig arbeiten“).

**Versionen**

37. Als Autor möchte ich beim Verbinden eine klare Meldung bekommen, wenn Programm und Server nicht zusammenpassen: „Server needs update“ oder „Please update Builderr“, statt Fehlern mitten im Arbeiten.

**Change Log und Autoren**

38. Als Autor möchte ich, dass jede Welt ab M6 jede Änderung protokolliert (wer, wann, welcher Eintrag, welche Art), lokal wie auf dem Server, damit das Dashboard aus #1 später eine vollständige Geschichte hat.
39. Als Autor möchte ich, dass meine vorhandenen Welten beim ersten Öffnen mit M6 ohne Verlust umgebaut werden: Die Namen an Einträgen, Fassungen, Favoriten und im Papierkorb werden zur Author List.

**Test-Server**

40. Als Nutzer möchte ich einen zweiten Stack `builderr-test` mit eigenem Port und eigenen Daten betreiben, der das Test-Image eines Pull Requests nutzt.
41. Als Nutzer möchte ich, dass sich „Builderr Test“ nur mit einem Test-Server verbindet und das normale Builderr nur mit einem echten Server, damit eine halbfertige Version nie die echte Welt berührt.

**Aus M5 übrig**

42. Als Autor möchte ich, dass ein Inline Image, das ich aus einer anderen Welt kopiere und einfüge, richtig angezeigt wird (Randfall aus M5 prüfen und beheben).

## Implementation Decisions

**Server und Stack (M6.3)**
- Ein Docker-Image `ghcr.io/0le-292/builderr-server`, gebaut per GitHub Actions aus jedem Merge auf `main` (Tag `latest` und Versionsnummer) und aus jedem Pull Request (Tag `pr-<Nummer>`). Das Repo ist öffentlich, Actions und Registry kosten nichts.
- Im Container läuft derselbe Server-Code wie im Programm, ohne Electron. Teile, die heute lokale Ordner auswählen, bekommen auf dem Server feste Ordner: `/data` (Server-Datenbank und Welten) und `/backups`.
- `docker-compose.yml` im Repo (`deploy/`) als Vorlage für Portainer, mit Kommentaren auf Deutsch: Port gebunden an die Tailscale-Adresse (`100.x.y.z:<Port>:<Port>`), Ordner für Daten und Sicherungen, `TZ=Europe/Berlin`, Backup-Zeitplan (Start `0 3 * * *`), Anzahl Sicherungen (Start 14), Watchtower nur für Builderr mit Zeitplan (Start 02:00).
- Eine zweite Vorlage `docker-compose.test.yml` für den Test-Stack (anderer Port, andere Ordner, Kennzeichen „Test-Server“, Image-Tag wird pro Abnahme eingetragen).
- Sicherung: pro Welt eine in sich stimmige Kopie der Welt-Datei (SQLite-Sicherungsfunktion, kein einfaches Dateikopieren) plus die Bilddateien, dazu die Server-Datenbank. Ältere Sicherungen über der eingestellten Anzahl werden gelöscht. Beim Start mit geänderter Version zuerst eine Sicherung, dann die Umbauten der Welt-Dateien.
- Befehl zum Zurücksetzen eines Passworts im Container, z. B. `builderr reset-password <E-Mail>`, gibt ein neues Einmal-Passwort aus.

**Konten und Rechte (M6.2)**
- Eine **Server-Datenbank** (eigene SQLite-Datei neben den Welten) mit Konten, Anmeldungen, Welten und Members. Die Welt-Dateien selbst bleiben wie lokal.
- Passwörter nur als Hash nach Stand der Technik (z. B. `scrypt` aus Node). Anmeldung ergibt einen langlebigen Schlüssel, den das Programm sicher speichert. Kein 2FA in M6, aber so gebaut, dass es ohne Umbau der Daten ergänzt werden kann.
- Rollen in M6: **Server Admin** (erstes Konto, darf alles, hat in M6 aber keine eigene Oberfläche), **Owner** und **Member** (darf schreiben). Die Mitgliedschaft wird so gespeichert, dass später „nur lesen“ dazukommen kann.
- Jedes Konto darf Welten anlegen. Jede Anfrage an eine Welt prüft, ob das Konto Owner oder Member ist (oder Server Admin).
- Der Writer Name wird bei jeder Änderung in die Author List aller Welten geschrieben, in denen das Konto vorkommt.
- Der Server gibt eine **Schnittstellen-Nummer** bekannt, die sich nur ändert, wenn Programm und Server nicht mehr zusammenpassen. Das Programm prüft sie beim Verbinden.

**Autoren und Change Log (M6.1, ADR 0008)**
- Umbau der Welt-Datei: Author List (Kennung, Name), alle Spalten mit Autorennamen (`created_by`, `updated_by`, `trashed_by`, `favorite.author`, `entry_revision.author` und ähnliche) zeigen danach auf eine Kennung. Vorhandene Namen werden zu Einträgen der Author List, nichts geht verloren.
- Das Programm erzeugt beim ersten Start (bzw. beim ersten Start mit M6) eine Kennung für den eingegebenen Namen. „Change name“ ändert den Namen in der Author List der geöffneten lokalen Welten.
- Change Log als eigene Tabelle in der Welt-Datei: Zeitpunkt, Autor, Eintrag, Art der Änderung (Text, Feld, Zweitname, Bild, Verbindung, Papierkorb, Einstellungen). Schreiben geschieht im Server an derselben Stelle wie „zuletzt geändert“, damit kein Weg es vergessen kann. Es gibt noch keine Anzeige.

**Gleichzeitig arbeiten (M6.5)**
- Sperren leben nur im Arbeitsspeicher des Servers, nicht in der Datenbank. Ein Neustart des Servers gibt alle Sperren frei.
- Das Programm hält zum Server eine dauerhafte Verbindung, über die der Server Änderungen meldet (z. B. Server-Sent Events oder WebSocket, Wahl bei der Umsetzung). Über dieselbe Verbindung erkennt der Server, ob ein Programm noch da ist (2 Minuten ohne Lebenszeichen = Sperre frei).
- Gesperrt wird pro Eintrag: Text, Felder, Zweitnamen, Entry Image. Änderungen an Verbindungen, Einstellungen, Vorlagen, Beziehungsarten und am Papierkorb sperren nicht. Wird ein Eintrag fremd gesperrt in den Papierkorb gelegt, verliert der Schreibende die Sperre und sieht den Hinweis.
- Bei „Take over“ speichert der Server den letzten bei ihm angekommenen Stand, das Programm des bisherigen Autors schickt noch nicht gesendeten Text als eigene Fassung hinterher.
- **Text ohne Verbindung trifft auf eine Änderung des anderen** (vom Nutzer am 08.12.2026 bestätigt). Ein Beispiel: Dein WLAN fällt aus, du tippst 10 Minuten weiter. Nach 2 Minuten ist deine Sperre weg, Mara ändert denselben Eintrag. Dann kommt deine Verbindung zurück.
  - Hat in der Zwischenzeit niemand den Eintrag geändert, wird dein Text normal gespeichert, und du hast die Sperre wieder.
  - Hat ihn jemand geändert, wird dein Text **nicht** darübergeschrieben, sondern als eigene Fassung gespeichert, und du siehst „<Name> changed this entry while you were offline. Your text was saved as a revision.“ Bis die Ansicht früherer Fassungen kommt, holt man den Text per „Copy“ im Hinweis.

**Programm (M6.4)**
- Die Liste der verbundenen Server und die Anmeldeschlüssel liegen in den Programm-Einstellungen der Installation. „Builderr Test“ hat seine eigene Liste.
- Hochladen schickt den Welt-Ordner (Welt-Datei und Bilder, bis zu mehreren hundert MB) in Teilen, damit große Welten nicht an Größengrenzen scheitern. Der Server baut die Welt-Datei bei Bedarf auf seine Version um.
- Die Markierung „auf den Server umgezogen“ steht in der lokalen Welt-Datei selbst, damit sie auch gilt, wenn der Ordner kopiert wurde.

## Testing Decisions

- Wie bisher: Tests nur in der Cloud, schnelle Tests für Logik, Screenshots für die Oberfläche.
- Schnelle Tests für: Umbau der Welt-Datei auf Kennungen (alte Welt mit Namen → Author List, nichts verloren), Change Log bei jeder Art Änderung, Rechte (fremdes Konto bekommt keine Welt), Passwort-Hash und Anmeldung, Sperren (Beginn bei Änderung, Ende beim Verlassen, Ende nach 2 Minuten ohne Lebenszeichen, Take Over, Papierkorb), offline geschriebener Text (beide Fälle „Text ohne Verbindung“), Sicherung (stimmige Kopie während Schreibzugriffen, Aufräumen nach Anzahl, Sicherung vor Umbau), Schnittstellen-Nummer.
- Ein Test mit zwei nachgemachten Programmen am selben Server für Live-Aktualisierung und Sperren.
- Das Docker-Image wird in GitHub Actions gebaut und einmal gestartet (antwortet der Server?). Den echten Stack testet der Nutzer in Portainer anhand der Klick-Liste.

## Out of Scope

Kommt nach M6, jeweils als eigener Meilenstein oder Teil davon:

- **Admin-Bereich** im Programm: Konten verwalten, „darf Welten anlegen“, Backup-Einstellungen, alle Welten herunterladen. Ein Update-Knopf ist nicht nötig, dafür gibt es Portainer.
- **Nur lesen** (Viewer) als Rolle.
- **Einladungslinks**, Registrierung nur mit Einladung, **Mails** (Einladung, Passwort vergessen).
- **Öffentlicher Betrieb** mit Domain und HTTPS, Schutz gegen Passwort-Raten, **2FA**.
- **Browser-Zugang** zur Welt.
- **Dashboard** aus Issue #1 (Zuletzt bearbeitet, Aktivitätskalender), das auf dem Change Log aufbaut.
- **Gleichzeitig im selben Text tippen**, Owner weitergeben, Installation ohne Docker, Sicherung an einen zweiten Ort durch Builderr selbst (übernimmt bis dahin das VPS-Backup).

## Further Notes

- Entscheidungen des Nutzers in der Befragung: Server auf dem vorhandenen VPS, Docker und Portainer sind dort schon installiert; nur Tailscale, kein Internet; Browser-Zugang weit nach hinten; Docker als einziger Installationsweg in M6; VPS-Backup läuft täglich um 04:00 (`0 4 * * *`) und sichert nach extern; „Pull and redeploy“ in Portainer ersetzt einen Update-Knopf.
- ADR 0001 bleibt gültig: Es gibt keinen Abgleich zweier Kopien. Ohne Verbindung zum Server kann man an einer Server-Welt nicht weiterarbeiten, außer im gerade offenen Text.
