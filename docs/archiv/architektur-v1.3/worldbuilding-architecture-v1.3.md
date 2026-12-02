# Self-Hosted Worldbuilding Application

## Systemarchitektur, Domain Model, Roadmap und verbindlicher v1-Scope

**Dokumentstatus:** Architektur- und Produktspezifikation zur Freigabe  
**Version:** 1.3-draft  
**Datum:** 26. August 2026  
**Projektrolle:** Lead Architecture / AI-Supervision  
**Zielgruppe:** Projektinhaber, Coding-KI, Reviewer und spätere Maintainer

---

## Änderungsliste gegenüber Version 1.2-draft

1. Relation-Write-Guard, symmetrische Kanonisierung und temporale Zyklusprüfung in getrennte, benannte Triggerpfade aufgeteilt; die rekursive Prüfung läuft nur bei fachlich relevanten Änderungen und azyklischem Profil.
2. Einen ausschließlich intern gekapselten Relation-Bulk-Pfad für Benchmark-Seeding, Entity Merge und Massenaktionen mit einmaliger set-basierter Abschlussvalidierung, Deferred-Commit-Guard und Audit eingeführt.
3. Migrationsausführung verbindlich auf eine `SERIALIZABLE`-Transaktion je Migration ohne Isolations-Bypass festgelegt.
4. Das gekoppelte `temporal_certainty` durch unabhängige Grenzarten `exact | unbounded | unknown` sowie einen beweisenden `known_active_at_order` ersetzt.
5. Den Backup-Wartungsmodus auf eine fünfminütige Lease mit Heartbeat, automatischem Ablauf, auditiertem Recovery und einem einzelnen Notfallbefehl umgestellt.
6. Das Regelregister um konkrete Datenbankobjekt-IDs ergänzt und die maschinelle Kette Spezifikation → Register → Migration → Erwartungsliste → Live-Datenbank geschlossen.
7. Den Constraint-Removal-Harness phasenweise gestaffelt; je Gate werden nur bereits implementierte und laut Phasenmatrix fällige Schutzregeln mutiert, der vollständige Umfang bleibt vor `v1.0.0` Pflicht.

Kapitel 16.1 „Aufwand und Planungsannahmen“ ist gegenüber Version 1.2-draft unverändert.

# 0. Normativer Status dieses Dokuments

Dieses Dokument ist die zusammengefasste, normative Architektur- und Produktspezifikation für v1. Es bleibt bis zur phasenweisen Überführung in Repository-Dokumente die fachliche Quelle.

## 0.1 Minimale Artefakte von Phase 0

Phase 0 erzeugt ausschließlich:

- `AGENTS.md`
- `docs/domain/domain-model.md`
- `docs/STATUS.md`
- `docs/adr/` einschließlich ADR-Template

Sobald diese vier Artefakte eine freigegebene Baseline besitzen, darf Phase 1 parallel beginnen. Weitere Dokumente entstehen phasenbegleitend, bevor die jeweils zugehörige Funktion implementiert wird.

`CLAUDE.md` wird in Phase 1 als kurzer, nicht duplizierender Verweis auf `AGENTS.md` und `docs/STATUS.md` angelegt.

## 0.2 Reihenfolge normativer Quellen

Bei Widersprüchen gilt:

1. freigegebene Product Specification des betroffenen Moduls
2. freigegebenes Domain Model und Relation Catalog
3. freigegebene System Architecture
4. freigegebene Architecture Decision Records
5. aktiver Phasenplan und manuelle Abnahmeliste
6. `AGENTS.md`
7. Implementierung und Kommentare im Code

Code ist nicht automatisch die fachliche Wahrheit. Eine Abweichung vom normativen Stand ist ein Defekt oder benötigt vor der Änderung eine ADR.

## 0.3 Regeländerungen

Jede neue oder geänderte normative Regel muss gleichzeitig:

1. im zuständigen Dokument geändert werden,
2. im Regelregister aus Kapitel 15 erscheinen,
3. einer Durchsetzungsart zugeordnet werden,
4. mindestens einen automatisierten Nachweis besitzen, sofern sie nicht ausdrücklich als reine Konvention markiert ist,
5. bei Nutzerverhalten in die manuelle Abnahmeliste der zuständigen Phase aufgenommen werden.

---

# 1. Executive Architecture Decision

Die Anwendung wird als **modularer TypeScript-Monolith** mit einer **React Single-Page Application**, einer **Fastify REST API** und **PostgreSQL** gebaut.

Alle Lore-Objekte erhalten eine gemeinsame Entity-Identität. Alle semantischen Verbindungen werden über ein gemeinsames Relation Model gespeichert. Family Trees, Diplomacy Webs, Organization Charts, Crew- und Fleet-Ansichten, Relationship Graphs, Stellar Route Maps und Systemhierarchien sind Projektionen desselben Entity-/Relation-Modells.

Karten, Whiteboards und gespeicherte Graphansichten speichern Präsentationszustand, aber keine konkurrierende semantische Wahrheit.

## 1.1 Kernentscheidung

> Eine Entity beschreibt, **was etwas in der Welt ist**.  
> Eine Relation beschreibt, **wie zwei Entities fachlich miteinander verbunden sind**.  
> Eine Visualisierung beschreibt, **wie eine Auswahl von Entities und Relations dargestellt wird**.

## 1.2 Technische Leitentscheidung

- eine Anwendung
- ein Repository
- ein Application-Image
- eine relationale Datenbank
- ein gemeinsames Entity-/Relation-Modell
- klar geprüfte interne Modulgrenzen
- keine Microservices
- keine Graphdatenbank
- kein Elasticsearch
- kein Redis in v1
- kein Kubernetes
- kein öffentliches Publishing-Portal
- keine Community-Funktionen
- keine Echtzeit-Collaboration in v1

## 1.3 SPA und Graphen

Die SPA ist für Pan, Zoom, Drag-and-drop, Node-/Edge-Selektion, Sidepanels, Kartenmarker, Whiteboards, Layout-Worker und historische Graphzustände geeignet.

Die Datenbankgröße und die gleichzeitig gerenderte Graphgröße werden strikt getrennt. Der Browser erhält nur fachlich begrenzte Projektionen; ein ungefilterter Full-World-Graph ist kein v1-Ziel.

---

# 2. Produktziel

Die Anwendung ist ein privates, selbst gehostetes Worldbuilding-System für strukturierte Lore, interne Verlinkung, historische Zustände und visuelle Netzwerke. Sie übernimmt keine Publishing-, Social- oder Community-Funktionen.

## 2.1 Hauptziele

- strukturierte Lore-Entities mit genau einem Hauptartikel je Entity
- optionale statische Artikelvorlagen je Entity Type
- frei erstellbare Entity Types auf festen Entity Classes
- interne Links und Backlinks
- Kategorien und Tags
- schnelle Suche und Tastatur-Schnellwechsler
- Entity Quick Create aus dem Editor
- Entity Merge und begrenzte Massenaktionen
- Events, Timelines und ungenaue Zeitangaben
- historische Relationszustände
- interaktive Bildkarten
- editierbare Relationship Graphs
- Family Trees
- Diplomacy Webs
- Organization Charts
- Crew- und Fleet-Ansichten
- Systemhierarchien
- Stellar Maps und Route Networks
- Whiteboards und Relationship Boards
- mehrere getrennte Worlds
- Docker-basiertes Self-Hosting
- Caddy-Referenzdeployment mit HTTPS
- sichere, verschlüsselte Backups und getestete Wiederherstellung
- spätere Erweiterbarkeit um AI-Funktionen über dieselben Commands

## 2.2 Nicht-Ziele von v1

- öffentliches Publishing
- Community-Profile oder Social Feed
- Kommentare anderer Nutzer
- Marketplace und Monetarisierung
- Multiplayer-Collaboration und Realtime-Cursors
- Teamrollen und Rechteverwaltung
- native Mobile App
- vollständiger Offline-Modus
- Miro-, Inkarnate- oder GIS-Ersatz
- 3D-Galaxie oder Orbitalphysik
- automatische Lore-Generierung
- autonome AI-Änderungen
- freistehende Artikel ohne Entity
- Custom Code, Scripts oder Formeln in Entity Types
- Variablen, Ausführung oder Logik in Artikelvorlagen
- allgemeiner World-JSON-Import
- physisches Löschen identitätstragender Domain-Daten
- zusätzliche Genre-Presets außer Core und Sci-Fi
- zusätzliche spezialisierte Graph-Presets außer der abschließenden Liste in Kapitel 8

---

# 3. Bestätigte Produktentscheidungen

1. Modularer Monolith statt Microservices.
2. React/Vite-SPA statt SSR-Framework.
3. Graphen sind Kernfunktionen und editierbar.
4. Vollständige Entity-Pflege erfolgt primär auf der Detailseite.
5. Node-Klick öffnet einen gemeinsamen Entity Inspector.
6. Der Inspector enthält einen kleinen, schreibgeschützten 1-Hop-Graphen.
7. Kein ungefilterter Full-World-Graph.
8. Graphen laden begrenzte, deterministische Projektionen.
9. Die erste World ist Space-Sci-Fi; das Domain Model bleibt genreunabhängig.
10. Benutzerdefinierte Entity Types gehören zu v1.
11. Historische Relationszustände einschließlich unbekannter Zeitgrenzen gehören zu v1.
12. Stellar Maps und Route Networks gehören zu v1.
13. Git und GitHub sind verbindlich.
14. Dokumentation und Regelregister sind normativ.
15. Die Coding-KI implementiert, aber ihre Berichte gelten nicht als Abnahmenachweis.
16. Der Projektinhaber erteilt manuelle Freigaben anhand ausführbarer UI-Abnahmelisten; Codeprüfung durch ihn ist keine Sicherheitsbarriere.
17. Kritische Integrität wird über Datenbank, CI, benannte Tests und World Check erzwungen.
18. Die eigentliche World wird erst nach der Testwelt-Phase und dem Tag `v1.0.0` begonnen.
19. Entity Types dürfen eine statische Artikelvorlage besitzen; sie wird nur beim Erstellen einer neuen Entity kopiert.

---

# 4. Skalierungsziel

## 4.1 Zielwert und Obergrenze

Es existiert **keine fest eingebaute Entity-Obergrenze**. Für v1 bleibt ein Testmaßstab von mindestens:

- 20.000 Entities pro World
- 100.000 semantischen Relations pro World
- 250.000 internen Dokumentlinks pro World

Dieser Maßstab ist keine Leistungszusage für jede Hardware und keine Lizenzgrenze. Er prüft, dass das Domain Model, Cursor-Pagination, Suche und indizierte Relationsabfragen nicht auf kleine Bestände zugeschnitten sind.

## 4.2 Verbindliche Skalierungsregeln

- Alle großen Listen verwenden Cursor-/Keyset-Pagination.
- Tiefe `OFFSET`-Pagination ist verboten.
- Relationsabfragen sind mindestens nach World, Type, Source, Target und Gültigkeitsintervall indiziert.
- Graph Queries besitzen serverseitige `maxNodes`, `maxEdges` und `depth`-Grenzen.
- Der Browser lädt niemals unkontrolliert alle Entities einer World.
- Graphlayout läuft außerhalb des UI-Hauptthreads in einem Web Worker.
- Editor, Graph, Karte und Whiteboard werden route-basiert nachgeladen.
- `scripts/generate-benchmark-world.ts` erzeugt reproduzierbar den Benchmarkdatensatz aus einem festen Seed.
- Der Generator darf ausschließlich einen fachlich gültigen Bestand erzeugen und beendet sich mit Fehler, wenn der anschließende vollständige World Check nicht Exit 0 liefert.
- Performancewerte werden nur zusammen mit dem zugehörigen World-Check- und Schema-Fingerprint-Artefakt veröffentlicht.

## 4.3 Verbindliche Performance-Szenarien

| Szenario | Mindestumfang |
|---|---:|
| Persistenter World-Test | 20.000 Entities |
| Semantic Relations | 100.000 Relations |
| Document Links | 250.000 Links |
| Kompakter Browsergraph | 500 Nodes / 1.000 Edges |
| Vollständige Entity Cards | 150 Nodes / 300 Edges |
| Dicht vernetzter Ausschnitt | Depth 3 mit dokumentierter Dichte |
| Whiteboard | 150 gemischte Elemente |
| Sidepanel-Minigraph | höchstens 20 sichtbare Nachbarn |

## 4.4 Messung

Vor `v1.0.0` werden Hardware, Browser, Datensatz-Seed, Messmethode, P50, P95 und Fehlerquote dokumentiert. Vor Beginn jeder Messung muss derselbe Benchmarkbestand einen vollständigen World Check einschließlich Schema-Fingerabdruck mit Exit 0 bestehen; Report und World-Check-Artefakt tragen dieselbe Dataset-ID und denselben Seed. Fehlende oder nicht saubere Nachweise blockieren den Release. Das Nichterreichen eines Zielwerts verlangt eine Optimierung oder eine begründete ADR mit angepasster, sichtbarer UI-Grenze.

---

# 5. Systemarchitektur

## 5.1 Gesamtbild

```text
Browser
   │ HTTPS
   ▼
Caddy 2
   │ internes Docker-Netz
   ▼
Application Container
   ├── React SPA
   ├── Fastify REST API
   ├── Better Auth
   ├── Application Commands / Queries
   ├── Domain Services
   ├── Graph Projection Service
   ├── Search Index Service
   ├── World Check
   └── geschützte Asset-Auslieferung
           │
           ├──────── PostgreSQL 18
           └──────── Upload-Volume

Startreihenfolge:
db healthy → migrate erfolgreich beendet → app startet → caddy routet
```

## 5.2 Produktive Services

| Service | Aufgabe |
|---|---|
| `db` | PostgreSQL 18 ohne veröffentlichten Host-Port |
| `migrate` | einmaliger Migrationslauf mit demselben Application-Image |
| `app` | SPA, REST API, Auth, Domain Logic, World Check, Asset-Auslieferung |
| `caddy` | HTTPS und Reverse Proxy im Referenzdeployment |

## 5.3 Verbindliche Compose-Abhängigkeiten

```yaml
services:
  migrate:
    depends_on:
      db:
        condition: service_healthy
  app:
    depends_on:
      db:
        condition: service_healthy
      migrate:
        condition: service_completed_successfully
  caddy:
    depends_on:
      app:
        condition: service_healthy
```

- Scheitert `migrate`, startet `app` nicht.
- Wird `app` außerhalb von Compose gestartet, prüft es vor dem HTTP-Listen die erwartete Schema-Version und beendet sich bei Abweichung mit Exit Code `78`.
- Readiness wird erst nach erfolgreicher Schema-, Auth- und Storage-Prüfung grün.
- Caddy liefert bei nicht bereiter App `503`, niemals eine teilweise gestartete Oberfläche.

## 5.4 Module

| Modul | Verantwortung |
|---|---|
| `identity` | Benutzer, Sessions, TOTP, Recovery |
| `worlds` | Worlds, Isolation und Chronologieeinstellungen |
| `entity-types` | Entity Classes, Types, Felder und Schemaänderungen |
| `entities` | Entity-Identität, Status, Archive, Merge und Bulk Actions |
| `documents` | Hauptartikel, Editor, Links und Revisionen |
| `taxonomy` | Kategorien und Tags |
| `relations` | Relation Types, temporale Relations und Invarianten |
| `graph` | deterministische Projections und View Definitions |
| `chronology` | Eventzeit, Precision und historische Abfragen |
| `maps` | Bildkarten und Marker |
| `stellar` | Sternen- und Routennetzwerke |
| `visualizations` | Saved Views, Layouts und Whiteboards |
| `assets` | Upload, Deduplizierung, Varianten und Referenzen |
| `search` | Full-Text-, Alias- und Fuzzy-Suche |
| `audit` | sicherheits- und fachrelevante Audit-Einträge |
| `operations` | Health, Backup-Hilfen, Export, World Check und Diagnostik |

Die Modulgrenzen werden mit `dependency-cruiser` in CI geprüft.

## 5.5 Backend-Schichten

```text
HTTP Route
    ↓
TypeBox Request-/Response-Schema
    ↓
Authentication und World-Zugriff
    ↓
Application Command oder Query
    ↓
Domain Validation
    ↓
Datenbanktransaktion
    ↓
PostgreSQL / Asset Storage
```

Verbindlich:

- React importiert keinen Server- oder Datenbankcode.
- Routen rufen Commands/Queries auf und enthalten keine Fachregeln.
- Jede Mutation läuft über einen Command.
- Mehrfachschreibvorgänge sind transaktional.
- Updates verwenden Optimistic Concurrency.
- Veraltete Writes liefern `409 Conflict`.
- Artikeländerungen erzeugen Revisionen.
- Spätere AI-Funktionen verwenden dieselben Commands.

## 5.6 Fehlerformat

```json
{
  "error": {
    "code": "RELATION_WOULD_CREATE_CYCLE",
    "message": "Die Relation würde im gewählten Zeitraum einen Zyklus erzeugen.",
    "details": {
      "relationType": "REPORTS_TO"
    },
    "requestId": "01J..."
  }
}
```

## 5.7 Deep Links

```text
/worlds/:worldId/entities/:entityId
/worlds/:worldId/graphs/:visualizationId
/worlds/:worldId/family/:entityId
/worlds/:worldId/diplomacy/:visualizationId
/worlds/:worldId/organizations/:entityId/chart
/worlds/:worldId/timelines/:visualizationId
/worlds/:worldId/maps/:visualizationId
/worlds/:worldId/stellar/:visualizationId
/worlds/:worldId/boards/:visualizationId
/admin/operations/world-check
/admin/operations/backups
```

Der Server fällt für unbekannte Frontend-Routen auf den SPA Entry Point zurück, aber niemals für `/api`, `/assets` oder Admin-Operations-API-Routen.

## 5.8 Schreibkonflikte

- Entity- und Visualisierungs-Updates verwenden `version BIGINT`.
- `entity_documents` verwendet ein eigenes `version BIGINT`; `revision_no` ist nur die fachliche Revisionsnummer.
- Jeder Save sendet `expectedVersion`.
- Das Update nutzt `WHERE version = expectedVersion` und erhöht `version` atomar.
- Null betroffene Zeilen liefern `409 DOCUMENT_VERSION_CONFLICT` beziehungsweise den passenden Entity-/View-Code.
- Die UI bietet „neu laden“, „meine Version kopieren“ und einen lesbaren Vergleich; sie überschreibt nie still.

## 5.9 World Check

Der read-only-Befehl lautet:

```bash
pnpm world:check --world <world-uuid> --format text
```

Im Container:

```bash
docker compose exec app pnpm world:check --world <world-uuid> --format text
```

Zusätzlich existiert `/admin/operations/world-check` mit derselben Funktion.

### Versionierter Schema-Fingerabdruck

Vor den Datenprüfungen vergleicht World Check den tatsächlichen PostgreSQL-Zustand aus `pg_catalog` mit `drizzle/schema-expectations.json`. Diese Erwartungsliste wird gemeinsam mit den Migrationen versioniert und enthält normalisierte, benannte Einträge für:

1. alle erwarteten `CHECK`-, `UNIQUE`-, `EXCLUDE`- und Fremdschlüssel-Constraints,
2. alle erwarteten Indizes einschließlich Prädikat und Indexmethode,
3. alle erwarteten Trigger und deren Aktivierungszustand,
4. alle erwarteten Triggerfunktionen als normalisierten Definitions-Hash,
5. alle PostgreSQL-Enum-Typen einschließlich vollständiger, geordneter Werteliste,
6. die installierten Extensions `unaccent`, `pg_trgm` und `btree_gist`,
7. Tabellen- und Sequenzrechte der Anwendungsrolle,
8. insbesondere das fehlende `DELETE`-Recht auf identitätstragenden Domain-Tabellen.

Die Normalisierung verwendet `pg_get_constraintdef`, `pg_get_indexdef`, `pg_get_triggerdef` und `pg_get_functiondef`; flüchtige OIDs, Ownernamen und Whitespace sind nicht Teil des Vergleichs. `pnpm db:schema-expectations:verify` migriert eine leere Wegwerf-Datenbank, erzeugt den Ist-Fingerabdruck neu und vergleicht ihn bytegenau mit der committed Erwartungsliste. Änderungen an Migrationen ohne passenden Erwartungslisten-Diff sowie Änderungen an der Erwartungsliste ohne Migrations-Diff werden von CI abgelehnt.

Jeder Eintrag in `drizzle/schema-expectations.json` besitzt eine stabile `objectId` und optional `ruleIds`. Der Required Check `schema-register-linkage` liest die Spalte „Datenbankobjekt-ID“ aus Kapitel 15.1 beziehungsweise dem daraus phasenweise erzeugten Repository-Regelregister. Jede dort genannte Objekt-ID muss bytegenau in der Erwartungsliste vorkommen. Ein fehlender Registerbezug bricht CI; ein Schemaobjekt ohne Registerbezug wird als Warnung ausgewiesen. Die Erwartungsliste enthält zusätzlich den Hash des normativen Regelregisters.

Eine fehlende, zusätzliche oder abweichende Definition liefert Exit 2. Der Bericht nennt logischen Objektnamen, erwartete Definition und tatsächliche Definition. Ein sauberer Datenbestand kann einen fehlenden Schutzmechanismus daher nicht verdecken.

### Datenintegrität

World Check prüft anschließend den vollständigen Bestand auf:

1. temporale Zyklen in `PARENT_OF` und `REPORTS_TO`,
2. Verletzungen von `single_active_target`,
3. nicht kanonisch gespeicherte symmetrische Relations,
4. Cross-World-Relations,
5. ungültige Kombinationen aus `valid_from_kind`, `valid_to_kind`, den numerischen Grenzen und `known_active_at_order`,
6. `document_links` mit fehlender oder fremder Ziel-Entity,
7. Entity-UUIDs in `entities.properties`,
8. Asset-Referenzen ohne Asset und Assets ohne Referenz,
9. fehlende Originale oder Bildvarianten im Storage,
10. Suchindex-Abweichungen zum kanonischen Datenbestand,
11. ungültige Saved-View-Mitgliedschaften,
12. ungültige Chronologieintervalle,
13. veraltete Schema- oder App-Versionen im Backup-Metadatenbestand,
14. Artikelvorlagen mit nicht erlaubten Editor-Nodes oder nicht statischem Inhalt.

Exit Codes:

- `0`: Schema-Fingerabdruck und Datenbestand sind sauber,
- `2`: mindestens eine Schema- oder Datenintegritätsverletzung wurde gefunden,
- `1`: der Befehl konnte nicht vollständig ausgeführt werden.

Der Befehl repariert in v1 nichts automatisch. Er erzeugt Text und optional JSON. Er wird bei jedem Phasenabschluss, vor jedem finalisierten Backup und vor jeder Performance-Messung ausgeführt.

## 5.10 Read-only-Wartungsmodus

Der Wartungszustand liegt in der singletonartigen Tabelle `system_runtime_state` mit:

- `maintenance_mode BOOLEAN`,
- `maintenance_reason TEXT NULL`,
- `maintenance_lease_id UUID NULL`,
- `maintenance_started_at TIMESTAMPTZ NULL`,
- `maintenance_heartbeat_at TIMESTAMPTZ NULL`,
- `maintenance_lease_expires_at TIMESTAMPTZ NULL`,
- `expected_end_at TIMESTAMPTZ NULL`,
- `version BIGINT`.

`system_runtime_state_maintenance_lease_chk` erzwingt, dass bei aktivem Modus Lease-ID, Start, Heartbeat und Ablauf gesetzt sind und `maintenance_lease_expires_at > maintenance_heartbeat_at >= maintenance_started_at` gilt. Die feste Lease-Dauer beträgt fünf Minuten. Der Backup-Prozess erneuert sie alle 30 Sekunden atomar auf `clock_timestamp() + interval '5 minutes'`.

Alle schreibenden Application Commands prüfen vor fachlicher Verarbeitung die effektive Lease. Zusätzlich schützt `maintenance_write_guard_trg` alle mutierenden Domain-, Asset- und Visualisierungstabellen. Die reinen Operations-Steuertabellen `system_runtime_state`, `backup_runs` und `audit_entries` tragen diesen Guard nicht; sie sind stattdessen ausschließlich über die dedizierten Rollenrechte und `SECURITY DEFINER`-Funktionen beschreibbar. Der Guard blockiert ausschließlich, solange `maintenance_mode = true` und `maintenance_lease_expires_at > clock_timestamp()` gilt.

Ist die Lease abgelaufen, ruft Middleware beziehungsweise Guard die `SECURITY DEFINER`-Funktion `expire_maintenance_lease_fn()` auf. Sie:

1. beendet den Wartungsmodus atomar,
2. markiert den zugehörigen `backup_runs`-Datensatz als `failed`,
3. setzt `failure_code = MAINTENANCE_LEASE_EXPIRED`,
4. erzeugt einen Audit-Eintrag,
5. macht den Vorfall im Operations-Bericht sichtbar,
6. lässt den ursprünglichen Write anschließend weiterlaufen.

