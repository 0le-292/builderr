# Issue-Tracker: GitHub

Aufgaben und Specs liegen als GitHub-Issues in `0le-292/builderr`. Bau- und Spec-Issues gehören zu einem Meilenstein (siehe [ROADMAP](../ROADMAP.md)). Bugs und Ideen haben keinen Meilenstein, siehe **Bugs und Ideen** unten.

**Wichtig:** In der Claude-Cloud-Sitzung ist GraphQL gesperrt. Deshalb funktionieren `gh issue …` und `gh pr …` hier nicht. Alles läuft über die REST-API mit `gh api`. Abkürzung unten: `R=repos/0le-292/builderr`.

In der Codex-Umgebung für GitHub die verbundenen Werkzeuge oder `gh api` für die REST-API verwenden. Wenn der Zugriff auf ein Issue oder einen PR fehlt, mit dem Text aus dem Auftrag arbeiten und fehlende Angaben mit dem Nutzer klären. Siehe [AGENTS.md](../../AGENTS.md).

## Befehle

- **Issue anlegen**: `gh api $R/issues -f title='…' -f body="$(cat body.md)" -F milestone=<nr> -f 'labels[]=<label>'`. Längere Texte vorher in eine Datei schreiben.
- **Issue lesen**: `gh api $R/issues/<n> --jq '{number,title,state,body,labels:[.labels[].name],milestone:.milestone.title}'`, Kommentare: `gh api $R/issues/<n>/comments --jq '.[].body'`.
- **Issues auflisten**: `gh api "$R/issues?state=open&milestone=<nr>&labels=<label>&per_page=100" --jq '.[] | select(.pull_request | not) | "#\(.number) \(.title)"'`. Die Liste enthält auch Pull Requests, daher der Filter.
- **Meilensteine**: `gh api $R/milestones --jq '.[] | "\(.number) \(.title)"'`.
- **Kommentieren**: `gh api $R/issues/<n>/comments -f body='…'`.
- **Label setzen / entfernen**: `gh api $R/issues/<n>/labels -f 'labels[]=<label>'` / `gh api -X DELETE $R/issues/<n>/labels/<label>`.
- **Schließen**: erst kommentieren, dann `gh api -X PATCH $R/issues/<n> -f state=closed -f state_reason=completed` (bzw. `not_planned`).
- **Unter-Issue anhängen**: `gh api -X POST $R/issues/<eltern>/sub_issues -F sub_issue_id=<db-id>`. Die `<db-id>` ist **nicht** die `#Nummer`, sondern `gh api $R/issues/<n> --jq .id`.
- **Blockiert durch**: `gh api -X POST $R/issues/<kind>/dependencies/blocked_by -F issue_id=<db-id des Blockers>`. Ein Issue ist startbereit, wenn alle Blocker geschlossen sind.
- **Offene Blocker zählen**: `gh api $R/issues/<n> --jq .issue_dependencies_summary.blocked_by` (0 = startbereit).
- **Zuweisen**: `gh api -X POST $R/issues/<n>/assignees -f 'assignees[]=0le-292'` (`@me` geht über REST nicht).

Nur in dieses Repo schreiben, nie in `mattpocock/skills`.

## Projektregeln für Issues

- Titel von Bau- und Spec-Issues beginnt mit dem Meilenstein-Kürzel, z. B. `M2: …`, und das Issue bekommt den passenden Meilenstein.
- Der Text ist auf Deutsch und verwendet die Begriffe aus [GLOSSARY.md](../../GLOSSARY.md).
- Jedes Bau-Issue enthält eine Zeile **„Datenbank: ja“** oder **„Datenbank: nein“**. Nur Issues mit „ja“ dürfen `src/server/db/migrations.ts` ändern. So erkennt der Nutzer, welche Issues nicht gleichzeitig laufen dürfen (z. B. parallel in Codex).
- Issues müssen ohne den Kontext der Sitzung verständlich sein, in der sie entstanden sind.
- Jedes Bau-Issue enthält eine Zeile **„Geeignet für: Codex“** oder **„Geeignet für: Claude“**:
  - **Claude**, wenn das Issue eine **neue Ansicht oder Seite** baut (z. B. Timeline, Stammbaum, Netz), eine **Grundsatzentscheidung** offen lässt, die das Issue nicht festlegt, oder eine Design-Vorlage braucht, die es nur auf der Design-Fläche gibt.
  - **Codex** sonst: Logik, Datenbank, Einstellungen, Erweiterungen vorhandener Ansichten und Bausteine, Nachbesserungen.
- Oberflächen-Issues mit Entwurf verweisen auf das **Bild** (`docs/entwuerfe/*.png`), nicht nur auf den Quelltext. Fehlt ein Bild, legt Claude es an (Design-Fläche aufnehmen), bevor das Issue an Codex geht.
- Jeder Codex-PR wird vor dem Merge von Claude mit `/code-review` geprüft, bei Oberflächen auch gegen das Entwurfsbild.

## Bugs und Ideen

