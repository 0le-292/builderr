# AGENTS.md

## Mission

Dieses Repository baut eine private, selbst gehostete Worldbuilding-Anwendung als modularen TypeScript-Monolithen. Die Anwendung besteht aus einer React Single-Page Application, einer Fastify REST API und PostgreSQL. Sie lebt in einem Repository, wird als ein Application-Image ausgeliefert und verwendet für alle Lore-Objekte eine gemeinsame Entity-Identität sowie ein gemeinsames, temporales Relation Model.

Family-, Diplomacy-, Organization-, Crew/Fleet-, Relationship-, Stellar-Route- und System-Hierarchy-Ansichten sind Projektionen desselben Entity-/Relation-Modells. Vertiefende Domain-Regeln stehen in [`docs/domain/domain-model.md`](docs/domain/domain-model.md); das aktive Gate steht in [`docs/STATUS.md`](docs/STATUS.md).

## Non-Goals

V1 enthält insbesondere kein öffentliches Publishing, keine Community- oder Social-Funktionen, keine Kommentare anderer Nutzer, keinen Marketplace, keine Monetarisierung, keine Multiplayer- oder Realtime-Collaboration, keine Teamrollen, keine native Mobile App, keinen vollständigen Offline-Modus, keinen Miro-, Inkarnate- oder GIS-Ersatz, keine 3D-Galaxie oder Orbitalphysik, keine automatische Lore-Generierung und keine autonomen AI-Änderungen.

Ebenso ausgeschlossen sind freistehende Artikel ohne Entity, Custom Code, Scripts oder Formeln in Entity Types, Variablen oder Ausführung in Artikelvorlagen, allgemeiner World-JSON-Import, physisches Löschen identitätstragender Domain-Daten, weitere Genre-Presets außer `core` und `sci_fi` sowie weitere spezialisierte Graph-Presets außer den sieben freigegebenen Ansichten.

## Normative Sources and Precedence

Bei Widersprüchen gilt diese Reihenfolge:

1. freigegebene Product Specification des betroffenen Moduls
2. freigegebenes Domain Model und Relation Catalog
3. freigegebene System Architecture
4. freigegebene Architecture Decision Records
5. aktiver Phasenplan und manuelle Abnahmeliste
6. `AGENTS.md`
7. Implementierung und Kommentare im Code

Bis zur phasenweisen Überführung ist `worldbuilding-architecture-v1.3.md` die fachliche Quelle. Code ist nicht automatisch die fachliche Wahrheit. Eine Abweichung vom normativen Stand ist ein Defekt oder benötigt vor der Änderung eine ADR.

Jede neue oder geänderte normative Regel muss gleichzeitig im zuständigen Dokument und im Rule Register geändert, einer Durchsetzungsart zugeordnet und mit mindestens einem automatisierten Nachweis versehen werden, sofern sie nicht ausdrücklich reine Konvention ist. Nutzerverhalten gehört zusätzlich in die manuelle Abnahmeliste der zuständigen Phase.

## Current Architecture

- modularer TypeScript-Monolith mit klar geprüften Modulgrenzen
- React SPA und Fastify REST API unter derselben Origin
- PostgreSQL als einziges Persistenzsystem
- ein Repository, eine Anwendung, ein Application-Image
- gemeinsame Entity-Identität und eine gemeinsame Relationstabelle für alle semantischen Verbindungen
- Presentation State für Saved Views, Karten und Whiteboards ohne konkurrierende semantische Wahrheit
- Mutationen ausschließlich über Application Commands; Routen enthalten keine Fachregeln
- transaktionale Mehrfachschreibvorgänge und Optimistic Concurrency mit `409 Conflict`
- begrenzte, deterministische Graph-Projektionen; kein ungefilterter Full-World-Graph

## Allowed Technologies

Normativ sind nur die freigegebenen Major- beziehungsweise LTS-Linien; Patchstände werden nicht aus Architektur-Fließtext übernommen. Exakte Versionen leben später ausschließlich im Lockfile, in `packageManager`, Toolchain-Konfiguration und unveränderlichen Image-Digests. `latest` ist verboten.