Damit wird die Anwendung spätestens fünf Minuten nach dem letzten erfolgreichen Heartbeat ohne manuellen Datenbankeingriff wieder schreibfähig. App-Start und Readiness führen dieselbe Expiry-Prüfung aus.

Verhalten bei einem Write während einer aktiven Lease:

- HTTP-Status `503 Service Unavailable`,
- Fehlercode `SYSTEM_MAINTENANCE_READ_ONLY`,
- Header `Retry-After`,
- `details.startedAt`, `details.leaseExpiresAt`, `details.expectedEndAt` und `details.reason`,
- keine fachliche Teiländerung und keine neue Revision.

Die SPA zeigt einen dauerhaft sichtbaren Wartungsbanner mit Grund, letztem Heartbeat und spätestens erwarteter automatischer Freigabe. Ein abgewiesener Artikelsave speichert `entityId`, vollständiges `content_json`, `expectedVersion` und lokalen Zeitstempel in IndexedDB. Der Draft bleibt bis zu einem erfolgreichen Save oder einer ausdrücklichen Nutzerverwerfung erhalten. Nach Ende des Wartungsmodus kann derselbe Draft erneut gespeichert werden. Hat sich die Serverversion zwischenzeitlich geändert, greift der normale `409 DOCUMENT_VERSION_CONFLICT`-Flow; auch dann bleibt der Draft erhalten.

Der Backup-Prozess setzt, verlängert und beendet die Lease mit der dedizierten Operations-Rolle. Die Anwendungsrolle besitzt kein direktes Änderungsrecht auf `system_runtime_state` und kann den Guard nicht umgehen.

Der dokumentierte Notausstieg für einen Nicht-Programmierer ist genau ein Befehl:

```bash
docker compose run --rm migrate pnpm maintenance:recover
```

Der Befehl verwendet die Operations-Rolle, gibt ausschließlich eine abgelaufene Lease frei, markiert den betroffenen Backup-Lauf als fehlgeschlagen, verwirft dessen temporäre Artefakte und schreibt ein Audit. Eine noch gültige Lease wird nicht gewaltsam beendet.

# 6. Domain Model

## 6.1 Drei Ebenen

### Semantische Ebene

- Worlds
- Entities
- Entity Types
- Relations
- Relation Types
- Events

### Narrative Ebene

- ein Hauptartikel je Entity
- interne Entity Links
- Backlinks
- Artikelrevisionen

### Präsentationsebene

- Saved Views
- Node-Positionen
- Kartenmarker
- Whiteboard-Elemente
- rein visuelle Verbindungen

Alle Ebenen referenzieren dieselben Entity-IDs. Präsentationsdaten dürfen keine zweite semantische Wahrheit bilden.

## 6.2 Worlds

Eine World ist die oberste fachliche und transaktionale Isolationsgrenze.

### Tabelle `worlds`

- `id UUID`
- `owner_user_id UUID`
- `name TEXT`
- `slug TEXT`
- `description TEXT`
- `genre_preset`: `core` oder `sci_fi`
- `current_time_order BIGINT NULL`
- `chronology_epoch_label TEXT`
- `settings JSONB`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

Verbindlich:

- keine Entity, Relation, Kategorie, Visualisierung oder Asset-Referenz überschreitet eine World-Grenze,
- alle entsprechenden Tabellen führen `world_id`,
- Same-World-Referenzen werden über zusammengesetzte Fremdschlüssel auf `(world_id, id)` oder Datenbanktrigger erzwungen,
- World-Archivierung ist reversibel,
- physisches Löschen einer World ist in v1 nicht vorhanden.

## 6.3 Was als Entity zählt

Eine Entity ist ein eigenständiges Lore-Objekt mit stabiler Identität. Sie ist typischerweise unabhängig suchbar, verlinkbar, beschreibbar oder an mehreren Relations beteiligt.

Typische Entities:

- Charaktere, Personen, Androiden, Klone und sentiente KIs
- Orte, Sternensysteme, Planeten, Monde, Stationen und Siedlungen
- Organisationen, Staaten, Flotten, Konzerne und Religionen
- Fahrzeuge, Raumschiffe und Schiffsklassen
- Gegenstände und Artefakte
- Technologien
- Spezies und Kulturen
- Ereignisse
- Ideologien und Konzepte

Keine Entities:

- Artikeltext
- Kategorien und Tags
- Relation Types
- Attributwerte
- Kartenmarker
- Whiteboard-Notizen
- Saved Views
- Artikelrevisionen
- Assets

Eine in der Lore existierende physische Karte kann eine Object-Entity sein; die Kartenansicht bleibt eine Visualisierung.

## 6.4 Entity Classes

```ts
type EntityClass =
  | "character"
  | "place"
  | "organization"
  | "event"
  | "species"
  | "culture"
  | "vehicle"
  | "object"
  | "technology"
  | "concept";
```

Entity Classes sind systemdefiniert und in v1 nicht erweiterbar. Eigene Entity Types werden einer dieser Classes zugeordnet.

## 6.5 Entity Types und Custom Fields

### Tabelle `entity_types`

- `id UUID`
- `world_id UUID`
- `class entity_class`
- `key TEXT`
- `name TEXT`
- `description TEXT`
- `icon TEXT`
- `is_system_preset BOOLEAN`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

### Tabelle `entity_type_fields`

- `id UUID`
- `entity_type_id UUID`
- `key TEXT`
- `label TEXT`
- `field_kind field_kind`
- `required BOOLEAN`
- `sort_order INTEGER`
- `configuration JSONB`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

`configuration` wird serverseitig als diskriminierte TypeBox-Union mit `additionalProperties: false` validiert. Unbekannte Konfigurationsfelder werden abgelehnt.

### Zulässige Feldtypen und Konfiguration

Gemeinsame optionale Felder aller Konfigurationen:

```ts
{
  helpText?: string;      // höchstens 500 Zeichen
  placeholder?: string;   // höchstens 200 Zeichen
}
```

| `field_kind` | Erlaubte zusätzliche Konfiguration | Gespeicherter Wert |
|---|---|---|
| `short_text` | `minLength?: 0..1000`, `maxLength: 1..1000`, `defaultValue?: string`, `trim?: boolean` | JSON-String |
| `long_text` | `minLength?: 0..100000`, `maxLength: 1..100000`, `defaultValue?: string` | JSON-String |
| `integer` | `minimum?: safe integer`, `maximum?: safe integer`, `step?: positive integer`, `defaultValue?: integer` | JSON-Zahl ohne Nachkommastellen |
| `decimal` | `minimum?: decimal string`, `maximum?: decimal string`, `scale: 0..12`, `step?: positive decimal string`, `defaultValue?: decimal string` | kanonischer Dezimal-String |
| `boolean` | `defaultValue?: boolean` | JSON-Boolean |
| `single_select` | `options: 1..500` stabile Optionen `{id,label,color?}`, `defaultOptionId?: id` | Option-ID als String |
| `multi_select` | dieselben Optionen, `minItems?: 0..500`, `maxItems?: 1..500`, `defaultOptionIds?: id[]` | eindeutige Liste stabiler Option-IDs |
| `date_label` | `maxLength: 1..500`, `defaultValue?: string` | nicht interpretierter Anzeige-String |
| `url` | `allowedSchemes: ["https","http"]`, `maxLength: 1..2048` | normalisierter URL-String |
| `color` | `format: "hex_rgb"`, `defaultValue?: "#RRGGBB"` | `#RRGGBB` |

Nicht zulässig:

- Entity Reference oder Liste von Entity-Referenzen
- Relation
- Script
- Formula
- Custom Code
- beliebiges JSON Schema
- reguläre Ausdrücke aus Nutzereingaben
- ausführbare Ausdrücke

### Änderungen an Types und Constraints

- Ein Entity Type ohne Instanzen darf seine Entity Class ändern.
- Sobald mindestens eine Entity dieses Types existiert, ist eine direkte Class-Änderung blockiert.
- Der Nutzer muss einen neuen Type der Ziel-Class anlegen und den geführten Migrationsbefehl verwenden.
- Der Migrationsbefehl zeigt betroffene Entities, Felder und Relations vorab an.
- Die Migration wird vollständig blockiert, solange irgendeine bestehende Relation danach gegen Source-/Target-Class-Constraints verstoßen würde.
- Es gibt keinen Zustand „absichtlich ungültig“.
- Feldschlüssel bleiben stabil.
- Verwendete Felder werden archiviert, nicht physisch gelöscht.
- Ein Feldtypwechsel mit bestehenden Werten benötigt eine explizite, vollständig validierte Konvertierung; nicht konvertierbare Werte blockieren den Vorgang.
- Werden Constraints eines Relation Types verschärft, prüft das System alle bestehenden nicht archivierten Relations. Bei mindestens einem Verstoß wird die Änderung blockiert und eine Liste der Konflikte angezeigt.

## 6.6 Entities

### Tabelle `entities`

- `id UUID`
- `world_id UUID`
- `entity_type_id UUID`
- `name TEXT`
- `slug TEXT`
- `summary TEXT`
- `properties JSONB`
- `status entity_status`
- `merged_into_entity_id UUID NULL`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

### `entity_status`

- `draft`
- `active`
- `inactive`
- `historical`
- `destroyed`
- `unknown`

`archived_at` ist kein Lore-Status, sondern der reversible Anwendungslebenszyklus.

### JSONB-Regel

`properties` enthält nur Werte, die dem Type-Field-Schema entsprechen. Jeder JSON-String, der als UUID parsebar ist und einer Entity derselben World entspricht, wird durch einen Datenbanktrigger abgelehnt. Entity-Referenzen müssen Relations sein.

### Tabelle `entity_aliases`

- `id UUID`
- `entity_id UUID`
- `alias TEXT`
- `normalized_alias TEXT`
- `kind alias_kind`

`alias_kind`:

- `alternate_name`
- `former_name`
- `transliteration`
- `designation`
- `merged_name`

## 6.7 Entity Merge

Entity Merge gehört zu v1 und läuft in einer Transaktion.

Ablauf:

1. Nutzer wählt Survivor und Duplicate.
2. Eine Vorschau zeigt Feld-, Artikel-, Alias-, Link-, Relation-, Karten- und View-Konflikte.
3. Kategorien und Tags werden vereinigt.
4. Name und Aliase der Duplicate-Entity werden als Aliase des Survivors übernommen.
5. `document_links` werden auf den Survivor umgeschrieben und aus den Artikeln neu abgeleitet.
6. Relations werden auf den Survivor umgebogen.
7. Exakt identische Relations werden zusammengeführt.
8. Jede Kollision mit Zyklus-, Duplikat- oder Intervall-Constraints blockiert den Merge, bis der Nutzer sie in der Vorschau auflöst.
9. Für den Artikel wählt der Nutzer `Survivor behalten`, `Duplicate übernehmen` oder `Duplicate als Abschnitt anhängen`.
10. Marker, Saved-View-Mitgliedschaften und Asset-Referenzen werden umgebogen.
11. Die Duplicate-Entity wird archiviert und erhält `merged_into_entity_id`.
12. Aufrufe der alten Entity-ID leiten innerhalb derselben World auf den Survivor um.
13. Der gesamte Vorgang wird auditiert.

## 6.8 Massenaktionen

V1 enthält für ausgewählte Entities:

- Tag hinzufügen oder entfernen
- Kategorie zuordnen oder entfernen
- Status ändern
- archivieren oder wiederherstellen
- Entity Type innerhalb derselben Entity Class wechseln, wenn alle Felder validieren

Nicht in v1 enthalten:

- Class-Wechsel per Massenaktion
- Massenänderung von Relations
- frei definierbare Transformationsskripte

## 6.9 Artikelvorlagen, Artikel und Revisionen

Jede Entity besitzt genau einen Hauptartikel. Freistehende Artikel sind eine bewusste Nicht-Funktion von v1; ein eigenständiges Thema wird als `concept`- oder anderer passender Entity Type modelliert.

### Tabelle `entity_type_document_templates`

- `world_id UUID`
- `entity_type_id UUID PRIMARY KEY`
- `content_json JSONB`
- `content_text TEXT`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `updated_by UUID`

Eine fehlende Zeile bedeutet: neue Entities beginnen mit einem leeren Tiptap-Dokument.

Vorlagenregeln:

- Pro Entity Type existiert höchstens eine optionale Standardvorlage.
- Die Vorlage verwendet ausschließlich dieselben erlaubten statischen Tiptap-Nodes wie ein normaler Artikel.
- Variablen, Platzhalterauswertung, Bedingungen, Formeln, Scripts, Netzwerkzugriffe und ausführbare Nodes sind verboten.
- Beim Anlegen einer neuen Entity kopiert der Create-Command die zu diesem Zeitpunkt aktuelle `content_json` unverändert in ein neues `entity_documents`-Dokument.
- Das initiale Dokument startet mit `revision_no = 0` und `version = 1`; erst der erste explizite Nutzersave erzeugt Revision 1.
- Eine spätere Änderung der Vorlage verändert kein bestehendes Entity-Dokument und erzeugt dort keine Revision.
- Eine Wiederzuordnung des Entity Types wendet die Zielvorlage nicht rückwirkend an.
- Die Vorlage ist world-scoped und wird über einen zusammengesetzten Same-World-Fremdschlüssel geschützt.

### Tabelle `entity_documents`

- `entity_id UUID PRIMARY KEY`
- `content_json JSONB`
- `content_text TEXT`
- `revision_no BIGINT`
- `version BIGINT`
- `updated_at TIMESTAMPTZ`
- `updated_by UUID`

### Tabelle `document_revisions`

- `id UUID`
- `entity_id UUID`
- `revision_no BIGINT`
- `content_json JSONB`
- `content_text TEXT`
- `created_at TIMESTAMPTZ`
- `created_by UUID`
- `change_reason TEXT NULL`

Regeln:

- Jedes erfolgreiche explizite Speichern erzeugt genau eine vollständige Revision.
- Revision und aktuelles Dokument werden in derselben Transaktion geschrieben.
- Layout-Autosaves erzeugen keine Artikelrevision.
- Revisionen werden in v1 **unbegrenzt aufbewahrt**.
- World Check meldet Revisionsanzahl und Speichergröße je Entity sowie die 20 größten Artikelhistorien.
- Eine spätere Ausdünnung benötigt eine ADR und darf nie still erfolgen.

## 6.10 Interne Entity Links

Ein Link-Node speichert:

```json
{
  "type": "entityLink",
  "attrs": {
    "entityId": "01J...",
    "displayText": null
  }
}
```

Regeln:

- `displayText = null` oder leer rendert immer den aktuellen Entity-Namen.
- Ein abweichender Text wird nur gespeichert, wenn der Nutzer ihn bewusst als Linktext eingibt.
- Nach Umbenennung aktualisieren dynamische Links sofort ihren sichtbaren Text.
- Bewusst abweichender Linktext bleibt unverändert.
- Das Ziel wird über Entity-ID aufgelöst; fehlende Ziele sind durch FK und fehlendes Hard Delete ausgeschlossen.

### Tabelle `document_links`

- `world_id UUID`
- `source_entity_id UUID`
- `target_entity_id UUID`
- `occurrence_count INTEGER`
- `updated_at TIMESTAMPTZ`

`document_links` ist eine abgeleitete Projektion und darf bei jedem Artikelspeichern für die Source-Entity vollständig neu aufgebaut werden.

### Editor-Workflow

- `@` und der Linkdialog öffnen eine Suchvorschlagsliste beim **aktiven Verlinken**.
- Die Liste durchsucht Name und Aliase.
- „`<Text>` als neue Entity anlegen“ öffnet einen Quick-Create-Dialog.
- Quick Create verlangt mindestens World, Entity Type und Name.
- Nach erfolgreichem Create wird die neue Entity unmittelbar verlinkt.
- Die neue Entity bleibt bestehen, auch wenn der aktuelle Artikel danach nicht gespeichert wird; die UI weist darauf hin.
- Die Anwendung erkennt bestehende Namen in normalem Fließtext **nicht automatisch** und erzeugt daraus keine Links.

## 6.11 Kategorien und Tags

### `categories`

- `id UUID`
- `world_id UUID`
- `parent_id UUID NULL`
- `name TEXT`
- `slug TEXT`
- `sort_order INTEGER`
- `archived_at TIMESTAMPTZ NULL`

### `entity_categories`

- `entity_id UUID`
- `category_id UUID`
- `is_primary BOOLEAN`

### `tags`

- `id UUID`
- `world_id UUID`
- `name TEXT`
- `normalized_name TEXT`
- `archived_at TIMESTAMPTZ NULL`

### `entity_tags`

- `entity_id UUID`
- `tag_id UUID`

Kategorien bilden einen Baum. Tags bleiben flach.

## 6.12 Relation Types

### Tabelle `relation_types`

- `id UUID`
- `world_id UUID`
- `key TEXT`
- `forward_label TEXT`
- `inverse_label TEXT`
- `directionality relation_directionality`
- `category relation_category`
- `source_class_constraints entity_class[]`
- `target_class_constraints entity_class[]`
- `temporal_mode temporal_mode`
- `constraint_profile relation_constraint_profile`
- `property_schema JSONB`
- `visual_style JSONB`
- `sort_order INTEGER`
- `is_system_preset BOOLEAN`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

Enums:

```text
relation_directionality = directed | symmetric
temporal_mode = none | optional | required
relation_constraint_profile = none | acyclic | single_active_target | acyclic_single_active_target
```

Die Migration legt die benannten Unique Keys `relation_types_directionality_key (world_id,id,directionality)` und `relation_types_constraint_profile_key (world_id,id,constraint_profile)` an. Für `symmetric` müssen `forward_label` und `inverse_label` identisch sein. Die UI zeigt keine Pfeilrichtung.

`directionality` ist unveränderlich, sobald mindestens eine nicht archivierte Relation dieses Types existiert. `constraint_profile` darf ausschließlich über den in Kapitel 6.13 beschriebenen Change-Command geändert werden.

Benutzerdefinierte Relation Types dürfen Name, Labels, Directionality, Kategorie, Class-Constraints, Temporal Mode, Farbe, Linienstil und ein begrenztes Property-Schema definieren. Custom Code, Trigger, Scripts und frei programmierbare Constraint-Ausdrücke sind ausgeschlossen.

## 6.13 Relations

### Tabelle `relations`

- `id UUID`
- `world_id UUID`
- `relation_type_id UUID`
- `directionality relation_directionality`
- `constraint_profile relation_constraint_profile`
- `source_entity_id UUID`
- `target_entity_id UUID`
- `description TEXT`
- `properties JSONB`
- `valid_from_kind relation_temporal_bound_kind`
- `valid_from_order BIGINT NULL`
- `valid_from_label TEXT NULL`
- `valid_to_kind relation_temporal_bound_kind`
- `valid_to_order BIGINT NULL`
- `valid_to_label TEXT NULL`
- `known_active_at_order BIGINT NULL`
- `validity_range int8range GENERATED ALWAYS AS (...) STORED`
- `definite_validity_range int8range GENERATED ALWAYS AS (...) STORED`
- `status relation_status`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

Die denormalisierten Type-Felder werden durch zwei benannte zusammengesetzte Fremdschlüssel geschützt:

- `relations_type_directionality_fk`: `(world_id, relation_type_id, directionality)` referenziert `relation_types (world_id, id, directionality)` mit `ON UPDATE RESTRICT ON DELETE RESTRICT`.
- `relations_type_constraint_profile_fk`: `(world_id, relation_type_id, constraint_profile)` referenziert `relation_types (world_id, id, constraint_profile)` mit `ON UPDATE CASCADE ON DELETE RESTRICT`.

### Enums

```text
relation_status = confirmed | rumored | disputed | unknown
relation_temporal_bound_kind = exact | unbounded | unknown
```

Aktuell oder historisch wird ausschließlich über Zeitgrenzen und den sicheren Kernzeitraum bestimmt, nicht über `status`.

### Unabhängige Zeitgrenzen und sichere Aktivität

Jede Zeitgrenze besitzt unabhängig eine von drei Bedeutungen:

- `exact`: Die Grenze ist bekannt; der zugehörige `BIGINT`-Wert ist gesetzt.
- `unbounded`: Fachlich existiert auf dieser Seite keine Grenze; der numerische Wert ist `NULL`.
- `unknown`: Eine Grenze existiert möglicherweise, ihr Wert ist unbekannt; der numerische Wert ist `NULL`.

Damit sind alle neun Kombinationen aus Beginn und Ende darstellbar. `relations_temporal_bounds_shape_chk` erzwingt je Grenze: `exact` verlangt einen Wert, `unbounded` und `unknown` verlangen `NULL`. Sind beide exakten Werte gesetzt, gilt weiterhin `valid_from_order < valid_to_order` über `relations_valid_interval_chk`.

Sobald mindestens eine Grenze `unknown` ist, muss `known_active_at_order` gesetzt sein. Dieser Tick belegt einen Zeitpunkt, an dem die Relation sicher bestand. Ohne unbekannte Grenze muss `known_active_at_order` `NULL` sein. `relations_temporal_anchor_chk` erzwingt außerdem, dass der Belegtick innerhalb des konservativ möglichen Intervalls liegt.

Die generierten Bereiche sind:

- `validity_range`: konservativ möglicher Bereich; `exact` verwendet den Wert, `unbounded` und `unknown` bilden auf die offene Grenze ab.
- `definite_validity_range`: sicherer Kernbereich. Bei unbekanntem Beginn beginnt er bei `known_active_at_order`; bei unbekanntem Ende endet er wegen der diskreten Ticks exklusiv bei `known_active_at_order + 1`. Exakte und unbegrenzte Grenzen bleiben unverändert.

Beispiele:

- `unknown → unbounded` mit Belegtick 500: vor 500 `possible`, ab 500 `definite`.
- `unbounded → unknown` mit Belegtick 500: bis einschließlich 500 `definite`, danach `possible`.
- `unknown → unknown` mit Belegtick 500: Tick 500 `definite`, andere mögliche Ticks `possible`.

Für eine Zeitabfrage gilt:

1. Zeitpunkt außerhalb `validity_range` → `none`.
2. Zeitpunkt innerhalb `definite_validity_range` → `definite`.
3. Sonst innerhalb `validity_range` → `possible`.

Duplikat-, Cardinality- und Zyklusprüfungen verwenden immer `validity_range` und bleiben dadurch konservativ und fail-closed. Graph-Projektionen liefern `definite` und `possible` getrennt; `possible` erscheint gestrichelt mit Fragezeichen und Tooltip. Der Nutzer kann mögliche Relations ausblenden. Timeline- und Listenfilter zeigen sichere Treffer zuerst und mögliche Treffer in „Zeitlich unsicher“. Eine unbekannte Grenze wird nie still als echte Unbegrenztheit interpretiert.

### Kanonisierung symmetrischer Relations

- PostgreSQLs UUID-Sortierung bestimmt die Reihenfolge.
- Für symmetrische Types gilt immer `source_entity_id < target_entity_id`.
- `relations_10_write_guard_trg` kanonisiert vor jedem Insert und Update.
- `relations_symmetric_order_chk` verhindert nicht kanonische Persistenz, falls die Kanonisierung fehlt oder deaktiviert ist.
- Die API liefert für symmetrische Relations `participantEntityIds` und in entity-zentrierten Antworten `otherEntityId`.
- Source und Target werden in der UI nicht als fachliche Richtung dargestellt.
- Graph-Edges besitzen keine Pfeilspitze.
- Ein Anlegen in umgekehrter Reihenfolge trifft denselben Datenbank-Constraint.

### Datenbankseitiger Duplikat- und Cardinality-Schutz

Die Migration aktiviert `btree_gist` und legt benannte Constraints an.

1. **Zeitliche Paar-Duplikate** verhindert `relations_no_overlapping_pair_excl`:

```text
EXCLUDE USING gist (
  world_id WITH =,
  relation_type_id WITH =,
  source_entity_id WITH =,
  target_entity_id WITH =,
  validity_range WITH &&
) WHERE (archived_at IS NULL)
```

Dadurch sind mehrere historische Zeiträume derselben Paarung erlaubt, solange sie nicht überlappen.

2. **`single_active_target`** verhindert `relations_single_active_target_excl`:

```text
EXCLUDE USING gist (
  world_id WITH =,
  relation_type_id WITH =,
  source_entity_id WITH =,
  validity_range WITH &&
) WHERE (
  archived_at IS NULL
  AND constraint_profile IN ('single_active_target','acyclic_single_active_target')
)
```

Das Ziel ist bewusst nicht Teil dieses Constraints.

Weitere benannte Checks sind `relations_no_self_chk`, `relations_valid_interval_chk`, `relations_symmetric_order_chk`, `relations_temporal_bounds_shape_chk` und `relations_temporal_anchor_chk`.

### Verbindlicher Write-Guard und Nebenläufigkeit

Jeder relationenverändernde Application Command:

