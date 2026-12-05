# Worldbuilding – Hinweise für Coding-Agenten

Ein Desktop-Programm, in dem zwei Autoren ihre Welt (erste Welt: Space-Sci-Fi) als verbundene Einträge, Verbindungen und Zeit festhalten.

## Zuerst lesen

1. [docs/ROADMAP.md](docs/ROADMAP.md): Stand, aktueller Meilenstein, Arbeitsweise
2. [GLOSSARY.md](GLOSSARY.md): verbindliche Begriffe. Im Code genau diese englischen Begriffe benutzen (`Entry`, nicht `Entity`/`Article`).
3. [docs/adr/](docs/adr/): Grundsatzentscheidungen. Nicht still davon abweichen.
4. Offene Issues des aktuellen Meilensteins auf GitHub (`gh api repos/0le-292/worldbuilding/issues?milestone=<nr>`)

`docs/archiv/` ist nur Ideensammlung und **nicht** verbindlich.

## Der Nutzer

- Hat keinen Programmierhintergrund, ist Fachinformatiker Systemintegration. Er gibt frei und testet am Meilenstein-Ende.
- Will kritisch hinterfragt werden und einfache Erklärungen ohne Fachbegriff-Ballast. Kommuniziert auf Deutsch.
- Will **sichtbaren Fortschritt**, keine Mini-Schritte zum Testen.

## Regeln

- **Tests laufen nur in der Cloud-Umgebung, nie auf dem PC des Nutzers.** Keine langen Testläufe. Logik bekommt schnelle automatische Tests, die Oberfläche wird per Screenshot geprüft.
- Oberfläche Englisch, Code Englisch, Doku Deutsch. **Kein UI-Text fest im Code**, alles aus der Sprachdatei (Deutsch folgt später).
- **Keine Farben, Abstände oder Schriften fest im Code**, nur Design-Variablen aus dem Design System (Presets folgen später).
- Neue Begriffe sofort in `GLOSSARY.md`. ADRs nur, wenn eine Entscheidung schwer umkehrbar, ohne Kontext überraschend und das Ergebnis einer echten Abwägung ist.
- Am Ende jedes Meilensteins: Klick-Liste „So testest du es“ mit Screenshots, und `docs/ROADMAP.md` (Tabelle „Aktueller Stand“) aktualisieren.
- **Jede Sitzung endet mit einer Empfehlung**, was als Nächstes ansteht und was der Nutzer konkret tun soll.
- Eine Sitzung bearbeitet einen Meilenstein oder einen klaren Teil davon. Wird der Kontext knapp: Stand in Issue-Kommentar und ROADMAP festhalten, dann eine neue Sitzung empfehlen.

## Technik

- Electron, React, TypeScript, Vite. SQLite pro Welt. Ein interner Server, über den die Oberfläche alle Daten bekommt (ADR 0001).
- Editor: TipTap. Text als Editor-JSON plus Textfassung für die Suche (ADR 0004).
- Datum als eine ganze Zahl, nie `Date` oder Datenbank-Datumsfunktionen (ADR 0003).

## GitHub aus der Cloud-Sitzung

- `gh` nur mit der REST-API (`gh api ...`), GraphQL ist gesperrt. Tags lassen sich nicht pushen, dafür Branches nehmen.
- Arbeit auf Branches, Zusammenführen per Pull Request (`gh api repos/0le-292/worldbuilding/pulls -f ...`). Der Nutzer merged.

## Agent skills

### Issue tracker

GitHub-Issues in `0le-292/worldbuilding`, mit Meilensteinen, nur über `gh api` (REST). See `docs/agents/issue-tracker.md`.

### Triage labels

Die fünf Standard-Labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: ein `GLOSSARY.md` im Hauptordner plus `docs/adr/`. See `docs/agents/domain.md`.
