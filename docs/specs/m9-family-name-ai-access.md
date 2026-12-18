# Spec M9 Family Name & AI Access

Spec für Meilenstein **M9 Family Name & AI Access**. Ergebnis der Befragung vom 16.12.2026 (Claude-Sitzung „grill-with-docs“, vier Runden, Grundlage: Issues #81 „Bulk Editing“ und #83 „MCP Integration“). Spec-Issue #91. Gebaut wird **erst nach der M8-Abnahme** in den Teil-Issues M9.1–M9.4 (#92–#95) auf dem Branch `m9`, der dann von `main` abzweigt. Begriffe siehe `GLOSSARY.md` (Family Name, AI Access, Edit Lock, Owner, Relation Group, World Date, Present), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001, 0003, 0008).

## Problem Statement

- **Familien umbenennen ist mühsam.** Ändert sich der Familienname einer Familie in der Welt (z. B. „Varos“ wird „Varosh“), muss heute jeder Character einzeln umbenannt werden. Builderr kennt keinen eigenen Familiennamen: Ein Character hat einen Namen am Stück.
- **Keine KI kann die Welt lesen.** Die Autoren wollen ihre KI als Sparringspartner nutzen („Wer lebte, als der Krieg begann?“, „Passt das zu dem, was wir über Kethra IV geschrieben haben?“). Heute müssten sie Texte von Hand hineinkopieren. Jeder Autor soll dabei seinen eigenen KI-Anbieter nutzen können (lokales Modell, Claude, Modelle über API-Schlüssel …).

## Solution

**Family Name (#81):** Benennt ein Autor einen Character um und ändert sich dabei der **Family Name** (das letzte Wort), bietet das Programm an, ihn bei Verwandten mitzuändern: alle Characters, die über **Relations** der **Relation Group** Family erreichbar sind und denselben **Family Name** tragen. Die Liste ist vorab angehakt, der Standard-Knopf ändert aber nur den einen Character.

**AI Access (#83):** Ein Zugang im Programm, über den eine KI auf demselben PC (optional auf anderen Geräten im Tailnet) die geöffnete World **nur lesen** kann. Jeder Autor schaltet ihn für sich ein (Standard: aus). Der **Owner** einer World kann ihn für alle verbieten. Für Claude Desktop liefert Builderr ein Hilfsprogramm mit.

**Fertig, wenn:**
- In Kethra Reach ändert das Umbenennen eines Characters von „… Varos“ in „… Varosh“ auf Wunsch die angehakten Verwandten mit, ein Rückgängig stellt alle wieder her, und ein Verwandter mit fremder Edit Lock wird übersprungen und genannt.
- Der Nutzer verbindet Claude Desktop auf seinem PC über das Hilfsprogramm mit Builderr und bekommt Antworten zu Kethra Reach (Suche, Eintrag, „Was galt im Jahr X?“, Zeitraum). Ist AI Access aus oder vom Owner verboten, bekommt Claude keine Daten.

## Arbeitsweise in M9

M9 beginnt erst nach der M8-Abnahme. **Codex baut alles**, Claude macht das Abschluss-Review. Ein Bau-Issue geht nur an Claude, wenn Codex zweimal daran scheitert.

| Teil | Inhalt | Wer | Datenbank | Blockiert von |
|---|---|---|---|---|
| M9.1 | AI Access: Welt-Einstellung, Zugang mit sechs Abfragen, Zugangsschlüssel | Codex | **ja** (zuerst) | – |
| M9.2 | AI Access: Einstellungen im Programm, Hilfsprogramm für Claude Desktop, Anleitung | Codex | nein | M9.1 |
| M9.3 | Family Name beim Umbenennen | Codex | nein | – (parallel zu M9.1/M9.2) |
| M9.4 | Testwelt, Klick-Liste, Roadmap | Codex | nein | M9.2, M9.3 |

Danach: Codex-Review über `m9`, Abschluss-Review durch Claude, Abnahme durch den Nutzer.

## User Stories

**Family Name**

1. Als Autor möchte ich beim Umbenennen eines Characters, dessen **Family Name** sich ändert, gefragt werden, ob Verwandte mit demselben **Family Name** mitgeändert werden sollen.
2. Als Autor möchte ich die Verwandten als Liste sehen (Name und Verwandtschaft, z. B. „son of Kael Varos“), alle vorab angehakt, und einzelne abhaken.
3. Als Autor möchte ich, dass der Standard-Knopf „Only <Name>“ nur den einen Character ändert, damit eine Heirat („Mira Tannen“ → „Mira Varos“) nicht versehentlich ihre Eltern umbenennt. Der zweite Knopf „Rename selected (n)“ ändert die angehakten mit.
4. Als Autor möchte ich, dass nur das letzte Wort ersetzt wird und Vornamen und Zwischennamen unverändert bleiben („Lio Aren Varos“ → „Lio Aren Varosh“).
5. Als Autor möchte ich das ganze Umbenennen mit einem einzigen Rückgängig zurücknehmen.
6. Als Autor einer Server World möchte ich, dass Verwandte, an denen der andere Autor gerade schreibt (Edit Lock), übersprungen werden und ich danach einen Hinweis bekomme („Not renamed: Lio Varos (Jonas is editing)“).
7. Als Autor möchte ich, dass die umbenannten Verwandten danach nicht für den anderen gesperrt bleiben.

**AI Access**

8. Als Autor möchte ich AI Access in den App-Einstellungen einschalten (Standard: aus) und sehen, wie ich meine KI verbinde.
9. Als Autor möchte ich für Claude Desktop einen fertigen Konfigurationsausschnitt kopieren können, der das mitgelieferte Hilfsprogramm startet.
10. Als Autor möchte ich für andere KI-Programme (Claude Code, Codex im Terminal, lokale Modelle wie LM Studio) eine Adresse und einen Zugangsschlüssel kopieren können.
11. Als Autor möchte ich optional „Allow from other devices“ einschalten, damit z. B. ein lokales Modell auf einem anderen Rechner im Tailnet zugreifen kann, und den Zugangsschlüssel neu erzeugen können.
12. Als Owner einer World möchte ich AI Access für alle Members dieser World in den Welt-Einstellungen verbieten („Allow AI Access“, Standard: erlaubt).
13. Als Autor möchte ich, dass meine KI genau das lesen kann, was ich mit meinem Konto in der geöffneten World sehe, und nichts ändern kann.
14. Als Autor möchte ich, dass die KI keine Einträge im Trash, keine Bilder, kein Change Log und kein Who's Here sieht.
15. Als Autor möchte ich, dass die KI eine klare Meldung bekommt, wenn keine World offen ist, AI Access aus ist oder der Owner ihn verboten hat. (Ist AI Access aus, ist der Port zu; die Meldung kommt dann vom Hilfsprogramm für Claude Desktop: „Cannot reach Builderr … AI Access turned on …“.)

## Implementation Decisions

**Family Name (M9.3)**

- **Auslöser:** Umbenennen eines Entry mit Base Type `character`, bei dem alter und neuer Name aus mindestens zwei Wörtern bestehen und sich das letzte Wort ändert. Vergleich ohne Rücksicht auf Groß-/Kleinschreibung und Akzente (wie in der Suche). Aliases werden nicht geändert.
- **Verwandte:** Breitensuche über alle Relations, deren Relation Type zur Relation Group Family gehört, in beide Richtungen, beliebig tief, nur über Characters außerhalb des Trash, unabhängig von Zeitraum und Certainty. Ein Verwandter kommt in die Liste, wenn sein Family Name dem alten entspricht. Die Suche geht auch über Verwandte mit anderem Family Name weiter (Kael → seine Frau Mira Tannen → ihr Sohn aus erster Ehe „… Varos“ wird gefunden). Abgeleitete Geschwister ergeben sich über die gemeinsamen Eltern.
- **Verwandtschaft in der Liste:** die erste Relation auf dem Weg zum umbenannten Character, in der Formulierung der Relation-Liste (z. B. „child of Kael Varos“). Ein genauer Verwandtschaftsgrad wird nicht berechnet.
- **Dialog** nach dem Bestätigen des neuen Namens, nur wenn es Verwandte gibt: Titel „Also rename family members?“, Liste mit Kästchen (alle angehakt), Knöpfe „Only <Name>“ (Standard, Enter) und „Rename selected (n)“. Escape bricht das ganze Umbenennen ab.
- **Server:** eine neue Route für das Umbenennen mehrerer Entries in einer Transaktion. Pro Entry eine Zeile im Change Log (`rename`), „zuletzt geändert von“ pro Entry. Ein Undo-Schritt für alle. Erwähnungen wandern über die ID automatisch mit (ADR 0004).
- **Edit Locks (Server World):** Der umbenannte Character selbst verhält sich wie heute. Für jeden Verwandten versucht der Server die Edit Lock zu nehmen. Hält sie ein anderer, wird der Verwandte übersprungen und in der Antwort mit Writer Name gemeldet. Locks, die nur für das Umbenennen genommen wurden, gibt der Server sofort wieder frei. Die Live Connection meldet die Änderungen wie bei einem einzelnen Umbenennen.
- Gilt in lokalen Worlds und Server Worlds gleich.

**AI Access (M9.1, M9.2)**

- **Protokoll:** MCP (Model Context Protocol) über HTTP („Streamable HTTP“) auf einem eigenen Port des Programms, nur solange Builderr läuft. Nur Abfragen, keine Werkzeuge, die etwas ändern. Der Begriff MCP erscheint nur in der Anleitung, in der Oberfläche heißt es **AI Access**.
- **Adresse:** standardmäßig nur `127.0.0.1` (dieser PC). Mit „Allow from other devices“ zusätzlich die Tailscale-Adressen des PCs (`100.64.0.0/10`, `fd7a:115c:a1e0::/48`); Verbindungen über Heimnetz-, WLAN- oder öffentliche Adressen werden verworfen (Abschluss-Review, PR #108). Ist AI Access aus, ist der Port geschlossen. Fester Port (Vorschlag 47821, in den Einstellungen änderbar), damit Konfigurationen der KI-Programme gültig bleiben.
- **Zugangsschlüssel immer**, auch auf diesem PC. Grund: Webseiten im Browser können Anfragen an Adressen auf dem eigenen PC schicken, ohne Schlüssel könnten sie die Welt mitlesen. Der Schlüssel wird beim ersten Einschalten erzeugt, in den Programm-Einstellungen geschützt gespeichert (wie die Server-Anmeldung) und lässt sich neu erzeugen. Zusätzlich lehnt der Zugang Anfragen mit fremder `Origin` ab.
- **Welche World:** die gerade im Programmfenster geöffnete World. Der interne Server erfährt vom Fenster, welche World offen ist. Ist keine offen, antwortet jede Abfrage mit „No world is open in Builderr.“
- **Rechte:** Die Abfragen laufen über denselben internen Server wie die Oberfläche (ADR 0001). Bei einer Server World also mit dem Konto des Autors über den VPS, die KI sieht genau, was er sieht. Abfragen nehmen keine Edit Locks und erscheinen nicht in Who's Here und im Change Log.
- **Welt-Einstellung „Allow AI Access“:** neue Spalte in der Tabelle `world` (Migration, Standard: erlaubt). Bei einer Server World ändert sie nur der Owner (und der Server Admin), in einer lokalen World der Autor selbst. Sie wandert beim Hochladen und Herunterladen mit. Verbietet sie AI Access, antwortet jede Abfrage mit „AI Access is turned off for this world by its owner.“ Die Einstellung ist eine Abmachung, kein Schutz: Wer die World lesen darf, kann auch von Hand kopieren. So steht es auch als kurzer Hinweis unter dem Schalter.
- **Abfragen** (Namen im Code englisch, Beschreibungen für die KI englisch und eindeutig):
  1. `world_overview`: Name, Present, Era Suffix, Entry Types mit Anzahl, Relation Groups.
  2. `search_entries(query)`: wie die Suche im Programm (Name, Alias, Text, Feldwerte), Treffer mit Typ und kurzem Textausschnitt, höchstens 50.
  3. `list_entries(type, offset?)`: Entries eines Typs, je Seite 50.
  4. `get_entry(id | name)`: Name, Aliases, Typ, Fields, Lifespan/Existence/Zeitpunkt, Text als Textfassung (Mentions als Name, Inline Images als „[image: Bildunterschrift]“), Relations mit Richtung, Zeitraum, Certainty und Role, „Mentioned in“.
  5. `at_date(date)`: was bei einem World Date gilt (Relations, die dann gelten, lebende Characters mit Alter, bestehende Organizations und States, laufende Events). Dieselbe Regel wie „Applies at Present“, nur mit dem angegebenen Datum.
  6. `timeline_between(from, to)`: Events, Lifespans, Existences und Relations mit Zeitraum, die den Zeitraum berühren, sortiert.
  - Datumsangaben in der Eingabe wie im Programm (z. B. `50214`, `3.50214`, `12.3.50214`), Ausgabe mit Era Suffix und Date Precision. Kein `Date` (ADR 0003).
  - Entries im Trash, Bilder, Change Log, Who's Here und Members kommen in keiner Abfrage vor.
- **Einstellungen im Programm (M9.2):** Settings → App → neuer Bereich „AI Access“: Schalter (Standard: aus), Port, „Allow from other devices“, Zugangsschlüssel (anzeigen, kopieren, neu erzeugen), Knöpfe „Copy for Claude Desktop“ (Konfigurationsausschnitt für `claude_desktop_config.json`) und „Copy address“. Kurzer Text, was die KI lesen kann. Welt-Einstellungen → General: Schalter „Allow AI Access“ mit Hinweis.
- **Hilfsprogramm für Claude Desktop (M9.2):** Claude Desktop verbindet sich mit lokalen Zugängen nur über Programme, die es selbst startet (Konfigurationsdatei). Builderr bringt dafür eine kleine Brücke mit, die Claude Desktop startet und die Anfragen mit dem Schlüssel an den Zugang weiterreicht (z. B. das installierte Programm mit einem eigenen Startparameter). Kein Node.js oder `npx` auf dem PC des Nutzers nötig.
- **Anleitung:** `docs/ai-access.md` auf Deutsch: Einrichten für Claude Desktop (Hauptweg), Claude Code, Codex im Terminal, lokale Modelle. Ausdrücklich: Die Webseiten und Apps von ChatGPT und Claude können sich nicht mit einem Zugang auf dem eigenen PC verbinden (sie verlangen einen aus dem Internet erreichbaren Server) und gehören nicht dazu.

## Testing Decisions

- **Schnelle Tests:**
  - Family Name: Auslöser (ein Wort, gleiches letztes Wort, Groß-/Kleinschreibung), Breitensuche (über andere Namen hinweg, Trash ausgenommen, nur Group Family), Ersetzen nur des letzten Worts, Undo, übersprungene Edit Lock, freigegebene Locks.
  - AI Access mit einem echten MCP-Client aus dem offiziellen SDK gegen das Programm: Abfrageliste enthält keine ändernden Werkzeuge; ohne oder mit falschem Schlüssel abgelehnt; fremde `Origin` abgelehnt; ohne „Allow from other devices“ nicht über andere Adressen erreichbar; „Allow AI Access“ aus → Meldung; keine World offen → Meldung; Trash fehlt; `at_date` und `timeline_between` liefern für Kethra Reach die erwarteten Einträge; Migration setzt „erlaubt“.
- **Screenshots:** Dialog „Also rename family members?“, Hinweis über übersprungene Verwandte, AI Access in den App-Einstellungen, „Allow AI Access“ in den Welt-Einstellungen.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.
- **Abnahme durch den Nutzer** mit der Klick-Liste `docs/abnahme/m9.md`, AI Access **nur mit Claude Desktop**.

## Out of Scope

- KI legt Einträge an oder ändert sie (bewusst nur Sparringspartner).
- ChatGPT- und Claude-Webseiten/-Apps über Connectors (bräuchten einen aus dem Internet erreichbaren Server, widerspricht „nur über Tailscale“).
- AI Access auf dem Server ohne laufendes Programm.
- Ein eigenes Feld für Vor- und Familienname, Familien oder Häuser als eigener Typ.
- Allgemeines Bearbeiten mehrerer Einträge auf einmal (Typ, Felder, Papierkorb).
- Ein serverweites Verbot durch den Server Admin (kommt mit dem Admin-Bereich).

## Further Notes

- Entscheidungen des Nutzers in der Befragung: #81 meint nur den Familiennamen; Liste vorab angehakt, Standard „Only <Name>“, nur das letzte Wort zählt; gesperrte Verwandte überspringen, ein Undo, Locks sofort freigeben. #83: KI nur als Sparringspartner mit Lesezugriff, über das Programm auf dem PC, jeder mit seinem eigenen Anbieter; Standard aus, für alle in den Welt-Einstellungen abschaltbar; Abnahme nur mit Claude Desktop, Webseiten nicht nötig; Abfragen wie oben.
- Gegenüber der Befragung verschärft: Der Zugangsschlüssel gilt auch auf diesem PC, nicht nur für andere Geräte (Grund siehe oben).
- Im Abschluss-Review (PR #108) verschärft: „Allow from other devices“ gilt nur über Tailscale (HTTP würde den Schlüssel im Heimnetz unverschlüsselt übertragen), und ausgeschaltetes AI Access hält keinen Port mehr offen.
- Glossar: **Family Name** und **AI Access** neu.
- Kein ADR: Die Entscheidungen sind umkehrbar (neue Spalte mit Standardwert, Zugang abschaltbar).