1. startet eine PostgreSQL-Transaktion mit Isolation `SERIALIZABLE`,
2. erwirbt `pg_advisory_xact_lock` auf dem stabilen 64-Bit-Schlüssel der `world_id`,
3. lädt Relation Type und betroffene Entities erneut innerhalb der Transaktion,
4. schreibt die Relation und verlässt sich auf die Datenbanktrigger als letzte fachliche Instanz.

`relations_10_write_guard_trg` ist ein `BEFORE INSERT OR UPDATE`-Trigger und läuft bei **jedem** Write. Er:

1. verweigert den Write, wenn `current_setting('transaction_isolation')` nicht `serializable` ist,
2. erwirbt denselben reentranten World-Advisory-Lock,
3. prüft einen gegebenenfalls gesetzten internen Bulk-Kontext,
4. kanonisiert symmetrische Endpunkte,
5. lässt anschließend CHECK-, FK- und EXCLUDE-Constraints wirken.

Ein direkter Relation-Write unter anderer Isolation wird mit `RELATION_WRITE_REQUIRES_SERIALIZABLE` abgelehnt. Bei SQLSTATE `40001` erfolgen höchstens drei automatische Wiederholungen mit Jitter. Danach liefert die API `409 CONCURRENT_RELATION_UPDATE`. Fachliche Triggerfehler werden nicht wiederholt.

### Bedingte temporale Zyklusprüfung

Die rekursive CTE ist von Guard und Kanonisierung getrennt:

- `relations_20_acyclic_insert_trg` läuft bei Inserts nur, wenn `archived_at IS NULL`, das wirksame `constraint_profile` `acyclic` oder `acyclic_single_active_target` ist und kein verifizierter interner Bulk-Kontext aktiv ist.
- `relations_20_acyclic_update_trg` ist auf Updates der Felder `source_entity_id`, `target_entity_id`, `valid_from_order`, `valid_to_order`, `valid_from_kind`, `valid_to_kind`, `known_active_at_order`, `relation_type_id` und `archived_at` begrenzt. Seine `WHEN`-Bedingung verlangt zusätzlich `IS DISTINCT FROM` zwischen altem und neuem Wert, ein nicht archiviertes Zielrecord, ein azyklisches wirksames Profil und keinen verifizierten internen Bulk-Kontext.

Eine Änderung nur von Beschreibung, Status, Properties, Labels, Version, Timestamps, Directionality oder `constraint_profile` startet keine rekursive CTE. Guard, Lock und Kanonisierung laufen dennoch. Ein `constraint_profile`-Cascade prüft Zyklen einmal set-basiert im Change-Command und nicht je aktualisierter Relation.

### Interner Relation-Bulk-Pfad

Der benannte Pfad heißt `internal_relation_bulk`. Er ist ausschließlich in drei fest verdrahteten Operationen zulässig:

- Benchmark-Seeding,
- Entity Merge,
- Entity-Massenaktionen, die Relations umschreiben.

Der Bulk-Modus ist kein API-Feld, kein UI-Schalter und kein frei aufrufbarer Application Command. Nutzer können nur die fachlichen Merge- beziehungsweise Massenaktionskommandos auslösen; der interne Modus wird ausschließlich innerhalb allowlistierter `SECURITY DEFINER`-Prozeduren unter dem NOLOGIN-Owner `worldbuilder_internal_bulk_owner` gesetzt. Die normale Anwendungsrolle besitzt weder `SET ROLE` noch EXECUTE auf einen generischen Bulk-Setter.

Jeder Lauf erzeugt vor der ersten Relation-Änderung einen Datensatz in `relation_bulk_runs` mit `operation_id`, `world_id`, `operation_kind`, `actor_id`, `started_at`, `affected_relation_count`, `validated_at` und `status`. Die Prozedur setzt transaktionslokal `worldbuilder.relation_bulk_operation_id` auf diese ID. Der Write-Guard akzeptiert den Kontext nur, wenn aktueller Funktionsowner, Operation-ID, World und allowlistierter Typ übereinstimmen.

Im Bulk-Kontext werden Guard, `SERIALIZABLE`, World-Lock, Kanonisierung, CHECK, FK und EXCLUDE weiterhin je Zeile ausgeführt. Ausschließlich die rekursive Zyklus-CTE wird je Zeile ausgelassen. Vor Abschluss derselben Transaktion führt `validate_relation_bulk_operation(operation_id)` genau einmal eine set-basierte Prüfung aller betroffenen azyklischen Relation Types und Zeitbereiche aus. Bei einem Fehler rollt die gesamte Operation zurück.

`relation_bulk_runs_90_require_validated_trg` ist ein `DEFERRABLE INITIALLY DEFERRED` Constraint Trigger. Er verhindert den Commit, falls ein Bulk-Lauf nicht `status = validated` und `validated_at IS NOT NULL` erreicht hat. Erfolgreiche und abgelehnte Läufe sind im Audit mit Operationstyp, Actor, World, Zeilenzahl und Prüfergebnis erkennbar.

Der Benchmarkgenerator führt nach dem Commit zusätzlich den vollständigen World Check aus. Ein Exit 1 oder 2 verwirft den Datensatz als Benchmarkgrundlage.

### Migrationen und Relation-Guard

Es existiert **kein** Isolations-Bypass für Migrationen. Der Migrationsrunner führt jede committed Migration in genau einer Transaktion mit `BEGIN ISOLATION LEVEL SERIALIZABLE` unter der dedizierten Rolle `worldbuilder_migrate` aus und erwirbt zuvor den globalen Migrations-Advisory-Lock.

Eine Datenmigration, die `relations` nur in nicht zyklusrelevanten Feldern ändert, passiert den Write-Guard und löst wegen der `WHEN`-Bedingung keine rekursive CTE aus. Ändert sie zyklusrelevante Felder, gelten dieselben Trigger und Invarianten wie für normale Commands. Migrationen mit Anweisungen, die nicht in einer Transaktion laufen dürfen, insbesondere `CREATE INDEX CONCURRENTLY`, sind in v1 verboten und benötigen vor Einführung eine ADR und einen eigenen Deploymentablauf.

### Temporale Zyklussemantik

`PARENT_OF` und `REPORTS_TO` müssen **zu jedem einzelnen möglichen Zeitpunkt** zyklenfrei sein. Historisch umgekehrte Richtungen sind erlaubt, wenn kein gemeinsamer möglicher Zeitpunkt einen Zyklus enthält.

Prüfalgorithmus für eine vorgeschlagene Relation `A → B` mit konservativem Intervall `R`:

1. Rekursive CTE startet bei `B`.
2. Sie verfolgt nur nicht archivierte Relations desselben Types.
3. Für jeden Pfad wird die Schnittmenge aus `R` und allen `validity_range`-Intervallen als `path_range` weitergetragen.
4. Ein Pfad wird nur fortgesetzt, wenn `path_range` nicht leer ist.
5. Erreicht der Pfad `A` mit nicht leerem `path_range`, existiert mindestens ein möglicher Zeitpunkt mit Zyklus und der Write wird abgelehnt.
6. Besuche werden als `(entity_id, path_range)` dedupliziert.
7. Maximale Rekursionstiefe ist 512.
8. Wird die Grenze erreicht, gilt **fail closed**: Der Write wird mit `409 RELATION_VALIDATION_DEPTH_LIMIT` abgelehnt und World Check meldet den unentscheidbaren Pfad.

### Änderung von `constraint_profile`

Der Change-Command läuft unter demselben World-Advisory-Lock und in `SERIALIZABLE`:

1. Er berechnet vorab alle Konflikte, die das Zielprofil auf nicht archivierten Relations verursachen würde.
2. Enthält das Zielprofil `acyclic`, führt er genau eine set-basierte temporale Zyklusprüfung über den vollständigen betroffenen Relation Type aus.
3. Enthält es `single_active_target`, prüft er alle konservativen Intervallüberlappungen set-basiert.
4. Bei mindestens einem Konflikt liefert er `409 RELATION_TYPE_CONSTRAINT_PROFILE_CONFLICT` mit Konfliktliste und ändert nichts.
5. Ohne Konflikt aktualisiert er `relation_types.constraint_profile`.
6. `relations_type_constraint_profile_fk ... ON UPDATE CASCADE` propagiert den Wert atomar auf alle betroffenen Relations.
7. Da nur `constraint_profile` geändert wird, startet `relations_20_acyclic_update_trg` keine rekursive CTE je Zeile.
8. Die Exclusion Constraints prüfen die aktualisierten Zeilen erneut. Jede Verletzung rollt die gesamte Transaktion zurück.

Damit liefert ENT-08 eine verständliche Vorprüfung; Fremdschlüssel, Cascade, set-basierte Zyklusprüfung und Exclusion Constraints bleiben die autoritative Absicherung.

### Relation-Invarianten

1. Eine semantische Relation wird je überlappendem Zeitraum genau einmal gespeichert.
2. Die inverse Richtung gerichteter Relations wird beim Lesen abgeleitet; es existiert keine zweite inverse Zeile.
3. Symmetrische Relations werden kanonisch gespeichert.
4. Self Relations sind verboten.
5. Relations dürfen keine World-Grenze überschreiten.
6. `PARENT_OF` ist zu jedem möglichen Zeitpunkt zyklenfrei.
7. `REPORTS_TO` ist zu jedem möglichen Zeitpunkt zyklenfrei.
8. `single_active_target` verhindert überlappende mögliche Ziele je Source und Relation Type.
9. `PARENT_OF` erlaubt mehrere Elternziele.
10. Nicht überlappende historische Zeiträume derselben Paarung sind erlaubt.
11. Archivierte Entities und Relations werden aus normalen Graph-Projektionen ausgeschlossen.
12. Unbekannte und unbegrenzte Zeitgrenzen bleiben unabhängig unterscheidbar; Integritätsprüfungen sind konservativ, Projektionen unterscheiden `definite` und `possible`.
13. Eine Profiländerung propagiert atomar und darf keinen ungültigen Zwischen- oder Endzustand hinterlassen.
14. Die rekursive Zyklusprüfung läuft nur bei fachlich relevanten Feldänderungen und azyklischem wirksamen Profil.
15. Ein interner Bulk-Lauf darf nur nach einmaliger set-basierter Abschlussvalidierung und Audit committen.

## 6.14 Chronologie und Events

Ein Event ist eine Entity der Class `event`.

### Einheitliches Sortiermodell

Alle folgenden Datenbankfelder verwenden PostgreSQL `BIGINT`:

- `worlds.current_time_order`
- `event_details.start_order`
- `event_details.end_order`
- `relations.valid_from_order`
- `relations.valid_to_order`
- `visualizations.time_order`

Die JSON-API überträgt diese Werte als signierte Dezimal-Strings, weil JavaScript-`number` nicht für den gesamten `BIGINT`-Bereich verwendet wird:

```ts
type ChronologyOrder = string;
```

### Kodierungsregel

- Eine World besitzt eine frei benannte Epoche mit Tag `0`.
- Ein kanonischer World-Tag besteht immer aus `1_000_000` Chronology Ticks.
- `order = day_index * 1_000_000 + tick_within_day`.
- `day_index` ist ein signierter ganzzahliger Abstand zur World-Epoche.
- `tick_within_day` liegt zwischen `0` und `999_999`.
- Negative Orders bilden Zeiten vor der Epoche ab.
- Die Einheit ist ein Millionstel eines kanonischen World-Tages und nicht an Erdsekunden gebunden.
- Eine spätere Kalenderengine darf sichtbare Kalenderdaten in diese Achse übersetzen, die Achse selbst aber nicht ändern.
- Mehrere Ereignisse dürfen denselben Order-Wert besitzen; stabile Anzeige sortiert anschließend nach Entity-UUID.
- Fließkommawerte sind in Schema, API und UI verboten.

### Tabelle `event_details`

- `entity_id UUID PRIMARY KEY`
- `start_order BIGINT NULL`
- `start_label TEXT NULL`
- `end_order BIGINT NULL`
- `end_label TEXT NULL`
- `precision event_precision`
- `uncertainty_ticks BIGINT NULL`

### `event_precision`

- `exact`: `start_order` erforderlich; optionales `end_order` beschreibt eine exakte Dauer. Ohne Ende gilt ein Tick `[start,start+1)`.
- `approximate`: `start_order` und positives `uncertainty_ticks` erforderlich. Der wirksame Bereich wird beidseitig um die Unsicherheit erweitert; Anzeige erhält „ca.“.
- `range`: `start_order` und `end_order` erforderlich. Das Ereignis liegt zu einem unbekannten Zeitpunkt innerhalb des Bereichs; Anzeige „zwischen … und …“.
- `before`: nur `end_order` erforderlich; wirksamer Bereich `(-∞,end)`; Anzeige „vor …“.
- `after`: nur `start_order` erforderlich; wirksamer Bereich `[start,+∞)`; Anzeige „nach …“.
- `unknown`: beide Orders müssen `NULL` sein; Anzeige im Bereich „Undatiert“ und Ausschluss aus chronologischen Bereichsfiltern.

Zeitfilter verwenden Intervallüberlappung zwischen dem wirksamen Eventbereich und dem Filterbereich. Die UI darf ungenaue Daten nie als exakte Punkte zeichnen.

## 6.15 Visualisierungen und Saved Views

Visualisierungen sind keine Lore-Entities.

### Tabelle `visualizations`

- `id UUID`
- `world_id UUID`
- `kind visualization_kind`
- `name TEXT`
- `description TEXT`
- `root_entity_id UUID NULL`
- `query_config JSONB`
- `layout_config JSONB`
- `time_order BIGINT NULL`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

Zulässige v1-`kind`-Werte:

- `relationship_graph`
- `family_graph`
- `diplomacy_graph`
- `organization_chart`
- `crew_fleet_graph`
- `system_hierarchy_graph`
- `timeline`
- `image_map`
- `stellar_map`
- `whiteboard`

### Saved-View-Definition

Eine Saved View besteht aus:

1. einer reproduzierbaren `query_config`,
2. optionalen fest hinzugefügten Entities,
3. einer Exclusion-Liste für bewusst ausgeblendete Query-Treffer,
4. Positions- und Style-Overrides,
5. nicht semantischen Board-Elementen.

### Tabelle `visualization_memberships`

- `visualization_id UUID`
- `entity_id UUID`
- `mode visualization_membership_mode`: `pinned` oder `excluded`
- `created_at TIMESTAMPTZ`

### Tabelle `visualization_nodes`

- `id UUID`
- `visualization_id UUID`
- `entity_id UUID NULL`
- `node_kind TEXT`
- `x DECIMAL`
- `y DECIMAL`
- `width DECIMAL NULL`
- `height DECIMAL NULL`
- `z_index INTEGER`
- `locked BOOLEAN`
- `data JSONB`

Für query-basierte Entity Nodes existiert eine Zeile nur, wenn ein Position-/Style-Override vorliegt. Notes und Frames besitzen keine `entity_id`.

### Tabelle `visualization_edges`

- `id UUID`
- `visualization_id UUID`
- `relation_id UUID NULL`
- `source_node_id UUID`
- `target_node_id UUID`
- `edge_kind visual_edge_kind`: `semantic` oder `visual_only`
- `label TEXT NULL`
- `style JSONB`

Regeln beim Öffnen:

1. Query mit gespeicherten Filtern und Zeitstand erneut ausführen.
2. `pinned` Entities vereinigen.
3. `excluded` Entities entfernen.
4. Archivierte Entities ausblenden und Anzahl als „nicht verfügbar“ anzeigen.
5. Bestehende Position Overrides anwenden.
6. Neue Query-Treffer deterministisch automatisch platzieren.
7. Stale Overrides bleiben erhalten, damit eine wiederhergestellte Entity ihre Position zurückerhält.

Entfernen aus einer View:

- Query-Treffer: Eintrag `excluded` anlegen.
- Nur gepinnte Entity: `pinned` und zugehörigen Override entfernen.
- Die Entity selbst wird nie archiviert oder gelöscht.

## 6.16 Bildkarten

V1 unterstützt eine Rasterkarte pro Map-Visualisierung, Pan/Zoom, Entity Marker, Notizmarker, Marker-Icons, Filter und normalisierte Koordinaten `0..1`.

Ein Marker erzeugt nie automatisch `LOCATED_IN`. Diese Relation benötigt einen separaten, bestätigten Command.

## 6.17 Stellar Maps und Route Networks

Stellar Maps sind abstrakte 2D-Netzwerkansichten für Places und Route Relations.

Typische Nodes:

- Galaxie
- Sektor
- Sternensystem
- Stern
- Planet
- Mond
- Station
- Jump Gate
- Wurmloch
- Anomalie

Typische Relations:

- `ORBITS`
- `PART_OF`
- `FTL_ROUTE_TO`
- `WORMHOLE_TO`
- `GATE_LINK_TO`
- `TRADE_ROUTE_TO`
- `COMM_LINK_TO`
- `BLOCKADED_BY`
- `CONTROLLED_BY`

Route Properties dürfen Entfernung, sichtbares Label, manuell gepflegte Reisezeit, Technologieanforderung, Kapazität, Gefahr, Zugang, Status und Notizen enthalten. V1 berechnet keine Physik, Route oder Reisezeit automatisch.

## 6.18 Assets

### Erlaubte Dateitypen

V1 akzeptiert ausschließlich:

- `image/jpeg`
- `image/png`
- `image/webp`

Nicht enthalten sind SVG, GIF, PDF, Audio, Video, Archive und Office-Dateien.

### Upload-Ablauf

1. Upload landet in einem nicht öffentlich erreichbaren temporären Verzeichnis.
2. Dateisignatur, MIME, Abmessungen und Größenlimit werden geprüft.
3. SHA-256 wird aus den tatsächlichen Bytes berechnet.
4. `sharp` dekodiert das Bild; ein nicht dekodierbares Bild wird verworfen.
5. Original, `thumbnail_320` und `preview_1280` werden erzeugt.
6. Erst nach erfolgreicher Verarbeitung entsteht der persistente Asset-Datensatz.
7. Temporäre Dateien älter als 24 Stunden werden gelöscht; sie gelten nicht als Assets.

### Tabelle `assets`

- `id UUID`
- `world_id UUID`
- `storage_key TEXT`
- `original_filename TEXT`
- `media_type TEXT`
- `size_bytes BIGINT`
- `sha256 TEXT`
- `width INTEGER`
- `height INTEGER`
- `status asset_status`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `archived_at TIMESTAMPTZ NULL`

### `asset_status`

- `processing`
- `active`
- `retained`
- `orphaned`
- `failed`
- `archived`

Bedeutung:

- `active`: mindestens eine aktuelle Referenz.
- `retained`: nur noch Revisionen oder Audit-/Historienobjekte referenzieren das Asset.
- `orphaned`: keinerlei persistente Referenz.
- `failed`: Verarbeitung unvollständig; nicht nutzbar.

### Deduplizierung

`UNIQUE (world_id, sha256, size_bytes)` verhindert doppelte persistente Dateien innerhalb einer World. Ein identischer Upload verwendet den bestehenden Asset-Datensatz und legt nur eine weitere Referenz an. Vor Wiederverwendung wird der Hash erneut gegen die gespeicherte Datei geprüft.

### Asset-Varianten

`asset_variants` enthält:

- `asset_id UUID`
- `kind`: `original`, `thumbnail_320`, `preview_1280`
- `storage_key TEXT`
- `width INTEGER`
- `height INTEGER`
- `size_bytes BIGINT`
- `sha256 TEXT`

### Asset-Referenzen

`asset_references` enthält explizite Referenzen aus:

- Entity Cover
- aktuellem Artikel
- Artikelrevision
- Bildkarte
- Marker-/Node-Konfiguration
- Visualisierung

Jeder Artikelsave baut seine aktuellen und revisionsbezogenen Asset-Referenzen transaktional auf.

Nicht mehr referenzierte persistente Assets werden in v1 nicht physisch gelöscht. Sie wechseln zu `orphaned`, erscheinen in der Operations-Oberfläche und werden von World Check gemeldet. Das verhindert, dass alte Revisionen oder stille Referenzfehler Bilder verlieren.

## 6.19 Suche

PostgreSQL-Migrationen aktivieren:

```sql
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

### Textsuchkonfiguration

- Full-Text Search verwendet die Konfiguration `simple`.
- Begründung: Inhalte können Deutsch, Englisch und erfundene Namen mischen; sprachspezifisches Stemming würde Eigennamen und Kunstwörter unzuverlässig verändern.
- Normalisierte Suchfelder verwenden `lower(unaccent(text))`.
- Fuzzy Name Search verwendet `pg_trgm` auf normalisierten Namen und Aliasen.
- Die Suchprojektion wird ausschließlich durch den synchronen `SearchProjectionService` im Application Flow aktualisiert; es existiert kein Suchindex-Trigger.
- Jeder Command, der Name, Aliase, Summary, Artikeltext, Tags, Archivstatus oder Merge-Ziel verändert, ruft den SearchProjectionService innerhalb derselben fachlichen Datenbanktransaktion auf.
- Eine committed `search-source-command-matrix` listet jeden indexrelevanten Command und die betroffenen Entity-IDs. Ein CI-Test vergleicht Command Registry und Matrix; ein nicht deklarierter indexrelevanter Command blockiert den Merge.
- Entity Merge, Bulk Actions und Benchmarkgenerator verwenden denselben Service; der Generator führt vor Commit einen set-basierten vollständigen Rebuild aus.

### Tabelle `entity_search_documents`

- `entity_id UUID PRIMARY KEY`
- `world_id UUID`
- `normalized_name TEXT`
- `aliases_text TEXT`
- `summary_text TEXT`
- `document_text TEXT`
- `tags_text TEXT`
- `search_vector TSVECTOR`
- `updated_at TIMESTAMPTZ`

Archivierte Entities werden nicht in normalen Ergebnissen angezeigt. World Check rekonstruiert den erwarteten Indexinhalt und meldet Abweichungen.

## 6.20 Lösch- und Archivsemantik

Hartes Löschen identitätstragender Domain-Daten ist in v1 ausgeschlossen.

Identitätstragende Tabellen:

- Worlds
- Entity Types und Fields
- Entities und Aliase
- Entity Documents und Revisions
- Relation Types und Relations
- Visualizations
- Assets und Varianten
- Audit Entries

Regeln:

- Der normale DB-App-Role besitzt auf diesen Tabellen kein `DELETE`-Recht.
- Fremdschlüssel zwischen identitätstragenden Datensätzen verwenden `ON DELETE RESTRICT` beziehungsweise `NO ACTION`.
- API und CLI bieten nur Archivieren/Wiederherstellen.
- Archiving einer Entity behält Relations, Links, Marker und View-Overrides für eine spätere Wiederherstellung; normale Ansichten blenden sie aus.
- Abgeleitete oder reine Zuordnungstabellen wie `entity_tags`, `entity_categories`, `document_links`, Suchindex und aktuelle Asset-Referenzen dürfen transaktional ersetzt oder gelöscht werden.
- Physische Bereinigung benötigt eine spätere ADR, ein eigenes Maintenance Tool und ein geprüftes Backup; sie ist kein v1-Feature.

## 6.21 Audit Log

### `audit_entries`

- `id UUID`
- `world_id UUID NULL`
- `actor_user_id UUID NULL`
- `action TEXT`
- `target_type TEXT`
- `target_id UUID NULL`
- `before_summary JSONB NULL`
- `after_summary JSONB NULL`
- `request_id TEXT`
- `created_at TIMESTAMPTZ`

Mindestens auditiert werden:

- Archivieren und Wiederherstellen
- Entity Merge
- Relation Create/Update/Archive
- Type- und Constraint-Änderungen
- Field-Archivierung
- Revision Restore
- World Export
- Backup- und Restore-Start/Ergebnis
- Auth- und Recovery-Aktionen
- fehlgeschlagene Integritäts- und Concurrency-Prüfungen

---
# 7. Gemeinsame Grapharchitektur

## 7.1 Pipeline

```text
Domain Entities und Relations
          ↓
Graph Query
          ↓
Deterministic Graph Projection
          ↓
GraphProjection DTO
          ↓
ELK Layout Worker
          ↓
React Flow Renderer
```

Die UI-Bibliothek bestimmt niemals das Domain Model.

## 7.2 GraphProjection Contract

```ts
type ChronologyOrder = string;
type TemporalMatch = "definite" | "possible";
type UncertainTemporalMode = "include" | "exclude";

type GraphProjection = {
  nodes: GraphNode[];
  edges: GraphEdge[]; // zeitfähige Edges tragen temporalMatch
  truncated: boolean;
  continuation?: string;
  appliedTimeOrder?: ChronologyOrder;
  possibleTemporalEdgeCount: number;
  unavailableEntityCount: number;
};