| Bereich | Freigegebene Linie |
|---|---|
| Runtime | Node.js 24 LTS |
| Sprache | TypeScript, `strict: true` |
| Package Manager | pnpm, konkrete Version in `packageManager` und Corepack gepinnt |
| Frontend | React 19 |
| Build | Vite |
| Routing | React Router |
| Server State | TanStack Query |
| Backend | Fastify 5 |
| API Contracts | TypeBox plus Fastify Type Provider |
| Datenbank | PostgreSQL 18 |
| ORM/Migrations | Drizzle ORM plus committed SQL migrations |
| Auth | Better Auth 1.x |
| Editor | Tiptap Open-Source-Core |
| Graph Canvas | React Flow |
| Graph Layout | `elkjs` im Web Worker |
| Bildkarten | Leaflet mit Bildkoordinaten |
| Bildverarbeitung | `sharp` |
| Styling | Tailwind CSS plus Radix UI |
| Browser-Drafts | IndexedDB über eine kleine projektspezifische Adapter-Schicht |
| Unit/Integration | Vitest |
| Browser/E2E | Playwright |
| Modulgrenzen | `dependency-cruiser` |
| Secret Scan | Gitleaks in CI |
| Logging | Pino über Fastify |
| Deployment | Docker und Docker Compose |
| Reverse Proxy | Caddy 2 im Referenzdeployment |
| CI | GitHub Actions |
| Backup-Verschlüsselung | `age` |
| Zweitkopie | `restic` zu einem SFTP-Repository auf separatem Host |

Die einzigen freigegebenen PostgreSQL-Extensions sind `unaccent`, `pg_trgm` und `btree_gist`. Eine weitere Extension braucht ADR und Migrationstest.

## Forbidden Technologies

Die vollständige v1-Deny-Liste lautet:

- Microservices
- Next.js
- GraphQL
- Neo4j
- Elasticsearch
- Redis
- MinIO/S3
- WebSockets
- Yjs
- Kubernetes
- Event Sourcing
- Plugin-System
- frei ausführbare Scripts
- zweiter Graph-Renderer

## Domain Guardrails

- Eine Entity beschreibt, was etwas in der World ist; eine Relation beschreibt die fachliche Verbindung; eine Visualisierung beschreibt die Darstellung einer Auswahl.
- Alle World-bezogenen Datensätze bleiben innerhalb ihrer `world_id`. Cross-World-Referenzen sind verboten.
- Entity Classes sind fest; eigene Entity Types bauen auf diesen Classes auf.
- Jede Entity besitzt genau einen Hauptartikel. Freistehende Artikel sind verboten.
- Custom-Field-JSONB enthält ausschließlich Werte des Type-Field-Schemas. Entity IDs und andere Cross-Entity-Referenzen sind darin ausdrücklich verboten; solche Verbindungen sind Relations.
- Es gibt genau ein gemeinsames temporales Relation Model. Spezialisierte Relationstabellen für Family, Diplomacy, Organization, Crew/Fleet, Relationship, Stellar Route oder System Hierarchy sind verboten.
- Die inverse Richtung einer gerichteten Relation wird gelesen und nicht als zweite Zeile gespeichert. Symmetrische Endpunkte werden kanonisch gespeichert.
- `PARENT_OF` und `REPORTS_TO` sind zu jedem möglichen Zeitpunkt zyklenfrei. Zeitprüfungen behandeln unbekannte Grenzen konservativ und fail-closed.
- `exact`, `unbounded` und `unknown` bleiben je Zeitgrenze unabhängig unterscheidbar. `known_active_at_order` belegt bei unbekannten Grenzen einen sicheren Tick; Projektionen unterscheiden `definite` und `possible`.
- Semantische Edges verwenden Relation Commands. Visual-only Connectors erzeugen niemals semantische Relations und erscheinen weder in Backlinks noch in Relationship Graphs.
- Kartenmarker erzeugen nie automatisch `LOCATED_IN`.
- Archivierung ist reversibel. Domain Hard Delete ist in v1 nicht vorhanden.
- Family, Diplomacy, Organization, Crew/Fleet, Relationship, Stellar Route und System Hierarchy sind ausschließlich Projektionen desselben Modells.

## Current Phase and Scope Gate

Aktuelle Phase: Phase 0 – Architecture Baseline. Der einzige aktuell genehmigte Auftrag ist `WB-P0-001`.

Erlaubt sind ausschließlich:

- `AGENTS.md`
- `docs/domain/domain-model.md`
- `docs/STATUS.md`
- `docs/adr/0000-adr-template.md`

Diese Baseline ist ein Draft und wartet auf Owner Review. Phase-1-Implementierung sowie sämtliche Featurearbeit sind blockiert, bis der Owner diese Baseline akzeptiert. Policy Fixtures und CI Enforcement sind ein eigener Folgeauftrag. Nicht mit Scaffolding, Dependencies, Schema, Migrationen, Tests, Workflows oder weiteren Dokumenten beginnen.

## Git and Change Rules

