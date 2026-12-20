# Spec M11.1 World Mirror

Spec für den ersten Teil von Meilenstein **M11 Schreib-Helfer** (GitHub-Meilenstein 14). Ergebnis der Befragung vom 20.12.2026 (Claude-Sitzung „grill-with-docs“, drei Runden, Grundlage: Idee #218). Die übrigen M11-Teile (#205, #196, #209) bekommen eine eigene Befragung. Begriffe siehe `GLOSSARY.md` (neu: **World Mirror**; außerdem Server World, Owner, AI Access, Entry, Entry Type, Base Type, Relation, Mention, Trash, Present), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001, 0004, 0006, 0007).

## Problem Statement

- **Die KIs in der Cloud sehen die Welt nicht.** Während der Remote-Phase arbeitet der Nutzer mit ChatGPT, Codex Cloud und Claude nur im Browser bzw. in der App. **AI Access** (M9) erreicht nur KIs auf demselben PC oder im Tailnet, solange das Programm läuft. Den Port öffentlich freizugeben ist ausgeschlossen.
- **Ideen und Welt liegen getrennt.** Im privaten Repo `0le-292/worldbuilding-lore` bespricht der Nutzer Ideen mit KIs. Was entschieden ist, überträgt er von Hand nach Builderr. Den KIs fehlt dort der Stand der echten Welt, deshalb können sie Widersprüche zum Bestehenden nicht erkennen.

## Solution

Der Server im **Server Mode** schreibt ausgewählte **Server Worlds** als lesbare Markdown-Dateien in ein **eigenes privates GitHub-Repo** (den **World Mirror**). Das passiert von selbst, kurz nachdem sich eine Welt geändert hat. Eine Datei je **Entry**, aufgebaut wie die Eintragsseite. Jede KI mit Lesezugriff auf das Repo sieht damit den aktuellen Stand. Nichts fließt zurück: **Es gilt immer Builderr.**

Keine Änderung an der App, der Welt-Datei oder der Schnittstellen-Nummer (bleibt 7). Nur der Server-Container bekommt neue, optionale Umgebungsvariablen. Ohne sie ändert sich nichts.

**Fertig, wenn:**
- Auf dem Test-Server mit dem PR-Image und einem privaten Test-Repo erscheint Kethra Reach nach dem Start als Ordner mit einer Datei je Eintrag. Erwähnungen und Verbindungen sind auf GitHub anklickbar.
- Eine Änderung in Kethra Reach (z. B. neuer Satz im Text eines Characters) steht spätestens 6 Minuten nach der letzten Änderung im Repo, als **ein** Commit, dessen Text die Anzahl geänderter Einträge nennt. Ohne Änderung entsteht kein Commit.
- Ein Eintrag im Trash verschwindet aus dem Repo, nach Restore ist er wieder da. Eine Umbenennung benennt die Datei um.
- Ist das Repo öffentlich, ist der Token falsch oder fehlt das Netz, steht ein verständlicher Fehler im Log, der Server und die Sicherung laufen weiter, und im Repo ändert sich nichts.
- Schaltet der **Owner** „Allow AI Access“ aus, verschwindet der Ordner dieser Welt beim nächsten Lauf aus dem Repo.
- Das Log in Portainer zeigt beim Start alle Server Worlds mit Name, Kennung und ob sie gespiegelt werden.
- Die Anleitung in `deploy/README.md` führt ohne Kommandozeile durch die Einrichtung (Repo, Token, Variablen, Kennung im Log, KI-Zugriff).

## Entscheidungen aus der Befragung

| # | Frage | Entscheidung |
|---|---|---|
| 1 | Wann und wo | Erster Teil von M11 (M11.1), Branch `m11` von `main`. Darf nach dem Abschluss-Review vorab nach `main` (keine Oberfläche, keine Welt-Datei, keine Windows-Teile). Der Nutzer will unterwegs schon in der echten Welt schreiben (siehe Mac-Build, eigenes Issue) und mit den KIs im Browser darüber sprechen. |
| 2 | Was gilt | **Nur Builderr gilt.** Das Lore-Repo ist Ideen-Werkstatt. Nach dem Übertragen bekommt eine Lore-Datei den Status ÜBERTRAGEN mit dem Namen des Builderr-Eintrags, danach gilt für diesen Inhalt nur der Spiegel. Status und Weltregeln in Builderr selbst (#219, #220) kommen später in einem eigenen Meilenstein. |
| 3 | Ziel | **Eigenes privates Repo** nur für den Spiegel (Vorschlag `0le-292/worldbuilding-stand`), nicht ein Ordner im Lore-Repo. Der Server besitzt das ganze Repo und überschreibt alles. Niemand bearbeitet es, auch keine KI. |
| 4 | Weg zu GitHub | Builderr schreibt selbst über die **GitHub-REST-API** (kein Git im Image, kein zweiter Container). Fein eingeschränkter Token **nur für das Spiegel-Repo**, nur „Contents: Read and write“, ohne Ablaufdatum. Token nur als Umgebungsvariable im Stack. |
| 5 | Welche Welten | Nur Welten, deren Kennung in `MIRROR_WORLDS` steht, **und** bei denen „Allow AI Access“ eingeschaltet ist. Eine Welt-Einstellung dafür in den Welt-Settings ist eine spätere Idee. |
| 6 | Wann | **Automatisch**: 5 Minuten nach der letzten Änderung einer gespiegelten Welt, bei durchgehender Arbeit spätestens 30 Minuten nach der ersten noch nicht gespiegelten Änderung, und einmal beim Start des Servers. Kein Knopf, kein Zeitplan, kein Befehl. |
| 7 | Test-Server | Ja, mit eigenem privatem Test-Repo und eigenem Token. Die Testwelten liegen dort schon. |
| 8 | Begriff | **World Mirror** (Welt-Spiegel), im Glossar. |
| 11 | Kennung finden | Liste aller Server Worlds im Log beim Start. Die Anleitung zeigt, wo das Log in Portainer steht. |
| 13 | Inhalt einer Datei | Was die Eintragsseite zeigt, ohne Bilder und Karten. Details unten. |
| 14 | Trash | Wie in der App: Einträge im Trash fehlen, Verbindungen zu ihnen sind ausgeblendet, Mentions auf sie stehen als Name ohne Link. |
| 15 | Namen | Ordner je Welt, darin je Base Type, Dateiname aus Name und Kennung. Details unten. |

## User Stories

1. Als Nutzer möchte ich in einer KI im Browser (ChatGPT, Claude, Codex Cloud) fragen können „Was steht in Builderr über X?“ und eine Antwort mit Link auf die Datei bekommen.
2. Als Nutzer möchte ich, dass die KI erkennt, wenn eine neue Idee im Lore-Repo einem Eintrag in Builderr widerspricht.
3. Als Nutzer möchte ich nach dem Schreiben in Builderr nichts klicken müssen. Nach ein paar Minuten ist der Stand im Repo.
4. Als Nutzer möchte ich am Handy auf GitHub sehen, wann der Spiegel zuletzt aktualisiert wurde und was sich geändert hat (README und Commits).
5. Als Nutzer möchte ich sicher sein, dass ein Tippfehler in den Variablen meine Welt nicht öffentlich macht und kein anderes Repo überschreibt.
6. Als Owner möchte ich mit „Allow AI Access“ aus verhindern, dass meine Welt gespiegelt wird.
7. Als Mitautor möchte ich, dass eine Welt, in die der Server Admin keinen Einblick haben soll, nicht ohne ausdrückliche Eintragung gespiegelt wird.
8. Als Nutzer möchte ich die Einrichtung in Portainer und auf GitHub nach einer Anleitung erledigen, ohne Kommandozeile.
9. Als Nutzer möchte ich, dass Fehler (kein Netz, Token gelöscht) den Server nicht stören und im Log stehen.

## Implementation Decisions

### Einstellungen (Umgebungsvariablen)

| Variable | Bedeutung |
|---|---|
| `MIRROR_REPO` | Ziel im Format `besitzer/name` |
| `MIRROR_TOKEN` | Fein eingeschränkter Token |
| `MIRROR_WORLDS` | Welt-Kennungen, durch Kommas getrennt |
| `MIRROR_BRANCH` | optional, Standard: Standard-Branch des Repos |

- Fehlt `MIRROR_REPO`, `MIRROR_TOKEN` oder `MIRROR_WORLDS`, ist der World Mirror aus. Das Log sagt das einmal beim Start.
- Kennungen in `MIRROR_WORLDS`, die es nicht gibt, stehen als Warnung im Log.
- Beispiele (auskommentiert) in `deploy/docker-compose.yml` und `deploy/docker-compose.test.yml`.

### Start und Log

- Beim Start (auch wenn der Mirror aus ist) eine Liste aller Server Worlds ins Log: Name, Kennung, „mirrored“ / „not listed“ / „AI Access off“. Texte aus der Sprachdatei (`serverCli`), wie die übrigen Server-Meldungen.
- Danach ein erster Lauf.

### Wann ein Lauf passiert

- Einmal pro Minute prüft der Server je gespiegelter Welt, ob es seit dem letzten Lauf eine neue Zeile im **Change Log** gibt (das erfasst alle Änderungswege, auch Welt-Einstellungen).
- Ein Lauf startet, wenn die letzte Änderung **5 Minuten** zurückliegt, oder wenn die erste nicht gespiegelte Änderung **30 Minuten** zurückliegt.
- Nur ein Lauf gleichzeitig. Läuft gerade eine Sicherung, wartet der Lauf nicht auf sie, beide lesen nur.
- Ein Lauf verarbeitet alle gespiegelten Welten und ergibt **höchstens einen Commit**.

### Ablauf eines Laufs

1. `GET /repos/{repo}`: Ist das Repo **nicht privat**, Abbruch mit Fehler im Log. Kein Schreiben.
2. Schutz vor falschem Ziel: Das Repo muss leer sein oder im Hauptordner die Datei `.builderr-mirror` enthalten (schreibt der erste Lauf). Enthält es Dateien, aber diese Datei nicht, Abbruch mit Fehler im Log („Ziel ist kein World Mirror“). So überschreibt ein Tippfehler nie das Lore-Repo oder ein anderes Repo.
3. Alle Dateien des Spiegels im Speicher erzeugen (siehe unten). Welten mit „Allow AI Access“ aus oder nicht in `MIRROR_WORLDS` erzeugen keine Dateien.
4. Mit dem aktuellen Stand im Repo vergleichen (Baum des letzten Commits, Git-Blob-Prüfsummen). **Keine Unterschiede → kein Commit.**
5. Sonst ein Commit über die Git-Data-API (Baum mit geänderten, neuen und gelöschten Dateien, Commit, Branch nachziehen ohne Erzwingen). Hat sich der Branch zwischendurch bewegt, einmal neu ansetzen, sonst Fehler ins Log.
6. Alles, was nicht vom Spiegel erzeugt wird, wird gelöscht. Der Server besitzt das ganze Repo.

- Die Welt wird nur lesend geöffnet, wie bei der Sicherung. Gesperrte Einträge (Edit Lock) werden mit dem gespeicherten Stand gespiegelt.
- Fehler (Netz, 401/403/404, Rate Limit) stehen mit verständlichem Text im Log. Der nächste Versuch kommt mit der nächsten Änderung oder spätestens nach 30 Minuten. Server, Live Connection und Sicherung laufen weiter.
- Der Token erscheint nie im Log, auch nicht in Fehlermeldungen.
- Große Welten: Der erste Lauf kann Tausende Dateien schreiben. Anzahl der API-Aufrufe klein halten (Inhalte direkt im Baum statt einzelner Blob-Aufrufe, wo die API das erlaubt), deutlich unter dem Stundenlimit von GitHub.

### Commit-Text

`World Mirror: <n> entries changed` und darunter je Welt eine Zeile `<Weltname>: <n> changed, <n> added, <n> removed`. Der Zeitpunkt steht in der README, nicht im Commit-Text.

### Aufbau des Repos

```
.builderr-mirror               Kennzeichen, dass das Repo ein World Mirror ist
README.md                      Liste der Welten mit Link, Hinweis „Nur lesen. Es gilt Builderr.“
<welt-name>--<kennung8>/
  README.md                    Name, Present, Era Suffix, Kalender, Anzahl je Typ, Zeitpunkt des letzten Laufs
  characters/
    kael-varos--3f9a1c2e.md
  places/
  ...                          ein Ordner je Base Type mit dem englischen Namen wie in der Seitenleiste
```

- Ordnernamen der Base Types klein und im Plural wie in der Seitenleiste (`characters`, `places`, `organizations` …). Eigene Entry Types liegen im Ordner ihres Base Type, ihr Typ steht oben in der Datei. Leere Ordner gibt es nicht.
- Dateiname: Name klein, Umlaute ersetzt (ä → ae, ß → ss), andere Zeichen außer a–z und 0–9 zu `-`, höchstens 60 Zeichen, dann `--` und die ersten 8 Zeichen der Kennung. Bei einer Umbenennung ändert sich der Dateiname, die Kennung bleibt gleich.
- Zeitpunkt des Laufs in der Zeitzone des Containers (`TZ`), z. B. `2026-12-20 18:05 (Europe/Berlin)`. Das ist echte Zeit, kein **World Date**, und hat mit ADR 0003 nichts zu tun.

### Eine Eintragsdatei

Grundsatz: **Was die Eintragsseite in Builderr zeigt**, ohne Bilder, ohne Karten und ohne Marker (die liest auch AI Access in M10 nicht). Überschriften und Bezeichnungen auf Englisch wie in der App, aus der Sprachdatei.

1. **Kopf** (Frontmatter): `id`, `name`, `type` (Entry Type), `base_type`, `aliases`, die Zeitangabe des Base Type (Lifespan, Existence oder Event-Datum), geschrieben wie in der App (z. B. `c. 50214 – today`, Formatierung aus `src/shared/calendar.ts`), `last_edited` (Datum und Uhrzeit) und `last_edited_by` (Writer Name aus der Author List).
2. **Fields**: Liste `Name: Wert`, Zahlen mit Einheit, Auswahlwerte als Text, Ja/Nein als `yes`/`no`. Leere Fields weglassen. Reference Fields wie in der App mit aktuellem Ziel als Link und „earlier: …“.
3. **Relations**: nach Relation Group sortiert, je Zeile die Beschriftung aus Sicht dieses Eintrags, Link auf die Datei des anderen Eintrags, Zeitraum, Certainty (nur wenn nicht confirmed), Role, Parentage. Abgeleitete Siblings wie in der App. Ended-Relations wie in der App gekennzeichnet.
4. **Text** als Markdown: Überschriften, Listen, Zitate, Trennlinien, Tabellen, fett, kursiv, Web Links. **Mentions** als relative Links auf die Datei des Eintrags. Mentions auf Einträge im Trash oder endgültig gelöschte als Name ohne Link. **Inline Images** als `_Image: <Bildunterschrift>_` (ohne Bildunterschrift `_Image_`). Grundlage ist der Editor-Text (ADR 0004). `plainText` in `src/shared/text.ts` zeigt, wie Mentions und Bilder heute aufgelöst werden, die Markdown-Fassung ist neu.
5. **Mentioned in**: Liste der Einträge, deren Text diesen erwähnt, als Links.

Nicht im Spiegel: Bilder, Maps, Markers, Trash, Revisions, Change Log, Favorites, Who's Here, Members, Accounts, Notes zu Einstellungen.

### Code

- Neues Modul im Server (z. B. `src/server/standalone/world-mirror.ts` für Ablauf und GitHub, `src/server/mirror-markdown.ts` für die Umwandlung). Die Umwandlung ist reine Logik ohne Netz und bekommt die meisten Tests.
- Lesen der Welt möglichst über vorhandene Bausteine (Entry Store, Relation Store, Template Store, AI-Access-Abfragen in `ai-queries.ts`), damit die Datei dieselben Regeln zeigt wie die App (Trash, Ended, Siblings, Reference Fields).
- GitHub-Zugriff mit `fetch`, keine neue Bibliothek nötig. Für Tests austauschbar (Fake-GitHub im Speicher).
- Start in `src/server/standalone/cli.ts` neben `scheduleBackups`, Stopp beim Beenden des Servers.

## Testing Decisions

Schnelle automatische Tests in der Cloud, keine langen Läufe:

- Umwandlung: alle Field Kinds, Reference Field mit „earlier“, Relation mit und ohne Zeitraum, Certainty, Role, Parentage, Sibling, Ended, eigene Entry Types im Ordner des Base Type, Mentions (normal, Trash, gelöscht), Inline Image mit und ohne Bildunterschrift, Tabelle, Dateinamen (Umlaute, Sonderzeichen, lange Namen, gleiche Namen), README-Zählungen.
- Ablauf mit Fake-GitHub: öffentliches Repo → Abbruch ohne Schreiben; fremdes Repo ohne `.builderr-mirror` → Abbruch; leeres Repo → erster Lauf mit Kennzeichen; keine Änderung → kein Commit; Umbenennung → alte Datei weg, neue da; Trash/Restore; AI Access aus → Ordner weg; Welt nicht in `MIRROR_WORLDS` → nichts; Branch bewegt → ein neuer Versuch; Netzfehler → Log, kein Absturz; Token nie im Log.
- Zeitregel 5/30 Minuten mit simulierter Uhr.
- Kethra Reach komplett umwandeln, Laufzeit im Test unter einer Sekunde.
- Echte Prüfung durch den Nutzer: PR-Image auf dem Test-Server mit privatem Test-Repo, Ergebnis am Handy auf GitHub. Kein Mac-Check nötig.

## Arbeitsweise

| Teil | Inhalt | Wer | Datenbank |
|---|---|---|---|
| M11.1 Bau | World Mirror, Tests, Log-Liste, Compose-Beispiele, Anleitung in `deploy/README.md` | Codex | nein |
| Review | Codex-Review, danach Claude-Abschluss-Review | Codex, Claude | – |
| Abnahme | Test-Repo, Test-Server, Ergebnis am Handy prüfen | Nutzer | – |

Nach der Abnahme darf M11.1 vorab nach `main` und auf den echten Server. Die Arbeit an #205, #196 und #209 läuft danach auf demselben Branch weiter.

## Out of Scope

- Rückweg aus dem Repo nach Builderr (Import), Bearbeiten im Repo.
- Knopf oder Befehl „jetzt spiegeln“, eigener Zeitplan.
- Welt-Einstellung zum Ein- und Ausschalten des Spiegels (spätere Idee).
- World Mirror für Local Worlds und die Desktop-App.
- Bilder, Maps, Markers, Revisions, Change Log im Spiegel.
- Status und Tags für Einträge (#220), Weltregeln (#219).

## Anleitung (Inhalt für `deploy/README.md`)

Schritt für Schritt, jeder Klick benannt, ohne Kommandozeile:

1. Auf GitHub ein **neues privates Repo** anlegen (z. B. `worldbuilding-stand`), leer, ohne README.
2. **Token erstellen**: Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token. Name, Ablauf „No expiration“, Repository access „Only select repositories“ → nur das neue Repo, Permissions → Repository → Contents: Read and write. Token kopieren.
3. In **Portainer** den Builderr-Stack öffnen → Editor → `MIRROR_REPO`, `MIRROR_TOKEN` eintragen → Update the stack.
4. **Kennung finden**: Containers → builderr → Logs → Zeile „Server worlds“ → Kennung der Welt kopieren → als `MIRROR_WORLDS` eintragen → Update the stack.
5. Nach ein bis zwei Minuten auf GitHub prüfen, ob der Ordner der Welt da ist.
6. **KIs Zugriff geben**: ChatGPT (GitHub-Verbindung → Repo hinzufügen), Claude (Projekt → GitHub-Repo hinzufügen), Codex Cloud (Repo-Zugriff der GitHub-App). Testfrage: „Lies im Repo worldbuilding-stand die README und nenne mir die Present der Welt.“
7. Dasselbe für den Test-Server mit eigenem Test-Repo und Token.
8. Fehlerbehebung: typische Log-Meldungen und was zu tun ist (Repo öffentlich, Token ungültig, Ziel ist kein World Mirror, Kennung unbekannt).