type GraphQuery = {
  worldId: string;
  rootEntityIds?: string[];
  depth?: 1 | 2 | 3;
  entityClasses?: EntityClass[];
  entityTypeIds?: string[];
  relationTypeIds?: string[];
  includeMentions?: boolean;
  asOfOrder?: ChronologyOrder;
  uncertainTemporalMode?: UncertainTemporalMode; // Default: include
  maxNodes?: number;
  maxEdges?: number;
};
```

`maxNodes` und `maxEdges` besitzen serverseitige Obergrenzen. Clientwerte können die Obergrenze nur reduzieren. Relations außerhalb `validity_range` werden nicht ausgeliefert; Treffer außerhalb `definite_validity_range` tragen zwingend `temporalMatch = possible`.

## 7.3 Deterministische Expansion und Abschneidung

Graph-Projektionen verwenden Breadth-First Search.

Reihenfolge:

1. Tiefe aufsteigend.
2. Parent-Entity-UUID aufsteigend.
3. `relation_types.sort_order` aufsteigend.
4. Relation-Type-Key aufsteigend.
5. Richtungsrang: outgoing, symmetric, incoming.
6. Relation-UUID aufsteigend.
7. Nachbar-Entity-UUID aufsteigend.

Regeln:

- Roots werden nach der vom Request gelieferten Reihenfolge verwendet; ohne feste Reihenfolge nach UUID.
- Ein Node wird beim ersten deterministischen Besuch aufgenommen.
- Wird `maxNodes` erreicht, werden spätere Kandidaten nicht aufgenommen.
- Danach werden nur Edges aufgenommen, deren beide Endpunkte im Node-Set liegen.
- Edges werden nach Relation-Type-Sortierung und Relation-UUID sortiert.
- Wird `maxEdges` erreicht, werden spätere Edges abgeschnitten.
- `continuation` kodiert signiert den letzten vollständigen Frontier-Cursor einschließlich Query-Hash und Zeitstand.
- Derselbe Datenbestand, dieselbe Query und dieselben Limits müssen byte-identische Node-/Edge-IDs und Reihenfolgen liefern.
- Namensänderungen beeinflussen die Abschneidung nicht.

## 7.4 Graph View Definitions

Die abschließenden v1-Kinds:

```ts
type GraphViewKind =
  | "relationship"
  | "family"
  | "diplomacy"
  | "organization"
  | "crew_fleet"
  | "stellar_route"
  | "system_hierarchy";
```

```ts
type GraphViewDefinition = {
  kind: GraphViewKind;
  allowedEntityClasses: EntityClass[];
  allowedRelationTypeKeys: string[];
  relationTypeOrder: string[];
  defaultDepth: 1 | 2 | 3;
  layout: "layered" | "force" | "radial" | "manual";
  allowRelationCreation: boolean;
  supportsHistoricalState: boolean;
};
```

Weitere spezialisierte Graph-Kinds sind ausdrücklich post-v1 und benötigen Scope-Review und ADR.

## 7.5 GraphWorkspace

```text
GraphWorkspace
├── GraphToolbar
├── GraphCanvas
├── EntityNode
├── RelationEdge
├── EntityInspector
├── RelationInspector
├── LayoutController
├── TimeController
├── FilterPanel
└── GraphProjectionClient
```

## 7.6 Entity Inspector

Node-Klick öffnet rechts:

### Overview

- Name
- Entity Type und Class
- Cover
- Summary
- Status
- wichtigste Custom Fields
- Kategorien und Tags
- kleine Quick Edits

### Relations

- eingehende und ausgehende Relations
- aktuell und historisch
- hinzufügen, bearbeiten, archivieren

### Neighbourhood

- schreibgeschützter 1-Hop-Graph
- maximal 20 Nodes
- Filter nach Relation Type
- Klick wechselt Inspector-Fokus
- „Als Relationship Graph öffnen“

### Backlinks

- Artikelmentions
- Textausschnitte
- eingehende interne Links

### History

- Relationszeiträume
- Artikelrevisionen
- Audit-Auszug

### Full Entity

- öffnet die vollständige Entity-Seite

Der Minigraph ist in v1 nicht editierbar.

## 7.7 Relation Inspector

Edge-Klick zeigt:

- Relation Type
- beteiligte Entities
- Labels
- Beschreibung
- Properties
- Gültigkeit
- epistemischen Status
- Bearbeiten
- Archivieren

Bei symmetrischen Relations werden keine Source-/Target-Rollen gezeigt.

## 7.8 Relation direkt im Graphen erstellen

1. Nutzer zieht zwischen zwei Nodes.
2. Relation-Dialog öffnet sich; es wird noch nichts gespeichert.
3. Erlaubte Relation Types werden nach Classes gefiltert.
4. Richtung, Labels, Zeitintervall und Properties werden angezeigt.
5. Nutzer bestätigt ausdrücklich.
6. Backend führt dieselben Commands und Constraints wie die Entity-Seite aus.
7. Bei Erfolg werden Projection und Inspectors aktualisiert.
8. Bei Abbruch existiert weder semantische noch visuelle Edge.

## 7.9 Canvas-Bearbeitung

Erlaubt:

- Node verschieben und anheften
- Auto Layout
- Relation erstellen, bearbeiten und archivieren
- Entity pinnen
- Query-Treffer aus Saved View ausschließen
- Root wechseln
- Filter und Zeitstand ändern

Nicht erlaubt:

- vollständigen Artikel bearbeiten
- Entity archivieren oder löschen
- Entity Class ändern
- Custom-Field-Schema pflegen
- Revision wiederherstellen
- Kategorienbaum verwalten

## 7.10 Historische Graphzustände

Zeitfähige Graphen senden `asOfOrder` als Dezimal-String. Das Backend prüft zuerst `validity_range` und danach `definite_validity_range`:

- außerhalb des möglichen Bereichs: Relation fehlt,
- innerhalb des sicheren Kernbereichs: `temporalMatch = definite`,
- nur innerhalb des möglichen Bereichs: `temporalMatch = possible`.

`valid_from_kind` und `valid_to_kind` unterscheiden exakte, echte unbegrenzte und unbekannte Grenzen unabhängig. `known_active_at_order` belegt bei unbekannten Grenzen mindestens einen sicheren Tick. `uncertainTemporalMode = exclude` blendet ausschließlich `possible`-Edges aus. Unknown Event Precision beeinflusst Relation-Projektionen nicht. Query, Zeitstand, Unsicherheitsmodus und Abschneidung sind reproduzierbar.

# 8. Spezialisierte v1-Graphansichten

Diese Liste ist abschließend.

## 8.1 Relationship Graph

- beliebige nicht archivierte Entity Classes
- konfigurierbare Relation Types
- Root plus Tiefe 1 bis 3
- optionale Mention Edges
- historische Zeitansicht
- direkte Relationserstellung

## 8.2 Family Graph

Entities:

- Class `character`

Relations:

- `PARENT_OF`
- `PARTNER_OF`
- `GUARDIAN_OF`
- `CLONE_OF`
- `CREATED_FROM`

Funktionen:

- Vorfahren, Nachfahren, Partner
- mehrere Eltern
- Generationenfilter
- Layered Layout
- temporale Darstellung
- keine abgeleitete Relation als persistente Zeile

## 8.3 Diplomacy Web

Entities:

- primär `organization`, optional `place`

Relations:

- `ALLIED_WITH`
- `HOSTILE_TO`
- `AT_WAR_WITH`
- `VASSAL_OF`
- `TRADE_WITH`

Funktionen:

- Zeitstand
- Statusfilter confirmed/rumored/disputed/unknown
- Force Layout
- manuelle Overrides

## 8.4 Organization Chart

Relations:

- `REPORTS_TO`
- `LEADS`
- `MEMBER_OF`
- `PART_OF`

Funktionen:

- Layered Layout
- Teilorganisationen
- historische Besetzung
- `REPORTS_TO` temporal zyklenfrei und single-active-target

## 8.5 Crew- und Fleet-Graph

Relations:

- `CAPTAINS`
- `CREW_OF`
- `ASSIGNED_TO`
- `REPORTS_TO`
- `PART_OF`

Roots können Vehicle oder Organization sein. Zeitstand zeigt frühere und aktuelle Besetzungen.

## 8.6 Stellar Route Map

- Place Entities
- manuelle 2D-Positionen
- FTL-, Gate-, Wurmloch-, Handels- und Kommunikationsrouten
- historische Gültigkeit
- Route Inspector und Properties
- keine automatische Reisezeitberechnung

## 8.7 System Hierarchy Graph

- Galaxy → Sector → System → Star → Planet → Moon → Station
- Relations `PART_OF`, `ORBITS`, `LOCATED_IN`
- Layered oder Radial Layout
- semantische Hierarchie, keine Orbitalphysik

## 8.8 Post-v1-Ideen

Nicht Bestandteil von v1:

- Technology Dependency Graph
- Event Causality Graph
- Species/Evolution Lineage
- Supply Chain
- Trade Network als eigene Spezialoberfläche
- Communication Network als eigene Spezialoberfläche
- Colonization History
- Religion/Ideology Influence
- Resource Dependency
- Military Order of Battle

Diese Ideen dürfen in v1 weder als versteckte Presets noch als unfertige UI erscheinen.

---

# 9. Genre-Presets

## 9.1 Abschließende v1-Liste

V1 enthält genau zwei Daten-Presets:

1. `core`
2. `sci_fi`

Es gibt kein Laufzeit-Plugin-System und keine zusätzlichen Presets in v1.

## 9.2 Core Preset

Entity Types:

- Character
- Place
- Organization
- Event
- Species
- Culture
- Vehicle
- Object
- Technology
- Concept

## 9.3 Sci-Fi Preset

Beispiel-Types:

- Human Character
- Sentient AI
- Android
- Clone
- Star System
- Planet
- Moon
- Space Station
- Colony
- Interstellar State
- Megacorporation
- Fleet
- Military Unit
- Starship
- Ship Class
- Fighter
- FTL Drive
- Weapon System
- Alien Species
- Galactic Event

Kernrelations:

- `ORBITS`
- `LOCATED_IN`
- `PART_OF`
- `FTL_ROUTE_TO`
- `WORMHOLE_TO`
- `GATE_LINK_TO`
- `TRADE_ROUTE_TO`
- `COMM_LINK_TO`
- `ASSIGNED_TO`
- `CAPTAINS`
- `CREW_OF`
- `BUILT_BY`
- `INSTANCE_OF`
- `USES_TECHNOLOGY`
- `NATIVE_TO`
- `INHABITS`
- `AT_WAR_WITH`
- `ALLIED_WITH`
- `TRADE_WITH`
- `CONTROLLED_BY`

Presets erzeugen ausschließlich Daten: Entity Types, Fields, Relation Types, Icons und die sieben Graph View Definitions. Sie verändern keinen Programmcode.

---

# 10. Verbindlicher Tech Stack

## 10.1 Festgelegte Basis

| Bereich | Festlegung |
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

Normativ sind nur die freigegebenen Major- beziehungsweise LTS-Linien. Exakte Versionen leben ausschließlich in `pnpm-lock.yaml`, `packageManager`, Toolchain-Konfiguration und unveränderlichen Container-Image-Digests. `latest` ist verboten.

Informationsstand **26. August 2026**, vor Projektstart gegen die jeweilige offizielle Quelle zu verifizieren: Node.js 24.19.0 LTS und PostgreSQL 18.6. Für Better Auth wird beim Pinning die aktuelle stabile Patch-Version der freigegebenen 1.x-Linie direkt gegen die Registry geprüft; das Architekturdokument legt keinen Patchstand fest.

Update-Regeln:

- Ein sicherheitsrelevantes Patch-Update innerhalb einer freigegebenen Linie erfolgt als eigenständiger Pull Request mit vollständigen betroffenen Tests, Migrationstest und Security-Impact; es benötigt keine ADR.
- Ein Major- oder Minor-Wechsel benötigt vor der Dependency-Änderung eine ADR, Kompatibilitätsmatrix, Migrationsbewertung und Rollback-Klasse.
- Der PR protokolliert alte Version, neue Version, offizielle Releasequelle, Sicherheitsbezug und exakten Lockfile-/Digest-Diff.
- Eine Coding-KI darf keine im Fließtext genannte historische Patch-Version als Installationsvorgabe verwenden.

## 10.2 Datenbankerweiterungen

- `unaccent`
- `pg_trgm`
- `btree_gist`

Weitere Extensions benötigen ADR und Migrationstest.

## 10.3 Warum kein Next.js

- kein öffentliches SEO- oder Publishing-Ziel
- stark interaktive Canvas-Bereiche
- klare SPA/API-Grenze
- weniger Server-/Client-Sonderlogik
- ein einfaches Application-Image

## 10.4 Warum keine Graphdatenbank

PostgreSQL übernimmt Integrität, Transaktionen, rekursive Abfragen, temporale Bereiche, Suche, JSONB, Audit und Auth-Sessions. Ein zweites Persistenzsystem würde Backup, Synchronisation und Migration unnötig vergrößern.

## 10.5 Verbotene v1-Technologien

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

Die CI prüft `package.json`, Compose und Imports gegen diese Allow-/Deny-Liste.

---

# 11. Repository-Struktur

```text
/
├── AGENTS.md
├── CLAUDE.md
├── README.md
├── CHANGELOG.md
├── SECURITY.md
├── CONTRIBUTING.md
├── package.json
├── pnpm-lock.yaml
├── Dockerfile
├── compose.yaml
├── compose.production.yaml
├── .env.example
│
├── src/
│   ├── client/
│   │   ├── app/
│   │   ├── pages/
│   │   ├── components/
│   │   └── features/
│   ├── server/
│   │   ├── bootstrap/
│   │   ├── modules/
│   │   │   ├── identity/
│   │   │   ├── worlds/
│   │   │   ├── entity-types/
│   │   │   ├── entities/
│   │   │   ├── documents/
│   │   │   ├── taxonomy/
│   │   │   ├── relations/
│   │   │   ├── graph/
│   │   │   ├── chronology/
│   │   │   ├── maps/
│   │   │   ├── stellar/
│   │   │   ├── visualizations/
│   │   │   ├── assets/
│   │   │   ├── search/
│   │   │   ├── audit/
│   │   │   └── operations/
│   │   └── shared/
│   └── contracts/
│
├── drizzle/
│   └── schema-expectations.json
├── scripts/
│   ├── generate-benchmark-world.ts
│   ├── world-check.ts
│   ├── generate-schema-expectations.ts
│   ├── verify-schema-expectations.ts
│   ├── run-enforcement-removal-proof.ts
│   ├── backup.sh
│   └── restore.sh
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── e2e/
│   ├── policy/
│   ├── performance/
│   ├── enforcement-removal/
│   └── fixtures/
└── docs/
    ├── STATUS.md
    ├── acceptance/
    ├── product/
    ├── architecture/
    ├── domain/
    ├── adr/
    ├── api/
    ├── security/
    ├── testing/
    ├── operations/
    └── plans/
```

Ein Multi-Package-Monorepo ist nicht vorgesehen.

---

# 12. Dokumentationssystem

## 12.1 `AGENTS.md`

Kanonische Betriebsanleitung für Coding-KIs:

- Mission und Non-Goals
- erlaubte und verbotene Technologien
- Modulgrenzen
- Domain- und Relation-Invarianten
- Regelregister-Verweis
- Commands und Required Checks
- Migrations- und Backup-Regeln
- aktives Scope-Gate
- Definition of Done

## 12.2 `CLAUDE.md`

Wird in Phase 1 angelegt und enthält nur:

```md
# Claude Project Entrypoint