- `main` bleibt deploybar; Änderungen erfolgen auf kurzen Feature Branches per Pull Request und Squash Merge.
- Kein direkter Push oder Force Push auf `main`; keine neue dauerhafte `develop`-Branch.
- Keine Git-Remote-, Benutzername- oder E-Mail-Konfiguration ohne ausdrücklichen Auftrag.
- Nichts stage, committe, merge, rebase, pushe, deploye oder tagge ohne ausdrücklichen Auftrag und das zuständige Gate.
- SQL-Migrationen werden committed, sind forward-only und werden auf `main` niemals geändert.
- Jede Migration läuft unter `worldbuilder_migrate` in genau einer `SERIALIZABLE`-Transaktion mit globalem Migration-Advisory-Lock; es gibt keinen Isolation-Bypass. Nicht transaktionale Migrationen wie `CREATE INDEX CONCURRENTLY` sind in v1 verboten.
- Vor schemaändernden Release-Migrationen ist ein verifiziertes Backup erforderlich. Down-Migrationen sind kein Recovery-Mechanismus.
- Keine unaufgeforderte Änderung oder Formatierung fremder Dateien.

## AI Change Protocol

1. Keine neue Dependency ohne vorherige Freigabe und Dependency-Policy-Änderung.
2. Keine Architekturänderung ohne ADR.
3. Keine Änderung an Relation-Invarianten ohne Domain-Änderung, Regelregister und Tests.
4. Keine Auth-/Security-Änderung als Nebenwirkung eines anderen Tasks.
5. Keine bestehende Migration auf `main` ändern.
6. Keine Tests löschen oder abschwächen, um CI grün zu erhalten.
7. Kein großflächiges Refactoring zusammen mit einem Feature.
8. Keine unaufgeforderte Formatierung fremder Dateien.
9. Keine direkten Commits auf `main`.
10. Kein Produktionsdeployment ohne geschützte Environment-Freigabe.
11. Keine stillen Fallbacks auf Mock Data.
12. Keine Entity-ID in Custom-Field-JSONB.
13. Keine spezialisierten Family-, Diplomacy-, Org-, Crew- oder Stellar-Relationstabellen.
14. Keine Secrets in Logs, Commits oder PRs.
15. Keine neue Infrastruktur außerhalb der Allowlist.
16. Keine semantische Relation aus einem Visual-only-Connector.
17. Keine Scope-Erweiterung ohne Product-Änderung, ADR und aktualisierte Abnahme.
18. Sicherheitsrelevante Patch-Updates erfolgen als isolierter, vollständig getesteter PR ohne ADR.
19. Major- und Minor-Wechsel einer Dependency benötigen vorab eine ADR.

## Required Checks

Es sind noch keine Checks implementiert. Die Spezifikation verlangt später diese Required Checks; alle sind derzeit `planned / not implemented`:

- `policy`
- `architecture-boundaries`
- `lint`
- `typecheck`
- `unit`
- `integration`
- `e2e`
- `build`
- `migration-clean-db`
- `migration-upgrade`
- `schema-fingerprint`
- `schema-register-linkage`
- `enforcement-removal-proof`
- `world-check-fixtures`
- `secret-scan`

Je nach Änderung sind außerdem `performance`, `backup-restore`, `security` und `accessibility` verpflichtend; auch sie sind `planned / not implemented`. Der phasenbewusste Enforcement-Removal-Harness wird nicht in diesem Auftrag implementiert.

## Commands

Es existieren noch keine Projektbefehle. Keine ausführbaren Commands, Package Scripts oder Prüfbefehle erfinden. In späteren Phasen müssen dokumentierte Commands ihrer tatsächlichen Implementierung entsprechen.

## Definition of Done

Für `WB-P0-001` gilt Done erst, wenn genau die vier genehmigten Dokumentationsartefakte vollständig und widerspruchsfrei vorliegen, die Quellspezifikation unverändert blieb, die vorgeschriebenen read-only Validierungen erfolgreich ausgeführt wurden und der Owner die Baseline manuell geprüft hat. Owner Acceptance bleibt außerhalb dieses Tasks ausstehend.

Ein AI-Bericht ist nur ein Index zu Nachweisen und niemals selbst ein Abnahmenachweis. Phase 1 und Featurearbeit bleiben bis zur Owner Acceptance gesperrt.

## Required Completion Report

Jeder künftige Auftrag berichtet mindestens:

- exakte geänderte Dateien
- fachliche Änderung
- alle ausgeführten Commands mit Exit Codes
- Tests und verlinkte Reports
- Datenbankauswirkung und Migrationen
- Security-Auswirkung
- Dokumentationsänderungen
- Rest- oder Restrisiken und Abweichungen
- Rollback-Klasse `code-only` oder `schema-affecting`
- Backup-ID und Restore-Verfahren, falls schema-affecting
- manuell auszuführende Abnahmeliste