Der Meilenstein sagt, **wann** etwas gebaut wird. Das Label sagt, **was** es ist.

| Was | Label | Meilenstein | Titel |
| --- | --- | --- | --- |
| Bug oder kleine Korrektur | `bug` | keiner, Behebung direkt auf `main` | ohne Kürzel |
| Bug, der bei einer Abnahme auffällt | `bug` | der laufende Meilenstein | mit Kürzel |
| Idee oder Wunsch | `idea` | keiner | ohne Kürzel |

- Der Nutzer legt Bugs und Ideen über die Vorlagen „Bug“ und „Idee“ an, das Label wird dabei automatisch gesetzt. Fehlt das Label, setzt es der Agent, sobald er das Issue liest.
- **Eine Idee pro Block, den man am Stück planen würde**, nicht pro Spiegelstrich. Neue Wünsche zu einer vorhandenen Idee als Kommentar dort ergänzen statt ein neues Issue anlegen.
- **Bei jeder Meilenstein-Planung** zuerst die offenen `idea`- und `bug`-Issues lesen: `gh api "$R/issues?state=open&labels=idea&per_page=100" --jq '.[] | select(.pull_request | not) | "#\(.number) \(.title)"'` (für Bugs `labels=bug`). Was der Nutzer für den Meilenstein auswählt, bekommt den Meilenstein. Danach entsteht daraus die Spec, die Ideen-Issues werden in der Spec verlinkt und beim Abschluss des Meilensteins geschlossen.
- Ideen stehen nur als Issues, nicht zusätzlich als Liste in der ROADMAP.
- **Fertige Meilensteine schließen**, sobald der Abschluss-PR gemerged ist: `gh api -X PATCH $R/milestones/<nr> -f state=closed`.
- **Mehrere Issues per Schleife anlegen:** Titel nie aus Dateinamen mit Leerzeichen über `for f in $(ls …)` bauen, das zerlegt sie an den Leerzeichen. Titel und Text pro Issue einzeln übergeben und vorher eine Zeile probehalber ausgeben.

## Pull Requests

**PRs als Anfrage-Quelle: nein.** _(Auf `ja` setzen, wenn fremde PRs wie Feature-Wünsche behandelt werden sollen; `/triage` liest diesen Schalter.)_

- Arbeit auf Branches. PR anlegen: `gh api $R/pulls -f title='…' -f head=<branch> -f base=main -f body="$(cat pr.md)"`. Den PR-Text mit dem `pr`-Skill schreiben.
- **Der Nutzer merged**, nie selbst mergen.
- **Konflikte prüfen, bevor ein PR geprüft oder zum Merge empfohlen wird.** Codex arbeitet ohne GitHub-Zugang und kann den Basis-Branch nicht nachziehen; Codex-PRs, die parallel laufen, bekommen deshalb oft Konflikte, sobald ein anderer PR gemerged ist. Bei jedem offenen PR `gh api $R/pulls/<nr> --jq .mergeable` prüfen (bei `null` kurz warten und wiederholen). Ist es `false`: Basis-Branch per Merge (kein Rebase) in den PR-Branch holen, Konflikte so lösen, dass beide Seiten erhalten bleiben, dann `npm run typecheck`, `npm test`, **`npm run build`** und `bash scripts/xvfb.sh npm run screenshots` laufen lassen und auf den PR-Branch pushen. Ohne frischen Build prüft das Screenshot-Skript den alten Stand. Beim Lauf neu erzeugte Screenshots nicht mitcommitten. Nach dem Merge eines PRs auch die übrigen offenen PRs auf denselben Basis-Branch prüfen.
- Issues und PRs teilen sich die Nummern. Ob `#42` ein PR ist: `gh api $R/issues/42 --jq '.pull_request != null'`.

## Wenn ein Skill sagt „im Issue-Tracker veröffentlichen“

Ein GitHub-Issue anlegen (siehe oben), mit Meilenstein.

## Wenn ein Skill sagt „das passende Ticket holen“

Lesen wie unter **Issue lesen**, inklusive Kommentare.

## Wayfinder

Für `/wayfinder`. Die **Karte** ist ein einzelnes Issue, die Tickets sind ihre Unter-Issues.

- **Karte**: Issue mit Label `wayfinder:map`, Text mit Notizen / bisherigen Entscheidungen / offenen Fragen.
- **Ticket**: Unter-Issue der Karte (siehe **Unter-Issue anhängen**), Label `wayfinder:<art>` (`research`/`prototype`/`grilling`/`task`). Beim Übernehmen zuweisen.
- **Nächstes Ticket**: `gh api --paginate $R/issues/<karte>/sub_issues --jq '.[] | select(.state == "open" and (.assignees | length) == 0 and .issue_dependencies_summary.blocked_by == 0) | "#\(.number) \(.title)"'`, das erste gewinnt.
- **Übernehmen**: zuweisen, als erster Schreibschritt der Sitzung.
- **Abschließen**: Antwort als Kommentar, Issue schließen, dann einen Verweis (Kern + Link) in „bisherige Entscheidungen“ der Karte ergänzen.