Read `/AGENTS.md` and `/docs/STATUS.md` before making any change.
Use the normative documents linked from `/AGENTS.md`.
Do not duplicate or override those rules here.
```

## 12.3 `docs/STATUS.md`

Mindestens:

```md
Current phase: Phase 1
Approved tasks: Deployable skeleton and World Check scaffolding
Blocked work: Entity features, relations, graph UI, maps, whiteboards
Last accepted commit: <sha>
Last clean World Check: <artifact-id>
Manual acceptance: pending
Open decisions: none
```

## 12.4 Phasenbegleitende Dokumente

Die folgenden Dateien entstehen spätestens vor Implementierung ihres Moduls:

- Product Spec
- System Architecture
- Relation Catalog
- Threat Model
- Test Strategy
- Deployment
- Backup/Restore
- Release/Recovery
- Phase Plan
- ADRs
- ausgefüllte manuelle Abnahmeprotokolle

---

# 13. Git- und GitHub-Workflow

## 13.1 Branching

- `main` ist deploybar.
- keine dauerhafte `develop`-Branch
- kurze Feature Branches
- Pull Request für jede Änderung
- Squash Merge
- kein direkter Push oder Force Push auf `main`
- Release Tags `v0.x.0` und `v1.0.0`

## 13.2 Freigabemodell

Der Projektinhaber muss keinen Code fachlich prüfen. Ein Merge wird nur freigegeben, wenn:

1. alle Required Checks grün sind,
2. World Check gegen die vorgesehenen Fixtures grün ist,
3. Migrationstest und Schema-Fingerabdruck grün sind,
4. alle für die Phase fälligen Enforcement-Removal-Artefakte nachweisen, dass die benannten Tests ohne Schutzmechanismus fehlschlagen,
5. der AI-Bericht keine Abweichung meldet,
6. der Projektinhaber die manuelle URL→Aktion→Ergebnis-Liste selbst ausgeführt und über das geschützte GitHub Environment `phase-acceptance` bestätigt hat.

Der AI-Bericht ist nur ein Index zu Artefakten, kein Beweis. Beweise sind Testreports, Logs, Screenshots/Traces aus Playwright, World-Check-Berichte und die vom Projektinhaber ausgeführte Abnahme.

## 13.3 Required Checks

```text
policy
architecture-boundaries
lint
typecheck
unit
integration
e2e
build
migration-clean-db
migration-upgrade
schema-fingerprint
schema-register-linkage
enforcement-removal-proof
world-check-fixtures
secret-scan
```

Zusätzlich je nach Änderung:

- performance
- backup-restore
- security
- accessibility

## 13.4 Migrationen und Rollback

- SQL-Migrationen werden committed.
- Eine Migration auf `main` wird nie verändert.
- Migrationen sind forward-only.
- Der Migrationsrunner erwirbt einen globalen Advisory Lock und führt **jede** Migration in genau einer PostgreSQL-Transaktion mit `BEGIN ISOLATION LEVEL SERIALIZABLE` unter `worldbuilder_migrate` aus.
- Es existiert kein Session-Setting und kein Rollenrecht zum Umgehen von `RELATION_WRITE_REQUIRES_SERIALIZABLE`.
- Relation-Backfills in nicht zyklusrelevanten Feldern passieren den Guard, ohne die rekursive CTE auszulösen; Änderungen zyklusrelevanter Felder durchlaufen die normalen Trigger.
- Nicht transaktionale Migrationsanweisungen, insbesondere `CREATE INDEX CONCURRENTLY`, sind in v1 verboten.
- Vor jeder schemaändernden Release-Migration existiert ein verifiziertes Backup mit ID.
- Code-only-Rollback ist nur erlaubt, wenn die alte App-Version laut Kompatibilitätsmatrix mit dem aktuellen Schema funktioniert.
- Bei nicht rückwärtskompatibler Schemaänderung ist der einzige Rückweg: Wartungsmodus, Wiederherstellung des zugehörigen Datenbank-Dumps und Upload-Archivs, Start der vorherigen App-Version, World Check.
- Down-Migrationen sind kein Recovery-Mechanismus.

---

# 14. AI Change Protocol

Jeder Auftrag enthält:

```text
Task ID
Goal
Current phase
Normative documents to read
Allowed files/modules
Forbidden scope
Acceptance criteria
Required automated tests
Required manual acceptance steps
Database impact
Security impact
Rollback class: code-only | schema-affecting
Pre-change backup ID, if schema-affecting
Restore procedure
Forward-fix plan
```

## 14.1 Regeln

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

## 14.2 Änderungsbericht

Der Bericht muss verlinken auf:

- geänderte Dateien
- fachliche Änderung
- exakte Testläufe und Reports
- Migrationen
- Security-Auswirkung
- Dokumentationsänderungen
- Restrisiken
- Rollback-Klasse und Backup-ID
- Abweichungen
- manuell auszuführende Abnahmeliste

---
# 15. Maschinell durchgesetzte Invarianten

## 15.1 Normatives Regelregister

Dieses Register ist vollständig für alle architektonischen, fachlichen, betrieblichen und AI-bezogenen Regeln von v1. Eine neue Regel ohne Registereintrag ist nicht freigegeben.

Die Spalte „Datenbankobjekt-ID“ verwendet die kanonische Form `kind:schema.table.object` beziehungsweise `privilege:role:schema.table:rule`. `—` bedeutet, dass die primäre Durchsetzung kein konkretes Constraint, kein Index, kein Trigger, keine Triggerfunktion, kein Enum und kein Rollenrecht ist. Mehrere IDs sind mit `<br>` getrennt. Der Linkage-Check lehnt eine DB-bezogene primäre Durchsetzung mit leerer Objektspalte ab.

| ID | Regel | Primäre Durchsetzung | Datenbankobjekt-ID | Benannter Nachweis |
|---|---|---|---|---|
| ARC-01 | Anwendung bleibt ein modularer Monolith. | CI-Allowlist für Compose-Services und Dependencies | — | `architecture_forbids_unapproved_services` |
| ARC-02 | Client importiert keinen Server-/DB-Code. | `dependency-cruiser` | — | `architecture_client_does_not_import_server` |
| ARC-03 | Module nutzen nur deklarierte Abhängigkeiten. | `dependency-cruiser` | — | `architecture_modules_follow_dependency_map` |
| ARC-04 | HTTP-Routen enthalten keine direkten DB-Zugriffe. | Importregel und AST-Policy | — | `architecture_routes_do_not_import_database` |
| ARC-05 | Mutationen laufen über Application Commands. | Route-Registry-Policy und Integrationstest | — | `architecture_mutations_use_commands` |
| ARC-06 | React Flow, Leaflet und Tiptap bleiben Präsentations-/Editorabhängigkeiten. | Importgrenzen | — | `architecture_ui_libraries_do_not_enter_domain` |
| ARC-07 | Keine verbotene v1-Technologie. | Dependency-/Compose-Policy | — | `policy_rejects_forbidden_technology` |
| ARC-08 | Ein Application-Image enthält App und Migrationscode. | Docker-Build-Test | — | `container_uses_single_application_image` |
| ARC-09 | API und SPA verwenden dieselbe Origin. | E2E und Caddy-Konfigurationstest | — | `deployment_serves_spa_and_api_same_origin` |
| ARC-10 | AI-Funktionen dürfen später nur Commands verwenden. | Importregel für künftiges `ai`-Modul | — | `architecture_ai_module_uses_application_commands` |
| DEP-01 | PostgreSQL besitzt keinen veröffentlichten Host-Port. | Compose-Policy | — | `compose_database_has_no_published_port` |
| DEP-02 | `migrate` wartet auf gesunde DB. | Compose-Policy | — | `compose_migrate_depends_on_healthy_database` |
| DEP-03 | `app` wartet auf erfolgreichen Migrationsabschluss. | Compose-Policy | — | `compose_app_waits_for_successful_migration` |
| DEP-04 | App startet nicht bei falscher Schema-Version. | Startup-Check | — | `startup_rejects_incompatible_schema` |
| DEP-05 | Readiness bleibt vor vollständigem Start rot. | Integrationstest | — | `readiness_requires_schema_auth_and_storage` |
| DEP-06 | Assets werden nicht direkt von Caddy ausgeliefert. | Caddy-Policy und E2E | — | `proxy_cannot_bypass_asset_authorization` |
| DEP-07 | Images und Dependencies verwenden keine `latest`-Tags. | Policy-Script | — | `policy_rejects_latest_versions` |
| DEP-08 | Produktivdeployment benötigt geschützte Freigabe. | GitHub Environment | — | `workflow_requires_production_approval` |
| DEP-09 | Sicherheitsrelevante Patch-Updates laufen als isolierter getesteter PR ohne ADR. | CI-Diff-Policy | — | `dependency_security_patch_requires_isolated_tested_pr` |
| DEP-10 | Major- und Minor-Wechsel benötigen eine ADR. | CI-Diff-Policy | — | `dependency_minor_or_major_change_requires_adr` |
| DEP-11 | Jede committed Migration läuft ohne Bypass in einer `SERIALIZABLE`-Transaktion. | Migrationsrunner-Policy und Integrationstest | — | `migration_relation_backfill_runs_serializable_without_bypass` |
| WLD-01 | Domain-Daten überschreiten keine World-Grenze. | Composite FKs und Trigger | `constraint:public.relations.relations_source_entity_world_fk`<br>`constraint:public.relations.relations_target_entity_world_fk`<br>`function:public.enforce_same_world_reference_fn` | `world_isolation_rejects_cross_world_reference` |
| WLD-02 | World-IDs sind an allen World-bezogenen Records vorhanden. | NOT NULL, World-FKs und Schema-Test | `constraint:public.entities.entities_world_fk`<br>`constraint:public.relation_types.relation_types_world_fk`<br>`constraint:public.visualizations.visualizations_world_fk` | `schema_world_scoped_tables_have_world_id` |
| WLD-03 | World-Archivierung ist reversibel. | Command-Integrationstest | — | `world_archive_and_restore_roundtrip` |
| WLD-04 | World Hard Delete existiert nicht. | DB-Rollenrechte und API-Schema | `privilege:worldbuilder_app:public.worlds:DELETE=absent` | `world_hard_delete_is_unavailable` |
| ENT-01 | Entity Class stammt aus dem festen Enum. | DB-Enum/CHECK | `enum:public.entity_class` | `entity_class_rejects_unknown_value` |
| ENT-02 | Eigene Entity Types verwenden nur zulässige Field Kinds. | DB-Enum und TypeBox | `enum:public.entity_field_kind` | `entity_type_rejects_unknown_field_kind` |
| ENT-03 | Field-Konfiguration enthält keine unbekannten Schlüssel. | TypeBox `additionalProperties:false` | — | `entity_field_configuration_rejects_unknown_keys` |
| ENT-04 | Custom Fields enthalten keine Entity-Referenz. | DB-Trigger plus Servervalidierung | `trigger:public.entities.entities_reject_entity_uuid_properties_trg`<br>`function:public.reject_entity_uuid_properties_fn` | `entity_properties_reject_existing_entity_uuid` |
| ENT-05 | Custom-Field-Werte entsprechen ihrer Konfiguration. | Servervalidierung | — | `entity_properties_validate_against_type_schema` |
| ENT-06 | Entity Status stammt aus der festen Werteliste. | DB-Enum | `enum:public.entity_status` | `entity_status_rejects_unknown_value` |
| ENT-07 | Class-Wechsel mit bestehenden Entities ist blockiert. | Command-Validation | — | `entity_type_class_change_requires_migration` |
| ENT-08 | Constraint-Verschärfung mit bestehenden Verstößen ist blockiert. | Preflight, `ON UPDATE CASCADE`, EXCLUDE und Transaktion | `constraint:public.relations.relations_type_constraint_profile_fk`<br>`constraint:public.relations.relations_no_overlapping_pair_excl`<br>`constraint:public.relations.relations_single_active_target_excl` | `relation_type_constraint_change_blocks_existing_violations` |
| ENT-09 | Feldtypwechsel mit nicht konvertierbaren Daten ist blockiert. | Migrations-Command | — | `entity_field_kind_change_rejects_unconvertible_values` |
| ENT-10 | Entity Merge ist atomar. | DB-Transaktion | — | `entity_merge_rolls_back_on_relation_conflict` |
| ENT-11 | Alte Merge-ID leitet auf Survivor um. | Query-/Route-Test | — | `entity_merge_redirects_duplicate_id` |
| ENT-12 | Bulk Type Change bleibt innerhalb derselben Class. | Command-Validation | — | `bulk_type_change_rejects_class_change` |
| DOC-01 | Genau ein Hauptartikel je Entity. | PK/FK auf `entity_documents.entity_id` | `constraint:public.entity_documents.entity_documents_pkey` | `document_has_one_current_record_per_entity` |
| DOC-02 | Jeder erfolgreiche Save erzeugt genau eine Revision. | Transaktion und Integrationstest | — | `document_save_creates_exactly_one_revision` |
| DOC-03 | Revision und aktueller Artikel werden atomar geschrieben. | Transaktion | — | `document_save_rolls_back_revision_and_current_together` |
| DOC-04 | Veraltete Dokumentversion liefert 409. | Conditional Update | — | `document_concurrent_save_returns_409` |
| DOC-05 | Dynamischer Entity-Link zeigt aktuellen Namen. | Renderer-/Integrationstest | — | `entity_link_without_override_uses_current_name` |
| DOC-06 | Bewusster Linktext bleibt nach Umbenennung bestehen. | Renderer-Test | — | `entity_link_override_survives_target_rename` |
| DOC-07 | Document Link zeigt auf existierende Entity derselben World. | Composite FK | `constraint:public.document_links.document_links_source_entity_world_fk`<br>`constraint:public.document_links.document_links_target_entity_world_fk` | `document_link_rejects_missing_or_cross_world_target` |
| DOC-08 | `@`-Suche erscheint nur beim aktiven Verlinken. | E2E | — | `editor_at_trigger_opens_link_suggestions` |
| DOC-09 | Normaler Fließtext erzeugt keine automatischen Links. | E2E | — | `editor_does_not_autolink_plain_text` |
| DOC-10 | Quick Create erzeugt Entity vor Linkeinfügung. | Command-/E2E-Test | — | `editor_quick_create_inserts_new_entity_link` |
| DOC-11 | Revisionen werden in v1 nicht ausgedünnt. | Kein Delete-Recht und Policy-Test | `privilege:worldbuilder_app:public.document_revisions:DELETE=absent` | `revision_retention_has_no_prune_path` |
| DOC-12 | Neue Entity kopiert die aktuelle Type-Vorlage genau einmal. | Create-Command und Integrationstest | — | `entity_creation_copies_type_document_template_once` |
| DOC-13 | Vorlagenänderung verändert keine bestehenden Artikel. | Getrennte Tabelle und Integrationstest | — | `entity_type_template_change_does_not_mutate_existing_documents` |
| DOC-14 | Artikelvorlagen enthalten nur statischen erlaubten Editorinhalt. | Tiptap-Schema, TypeBox und World Check | — | `entity_type_template_rejects_dynamic_or_executable_content` |
| DOC-15 | Wartungsablehnung bewahrt den vollständigen Browser-Draft. | IndexedDB-Adapter und E2E | — | `editor_preserves_draft_after_maintenance_rejection` |
| REL-01 | Überlappende Paar-Duplikate sind verboten. | GiST EXCLUDE | `constraint:public.relations.relations_no_overlapping_pair_excl` | `relations_stores_semantic_edge_once` |
| REL-02 | Inverse Richtung wird gelesen, nicht doppelt gespeichert. | Query-Design und Integrationstest | — | `relations_derives_inverse_without_second_row` |
| REL-03 | Symmetrische Endpunkte sind kanonisch. | Always-on DB-Trigger und CHECK | `trigger:public.relations.relations_10_write_guard_trg`<br>`constraint:public.relations.relations_symmetric_order_chk` | `relations_canonicalizes_symmetric_endpoints` |
| REL-04 | Symmetrische Labels sind identisch. | CHECK/Servervalidierung | `constraint:public.relation_types.relation_types_symmetric_labels_chk` | `symmetric_relation_type_requires_identical_labels` |
| REL-05 | Self Relations sind verboten. | CHECK | `constraint:public.relations.relations_no_self_chk` | `relations_rejects_self_relation` |
| REL-06 | Cross-World-Relations sind verboten. | Composite FKs | `constraint:public.relations.relations_source_entity_world_fk`<br>`constraint:public.relations.relations_target_entity_world_fk` | `relations_rejects_cross_world_endpoint` |
| REL-07 | `PARENT_OF` ist zu jedem möglichen Zeitpunkt zyklenfrei. | Bedingter DB-Trigger mit rekursiver CTE sowie Bulk-Abschlussprüfung | `trigger:public.relations.relations_20_acyclic_insert_trg`<br>`trigger:public.relations.relations_20_acyclic_update_trg`<br>`function:public.relations_validate_acyclic_fn` | `relations_rejects_temporal_parent_cycle` |
| REL-08 | `REPORTS_TO` ist zu jedem möglichen Zeitpunkt zyklenfrei. | Bedingter DB-Trigger mit rekursiver CTE sowie Bulk-Abschlussprüfung | `trigger:public.relations.relations_20_acyclic_insert_trg`<br>`trigger:public.relations.relations_20_acyclic_update_trg`<br>`function:public.relations_validate_acyclic_fn` | `relations_rejects_temporal_reports_to_cycle` |
| REL-09 | `single_active_target` verbietet überlappende Ziele. | GiST EXCLUDE | `constraint:public.relations.relations_single_active_target_excl` | `relations_rejects_overlapping_single_active_target` |
| REL-10 | `PARENT_OF` erlaubt mehrere Elternziele. | Integrationstest gegen fehlende falsche Constraint | — | `relations_allows_multiple_parent_targets` |
| REL-11 | Nicht überlappende historische Paarungen sind erlaubt. | EXCLUDE-Semantik und Test | `constraint:public.relations.relations_no_overlapping_pair_excl` | `relations_allows_non_overlapping_history` |
| REL-12 | Ungültiges Zeitintervall ist verboten. | CHECK | `constraint:public.relations.relations_valid_interval_chk` | `relations_rejects_non_positive_interval` |
| REL-13 | Relation-Mutationen werden je World serialisiert. | Application Command und Always-on DB-Trigger erzwingen Advisory Lock plus `SERIALIZABLE` | `trigger:public.relations.relations_10_write_guard_trg`<br>`function:public.relations_write_guard_fn` | `relations_concurrent_writes_preserve_invariants` |
| REL-14 | Nach drei Serialisierungsfehlern wird 409 geliefert. | Retry-Policy | — | `relations_serialization_failure_returns_409_after_three_retries` |
| REL-15 | Erreichen der Rekursionstiefe lehnt Write ab. | Bedingter DB-Trigger, Bulk-Abschlussprüfung und Domain Error | `trigger:public.relations.relations_20_acyclic_insert_trg`<br>`trigger:public.relations.relations_20_acyclic_update_trg` | `relations_depth_limit_fails_closed` |
| REL-16 | Archivierte Entities/Relations fehlen in normalen Projections. | Query-Prädikat | — | `relations_excludes_archived_entities_from_projection` |
| REL-17 | Unbekannte und unbegrenzte Zeitgrenzen sind unabhängig; mögliche und sichere Aktivität werden konservativ unterschieden. | DB-CHECKs, generierte Bereiche und Projection-Test | `constraint:public.relations.relations_temporal_bounds_shape_chk`<br>`constraint:public.relations.relations_temporal_anchor_chk` | `relations_temporal_bound_kinds_are_independent_conservative_and_visible` |
| REL-18 | `constraint_profile` propagiert atomar und wird erneut gegen Exclusion Constraints geprüft. | Composite FK `ON UPDATE CASCADE`, EXCLUDE und Transaktion | `constraint:public.relations.relations_type_constraint_profile_fk`<br>`constraint:public.relations.relations_no_overlapping_pair_excl`<br>`constraint:public.relations.relations_single_active_target_excl` | `relation_type_profile_update_cascades_and_rechecks_constraints` |
| REL-19 | Die rekursive Zyklusprüfung läuft nur bei relevanten Feldänderungen und azyklischem wirksamen Profil. | Trigger-`WHEN`-Bedingungen und Invocation-Test | `trigger:public.relations.relations_20_acyclic_insert_trg`<br>`trigger:public.relations.relations_20_acyclic_update_trg` | `relations_cycle_validation_runs_only_for_material_acyclic_changes` |
| REL-20 | Interne Relation-Bulk-Läufe committen nur nach set-basierter Abschlussvalidierung und Audit. | SECURITY-DEFINER-Allowlist und deferred Constraint Trigger | `trigger:public.relation_bulk_runs.relation_bulk_runs_90_require_validated_trg`<br>`function:public.validate_relation_bulk_operation` | `relations_bulk_internal_path_validates_before_commit` |
| TIM-01 | Alle Chronologie-Orders sind DB-`BIGINT`. | Schema-Test | — | `chronology_order_columns_are_bigint` |
| TIM-02 | API überträgt Orders als Dezimal-String. | Contract-Schema | — | `chronology_api_serializes_bigint_as_string` |
| TIM-03 | `tick_within_day` liegt in `0..999999`. | Encoder-Validation | — | `chronology_rejects_tick_outside_day` |
| TIM-04 | Fließkomma-Orders werden abgelehnt. | TypeBox/DB-Cast-Policy | — | `chronology_rejects_fractional_order` |
| TIM-05 | Precision-Kombinationen folgen der Wertetabelle. | CHECK und Servervalidierung | `constraint:public.event_details.event_details_precision_shape_chk` | `event_precision_enforces_required_bounds` |
| TIM-06 | Zeitfilter nutzen effektive Intervallüberlappung. | Integrationstest | — | `timeline_filters_by_effective_uncertainty_range` |
| GRA-01 | Graph Queries sind durch Depth/Node/Edge-Limits begrenzt. | Request-Schema und Servergrenzen | — | `graph_query_enforces_server_limits` |
| GRA-02 | Expansion und Abschneidung sind deterministisch. | Snapshot-/Property-Test | — | `graph_projection_is_deterministic` |
| GRA-03 | Continuation passt zum Query-Hash und Zeitstand. | Signierter Cursor | — | `graph_continuation_rejects_changed_query` |
| GRA-04 | Saved View = Query + pinned + excluded + overrides. | Integrationstest | — | `saved_view_rebuilds_query_and_applies_memberships` |
| GRA-05 | Neue Query-Treffer werden deterministisch platziert. | Layout-Fixture-Test | — | `saved_view_places_new_matches_deterministically` |
| GRA-06 | Archivierte View-Entities werden als unavailable gemeldet. | Projection-Test | — | `saved_view_reports_archived_entities_unavailable` |
| GRA-07 | Visual-only Connector erzeugt keine Relation. | Getrennte Tabelle/nullable FK | `constraint:public.visualization_edges.visualization_edges_relation_world_fk` | `visual_connector_never_creates_semantic_relation` |
| GRA-08 | Entfernen aus View archiviert keine Entity. | Command-/E2E-Test | — | `removing_node_from_view_preserves_entity` |
| GRA-09 | Sidepanel-Minigraph ist read-only. | UI-Featureflag/E2E | — | `inspector_neighbourhood_has_no_edit_handles` |
| GRA-10 | V1 akzeptiert nur sieben Graph View Kinds. | DB-Enum/TypeBox | `enum:public.graph_view_kind` | `graph_view_rejects_non_v1_kind` |
| AST-01 | Nur JPEG, PNG und WebP sind erlaubt. | Signaturprüfung und Allowlist | — | `asset_upload_rejects_unsupported_media_type` |
| AST-02 | SVG ist verboten. | Upload-Validator | — | `asset_upload_rejects_svg` |
| AST-03 | Persistenz erfolgt erst nach erfolgreicher Dekodierung. | Upload-Transaktion | — | `asset_record_not_created_for_invalid_image` |
| AST-04 | Identische Bytes werden je World dedupliziert. | UNIQUE und Hashprüfung | `constraint:public.assets.assets_world_sha256_size_key` | `asset_upload_reuses_identical_world_asset` |
| AST-05 | Original und zwei Varianten existieren. | Transaktion und World Check | — | `asset_processing_creates_required_variants` |
| AST-06 | Assets sind nur authentifiziert und world-scoped abrufbar. | Route-Auth und E2E | — | `asset_download_rejects_unauthorized_or_foreign_world` |
| AST-07 | Asset-Referenzen sind explizit und gültig. | FK und World Check | `constraint:public.asset_references.asset_references_asset_world_fk` | `asset_references_reject_missing_asset` |
| AST-08 | Asset Status stammt aus der festen Werteliste. | DB-Enum | `enum:public.asset_status` | `asset_status_rejects_unknown_value` |
| AST-09 | Persistente Assets werden in v1 nicht physisch gelöscht. | DB-Rechte/Policy | `privilege:worldbuilder_app:public.assets:DELETE=absent` | `asset_hard_delete_is_unavailable` |
| SEA-01 | FTS verwendet `simple`. | Migration-/Schema-Test | `index:public.entity_search_documents.entity_search_documents_fts_idx` | `search_vector_uses_simple_configuration` |
| SEA-02 | Normalisierung verwendet `lower(unaccent(...))`. | Integrationstest | — | `search_is_case_and_accent_insensitive` |
| SEA-03 | Fuzzy Namen verwenden `pg_trgm`. | Index-Inspection-Test | `index:public.entities.entities_name_trgm_idx`<br>`index:public.entity_aliases.entity_aliases_alias_trgm_idx` | `search_has_trigram_indexes` |
| SEA-04 | Suchindex wird ausschließlich synchron im Application Flow mit der Fachänderung atomar aktualisiert. | SearchProjectionService in derselben Transaktion | — | `search_index_rolls_back_with_entity_change` |
| SEA-05 | World Check erkennt Indexabweichungen. | Fixture-Test | — | `world_check_detects_search_index_drift` |
| SEA-06 | Jeder indexrelevante Command ist in der Search-Source-Matrix erfasst. | Command-Registry-/Matrix-Policy | — | `search_source_command_matrix_is_complete` |
| OPS-01 | World Check ist read-only. | DB-Read-Role und Test | `privilege:worldbuilder_world_check:public.entities:SELECT=granted`<br>`privilege:worldbuilder_world_check:public.entities:INSERT=absent`<br>`privilege:worldbuilder_world_check:public.entities:UPDATE=absent`<br>`privilege:worldbuilder_world_check:public.entities:DELETE=absent` | `world_check_does_not_modify_data` |
| OPS-02 | Jeder Phasenabschluss enthält einen sauberen World Check. | Required Workflow Check | — | `phase_gate_requires_world_check_artifact` |
| OPS-03 | World Export ist als nicht restorable markiert. | UI-Text-/E2E-Test | — | `world_export_warns_not_a_backup` |
| OPS-04 | Restore akzeptiert nur vollständige Backup-Bundles. | Manifestprüfung | — | `restore_rejects_incomplete_bundle` |
| OPS-05 | Backup läuft im Read-only-Wartungsmodus. | Backup-Script/Test | — | `backup_blocks_mutations_during_snapshot` |
| OPS-06 | Uploads werden vor DB-Dump archiviert. | Script-Order-Test | — | `backup_archives_uploads_before_database_dump` |
| OPS-07 | Finale Bundles sind mit `age` verschlüsselt. | Backup-Script/Test | — | `backup_refuses_unencrypted_final_bundle` |
| OPS-08 | Zweitkopie wird per restic/SFTP geschrieben. | Backup-Workflow | — | `backup_requires_successful_offhost_copy` |
| OPS-09 | Retention ist 14 täglich, 8 wöchentlich, 12 monatlich. | Restic-Policy-Test | — | `backup_retention_matches_policy` |
| OPS-10 | Schema-Rollback nutzt Backup, keine Down-Migration. | Release-Policy | — | `release_schema_change_requires_backup_id` |
| OPS-11 | World Check vergleicht Live-Schema und Rollenrechte mit der versionierten Erwartungsliste. | `pg_catalog`-Fingerprint und CI-Diff | — | `world_check_reports_schema_fingerprint_drift` |
| OPS-12 | Aktive Wartungs-Lease lehnt Writes mit 503 und eigenem Code ab. | Command-Middleware, DB-Guard-Trigger und Lease-CHECK | `trigger:public.entities.maintenance_write_guard_trg`<br>`function:public.maintenance_write_guard_fn`<br>`constraint:public.system_runtime_state.system_runtime_state_maintenance_lease_chk` | `maintenance_rejects_mutations_with_503` |
| OPS-13 | Benchmark- und Performanceberichte verwenden nur einen World-Check-sauberen Bestand. | Generator-Gate und Report-Policy | — | `benchmark_world_passes_full_world_check` |
| OPS-14 | Eine abgelaufene Wartungs-Lease stellt Writes automatisch wieder her und wird auditiert. | Lease-CHECK, Expiry-Funktion und DB-Guard | `function:public.expire_maintenance_lease_fn`<br>`constraint:public.system_runtime_state.system_runtime_state_maintenance_lease_chk` | `maintenance_lease_expiry_restores_writes_and_audits` |
| OPS-15 | Ein laufendes Backup verlängert die Wartungs-Lease alle 30 Sekunden. | Backup-Heartbeat und Integrationstest | — | `backup_heartbeat_renews_maintenance_lease` |
| OPS-16 | Ein abgebrochenes Backup wird nie als gültiger Wiederherstellungspunkt veröffentlicht. | Publish-State-Machine, Manifest-Guard und Test | — | `interrupted_backup_never_publishes_restore_point` |
| SEC-01 | Öffentliche Registrierung ist deaktiviert. | Better-Auth-Konfigurationstest | — | `auth_public_signup_is_disabled` |
| SEC-02 | Externer Betrieb erfordert TOTP. | Auth Policy/E2E | — | `auth_requires_totp_after_initial_enrollment` |
| SEC-03 | Auth-Endpunkte besitzen Rate Limits. | Integrationstest | — | `auth_rate_limit_blocks_excess_attempts` |
| SEC-04 | Session Cookies sind Secure, HttpOnly und SameSite. | Header-Test | — | `auth_session_cookie_has_required_flags` |
| SEC-05 | CSP und Security Header sind gesetzt. | E2E-Header-Test | — | `security_headers_match_policy` |
| SEC-06 | Trusted Proxy wird explizit konfiguriert. | Startup-Validation | — | `startup_rejects_implicit_trusted_proxy` |
| SEC-07 | Secrets werden nicht committed. | Gitleaks Required Check | — | `secret_scan` |
| SEC-08 | Logs enthalten keine Auth-Secrets. | Redaction-Test | — | `logging_redacts_sensitive_fields` |
| SEC-09 | Uploadgrößen sind serverseitig begrenzt. | Fastify-Limit und Test | — | `asset_upload_rejects_oversize_body` |
| SEC-10 | Produktionsworkflow kann nicht ohne Owner-Freigabe deployen. | GitHub Environment | — | `workflow_requires_production_approval` |
| SCP-01 | V1 enthält genau Core- und Sci-Fi-Preset. | Preset-Fixture-Test | — | `preset_catalog_contains_only_v1_presets` |
| SCP-02 | V1 enthält genau sieben Graph View Kinds. | DB-Enum und Fixture-Test | `enum:public.graph_view_kind` | `graph_view_catalog_contains_only_v1_kinds` |
| SCP-03 | Kein freistehender Artikel. | API-/Schema-Test | — | `article_creation_requires_entity` |
| SCP-04 | Kein Full-World-Graph-Endpunkt. | Route-Registry-Test | — | `api_has_no_unbounded_world_graph_route` |
| SCP-05 | Kein JSON-Import-Endpunkt. | Route-Registry-Test | — | `api_has_no_world_json_import_route` |
| SCP-06 | Kein Hard-Delete-Endpunkt. | Route-Registry-Test | — | `api_has_no_domain_hard_delete_route` |
| SCP-07 | Keine zusätzlichen Presets oder versteckten Views. | Fixture-Snapshot | — | `scope_catalog_matches_v1_spec` |
| SCP-08 | Testwelt-Phase liegt vor `v1.0.0`. | Release-Workflow | — | `release_requires_test_world_acceptance` |
| AI-01 | Neue Dependency benötigt Policy-Änderung. | CI-Diff-Policy | — | `policy_requires_dependency_approval_record` |
| AI-02 | Architekturänderung benötigt ADR. | Path-/Diff-Policy | — | `policy_requires_adr_for_architecture_change` |
| AI-03 | Relationsregeländerung benötigt Domain-Dokument und Tests. | Diff-Policy | — | `policy_requires_relation_rule_evidence` |
| AI-04 | Auth-/Security-Pfade benötigen Security-Scope. | Diff-Policy | — | `policy_requires_security_impact_for_sensitive_paths` |
| AI-05 | Migrationen auf `main` sind unveränderlich. | Hashvergleich gegen Base | — | `policy_rejects_modified_applied_migration` |
| AI-06 | Tests dürfen nicht ohne Begründungsartefakt gelöscht werden. | Diff-Policy plus Mindest-Fallmatrix | — | `policy_rejects_unjustified_test_deletion` |
| AI-07 | Feature und großflächiges Refactoring werden getrennt. | **Reine Konvention**, zusätzlich Diff-Warnschwellen | — | PR-Checkliste `single_change_purpose` |
| AI-08 | Fremde Dateien werden nicht unaufgefordert formatiert. | **Reine Konvention**, zusätzlich Format-Diff-Warnung | — | PR-Checkliste `no_unrelated_formatting` |
| AI-09 | Kein direkter Push auf `main`. | Branch Protection | — | GitHub Required Rule |
| AI-10 | Kein Deployment ohne Freigabe. | Protected Environment | — | GitHub Deployment Gate |
| AI-11 | Kein stiller Mock-Fallback. | Production-Build-Scan und E2E | — | `production_build_has_no_mock_fallback` |
| AI-12 | Keine Entity-ID in JSONB. | DB-Trigger | `trigger:public.entities.entities_reject_entity_uuid_properties_trg` | `entity_properties_reject_existing_entity_uuid` |
| AI-13 | Keine spezialisierten Relationstabellen. | Schema-Allowlist | — | `schema_has_single_relation_table` |
| AI-14 | Keine Secrets. | Gitleaks und Log-Redaction | — | `secret_scan`, `logging_redacts_sensitive_fields` |
| AI-15 | Keine neue Infrastruktur außerhalb der Allowlist. | Compose-/Dependency-Policy | — | `policy_rejects_unapproved_infrastructure` |
| AI-16 | Visual Connector bleibt visuell. | Datenmodell und Test | — | `visual_connector_never_creates_semantic_relation` |
| AI-17 | Scope-Änderung benötigt Product-Diff, ADR und Acceptance-Diff. | CI-Diff-Policy | — | `policy_requires_scope_change_bundle` |
| GOV-01 | AI-Bericht allein gilt nicht als Abnahme. | Required Check/Environment | — | `phase_gate_requires_independent_evidence` |
| GOV-02 | Owner führt manuelle Abnahmeliste aus. | Protected Environment Approval | — | `phase-acceptance` |
| GOV-03 | Neue normative Regel erhält Registereintrag. | Dokument-Policy | — | `policy_rejects_unregistered_normative_rule` |
| GOV-04 | World Check läuft vor finalem Backup und Phasengate. | Workflow-Abhängigkeit | — | `workflow_orders_world_check_before_backup_and_gate` |
| GOV-05 | Fällige Schutzregeln besitzen einen gültigen Constraint-Removal-Nachweis einschließlich fest gemappter Enforcement-Mutationen. | Required CI Job, Phasenmatrix und Vollständigkeitsprüfung | — | `phase_gate_requires_due_enforcement_removal_artifacts` |
| GOV-06 | Schema-Erwartungsliste und Migrationen werden gemeinsam versioniert. | CI-Diff-Policy | — | `schema_expectation_manifest_matches_migrations` |
| GOV-07 | Jede DB-gestützte Registerregel benennt konkrete Schemaobjekte, die in der Erwartungsliste existieren. | Required CI Linkage Check | — | `rule_register_database_objects_exist_in_schema_expectations` |
| GOV-08 | Der Removal-Proof-Harness wird phasenweise aufgebaut; vollständig ist er zwingend vor `v1.0.0`. | Phasenmatrix und Release-Policy | — | `enforcement_removal_schedule_matches_phase_matrix` |

## 15.2 Pflicht-Testnamen für Relation-Invarianten

Jede Invariante aus Kapitel 6.13 besitzt mindestens den folgenden unveränderlichen Testnamen. Umbenennung verlangt eine gleichzeitige Aktualisierung dieses Registers und der CI-Auswertung.

| Invariante | Testname |
|---|---|
| semantische Relation je überlappendem Zeitraum genau einmal | `relations_stores_semantic_edge_once` |
| inverse Richtung ohne zweite Zeile | `relations_derives_inverse_without_second_row` |
| symmetrische Kanonisierung | `relations_canonicalizes_symmetric_endpoints` |
| Self Relation verboten | `relations_rejects_self_relation` |
| World-Grenze | `relations_rejects_cross_world_endpoint` |
| temporaler Parent-Zyklus | `relations_rejects_temporal_parent_cycle` |
| temporaler Reporting-Zyklus | `relations_rejects_temporal_reports_to_cycle` |
| überlappendes Single Target | `relations_rejects_overlapping_single_active_target` |
| mehrere Eltern erlaubt | `relations_allows_multiple_parent_targets` |
| nicht überlappende Historie erlaubt | `relations_allows_non_overlapping_history` |
| archivierte Records ausgeschlossen | `relations_excludes_archived_entities_from_projection` |
| unabhängige Zeitgrenzen konservativ und sichtbar | `relations_temporal_bound_kinds_are_independent_conservative_and_visible` |
| Profiländerung atomar und revalidiert | `relation_type_profile_update_cascades_and_rechecks_constraints` |
| Zyklusprüfung nur bei relevanten azyklischen Änderungen | `relations_cycle_validation_runs_only_for_material_acyclic_changes` |
| interner Bulk-Lauf validiert vor Commit | `relations_bulk_internal_path_validates_before_commit` |

## 15.3 Konventionsanteil

Nur AI-07 und AI-08 bleiben primär Konventionen, weil „großflächig“ und „unaufgefordert“ nicht vollständig semantisch aus einem Diff bestimmbar sind. CI erzeugt dafür Warnungen, kann aber keine vollständige fachliche Entscheidung treffen. Keine Datenintegritäts-, Sicherheits-, Relations- oder Backup-Regel beruht ausschließlich auf Konvention.


## 15.4 Constraint Removal Proof und Enforcement-Mutationen

Der Required Check `enforcement-removal-proof` ist phasenbewusst. Er wird nicht als vollständiges Vorabwerkzeug gebaut. Der Harness entsteht in derselben Phase, in der die erste laut Phasenmatrix fällige gemappte Schutzregel implementiert wird, und erst nachdem die zu prüfende Schutzfunktion selbst existiert.

Die verpflichtende Startkohorte umfasst ausschließlich:

- `WLD-01`,
- `ENT-04`,
- `REL-01`,
- `REL-07`,
- `REL-08`,
- `REL-09`.

„Startkohorte“ bezeichnet ausschließlich den fachübergreifend vorab festgelegten Mindestumfang. Ein zusätzlicher phasenlokaler Nachweis entsteht nur dann, wenn seine konkrete Absicherung in derselben Phase implementiert wird; er ist keine vorgezogene Harness-Arbeit.

Für ein Phasengate sind aus dieser Kohorte nur die Regeln fällig, deren Absicherung in dieser Phase bereits implementiert ist. Alle weiteren gemappten Regeln erhalten ihren Gegenbeweis im Gate der Phase, in der ihre zugehörige Absicherung implementiert wird. Es gibt keinen Vorab-Block für noch nicht vorhandene Funktionen. Vor `v1.0.0` müssen sämtliche Zeilen der folgenden Matrix einen gültigen Nachweis besitzen.

Für jede in einem Gate fällige Regel führt der Harness genau folgende Schritte aus:

1. leere Datenbank aus allen committed Migrationen erzeugen,
2. Basistest ausführen und Grünzustand belegen,
3. genau die in der Mutationsmatrix festgelegte Schutzmutation ausführen,
4. denselben benannten Test erneut ausführen,
5. einen Fehlschlag mit der erwarteten Assertion-Signatur verlangen,
6. SQL-Diff beziehungsweise Quellmutation, Testausgabe und JUnit-Report unter `artifacts/enforcement-removal/<rule-id>/` speichern,
7. Datenbank verwerfen und für die nächste Regel neu erzeugen.

Bleibt der Test nach Entfernung grün, schlägt er aus einem unbeteiligten Grund fehl oder fehlt das Artefakt, ist der Nachweis ungültig. Nur das betroffene aktuelle Phasengate bleibt blockiert.

| Regeln | Erste fällige Phase | Verbindliche Entfernung oder Mutation |
|---|---:|---|
| OPS-11 | 1 | einen im Register genannten Schemaeintrag aus der Live-Testdatenbank entfernen; World Check muss Exit 2 liefern |
| WLD-01 | 2 | zugehörigen zusammengesetzten Same-World-Fremdschlüssel entfernen |
| ENT-04 | 2 | `entities_reject_entity_uuid_properties_trg` deaktivieren |
| AST-04 | 2 | `assets_world_sha256_size_key` entfernen |
| DOC-01 | 3 | PK/Unique-Schutz auf `entity_documents.entity_id` entfernen |
| DOC-07 | 4 | zugehörigen Document-Link-Same-World-Fremdschlüssel entfernen |
| REL-01 | 5 | `relations_no_overlapping_pair_excl` entfernen |
| REL-02 | 5 | inverse Leselogik so mutieren, dass eine zweite persistierte Zeile erwartet wird |
| REL-03 | 5 | Kanonisierung in `relations_10_write_guard_trg` deaktivieren |
| REL-04 | 5 | `relation_types_symmetric_labels_chk` entfernen |
| REL-05 | 5 | `relations_no_self_chk` entfernen |
| REL-06 | 5 | Relation-Endpoint-Same-World-Fremdschlüssel entfernen |
| REL-07, REL-08, REL-15 | 5 | `relations_20_acyclic_insert_trg` und `relations_20_acyclic_update_trg` für den jeweiligen Fall deaktivieren |
| REL-09 | 5 | `relations_single_active_target_excl` entfernen |
| REL-10 | 5 | erlaubte Mehr-Eltern-Semantik fachlich invertieren |
| REL-11 | 5 | Intervallsemantik so mutieren, dass nicht überlappende Historie abgelehnt wird |
| REL-12 | 5 | `relations_valid_interval_chk` entfernen |
| REL-13 | 5 | Advisory-Lock-Aufruf und Isolation-Guard in der Testmutation deaktivieren; Barrier-Fixture muss die Invariante brechen |
| REL-14 | 5 | Retry-Limit beziehungsweise Fehlerabbildung fachlich invertieren |
| REL-16 | 5 | Archivfilterung aus der Projection entfernen |
| REL-17 | 5 | drei Pflichtmutationen: (A) `relations_temporal_bounds_shape_chk` entfernen, (B) `relations_temporal_anchor_chk` entfernen, (C) `definite`/`possible`-Klassifikation invertieren |
| REL-18 | 5 | zwei Pflichtmutationen: (A) `ON UPDATE CASCADE` in `ON UPDATE RESTRICT` ändern, (B) Exclusion-Revalidierung entfernen |
| REL-19 | 5 | Material-Change-`WHEN` zu `TRUE` mutieren; Invocation-Test muss unnötige CTE-Ausführung erkennen |
| REL-20 | 5 | `relation_bulk_runs_90_require_validated_trg` deaktivieren; zyklischer Bulk-Lauf darf im mutierten System committen und der Test muss fehlschlagen |
| OPS-12 | 12 | `maintenance_write_guard_trg` deaktivieren; Write-Block-Test muss fehlschlagen |
| OPS-14 | 12 | Expiry-Zweig in `expire_maintenance_lease_fn` deaktivieren; Writes bleiben nach Ablauf blockiert und der Test muss fehlschlagen |

Der Harness ist ein projektspezifisches, deterministisches Testwerkzeug; ein generisches Mutation-Testing-Framework ist für v1 nicht Teil des Stacks. `docs/testing/enforcement-removal-schedule.json` enthält dieselben Regel-zu-Phase-Zuordnungen und wird durch `enforcement_removal_schedule_matches_phase_matrix` gegen dieses Register geprüft.

## 15.5 Schema-Erwartungsliste und geschlossene Nachweiskette

`drizzle/schema-expectations.json` ist ein normatives, maschinenlesbares Artefakt. Es enthält:

- Schema-Version,
- Migrations-Hash,
- Hash des normativen Regelregisters,
- vollständige normalisierte Objektliste,
- je Objekt die stabile `objectId`,
- je Objekt die zugehörigen `ruleIds`, soweit vorhanden.

Der Required Check `schema-fingerprint` erzeugt die Liste aus einer frisch migrierten Datenbank neu und verlangt Bytegleichheit. Eine Änderung des Manifests ohne Migration oder eine Migration ohne Manifeständerung ist unzulässig.

Der Required Check `schema-register-linkage` schließt die Kette in beide Richtungen:

1. Er liest jede nicht leere Datenbankobjekt-ID aus Kapitel 15.1.
2. Jede ID muss in `schema-expectations.json` mit derselben Art, Tabelle und Definition existieren; sonst scheitert CI.
3. Enthält die primäre Durchsetzung einer Regel die Kategorien Constraint, Index, Trigger, Triggerfunktion, Enum oder Rollenrecht, darf die Objektspalte nicht `—` sein.
4. Jedes Objekt der Erwartungsliste ohne mindestens eine `ruleId` wird als Warnung mit Objekt-ID ausgegeben.
5. Der im Manifest gespeicherte Register-Hash muss dem aktuellen normativen Register entsprechen.
6. World Check vergleicht anschließend dieselbe Erwartungsliste mit der Live-Datenbank.

Damit ist die Nachweiskette **Spezifikation → Regelregister → Migration → Erwartungsliste → Live-Datenbank** maschinell geschlossen. Ein in der Spezifikation geforderter, aber nie migrierter Schutz kann nicht durch eine aus denselben unvollständigen Migrationen erzeugte Erwartungsliste verborgen werden.

# 16. Phased Build Roadmap

## 16.1 Aufwand und Planungsannahmen

Die Schätzung umfasst Implementierung, Tests, Dokumentation, AI-Fehlversuche, Integration und manuelle Abnahmen. Sie ist keine Lieferzusage.

| Phase | Fokus | Aufwand in fokussierten Arbeitstagen |
|---|---|---:|
| 0 | Architecture Baseline | 3–5 |
| 1 | Deployable Skeleton und Operations | 8–12 |
| 2 | Worlds, Types, Entities und Assets | 12–18 |
| 3 | Artikel und Revisionen | 10–16 |
| 4 | Links, Taxonomie, Suche und Workflow | 12–18 |
| 5 | Temporaler Relation Kernel | 18–28 |
| 6 | GraphWorkspace und Relationship Graph | 18–28 |
| 7 | Spezialgraphen | 24–36 |
| 8 | Timeline und historische Navigation | 10–16 |
| 9 | Bildkarten und Stellar Networks | 18–28 |
| 10 | Whiteboards | 18–28 |
| 11 | Verwerfbare Testwelt | 8–12 |
| 12 | Release Hardening | 20–35 |
| **Gesamt** |  | **179–280** |

Bei kontinuierlicher Vollzeit-äquivalenter Arbeit entspricht dies grob 9–14 Monaten. Teilzeitarbeit, längere AI-Rework-Schleifen oder neue Scope-Wünsche verlängern den Zeitraum. Das Projekt ist trotz Monolith kein kleines MVP.

## 16.2 Phasengates

- Phase 0 und das technische Grundgerüst von Phase 1 dürfen nach der vierteiligen Baseline parallel laufen.
- Fachliche Features aus Phase 2 beginnen erst nach freigegebenem Domain Model und grünen Policy Checks.
- Jede Phase benötigt automatisierte Required Checks, einen sauberen World Check und die vom Projektinhaber ausgeführte manuelle Abnahmeliste.
- `enforcement-removal-proof` führt ausschließlich die laut Kapitel 15.4 in der aktuellen Phase fälligen und bereits implementierten Mutationen aus. Noch nicht implementierte Regeln blockieren kein früheres Gate.
- Der Harness wird nicht in Phase 0 vorgebaut; er entsteht erstmals gemeinsam mit der ersten fälligen Schutzregel und wächst danach phasenweise.
- Vor `v1.0.0` muss die vollständige Mutationsmatrix aus Kapitel 15.4 belegt sein.
- Das Gate prüft Schema-Fingerabdruck und `schema-register-linkage` gegen die versionierte Erwartungsliste.
- Der AI-Bericht ersetzt keinen dieser Nachweise.

---

## Phase 0 – Architecture Baseline

### Inhalt

- Repository
- `AGENTS.md`
- `docs/domain/domain-model.md`
- `docs/STATUS.md`
- `docs/adr/` und Template
- Rule-Register-Schema und Policy-Fixtures

### Exit Gate

- Kernbegriffe, v1-Scope, Relation-Invarianten und Tech Stack sind fest.
- Die vier Artefakte sind vorhanden und widerspruchsfrei.
- Policy-Workflow erkennt absichtlich fehlerhafte Fixtures.
- Phase 1 darf parallel laufen; fachliche Featurearbeit bleibt gesperrt.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| GitHub `/blob/main/AGENTS.md` | Abschnitte „Allowed“, „Forbidden“ und „Required Checks“ öffnen | Stack, Verbote und Befehle sind konkret benannt. |
| GitHub `/blob/main/docs/domain/domain-model.md` | Nach `Relation-Invarianten` suchen | Alle fünfzehn Invarianten und ihre Testnamen sind vorhanden. |
| GitHub `/blob/main/docs/STATUS.md` | Status öffnen | Phase 0/1, erlaubte Aufgaben und gesperrte Featurebereiche sind sichtbar. |
| GitHub `/tree/main/docs/adr` | ADR-Template öffnen | Status, Kontext, Entscheidung, Alternativen und Konsequenzen sind Pflichtfelder. |
| GitHub Actions `policy-fixtures` | Fixture `valid-baseline` ausführen | Workflow ist grün. |
| GitHub Actions `policy-fixtures` | **Negativfall:** Fixture `architecture-change-without-adr` ausführen | Die Fixture gilt nur dann als bestanden, wenn die Policy die Änderung ausdrücklich ablehnt. |
| GitHub Actions `world-check-fixtures` | Fixture `clean-empty-world` ausführen | World Check endet mit Exit Code 0. |

---

## Phase 1 – Deployable Skeleton und Operations

### Inhalt

- Node/React/Vite/Fastify/PostgreSQL/Drizzle
- Dockerfile und Compose
- konkrete Startabhängigkeiten
- Better Auth, Admin-Bootstrap und TOTP
- Health/Readiness
- strukturierte Logs
- GitHub Actions
- World Check einschließlich Schema-Fingerabdruck
- Schema-Erwartungsliste, Schema-Register-Linkage und erster phasenlokaler Removal-Proof-Adapter nach Implementierung von OPS-11
- Backup-/Restore-Grundgerüst
- `CLAUDE.md`

### Exit Gate

- frischer Clone ist reproduzierbar startbar,
- Migrationen blockieren App-Start bei Fehler,
- DB ist nicht öffentlich,
- Auth und TOTP funktionieren,
- World Check funktioniert als CLI und Admin-UI und erkennt fehlende Schemaobjekte,
- Schema-Erwartungsliste wird aus einer frisch migrierten Datenbank reproduzierbar verifiziert und jede Register-Objekt-ID ist verknüpft,
- der OPS-11-Gegenbeweis wird erst nach funktionsfähigem Schema-Fingerabdruck erzeugt,
- Backup/Restore einer leeren Testinstallation ist bewiesen.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `https://<host>/health` | Seite laden | HTTP 200 und App-Version werden angezeigt. |
| `https://<host>/ready` | Seite nach vollständigem Start laden | HTTP 200; Schema, DB, Auth und Storage sind `ready`. |
| `https://<host>/login` | Mit korrektem Admin-Passwort anmelden und TOTP aktivieren | Session wird erstellt; nach Logout ist TOTP erforderlich. |
| `https://<host>/login` | **Negativfall:** falsches Passwort fünfmal eingeben | Login wird abgelehnt und Rate Limit wird sichtbar, ohne Details über das Konto zu verraten. |
| `https://<host>/admin/operations/world-check` | „World Check ausführen“ wählen | Lesbarer Bericht, Exit Status „clean“, Abschnitt „Schema-Fingerabdruck“ ohne Differenz, keine Datenänderung. |
| GitHub Actions `schema-register-linkage` | Check öffnen | Jede im Regelregister genannte Datenbankobjekt-ID ist in der Erwartungsliste vorhanden; unreferenzierte Objekte erscheinen nur als Warnung. |
| GitHub Actions `migration-fixtures` | **Negativfall:** Fixture `failing-migration` ausführen | App-Start bleibt blockiert; der Test bestätigt `service_completed_successfully`. |
| `https://<host>/admin/operations/backups` | Leeres Testbackup erstellen und Testrestore starten | Verschlüsseltes Bundle, Manifest und erfolgreicher Restore-Bericht. |
| `https://<host>/ready` | Während einer absichtlich pausierten Migration aufrufen | HTTP 503 statt teilweiser App. |

