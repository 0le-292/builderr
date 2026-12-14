# Spec M7 Dashboard & Appearance

Spec für Meilenstein **M7 Dashboard & Appearance**. Ergebnis der Befragung vom 14.12.2026 (Claude-Sitzung „grill-with-docs“, drei Runden auf Grundlage von Issue #1). Gebaut wird in den Teil-Issues M7.x auf dem Branch `m7`, der von `main` abzweigt. Begriffe siehe `GLOSSARY.md` (Dashboard, Activity Calendar, Needs Work, Who's Here, Theme, Accent Color, Change Log, Edit Lock, Live Connection), Grundsatzentscheidungen siehe `docs/adr/` (vor allem ADR 0001 und ADR 0008).

## Problem Statement

M6 ist abgenommen, die echte Welt liegt auf dem VPS, und beide Autoren schreiben gleichzeitig. Jetzt fehlt der Überblick:

- **Beim Öffnen einer Welt sieht man fast nichts.** Die Startseite zeigt nur „Recently edited“ ohne Bearbeiter. Was der andere seit gestern gemacht hat, sieht man nicht.
- **Das Change Log aus M6.1 wird nirgends angezeigt.** Es wurde genau dafür gebaut (Issue #1: Zuletzt bearbeitet, Aktivitätskalender).
- **Man weiß nicht, ob der andere gerade da ist** und an welchem Eintrag er schreibt, bis man auf eine **Edit Lock** stößt.
- **Lücken fallen nicht auf:** Einträge, die schnell über `@` angelegt und nie gefüllt oder verbunden wurden.
- **Das Aussehen ist nicht einstellbar,** obwohl das Design System sechs Akzentfarben und zwei Themes (Graphite, Ink) schon enthält und das Programm ein Theme speichert. Es gibt keinen Schalter dafür.

Die Mockups aus Issue #1 (`worldbuilding-dashboard/dashboard.html`) lagen nur im Arbeitsordner einer alten Chat-Sitzung und sind nicht mehr verfügbar. M7 macht neue Entwürfe.

## Solution

- **Dashboard** als Startseite jeder **World**, ersetzt die bisherige Startseite. Bereiche: **Recently edited**, **Activity Calendar**, eine Zeile mit Kennzahlen, **Who's Here** (nur **Server World**), **Needs Work**. Jeder Autor blendet Bereiche für sich ein und aus. Bei Server-Welten aktualisiert es sich live.
- **Appearance** in den Einstellungen (Gruppe App, Tab General): **Theme** (Graphite, Ink) und **Accent Color** (sechs Vorschläge oder frei wählbar) pro Autor.

**Fertig, wenn:**
- Kethra Reach öffnet sich auf dem Dashboard, „Dashboard“ steht ganz oben in der Seitenleiste.
- Der Activity Calendar zeigt die erfundene Aktivität der Testwelt, der Umschalter 3/6/12 Monate funktioniert, der Tooltip nennt beide Autoren.
- Recently edited fasst Änderungen zusammen und öffnet per Klick den Eintrag. Needs Work zeigt Einträge mit Grund. „Customize“ blendet Bereiche aus, und das bleibt nach einem Neustart so.
- Auf dem **Test Server** mit zwei verbundenen Programmen zeigt Who's Here den anderen Autor und seinen gesperrten Eintrag, und eine Änderung des anderen erscheint auf dem Dashboard ohne Neuladen.
- In Appearance lassen sich Ink und Brass wählen, danach eine eigene Farbe. Nach einem Neustart ist alles noch eingestellt, Knöpfe und Links bleiben lesbar.

## Arbeitsweise in M7

M7 ändert die **Welt-Datei nicht** (nur Lesen aus vorhandenen Tabellen). Das Aussehen liegt in den Programm-Einstellungen. Deshalb baut **Codex alles**. Das weicht bewusst von der Regel „neue Ansicht → Claude“ in `docs/agents/issue-tracker.md` ab (Entscheidung des Nutzers vom 14.12.2026). Claude macht Spec, Widerspruchs-Check der Entwürfe und Abschluss-Review. Ein Bau-Issue geht nur an Claude, wenn Codex an ihm zweimal scheitert.

| Teil | Inhalt | Wer | Datenbank | Blockiert von |
|---|---|---|---|---|
| M7.0 | Entwürfe: Dashboard in zwei Varianten, Appearance | Codex, Freigabe durch den Nutzer, Widerspruchs-Check durch Claude | nein | – |
| M7.1 | Daten fürs Dashboard: Abfragen aus dem Change Log, Needs Work, Kennzahlen, Who's Here über die Live Connection | Codex | nein | – |
| M7.2 | Dashboard-Ansicht mit Customize, Live-Aktualisierung, Eintrag in der Seitenleiste | Codex | nein | M7.0, M7.1 |
| M7.3 | Appearance: Theme, Akzentfarben, freie Farbe mit Berechnung | Codex | nein | M7.0 |
| M7.4 | Testwelt mit erfundener Aktivität, Klick-Liste, Roadmap | Codex | nein | M7.2, M7.3 |

Danach: Codex-Review über `m7`, Abschluss-Review durch Claude, Abnahme durch den Nutzer.

## User Stories

**Dashboard allgemein**

1. Als Autor möchte ich beim Öffnen einer World auf ihrem Dashboard landen, damit ich sofort sehe, was los ist.
2. Als Autor möchte ich „Dashboard“ ganz oben in der Seitenleiste (über den Favorites) finden, damit ich von überall zurückkomme.
3. Als Autor möchte ich, dass das Dashboard im Verlauf (Back/Forward) steht wie jede andere Seite.
4. Als Autor möchte ich über „Customize“ oben rechts auf dem Dashboard Bereiche ein- und ausblenden. Die Wahl gilt in meinem Programm für alle Worlds und bleibt nach einem Neustart erhalten.
5. Als Autor möchte ich bei einer Server World, dass sich das Dashboard von selbst aktualisiert, wenn der andere etwas ändert oder die World öffnet bzw. schließt.

**Recently edited** (standardmäßig an)

6. Als Autor möchte ich die zuletzt geänderten Entries mit Autor, Zeitpunkt und Art der Änderung sehen, z. B. „Ole · text, relations · 2 h ago“.
7. Als Autor möchte ich, dass aufeinanderfolgende Änderungen desselben Autors am selben Entry eine Zeile ergeben, damit eine Schreibstunde nicht die ganze Liste füllt.
8. Als Autor möchte ich 20 Zeilen sehen und mit „Show more“ weitere laden.
9. Als Autor möchte ich, dass Entries im Trash und endgültig gelöschte Entries fehlen und ein Klick den Entry öffnet.

**Activity Calendar** (standardmäßig an)

10. Als Autor möchte ich Kästchen pro Tag in echter Zeit sehen, mit einem Umschalter 3 / 6 / 12 Months (Standard 6, mein Programm merkt sich die Wahl).
11. Als Autor möchte ich, dass die Färbung zeigt, wie viele verschiedene Entries an dem Tag bearbeitet wurden, beide Autoren zusammen.
12. Als Autor möchte ich beim Drüberfahren Datum und Zahl pro Autor sehen, z. B. „12 Dec 2026 · Ole 4 entries · <co-author> 2 entries“.

**Kennzahlen** (standardmäßig an)

13. Als Autor möchte ich eine schmale Zeile mit der Zahl der Entries (ohne Trash), Relations und Events sehen.

**Who's Here** (nur Server World, standardmäßig an)

14. Als Autor möchte ich sehen, welche anderen Autoren die World gerade offen haben, und an welchem Entry sie eine Edit Lock halten.
15. Als Autor möchte ich per Klick auf den gesperrten Entry ihn öffnen (dann wie gewohnt nur lesen, mit „Take over“).
16. Als Autor möchte ich mich selbst dort nicht sehen. Ist niemand sonst da, steht dort ein kurzer Hinweis („Only you right now“).

**Needs Work** (standardmäßig aus)

17. Als Autor möchte ich Entries sehen, deren Text leer ist (Fields zählen nicht als Text), mit dem Grund „no text“.
18. Als Autor möchte ich Entries sehen, die unverbunden sind: keine Relation in irgendeiner Richtung, nirgends erwähnt und selbst ohne Mention. Grund „not connected“. Notes gelten nie als unverbunden.
19. Als Autor möchte ich, dass ein Entry mit beiden Gründen einmal erscheint, mit beiden Gründen, und Entries im Trash fehlen.

**Appearance**

20. Als Autor möchte ich unter Settings → General einen Bereich „Appearance“ mit Theme (Graphite, Ink) finden.
21. Als Autor möchte ich eine der sechs Akzentfarben (Lapis, Violet, Heather, Verdigris, Brass, Moss) per Klick wählen.
22. Als Autor möchte ich über ein siebtes Feld eine eigene Farbe wählen (Farbwähler des Systems und Hex-Eingabe, z. B. `#69a1e8`).
23. Als Autor möchte ich, dass das Programm die abgeleiteten Töne (`accent-hover`, `accent-soft`, `accent-text`, `on-accent`) nach den Formeln in `design/system/README.md` berechnet, damit Text bei jeder Farbe lesbar bleibt, und einen kurzen Hinweis bekommen, wenn die Farbe für die Lesbarkeit stark aufgehellt werden musste.
24. Als Autor möchte ich, dass Theme und Accent Color sofort wirken (auch in der Title Bar) und nach einem Neustart erhalten bleiben. Die World speichert davon nichts.

## Implementation Decisions

**Dashboard (M7.1, M7.2)**

- Neue Seite `{ kind: 'dashboard' }` statt `{ kind: 'home' }` in `src/renderer/src/navigation/history.ts`. Die bisherige Startseite in `WorldShell.tsx` („Recently edited“, `shell.recentTitle`) geht im Dashboard auf. Der leere Zustand „This world has no entries yet“ bleibt als Zustand des Dashboards.
- Alle Daten kommen über den internen Server (ADR 0001): neue Abfragen in `src/server/` (z. B. `dashboard.ts`) und eine Route pro Bereich oder eine gemeinsame Route mit Bereichen. Bei einer Server World antwortet der Server auf dem VPS, also dieselben Abfragen in beiden Fällen.
- **Recently edited** liest `change_log` (Spalten `changed_at`, `author_id`, `entry_id`, `kind`) und verbindet `author_list` für den Namen. Zusammenfassen: aufeinanderfolgende Zeilen mit gleichem `author_id` und `entry_id` ergeben eine Zeile mit dem jüngsten Zeitpunkt und allen Arten. Arten in der Oberfläche: create → „created“, rename → „renamed“, text, field → „fields“, alias → „aliases“, image → „images“, relation → „relations“, restore → „restored“. Zeilen mit `settings`, `trash`, `delete_forever` und Entries im Trash erscheinen nicht. Seitenweise laden (20 pro Abruf).
- **Activity Calendar:** pro Kalendertag (Ortszeit des Programms) und `author_id` die Zahl verschiedener `entry_id` aus `change_log`, ohne `kind = 'settings'` und ohne Zeilen ohne `entry_id`. Endgültig gelöschte Entries zählen weiter (die Arbeit hat stattgefunden). Die Färbung hat vier oder fünf Stufen aus Design-Variablen. Die Stufen hängen am Höchstwert im gewählten Zeitraum, nicht an festen Zahlen. Zeitpunkte sind Computer-Zeit (`changed_at`), nie World Dates (ADR 0003 betrifft nur Weltzeit). Darstellung (Abnahme PR #80): Kennzahlen und Kalender stehen über die volle Breite, darunter die Listen. Der Zeitraum beginnt am Montag, künftige Tage der laufenden Woche sind leere Rahmen. Das Raster ist zentriert, die Kästchen verkleinern sich statt zu scrollen.
- **Kennzahlen:** Entries ohne Trash, Relations (ohne solche zu Entries im Trash), Entries mit Base Type `event`.
- **Needs Work:** leerer Text = keine oder leere Textfassung in `entry_text`. Unverbunden = keine Zeile in `relation` mit dem Entry als Source oder Target, keine Zeile in `mention` in irgendeiner Richtung. Base Type `note` ist von „not connected“ ausgenommen. Sortierung: zuletzt geändert zuerst. Höchstens 20 Zeilen mit „Show more“.
- **Who's Here:** Der `LiveHub` (`src/server/standalone/live.ts`) kennt verbundene Programme über ihre Lebenszeichen und die Edit Locks (`LockHolder` mit `writerName`). Neu: Der Server meldet pro World, welche Programme (Konto, Writer Name) verbunden sind, als Teil von `hello` und als neue Live-Nachricht bei Kommen und Gehen. Ein Autor mit zwei Programmen erscheint einmal. Ändert sich dadurch die Schnittstelle zwischen Programm und Server, die **Interface Version** nach der vorhandenen Regel erhöhen.
- **Live-Aktualisierung:** Das Dashboard lädt bei `changed` (alle Scopes außer reinen Einstellungen) und bei `lock` neu, gedrosselt auf höchstens einmal pro Sekunde. Lokale Worlds laden beim Öffnen des Dashboards.
- **Customize** und der Kalender-Zeitraum stehen in den Programm-Einstellungen (`src/server/app-settings.ts`, neues Feld z. B. `dashboard: { hidden: string[]; calendarMonths: 3 | 6 | 12 }`), nicht in der World. Unbekannte oder fehlende Werte fallen auf den Standard zurück.
- **Seitenleiste:** Eintrag „Dashboard“ mit eigenem Icon ganz oben, über Favorites. Ausgewählt-Zustand wie die übrigen Zeilen.

**Appearance (M7.3)**

- Neuer Bereich „Appearance“ **unter** den Update-Einstellungen im Tab General (`SettingsPage.tsx`): Version und Auto-update bleiben oben, Appearance folgt nach einer Trennlinie (Entscheidung des Nutzers bei der Freigabe von M7.0, PR #76).
- `theme` ist in `AppSettings` schon vorhanden und wird in `App.tsx` gesetzt. Es fehlt nur die Oberfläche und eine Route zum Speichern.
- Neues Feld `accent` in `AppSettings`: entweder `{ kind: 'choice'; id: 'lapis' | 'violet' | 'heather' | 'verdigris' | 'brass' | 'moss' }` oder `{ kind: 'custom'; hex: string }`. Standard: Lapis. Ungültige Werte fallen auf Lapis zurück.
- Die vier abgeleiteten Töne werden im Programm berechnet (eine reine Funktion in `src/shared/`, z. B. `accent-colors.ts`, mit schnellen Tests) und als CSS-Variablen auf `document.documentElement` gesetzt. Sie gelten pro Theme, weil `accent-soft` und `accent-text` von `surface` und `surface-raised` abhängen. Die festen Werte in `tokens.css` bleiben als Rückfall.
- Der Hinweis zur Lesbarkeit erscheint, wenn `accent-text` die gewählte Farbe in der OKLCH-Helligkeit um mehr als 0,15 anheben musste.
- Keine Farben fest im Code: Die sechs Vorschläge kommen aus den vorhandenen Variablen `--accent-choice-*`.

**Allgemein**

- Alle Texte aus `src/renderer/src/i18n/en.json`, nur Design-Variablen, Begriffe aus `GLOSSARY.md`.
- Keine Änderung an `src/server/db/migrations.ts`.

## Testing Decisions

- **Schnelle automatische Tests** für: Zusammenfassen von Recently edited, Tageszählung im Activity Calendar (verschiedene Entries, ohne Settings, Ortszeit), Needs Work (Notes-Ausnahme, Mention in beide Richtungen, Trash), Kennzahlen, Berechnung der Akzent-Töne (Kontrast mindestens 4,5:1 für `accent-text` und `on-accent` bei allen sechs Vorschlägen und bei sehr dunklen/hellen eigenen Farben), Rückfall bei ungültigen Einstellungen.
- **Who's Here** in der Cloud mit zwei simulierten Programmen gegen einen Test-Server: Kommen, Gehen, Edit Lock, Ablauf nach 2 Minuten ohne Lebenszeichen. Screenshot des Dashboards aus Sicht beider Programme.
- **Screenshots** des Dashboards (alle Bereiche, leere World, nur lokale World ohne Who's Here, Customize offen) und von Appearance in Graphite und Ink mit mindestens drei Akzentfarben.
- Keine langen Testläufe, nichts auf dem PC des Nutzers.
- **Abnahme durch den Nutzer** mit der Klick-Liste. Who's Here prüft er zusammen mit dem zweiten Autor auf dem Test-Server.

## Out of Scope

- Around the Present, angeheftete Entries (dafür gibt es Favorites), Bereiche verschieben per Ziehen, getrennte Kalender pro Autor.
- Weitere Bereiche: kommen mit späteren Funktionen, wenn sie eine konkrete Frage beim Schreiben beantworten.
- **M8 Design:** großer `/unslop-ui`-Durchgang, helles Theme, Styles pro Autor (Hintergrundbild mit durchscheinenden Flächen wie in T3 Code, animierter Hintergrund), jeweils abschaltbar. Offene Frage für M8: Hintergrundbild nur pro Autor oder auch pro World.
- Alles Weitere aus Issue #1 (Atlas, Canvas, Weltkalender …) und der Roadmap unter „Später“.

## Further Notes

- Entscheidungen des Nutzers in der Befragung: M7 nur Dashboard und Aussehen; Dashboard ersetzt die Startseite und steht ganz oben in der Seitenleiste; Codex baut alles; Akzentfarbe und Theme pro Autor; helles Theme, Styles und `/unslop-ui` gemeinsam in M8, Styles abschaltbar und pro Autor; Testwelt bekommt erfundene Aktivität; Who's Here testet er mit dem zweiten Autor.
- Begriffe neu im Glossar: Dashboard, Activity Calendar, Needs Work, Who's Here, Theme, Accent Color. „Design-Preset“ und „Startseite“ sind ersetzt.
- Kein ADR: Keine dieser Entscheidungen ist schwer umkehrbar.