---

## Phase 2 – Worlds, Entity Types, Entities und Assets

### Inhalt

- mehrere Worlds und World Switcher
- Core-/Sci-Fi-Preset
- Custom Type Builder
- Feldschema-Validierung
- Entity CRUD, Status, Aliase
- Archive/Restore
- Bulk Actions
- Cover Images
- Asset-Deduplizierung und Varianten
- Removal-Proof-Harness für die in Phase 2 implementierten Regeln; mindestens `WLD-01` und `ENT-04` aus der Startkohorte

### Exit Gate

- eigene Types ohne Codeänderung,
- alle Field-Konfigurationen serverseitig validiert,
- Entity-Referenzen in Custom Fields abgelehnt,
- Cross-World-Isolation und Archive/Restore funktionieren,
- Assets sind geschützt und dedupliziert,
- die in Phase 2 fälligen Removal-Proofs sind gültig; noch nicht implementierte Startkohorten-Regeln blockieren nicht.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `https://<host>/worlds` | Sci-Fi-World und zweite Test-World anlegen | Beide Worlds sind getrennt auswählbar. |
| `https://<host>/worlds/<id>/entity-types/new` | Type „Künstliches Bewusstsein“ der Class `character` mit Text-, Select- und Decimal-Feld erstellen | Type wird gespeichert und im Entity-Dialog angeboten. |
| `https://<host>/worlds/<id>/entities/new` | Entity dieses Types samt Cover anlegen | Entity, validierte Felder, Original und zwei Bildvarianten erscheinen. |
| Entity-URL | Zweite Entity anlegen; deren UUID aus der URL in ein Custom Text Field der ersten Entity einfügen | **Negativfall:** Save wird mit verständlichem Fehler `ENTITY_REFERENCE_IN_CUSTOM_FIELD` abgelehnt. |
| Entity-Type-Seite | Bei einem bereits verwendeten Type die Entity Class ändern | **Negativfall:** direkte Änderung wird blockiert und verweist auf den Migrationsworkflow. |
| Entity-Liste | Drei Entities markieren und Tag/Status per Bulk Action ändern | Alle drei Änderungen werden atomar sichtbar. |
| Entity-Seite | Entity archivieren, normale Suche öffnen, danach Restore aus Archiv | Entity verschwindet normal und kehrt mit derselben ID zurück. |
| Zweite World | Versuchen, eine Entity-ID der ersten World über einen vorbereiteten Cross-World-Testdialog zu referenzieren | **Negativfall:** Auswahl/Save wird abgelehnt. |
| Asset Upload | Dasselbe Bild zweimal hochladen | Nur ein Asset-Datensatz/Bytebestand, aber zwei Referenzen. |
| Asset Upload | PDF oder SVG hochladen | **Negativfall:** Dateityp wird vor Persistenz abgelehnt. |
| `/admin/operations/world-check` | Check ausführen | Keine Integritätsverletzung. |

---

## Phase 3 – Artikel und Revisionen

### Inhalt

- Tiptap Editor
- statische Artikelvorlage je Entity Type
- explizites Speichern
- Dirty State
- Optimistic Concurrency
- vollständige Revisionen
- Revision Restore
- Inline Images und Asset-Referenzen

### Exit Gate

- neue Entities erhalten die aktuelle Type-Vorlage genau einmal, bestehende Artikel bleiben bei Vorlagenänderungen unverändert,
- jeder Save erzeugt exakt eine Revision,
- Konflikte überschreiben nichts still,
- Revision Restore ist auditiert,
- aktuelle und revisionsbezogene Assets bleiben gültig.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| Entity-Type-Seite → Artikelvorlage | Statisches Gerüst mit Überschriften speichern; danach neue Entity dieses Types anlegen | Neuer Artikel enthält eine Kopie der Vorlage mit `revision_no = 0`. |
| Entity-Type-Seite → Artikelvorlage | Vorlage ändern; bestehenden und danach einen neuen Artikel öffnen | Bestehender Artikel bleibt unverändert; nur die neue Entity erhält die neue Vorlage. |
| Entity-Type-Seite → Artikelvorlage | Ausführbaren oder unbekannten Editor-Node einschleusen | **Negativfall:** Save wird abgelehnt; Plaintext wie `{{name}}` bleibt lediglich statischer Text. |
| Entity-Artikel | Text und Inline-Bild einfügen, speichern | Speicherstatus „gespeichert“, Revision 1 und gültige Asset-Referenzen. |
| Revisions-Tab | Zweimal ändern und speichern | Revisionen 1–3 sind getrennt lesbar. |
| Revisions-Tab | Revision 1 wiederherstellen | Neuer aktueller Stand entspricht Revision 1; Restore erzeugt eine neue Revision und Audit-Eintrag. |
| Dieselbe Entity in zwei Browser-Tabs | In Tab A speichern, danach abweichenden Stand in Tab B speichern | **Negativfall:** Tab B erhält `409 Conflict`; kein stilles Überschreiben. |
| Editor mit ungespeicherten Änderungen | Interne Route wechseln | Warnung erlaubt Bleiben oder bewusstes Verwerfen. |
| Editor | Bild entfernen, speichern, alte Revision öffnen | Bild bleibt in der alten Revision abrufbar; Asset ist `retained`. |
| Editor | Defektes/umbenanntes Bild als Upload einschleusen | **Negativfall:** Verarbeitung schlägt fehl, kein persistenter Artikelverweis entsteht. |
| `/admin/operations/world-check` | Check ausführen | Dokument-, Revisions- und Asset-Referenzen sind konsistent. |

---

## Phase 4 – Links, Taxonomie, Suche und Schreib-Workflow

### Inhalt

- aktive `@`-Linkvorschläge
- Quick Create aus Editor
- dynamische und bewusste Linktexte
- Backlinks
- Kategorien/Tags
- FTS/Trigram-Suche mit synchronem SearchProjectionService
- vollständige Search-Source-Command-Matrix
- Command Palette `Ctrl/Cmd+K`
- Entity Merge
- Cursor-Pagination
- Benchmarkgenerator

### Exit Gate

- Links überleben Umbenennungen korrekt,
- Fließtext wird nicht automatisch verlinkt,
- Merge bewahrt Links, Relations und Aliase,
- Suche und Schnellwechsler funktionieren auf Benchmarkdaten,
- Benchmarkdaten und Suchprojektion bestehen den vollständigen World Check mit Exit 0.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| Artikel-Editor | `@` tippen und vorhandene Entity auswählen | Vorschlagsliste erscheint nur während der aktiven Linkaktion. |
| Artikel-Editor | `@Neue Station` wählen und „neu anlegen“ ausführen | Quick-Create-Dialog erstellt Entity und fügt Link ein. |
| Ziel-Entity | Namen ändern; Quellartikel neu öffnen | Link ohne Override zeigt den neuen Namen. |
| Quellartikel | Bewussten Linktext „die alte Hauptstadt“ setzen; Ziel erneut umbenennen | Override bleibt unverändert und Link funktioniert. |
| Artikel-Editor | Namen einer bestehenden Entity als normalen Fließtext einfügen und speichern | **Negativfall:** Es entsteht kein automatischer Link und kein Backlink. |
| Beliebige Seite | `Ctrl/Cmd+K` drücken, Alias suchen, Treffer öffnen | Schnellwechsler findet Alias und navigiert zur Entity. |
| Entity-Liste | Duplicate und Survivor auswählen, Merge-Vorschau prüfen und ausführen | Tags/Aliase/Links werden vereinigt; alte ID leitet um. |
| Merge-Vorschau | Zwei Entities mit kollidierenden Relations wählen | **Negativfall:** Merge bleibt blockiert, bis der Konflikt aufgelöst wird. |
| Suche | Akzentvariante und Tippfehler eines Namens suchen | `unaccent`/Trigram liefern nachvollziehbare Treffer. |
| Suche | Durch mehrere Seiten navigieren und zurückkehren | Cursor-Pagination erzeugt keine Duplikate oder Lücken. |
| `/admin/operations/world-check` | Check ausführen | Backlinks und Suchindex stimmen mit dem Bestand überein. |

---
## Phase 5 – Temporaler Relation Kernel

### Inhalt

- System- und Custom Relation Types
- gerichtete und symmetrische Relations
- `BIGINT`-Zeitintervalle mit `valid_from_kind`, `valid_to_kind` und `known_active_at_order`
- GiST-Exclusion Constraints
- World-weite Advisory Locks
- `SERIALIZABLE`-Retry-Policy
- Always-on DB-Trigger für Guard/Kanonisierung sowie bedingte Cycle-Trigger mit Material-Change-`WHEN`
- interner Relation-Bulk-Pfad mit set-basierter Abschlussvalidierung und Audit
- `constraint_profile`-Propagation per `ON UPDATE CASCADE`
- inverse Lesedarstellung
- Audit

### Exit Gate

- alle fünfzehn Relation-Invarianten besitzen grüne Tests und die in Phase 5 fälligen Enforcement-Removal-Artefakte,
- temporale Zyklen werden fail-closed verhindert,
- symmetrische und zeitliche Duplikate werden datenbankseitig verhindert,
- parallele Writes erhalten die Invarianten.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| Entity → Relations | `PARENT_OF` zwischen zwei Characters anlegen | Relation erscheint vorwärts und invers, aber nur einmal im Datensatz. |
| Entity → Relations | Zweiten Parent für dasselbe Kind anlegen | Mehrere Eltern werden akzeptiert. |
| Relation-Dialog | Source und Target identisch wählen | **Negativfall:** Self Relation wird abgelehnt. |
| Org-Testdaten | A `REPORTS_TO` B und B `REPORTS_TO` C anlegen; danach C `REPORTS_TO` A im überlappenden Zeitraum | **Negativfall:** Zyklus wird mit verständlichem Zeitraum abgelehnt. |
| Family-Testdaten | A Parent von B, B Parent von C; danach C Parent von A im gemeinsamen Zeitraum | **Negativfall:** temporaler Parent-Zyklus wird abgelehnt. |
| Diplomatie-Testdaten | A `ALLIED_WITH` B anlegen; anschließend B `ALLIED_WITH` A für denselben Zeitraum | **Negativfall:** kanonisches symmetrisches Duplikat wird abgelehnt. |
| Reporting-Testdaten | A berichtet im Zeitraum 100–200 an B; überlappend 150–250 an C anlegen | **Negativfall:** `single_active_target` verhindert die Überlappung. |
| Reporting-Testdaten | A berichtet 100–200 an B und 200–300 an C | Nicht überlappende Historie wird akzeptiert. |
| Relation-Dialog | „Beginn unbekannt“, „Ende unbegrenzt“ und `known_active_at_order = aktueller World-Tick` speichern; aktuellen und früheren Tick öffnen | Am Belegtick erscheint die Edge durchgezogen als `definite`; vor dem Belegtick gestrichelt als `possible`. Unbekannter Beginn wird nicht als unbekanntes Ende behandelt. |
| Relation-Dialog | „Beginn unbegrenzt“, „Ende unbekannt“ mit Belegtick speichern | Bis einschließlich Belegtick `definite`, danach `possible`; alle neun Grenzkombinationen sind auswählbar. |
| Relation-Type-Seite | Profil `none` bei überlappenden Bestandsrelations auf `single_active_target` ändern | **Negativfall:** 409 mit Konfliktliste; Type und Relations bleiben unverändert. |
| Relation-Type-Seite | Konflikte beseitigen und Profilwechsel erneut ausführen | Profil wird atomar auf alle Bestandsrelations propagiert; World Check bleibt Exit 0. |
| Relation-Type-Seite | Profil eines großen Types ändern, ohne Endpunkte oder Zeitgrenzen zu ändern | Profil propagiert; Instrumentierungsbericht zeigt genau eine set-basierte Zyklusprüfung und keine rekursive CTE je Relation. |
| Entity-Merge-Test | Merge mit vielen Relations ausführen | Interner Bulk-Lauf ist im Audit sichtbar, validiert genau einmal vor Commit und hinterlässt World Check Exit 0. |
| Zwei Browser-Tabs | Gleichzeitig Relations anlegen, die zusammen einen Zyklus bilden würden | Genau ein Save gelingt; der zweite erhält `409 RELATION_WOULD_CREATE_CYCLE`. |
| Relationsansicht | Symmetrische Relation öffnen | Keine fachliche Source-/Target-Richtung und keine Pfeilspitze. |
| `/admin/operations/world-check` | Check ausführen | Keine Zyklen, Duplikate, World-Verstöße oder Cardinality-Verstöße. |

---

## Phase 6 – GraphWorkspace und Relationship Graph

### Inhalt

- deterministische Graph Projection API
- React Flow Workspace
- ELK Worker
- Entity und Relation Inspector
- Sidepanel-Minigraph
- direkte Relationserstellung
- Saved Views mit Query/pinned/excluded/overrides
- Zeitcontroller
- Layoutpersistenz

### Exit Gate

- Graphdaten stammen ausschließlich aus Entity/Relation/Link-Modell,
- Saved Views rekonstruieren sich deterministisch,
- Canvas-Aktionen verletzen keine Domain-Regel,
- Benchmarks für 150/500 Nodes sind dokumentiert.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `/worlds/<id>/graphs/new` | Relationship Graph mit Root und Depth 2 anlegen | Begrenzte Projection erscheint; kein Full-World-Load. |
| Graph | Node anklicken | Entity Inspector öffnet mit Overview, Relations, Backlinks und Neighbourhood. |
| Inspector → Neighbourhood | Minigraph prüfen | Höchstens 20 Nodes, keine Edit-Handles. |
| Graph | Edge anklicken und Relation bearbeiten | Relation Inspector speichert über Domain Command. |
| Graph | Verbindung ziehen, Dialog abbrechen | **Negativfall:** Weder Relation noch Edge wird gespeichert. |
| Graph | Query-Treffer „aus Ansicht entfernen“ | Entity landet in Exclusion-Liste; Entity-Seite bleibt erreichbar. |
| Graph | Entity pinnen, verschieben, neu laden | Position und Pin bleiben erhalten. |
| Saved View | Datenbestand um einen neuen Query-Treffer erweitern, View erneut öffnen | Neuer Treffer erscheint deterministisch; bestehende Overrides bleiben. |
| Graph | Dieselbe Query zweimal mit gleichem Zeitstand öffnen | Node-/Edge-Reihenfolge und Abschneidung sind identisch. |
| Graph | Continuation nach Änderung des Filters verwenden | **Negativfall:** Cursor wird wegen Query-Hash-Mismatch abgelehnt. |
| `/admin/operations/world-check` | Check ausführen | Saved-View-Mitgliedschaften und Layoutreferenzen sind konsistent. |

---

## Phase 7 – Spezialisierte Graphansichten

### Inhalt

- Family Graph
- Diplomacy Web
- Organization Chart
- Crew/Fleet Graph
- System Hierarchy Graph
- gemeinsame View Definitions

### Exit Gate

- eine Relation erscheint ohne Datenkopie in allen passenden Views,
- historische Zustände funktionieren,
- keine Spezialansicht besitzt eigene Relationstabellen.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `/family/<characterId>` | Vorfahren, Nachfahren und Partner anzeigen | Layered Tree verwendet dieselben Relations wie Entity-Seite. |
| Family Graph | Relation direkt anlegen | Neue Relation erscheint sofort im Entity Inspector und Relationship Graph. |
| Diplomacy View | Zeitstand vor und nach Ende einer Allianz wählen | Edge erscheint nur im gültigen Zeitraum. |
| Diplomacy View | Rumored/Disputed Filter umschalten | Epistemischer Status wird korrekt gefiltert, nicht mit Historie verwechselt. |
| Organization Chart | Reporting-Hierarchie öffnen | Layered Layout und historische Besetzung stimmen. |
| Organization Chart | Einen bestehenden Zyklus über Canvas erzeugen | **Negativfall:** Domain Command lehnt ab; Canvas rollt visuell zurück. |
| Crew/Fleet Graph | Schiff als Root, zwei Zeitstände wählen | Frühere und aktuelle Crew werden korrekt unterschieden. |
| System Hierarchy | System, Stern, Planet und Mond darstellen | `PART_OF`/`ORBITS` bilden Hierarchie, keine Physiksimulation. |
| Graph-Auswahl | Nicht freigegebenen Kind `technology_dependency` anfordern | **Negativfall:** UI bietet ihn nicht an; API lehnt unbekannten Kind ab. |
| `/admin/operations/world-check` | Check ausführen | Keine Spezialtabelle oder inkonsistente Projection. |

---

## Phase 8 – Timeline und historische Navigation

### Inhalt

- Event Details
- `BIGINT`-Encoder
- alle Precision-Modi
- globale und gespeicherte Timelines
- Teilnehmer/Orte über Relations
- Sprung zu Graphzeitstand

### Exit Gate

- alle Precision-Modi filtern und rendern normgerecht,
- Event erscheint in Artikel, Timeline und Graph,
- gleiche Zeitabfrage ist reproduzierbar.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| Event-Entity | Exaktes Event mit Start/Ende anlegen | Timeline zeigt exakte Dauer. |
| Event-Entity | Approximate mit Unsicherheit anlegen | Anzeige enthält „ca.“ und Filter nutzt erweiterten Bereich. |
| Event-Entity | Range, Before, After und Unknown anlegen | Jede Precision wird sichtbar unterschiedlich dargestellt; Unknown steht unter „Undatiert“. |
| Event-Entity | `end_order <= start_order` speichern | **Negativfall:** Server lehnt ungültiges Intervall ab. |
| Event-Entity | Fließkomma-Order über vorbereiteten Testdialog eingeben | **Negativfall:** nicht-ganzzahliger Wert wird abgelehnt. |
| Timeline | Bereich wählen, der nur Unsicherheitsintervall schneidet | Approximate/Range Event erscheint gemäß Intervallüberlappung. |
| Timeline | Event öffnen und zu beteiligter Entity/Ort springen | Relations navigieren korrekt. |
| Timeline | „Graph zu diesem Zeitpunkt“ öffnen | Graph nutzt denselben `ChronologyOrder`. |
| Timeline | Dieselbe Abfrage neu laden | Reihenfolge ist stabil; Gleichstände werden über UUID aufgelöst. |
| `/admin/operations/world-check` | Check ausführen | Chronologieintervalle und Precision-Kombinationen sind gültig. |

---

## Phase 9 – Bildkarten und Stellar Networks

### Inhalt

- Rasterkarten und normalisierte Marker
- Markerfilter
- abstrakte Stellar Map
- Route Editor
- Route Properties und Historie
- Position Persistence

### Exit Gate

- Entities können auf mehreren Karten platziert werden,
- Marker bleiben stabil,
- Routen sind semantische Relations,
- historische Routen werden korrekt gefiltert.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `/maps/new` | JPEG/PNG/WebP als Rasterkarte hochladen | Karte lädt, zoomt und nutzt geschützte Assets. |
| Map | Entity Marker setzen, verschieben, neu laden | Normalisierte Position bleibt identisch. |
| Map | Notizmarker setzen | Marker existiert ohne Entity und ohne automatische Relation. |
| Map | Entity Marker setzen und prüfen | **Negativfall:** Es entsteht nicht automatisch `LOCATED_IN`. |
| `/stellar/new` | Zwei Systeme platzieren und FTL-Route erstellen | Route ist semantische Relation und im Relationship Graph sichtbar. |
| Stellar Map | Route mit zeitlichem Ende versehen und Zeitstand wechseln | Route wird historisch korrekt ein-/ausgeblendet. |
| Stellar Map | Umgekehrtes symmetrisches Route-Duplikat im selben Zeitraum anlegen | **Negativfall:** Constraint lehnt ab. |
| Stellar Map | Manuelle Reisezeit eingeben | Wert wird als Lore-Property gespeichert; keine automatische Berechnung. |
| Map Upload | PDF/SVG als Karte wählen | **Negativfall:** Upload wird abgelehnt. |
| `/admin/operations/world-check` | Check ausführen | Marker, Routen, Assets und Positionen sind konsistent. |

---

## Phase 10 – Whiteboards und Relationship Boards

### Inhalt

- Named Boards
- Entity Cards
- Notes und Frames
- Drag/Resize/Lock/Z-Order
- Semantic Edges
- Visual-only Connectors
- Saved Positions

### Exit Gate

- Nutzer wählt beim Verbinden explizit semantic oder visual-only,
- Visual-only beeinflusst keine Relations/Backlinks/Graphen,
- Board-Entfernung verändert keine Entity.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `/boards/new` | Board erstellen, Entity Cards und Notes hinzufügen | Alle Elemente werden gespeichert. |
| Board | Frame anlegen, Elemente verschieben und neu laden | Layout und Z-Order bleiben erhalten. |
| Board | Node sperren und ziehen | **Negativfall:** gesperrter Node bewegt sich nicht. |
| Board | Zwei Entities verbinden und „neue semantische Relation“ wählen | Relation-Dialog validiert und Relationship Graph zeigt die Relation. |
| Board | Zwei Entities verbinden und „nur visueller Connector“ wählen | Connector erscheint nur im Board. |
| Relationship Graph | Nach dem Visual-only-Schritt öffnen | **Negativfall:** visueller Connector erscheint weder als Relation noch als Backlink. |
| Board | Entity Card aus Board entfernen | Entity bleibt in Suche und Detailseite vorhanden. |
| Board | Verbindung ziehen und Dialog schließen | **Negativfall:** keine Edge wird gespeichert. |
| Board | Visual-only Edge anklicken | Nur Board-Label/Style, kein Relation Inspector. |
| `/admin/operations/world-check` | Check ausführen | Visual-only Edges besitzen keine Relation-ID; alle Boardreferenzen sind gültig. |

---

## Phase 11 – Verwerfbare Testwelt

### Zweck

Alle Produktmodule sind implementiert, aber `v1.0.0` ist noch nicht getaggt. Die Testwelt ist ausdrücklich nicht die spätere Arbeitswelt und wird nach der Abnahme archiviert. Dadurch werden Produktannahmen vor Beginn der echten World geprüft.

### Mindestbestand

- 25 Characters
- 20 Places
- 10 Organizations
- 10 Events
- 10 Vehicles
- 5 Species
- 5 Cultures
- 5 Technologies
- 5 Objects
- 5 Concepts
- mindestens 250 semantische Relations
- mindestens 150 interne Links
- mindestens 20 historische Relationsintervalle
- mindestens 2 Bildkarten
- 1 Stellar Map
- 3 Whiteboards
- alle sieben Graph View Kinds
- mindestens 3 kontrollierte Entity Merges
- mindestens 5 Entity Types mit statischen Artikelvorlagen und je zwei daraus erzeugten Entities

Mindestens 30 Entities werden manuell über normale UI-/Quick-Create-Workflows angelegt oder wesentlich bearbeitet; der Rest darf aus einem fest dokumentierten Test-Seed stammen.

### Exit Gate

- alle Kernworkflows wurden praktisch verwendet,
- keine offene Blocker-/High-Severity-Abweichung,
- erkannte Produktprobleme sind behoben und erneut abgenommen,
- Testwelt kann archiviert werden, ohne die spätere echte World zu beeinflussen.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| `/worlds/new` | World „V1 Disposable Acceptance“ anlegen | Deutlich als Testwelt markiert. |
| Entity Browser/Editor | Mindestverteilung und 30 manuelle Entities erfüllen | Zählerbericht bestätigt Typen und manuelle Workflows. |
| Relation/Graph/Timeline/Map/Board | Mindestmengen erfüllen | Operations-Dashboard zeigt Soll/Ist. |
| Editor/Command Palette | Quick Create, `@`-Links und Sprungnavigation wiederholt verwenden | Kein Workflow-Blocker; Ergebnisse sind konsistent. |
| Entity Types/Editor | Fünf Vorlagen ändern und danach neue sowie bestehende Entities vergleichen | Nur neu angelegte Entities übernehmen den jeweils aktuellen Vorlagenstand. |
| Entity Merge | Drei Merges mit mindestens einem zunächst blockierten Konflikt durchführen | Konflikte werden kontrolliert aufgelöst, keine Daten gehen still verloren. |
| Relations | **Negativfall:** Zyklus, symmetrisches Duplikat und Single-Target-Overlap erneut versuchen | Alle drei Writes werden abgelehnt. |
| Zwei Browser-Tabs | **Negativfall:** konkurrierenden Artikelsave ausführen | 409 und konfliktbewusste UI. |
| Whiteboard/Relationship Graph | **Negativfall:** Visual-only Connector prüfen | Connector bleibt ausschließlich im Board. |
| `/admin/operations/world-check` | Vollständigen Check ausführen | Exit 0; lesbarer Report wird als Release-Artefakt gespeichert. |
| Testwelt-Einstellungen | Testwelt archivieren | Echte spätere World-Liste bleibt leer; Restore der Testwelt ist möglich. |

---

## Phase 12 – Release Hardening

### Inhalt

- vollständige E2E-, Security- und Accessibility-Suite
- CSP/Headers/Rate Limits
- Performancebericht
- Migration Upgrade Test
- Backup/Restore, Lease-Heartbeat, Hard-Abbruch-Recovery und Off-host-Kopie
- Operations Runbooks
- Release Notes
- frische Installation
- `v1.0.0`-Gate

### Exit Gate

Alle Punkte aus Kapitel 20 sind belegt, keine Blocker/High-Severity-Defekte sind offen, Testwelt-Abnahme und Restore-Test sind grün.

### Manuelle Abnahme

| URL öffnen | Aktion | Erwartetes Ergebnis |
|---|---|---|
| Frische Installations-URL | Setup nach Runbook durchführen | Reproduzierbarer Start ohne manuelle Datenbankeingriffe. |
| `/admin/operations/world-check` | Check auf frischer und restaurierter Instanz ausführen | Beide Reports Exit 0. |
| `/admin/operations/backups` | Verschlüsseltes Backup starten; währenddessen einen bearbeiteten Artikel speichern | **Negativfall:** Save erhält 503 `SYSTEM_MAINTENANCE_READ_ONLY`; vollständiger Draft bleibt sichtbar und in IndexedDB erhalten. Nach Backup-Ende lässt er sich ohne Datenverlust speichern. |
| `/admin/operations/backups` | Backup starten, bearbeiteten Artikel offen lassen und den Backup-Prozess hart abbrechen | **Negativfall:** Kein gültiger Restore-Punkt wird veröffentlicht. Spätestens fünf Minuten nach letztem Heartbeat ist die App ohne DB-Eingriff wieder schreibfähig; Audit meldet `MAINTENANCE_LEASE_EXPIRED`, und der Draft bleibt erhalten. |
| Terminal laut Runbook | `docker compose run --rm migrate pnpm maintenance:recover` nach abgelaufener Test-Lease ausführen | Ein einzelner Befehl markiert den Lauf fehlgeschlagen, verwirft temporäre Artefakte und bestätigt die Schreibfreigabe. |
| `/admin/operations/backups` | Verschlüsseltes Backup ohne parallelen Write abschließen | Uploads zuerst, danach Dump, Manifest, Age-Verschlüsselung und Restic-SFTP-Kopie. |
| Restore-UI/Runbook | Bundle mit falschem Age-Key öffnen | **Negativfall:** Restore bricht vor Datenänderung ab. |
| Restore-UI/Runbook | Manifest eines Testbundles manipulieren | **Negativfall:** Hashprüfung lehnt Bundle ab. |
| Migration-Fixture | Fehlerhafte Migration starten | **Negativfall:** App startet nicht; Readiness bleibt 503. |
| World Export | Export starten und Warntext lesen | UI bezeichnet Export ausdrücklich als nicht wiederherstellbar und nicht als Backup. |
| Responsive Ansichten | Kernseiten auf 360 px und Tablet testen | CRUD/Editor mobil nutzbar; komplexe Canvas-Bearbeitung wird korrekt begrenzt. |
| Performance-Report | 20k/100k/250k-Seed und Browsergraphen ausführen | Bericht enthält Hardware, Seed, P50/P95, Dataset-ID sowie den verknüpften vollständigen World Check mit Exit 0 und sauberem Schema-Fingerabdruck. |
| GitHub Release PR | Required Checks und `phase-acceptance` prüfen | Alle Checks grün; Owner-Freigabe ist erforderlich. |
| GitHub Tags | `v1.0.0` nach Freigabe erstellen | Tag verweist auf abgenommenen Commit und Release-Artefakte. |

---
# 17. Exakter MVP-Scope für v1.0

## 17.1 Installation und Auth

Enthalten:

- Docker Compose mit `db`, `migrate`, `app`, `caddy`
- Node.js 24 LTS, PostgreSQL 18, Better Auth 1.x; konkrete Patchstände ausschließlich gepinnt in Lockfile und Image-Digests
- ein lokaler Nutzer
- Passwort, TOTP und Backup Codes
- kein öffentliches Sign-up
- CLI-basierter Recovery Flow
- Health und Readiness
- Schema-Kompatibilitätscheck
- strukturierte Logs

Nicht enthalten:

- SMTP
- E-Mail-Reset
- OAuth
- mehrere Nutzer
- Rollen und Rechte
- Collaboration

## 17.2 Worlds

Enthalten:

- mehrere getrennte Worlds
- Anlegen, auswählen, umbenennen, archivieren, wiederherstellen
- `current_time_order`
- Core- oder Sci-Fi-Preset
- vollständige World-Isolation
- Diagnose-/Portability-Export mit Schema-Version

Nicht enthalten:

- Cross-World Relations
- gemeinsame Entities
- World Cloning
- restorable JSON-Import

## 17.3 Entity Types und Entities

Enthalten:

- zehn feste Entity Classes
- Core- und Sci-Fi-Type-Preset
- eigener Type Builder
- optionale statische Artikelvorlage je Entity Type
- die zehn festgelegten Field Kinds
- serverseitige Konfigurations- und Wertvalidierung
- Status, Aliase, Summary und Custom Fields
- Archive/Restore
- Entity Merge
- begrenzte Bulk Actions
- Cover Image
- Artikelvorlage wird nur bei Entity-Erstellung kopiert und nie rückwirkend angewendet

Nicht enthalten:

- frei erstellbare Entity Classes
- Entity Reference Fields
- Formeln, Scripts oder Custom Code
- ungültig markierte Bestandsdaten
- Hard Delete

## 17.4 Artikel-Editor

Enthalten:

- genau ein Hauptartikel je Entity
- statische Type-Vorlage ohne Variablen, Logik oder Ausführung
- Headings, Bold, Italic, Listen, Quotes, Code Block, Horizontal Rule
- externe Links
- Entity Links
- Inline Images
- Undo/Redo während der Sitzung
- explizites Speichern
- Dirty-State-Warnung
- Optimistic Concurrency und 409-Dialog
- vollständige, unbegrenzt aufbewahrte Revisionen
- Revision Restore

Nicht enthalten:

- freistehende Artikel
- Realtime Collaboration
- Kommentare/Track Changes
- HTML-Source-Editing
- AI Writing
- automatische Artikel-Transclusion
- dynamische Artikelvorlagen mit Variablen oder Ausführung

## 17.5 Links, Backlinks, Navigation und Suche

Enthalten:

- `@`-Vorschlagsliste beim aktiven Verlinken
- Quick Create fehlender Entity aus dem Editor
- dynamischer Linktext oder bewusster Override
- Backlinks und Erwähnungszahl
- Kategorienbaum und Tags
- Command Palette mit `Ctrl/Cmd+K`
- Full-Text Search `simple`
- `unaccent`-Normalisierung
- Trigram-Fuzzy-Suche
- Filter und Cursor-Pagination

Nicht enthalten:

- automatische Entity-Erkennung in bestehendem Fließtext
- automatische Relationserstellung
- NLP-Extraktion
- Vector Search
- Saved Query Language

## 17.6 Relations und Historie

Enthalten:

- directed und symmetric Relation Types
- System- und begrenzte Custom Relation Types
- Forward/Inverse Labels
- Properties
- `BIGINT`-Zeitintervalle
- unabhängige `valid_from_kind`/`valid_to_kind`-Grenzen (`exact | unbounded | unknown`) plus `known_active_at_order`
- sichere und ausdrücklich mögliche historische Anzeige
- Exclusion Constraints
- temporale Cycle Validation
- serialisierte Relation Writes
- Audit

Kernrelationen:

### Kinship

- `PARENT_OF`
- `PARTNER_OF`
- `GUARDIAN_OF`
- `CLONE_OF`
- `CREATED_FROM`

### Diplomacy

- `ALLIED_WITH`
- `HOSTILE_TO`
- `AT_WAR_WITH`
- `VASSAL_OF`
- `TRADE_WITH`

### Organization

- `MEMBER_OF`
- `LEADS`
- `REPORTS_TO`
- `PART_OF`

### Event und Location

- `PARTICIPATED_IN`
- `OCCURRED_AT`
- `LOCATED_IN`
- `CREATED_BY`
- `OWNS`
- `RELATED_TO`

### Sci-Fi

- `ORBITS`
- `FTL_ROUTE_TO`
- `WORMHOLE_TO`
- `GATE_LINK_TO`
- `TRADE_ROUTE_TO`
- `COMM_LINK_TO`
- `ASSIGNED_TO`
- `CAPTAINS`
- `CREW_OF`
- `BUILT_BY`
- `INSTANCE_OF`
- `USES_TECHNOLOGY`
- `NATIVE_TO`
- `INHABITS`
- `CONTROLLED_BY`

## 17.7 Graph Workspace

Enthalten:

- Zoom, Pan und Selection
- Entity und Relation Inspector
- read-only Sidepanel-Minigraph
- Node Dragging
- ELK Auto Layout im Worker
- manuelle Positionen
- direkte Relationserstellung
- Filter und Zeitcontroller
- deterministische Truncation/Continuation
- Saved Views als Query/pinned/excluded/overrides
- kompakte und ausführliche Nodes

Nicht enthalten:

- 3D Graph
- Full-World-Graph
- Graph Analytics
- Community Detection
- Centrality Scores
- zweiter Renderer

## 17.8 Abschließende spezialisierte Graphen

- Relationship Graph
- Family Graph
- Diplomacy Web
- Organization Chart
- Crew/Fleet Graph
- Stellar Route Map
- System Hierarchy Graph

Keine weiteren Graph-Presets in v1.

## 17.9 Timeline

Enthalten:

- Event Entities
- einheitliche `BIGINT`-Achse
- Exact, Approximate, Range, Before, After und Unknown
- sichtbare freie Labels
- globale Timeline
- Named Timeline Views
- Teilnehmer und Orte über Relations
- Filter und Sprung zum Graphzeitstand

Nicht enthalten:

- vollständiger Fantasy Calendar Builder
- Monde und Schaltregeln
- Zeitzonen-Simulation

## 17.10 Bildkarten und Stellar Maps

Bildkarten:

- JPEG, PNG oder WebP
- Pan/Zoom
- Entity- und Notizmarker
- Icons und Filter
- normalisierte Positionen

Stellar:

- abstrakte 2D-Sternenkarte
- Place Nodes
- manuelle Positionierung
- semantische Route Relations
- Route Properties
- Zeitfilter
- Legende

Nicht enthalten:

- GIS
- Vektorkacheln
- Polygone/Territorien
- Fog of War
- Kartenzeichner
- 3D Galaxy
- Orbitalphysik
- automatische Reisezeiten oder Routenoptimierung

## 17.11 Whiteboard

Enthalten:

- Named Boards
- Entity Cards
- Notes und Frames
- Drag/Resize/Lock/Z-Order
- Semantic Relation Edges
- Visual-only Connectors
- Labels
- Zoom/Pan
- Saved Positions

Nicht enthalten:

- Freehand Pencil
- umfangreiche Shape Library
- Audio/Video
- Realtime Collaboration
- Präsentationsmodus
- Miro-Import

## 17.12 Assets

Enthalten:

- ausschließlich JPEG/PNG/WebP
- Signatur-/MIME-/Größenprüfung
- Deduplizierung pro World
- Original, 320er Thumbnail, 1280er Preview
- explizite Referenztabelle
- geschützte Auslieferung
- Status und Orphan-Bericht

Nicht enthalten:

- SVG/GIF/PDF/Audio/Video/Archive/Office
- physischer Asset-Purge
- S3/MinIO

## 17.13 Responsive Verhalten

Enthalten:

- CRUD und Editor ab 360 px
- Suche und Navigation mobil
- Graphen mobil betrachtbar
- Touch Pan/Zoom
- komplexe Canvas-Bearbeitung primär ab Tablet/Desktop

Nicht enthalten:

- native App
- vollständige Smartphone-Whiteboard-Bearbeitung
- Offline Mode

## 17.14 World Export

Der World-JSON-Export ist ein **Diagnose- und Portability-Artefakt**, kein Backup und kein Restore-Format.

Verbindlicher Warntext vor und in jedem Export:

> Dieser Export kann in v1 nicht importiert oder zur Wiederherstellung verwendet werden. Der einzige vollständige Rückweg ist ein passender PostgreSQL-Dump zusammen mit dem zugehörigen Upload-Archiv und Manifest.

Der Export darf Entities, Types, Relations, Artikel, Taxonomie und Asset-Metadaten enthalten, aber keine Garantie auf vollständige Dateibytes oder importierbare Reihenfolge geben. Es existiert kein Import-Endpunkt und kein Import-CLI-Befehl.

## 17.15 Backup und Restore

### Backup-Reihenfolge

1. globalen Backup-Lock erwerben,
2. `backup_runs`-Datensatz mit Status `running` erzeugen,
3. App mit einer fünfminütigen Wartungs-Lease in read-only setzen,
4. Heartbeat alle 30 Sekunden starten,
5. aktive Writes auslaufen lassen; neue Writes erhalten 503 `SYSTEM_MAINTENANCE_READ_ONLY`,
6. World Check ausführen; bei Exit 1 oder 2 abbrechen,
7. Upload-Volume zuerst in ein eindeutiges temporäres Archiv schreiben,
8. PostgreSQL danach mit `pg_dump --format=custom` sichern,
9. Manifest mit App-Version, Schema-Version, Timestamp, Dateiliste, Größen und SHA-256 erzeugen,
10. Archiv und Dump gegen Manifest prüfen,
11. Bundle mit `age` an den konfigurierten öffentlichen Empfängerschlüssel verschlüsseln,
12. finalisiertes Bundle atomar in lokales Backup-Ziel verschieben,
13. mit `restic` über SFTP auf separaten Host kopieren,
14. erst nach bestätigter lokaler und Off-host-Kopie `backup_runs.status = succeeded` setzen,
15. Retention anwenden,
16. Heartbeat stoppen und Wartungs-Lease regulär beenden.

Die Reihenfolge Uploads → Dump stellt selbst ohne Änderungssperre höchstens verwaiste Dateien, aber keine DB-Referenz auf eine noch nicht gesicherte Datei her. Der Wartungsmodus verhindert zusätzlich neue Writes. Abgewiesene Editor-Saves bleiben vollständig als IndexedDB-Draft erhalten.

### Lease und Heartbeat

- Lease-Dauer: exakt fünf Minuten.
- Heartbeat-Intervall: exakt 30 Sekunden.
- Jede Verlängerung aktualisiert `maintenance_heartbeat_at` und `maintenance_lease_expires_at` atomar.
- Eine abgelaufene Lease blockiert keine Writes mehr.
- Der erste App-Start, Readiness-Check oder Write nach Ablauf führt `expire_maintenance_lease_fn()` aus.
- Der Ablauf markiert den Backup-Lauf als fehlgeschlagen und schreibt Audit sowie Operations-Warnung.
- Die Anwendungsrolle darf Lease-Felder weder setzen noch verlängern.

### Fehler-, Abbruch- und Veröffentlichungsverhalten

- Jeder Lauf schreibt zunächst in ein eindeutiges temporäres Verzeichnis.
- Schlägt irgendein Schritt fehl oder endet der Prozess hart, wird kein `latest`-Pointer aktualisiert.
- Ein Lauf mit abgelaufener Lease gilt als `failed`, nie als `succeeded`.
- Unvollständige oder nicht vollständig replizierte Bundles gelten als ungültig und werden nicht als Wiederherstellungspunkt angezeigt.
- Temporäre Artefakte eines unterbrochenen Laufs werden beim nächsten Backup-Start, App-Start oder `maintenance:recover` verworfen.
- `expected_end_at` wird aus dem gleitenden Median der letzten zehn erfolgreichen Läufe geschätzt; ohne Historie gilt ein konservativer konfigurierter Startwert.
- Das Ende oder Ablaufen der Lease löscht keinen Browser-Draft; nur ein erfolgreicher Save oder ausdrückliches Verwerfen entfernt ihn.
- Ein Fehler erzeugt Audit, sichtbare Admin-Warnung und nicht-null Exit Code.

Ein unterbrochener Lauf kann nicht nachträglich durch das bloße Vorhandensein von Dateien als gültig gelten. Veröffentlichung benötigt atomaren Statuswechsel nach Manifestprüfung, Age-Verschlüsselung und bestätigter Off-host-Kopie.

### Notausstieg

Das Operations-Runbook enthält genau diesen einzelnen Befehl:

```bash
docker compose run --rm migrate pnpm maintenance:recover
```

Er funktioniert ohne SQL-Kenntnisse. Er gibt ausschließlich eine abgelaufene Lease frei, markiert den zugehörigen Lauf fehlgeschlagen, entfernt temporäre Artefakte und zeigt anschließend den Wartungs- und Schreibstatus an. Bei noch gültiger Lease bricht er ohne Änderung mit verständlichem Hinweis ab.

### Verschlüsselung

- Jedes finale Bundle ist `age`-verschlüsselt.
- Der private Age-Schlüssel liegt offline außerhalb des App-Hosts.
- Unverschlüsselte temporäre Dateien besitzen restriktive Dateirechte und werden nach Erfolg, Fehler oder Recovery gelöscht.

### Zweiter Aufbewahrungsort

Die zweite Kopie liegt in einem `restic`-Repository über SFTP auf einem separaten Host. Ein Backup gilt erst als erfolgreich, wenn lokale und Off-host-Kopie bestätigt sind.

### Aufbewahrung

- 14 tägliche Backups
- 8 wöchentliche Backups
- 12 monatliche Backups
- zusätzlich ein unveränderter Pre-Migration-Snapshot bis zur erfolgreichen nächsten Release-Abnahme

### Restore

1. leere, isolierte Zielvolumes bereitstellen,
2. Age-Entschlüsselung,
3. Manifest und SHA-256 prüfen,
4. `backup_runs.status = succeeded` und Off-host-Bestätigung prüfen,
5. Upload-Archiv wiederherstellen,
6. PostgreSQL-Dump wiederherstellen,
7. passende App-Version starten,
8. Schema-Kompatibilität prüfen,
9. vollständigen World Check ausführen,
10. erst danach Zielinstanz freigeben.

Ein monatlicher Restore-Test und ein Restore-Test vor jedem Release sind Pflicht.

# 18. Security-Mindestumfang

- keine öffentliche Registrierung
- lokaler Admin-Bootstrap
- TOTP nach Ersteinrichtung verpflichtend für externen Betrieb
- sichere, HttpOnly, SameSite Session Cookies
- Auth Rate Limiting
- explizite Trusted-Proxy-Liste
- Same-Origin und CSRF-Schutz
- Content Security Policy und Security Headers
- PostgreSQL ohne Host-Port
- Uploadgrößenlimit und Byte-Signaturprüfung
- keine SVG- oder aktiven Dateiformate
- zufällige Storage Keys
- keine direkte Storage-Freigabe
- Secrets nur über Environment/Docker Secrets
- Gitleaks Required Check
- Log-Redaction
- DB-App-Role ohne Hard-Delete-Rechte auf Domain-Tabellen
- Audit für Auth, Restore, Merge, Relation- und Type-Änderungen
- regelmäßige World Checks und Restore-Tests

---

# 19. Risiken und Trade-offs

| Risiko | Bewertung | Gegenmaßnahme |
|---|---|---|
| V1 ist sehr groß | hoch | geschlossene Scope-Liste, Phasen, Aufwandsschätzung, Testwelt |
| Produktannahmen bleiben lange ungeprüft | hoch | verwerfbare Testwelt vor `v1.0.0` |
| Projektinhaber kann Code nicht prüfen | hoch | DB-Constraints, Required Checks, benannte Tests, World Check, manuelle UI-Abnahme |
| AI-Bericht täuscht Sicherheit vor | hoch | Bericht ist nur Index; unabhängige Artefakte und Owner-Abnahme sind erforderlich |
| JSONB wird Relationenspeicher | hoch | TypeBox plus DB-Trigger gegen Entity-UUIDs |
| temporale Relation-Invarianten sind komplex | hoch | Range-Constraints, unabhängige Bound Kinds, sicherer Belegtick, bedingte DB-Trigger, Advisory Lock, SERIALIZABLE, Bulk-Abschlussprüfung, Fail closed und Removal Proof |
| World-weites Relation Lock begrenzt parallele Writes | niedrig | Single-User-v1; Integrität hat Vorrang, später messbar optimierbar |
| Unlimited Revisionen wachsen | mittel | bewusste v1-Entscheidung, Größenreport, spätere ADR |
| Assets wachsen wegen fehlendem Purge | mittel | Orphan-Status und Operations-Report; physischer Purge erst nach eigener ADR |
| React Flow wird bei großen Views langsam | mittel | begrenzte Projections, kompakte Nodes, Worker, 500/1000-Benchmark |
| Saved Views werden schwer verständlich | mittel | festes Query/pinned/excluded/override-Modell |
| 20k-Ziel ist Schätzung | mittel | kein Hard Limit; reproduzierbarer Generator und dokumentierter Bericht |
| Chronology Tick ist kein Calendar Engine | mittel | stabile Millionstel-Tag-Achse und spätere Übersetzungsschicht |
| `simple`-Suche stemmt deutsche Wörter nicht | niedrig | bewusster Schutz erfundener Namen; Trigram und Akzentnormalisierung |
| Backup hängt an Age-Key | hoch | Offline-Key, dokumentierter Recovery-Test, keine stillen Alternativen |
| Off-host SFTP ist zusätzlicher Betrieb | mittel | festes restic-Runbook und Erfolg als Backup-Gate |
| No Hard Delete erhöht Speicherbedarf | mittel | Integrität und Restore-Fähigkeit haben für v1 Vorrang |
| Better Auth/API-Änderungen | mittel | exakt gepinnte Version, kontrollierte Update-PRs, Auth-E2E |
| Post-v1-Wünsche öffnen Scope | hoch | abschließende Preset-/View-Enums und CI-Scope-Policy |

---

# 20. Definition of Done für v1.0.0

V1 gilt erst als fertig, wenn der folgende Ablauf belegt ist:

1. Repository auf leerem Host clonen.
2. Environment aus Beispiel erzeugen.
3. Stack starten; DB wird healthy, Migration endet erfolgreich, App startet danach.
4. Fehlerhafte Migration verhindert App-Start.
5. Admin anlegen und TOTP aktivieren.
6. Zweite falsche Loginserie löst Rate Limit aus.
7. Sci-Fi-Testworld und zweite World erstellen.
8. Cross-World-Referenz wird abgelehnt.
9. Custom Type „Künstliches Bewusstsein“ erstellen.
10. Für diesen Type eine statische Artikelvorlage speichern.
11. Neue Entity erhält die aktuelle Vorlage genau einmal; eine spätere Vorlagenänderung lässt bestehende Artikel unverändert.
12. Alle zehn Field Kinds validieren.
13. Entity-UUID in Custom Field wird abgelehnt.
14. Entity „Alice Verran“ erstellen.
15. Entity „ISS Horizon“ erstellen.
16. Entity „Orion Fleet“ erstellen.
17. Entity „Aralon System“ erstellen.
18. Event „Battle of Aralon“ erstellen.
19. Cover/Inline-Bild erzeugt Original und Varianten.
20. PDF/SVG-Upload wird abgelehnt.
21. Artikel speichern; genau eine Revision entsteht.
22. Zwei-Tab-Save erzeugt 409 statt Überschreibung.
23. Entity über `@` verlinken.
24. Fehlende Entity per Quick Create anlegen und verlinken.
25. Plain Text erzeugt keinen automatischen Link.
26. Rename aktualisiert dynamischen Linktext; Override bleibt.
27. Backlink erscheint korrekt.
28. Command Palette findet Name und Alias.
29. Kategorien, Tags und Bulk Action funktionieren.
30. Drei Entities werden kontrolliert gemerged; Konflikt blockiert bis Auflösung.
31. `PARENT_OF` erscheint vorwärts/invers ohne zweite Zeile.
32. Mehrere Eltern werden akzeptiert.
33. Parent-Zyklus wird abgelehnt.
34. Reporting-Zyklus wird abgelehnt.
35. Überlappendes `single_active_target` wird abgelehnt.
36. Nicht überlappende Reporting-Historie wird akzeptiert.
37. Relation mit unbekanntem Beginn und unbegrenztem Ende ist am `known_active_at_order` sicher `definite` und davor ausdrücklich `possible`.
38. Konservativer möglicher Zeitraum verhindert einen potenziellen Zyklus oder Single-Target-Konflikt.
39. Constraint-Profile-Wechsel mit Konflikt wird atomar abgelehnt; nach Konfliktbereinigung propagiert `ON UPDATE CASCADE` vollständig.
40. Symmetrische Relation kann nicht in beiden Richtungen doppelt angelegt werden.
41. Parallele Relation Writes erhalten die Invarianten.
42. Relationship Graph ist begrenzt und deterministisch.
43. Node öffnet Entity Inspector und read-only Minigraph.
44. Relation kann im Graphen bewusst erstellt werden.
45. Abgebrochener Relation-Dialog speichert nichts.
46. Entfernen aus Saved View löscht keine Entity.
47. Neue Query-Treffer erscheinen deterministisch; Exclusions bleiben.
48. Family Graph funktioniert.
49. Diplomacy Web zeigt zwei historische Zeitstände.
50. Organization Chart funktioniert und blockiert Zyklus.
51. Crew/Fleet Graph zeigt frühere und aktuelle Besetzung.
52. System Hierarchy zeigt Place-Hierarchie ohne Physiksimulation.
53. Exact/Approximate/Range/Before/After/Unknown Events funktionieren.
54. Ungültige oder Fließkomma-Orders werden abgelehnt.
55. Timeline öffnet Graph mit demselben Zeitstand.
56. Rasterkarte mit Marker bleibt nach Reload stabil.
57. Marker erzeugt nicht automatisch `LOCATED_IN`.
58. Stellar Map und historische Route funktionieren.
59. Whiteboard speichert Cards, Notes, Frames und Layout.
60. Visual-only Connector erscheint nicht im Relationship Graph oder Backlink.
61. Semantic Board Edge verwendet einen Relation Command.
62. Entity archivieren und mit derselben ID wiederherstellen.
63. Domain Hard Delete ist weder in UI noch API verfügbar.
64. World Export zeigt unübersehbar „nicht wiederherstellbar / kein Backup“.
65. World Check findet auf sauberem Bestand weder Datenfehler noch eine Schema-Fingerprint-Differenz.
66. Jede absichtliche World-Check-Fehlerfixture wird erkannt.
67. World Check erkennt einen entfernten erwarteten Constraint, Trigger, Index, Enumwert, Extensioneintrag oder ein falsches Rollenrecht.
68. Für WLD-01, ENT-04, DOC-01, DOC-07, AST-04, OPS-11, OPS-12, OPS-14 und REL-01 bis REL-20 liegt ein gültiges Enforcement-Removal-Artefakt vor.
69. Testwelt mit mindestens 100 Entities, 250 Relations und 150 Links wird abgenommen.
70. Testwelt wird danach archiviert; echte Arbeitsworld bleibt unbegonnen.
71. Benchmarkgenerator erzeugt reproduzierbar 20k/100k/250k und besteht danach den vollständigen World Check mit Exit 0.
72. 500 Nodes/1.000 Edges und Depth-3-Dichte werden dokumentiert getestet.
73. Backup setzt eine heartbeat-erneuerte Wartungs-Lease, liefert bei parallelem Save 503 mit erhaltenem IndexedDB-Draft, archiviert Uploads vor Dump und erzeugt Manifest.
74. Ein hart abgebrochener Backup-Lauf veröffentlicht keinen Restore-Punkt; die Lease läuft spätestens nach fünf Minuten aus, Writes werden automatisch freigegeben und der Vorfall wird auditiert.
75. `schema-register-linkage` beweist für jede DB-gestützte Regel den Pfad vom Registerobjekt zur Erwartungsliste; der World Check beweist anschließend die Live-Definition.
76. Vor `v1.0.0` liegen alle laut Kapitel 15.4 fälligen Removal-Proof-Artefakte vor.
77. Finales Bundle ist Age-verschlüsselt.
78. Restic-SFTP-Zweitkopie ist bestätigt.
79. Falscher Key und manipuliertes Manifest werden abgelehnt.
80. Vollständiger Restore auf leere isolierte Instanz gelingt.
81. World Check nach Restore ist sauber.
82. Retention 14/8/12 ist konfiguriert und getestet.
83. Alle Required Checks sind grün.
84. Manuelle Abnahmeprotokolle aller Phasen sind vom Projektinhaber bestätigt.
85. Installation, Upgrade, Backup, Restore und Recovery sind dokumentiert.
86. `v1.0.0` wird erst danach manuell getaggt.

---

# 21. ADR-0001 – Architekturentscheidung

## Entscheidung

Die Anwendung wird als TypeScript Modular Monolith mit React/Vite, Fastify, der freigegebenen PostgreSQL-18-Linie und Drizzle gebaut. Better Auth aus der freigegebenen 1.x-Linie übernimmt lokale Authentifizierung. Exakte Patchstände sind keine Architekturentscheidung und werden ausschließlich in Lockfile und Image-Digests festgehalten.

Alle Lore-Objekte verwenden eine gemeinsame Entity Identity. Eigene Entity Types bauen auf festen Entity Classes auf. Alle semantischen Verbindungen liegen in einer gemeinsamen, temporalen Relationstabelle.

Family, Diplomacy, Organization, Crew/Fleet, Stellar Route, System Hierarchy und Relationship Graph sind Projektionen desselben Modells. Whiteboards, Bildkarten und Saved Views speichern nur Präsentationszustand. Visual-only Connectors sind nie semantische Relations.

Kritische Regeln werden maschinell durchgesetzt. Der Projektinhaber muss keinen Code prüfen, sondern führt reproduzierbare UI-Abnahmen aus und gibt geschützte Phasengates frei.

## Konsequenzen

Positiv:

- eine semantische Quelle
- geringe Infrastrukturzahl
- starke Datenbankintegrität
- wiederverwendbare Graphmodule
- genreunabhängig und Sci-Fi-tauglich
- 20.000+ Entities ohne Domain-Redesign möglich
- AI-Arbeit wird durch überprüfbare Gates begrenzt

Negativ:

- v1 bleibt umfangreich
- temporale Relations und Merge sind komplex
- World-weites Relation Lock priorisiert Integrität vor Parallelität
- Unlimited Revisionen und No Hard Delete erhöhen Speicherbedarf
- echte World-Nutzung beginnt erst nach langer Build- und Testphase

---

# 22. Nächster freizugebender Schritt

Der nächste Schritt ist die reduzierte **Phase 0 – Architecture Baseline** mit:

1. `AGENTS.md`
2. `docs/domain/domain-model.md`
3. `docs/STATUS.md`
4. `docs/adr/` samt Template

Nach deren Baseline darf das rein technische Grundgerüst aus Phase 1 parallel beginnen. Fachliche Featureimplementierung bleibt bis zum Domain- und Policy-Gate gesperrt.
