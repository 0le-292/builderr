# Kanonisches Domain Model – Phase 0

## 1. Dokumentstatus, Quelle, Version und Scope

| Feld | Wert |
|---|---|
| Status | Draft; ausstehende Owner-Freigabe |
| Kanonische Quelle | `worldbuilding-architecture-v1.3.md` |
| Quellversion | `1.3-draft` |
| Quelldatum | 26. August 2026 |
| Phase | Phase 0 – Architecture Baseline |
| Scope | Kanonisches v1-Domain-Modell, noch ohne Implementierung |

Dieses Dokument extrahiert die fachlichen Definitionen und Invarianten der Quelle. Es definiert keine Datenbankobjekte als bereits vorhanden und behauptet nicht, dass Tests implementiert sind. Bis zur Owner-Freigabe bleibt die Quellspezifikation maßgeblich.

## 2. Normative Schlüsselwörter

- **MUSS / DARF NICHT** bezeichnet eine zwingende v1-Regel.
- **SOLL** bezeichnet eine verpflichtende Voreinstellung, von der nur durch eine dokumentierte normative Änderung abgewichen werden darf.
- **KANN** bezeichnet ausdrücklich optionales Verhalten innerhalb des freigegebenen Scopes.
- Bezeichner wie Tabellen, Felder, Enums, Rule IDs, Fehlercodes und Testnamen sind unverändert und englisch zu halten.
- Neue oder geänderte normative Regeln benötigen gleichzeitig die Änderung des zuständigen Dokuments, einen Rule-Register-Eintrag, eine Durchsetzungsart, einen automatisierten Nachweis außer bei ausdrücklich reiner Konvention und bei Nutzerverhalten eine manuelle Abnahme.

## 3. Kerndifferenz: Entity, Relation, Visualization

> Eine Entity beschreibt, **was etwas in der Welt ist**.
> Eine Relation beschreibt, **wie zwei Entities fachlich miteinander verbunden sind**.
> Eine Visualisierung beschreibt, **wie eine Auswahl von Entities und Relations dargestellt wird**.

Alle Lore-Objekte verwenden eine gemeinsame Entity-Identität. Alle semantischen Verbindungen liegen im gemeinsamen Relation Model. Family Trees, Diplomacy Webs, Organization Charts, Crew-/Fleet-Ansichten, Relationship Graphs, Stellar Route Maps und Systemhierarchien sind Projektionen dieses Modells.

Maps, Boards und Saved Graphs sind keine gewöhnlichen Lore-Entities. Sie speichern Präsentationszustand und keine konkurrierende semantische Wahrheit. Existiert eine physische Karte als Gegenstand innerhalb der Lore, kann dieser Gegenstand eine Entity der Class `object` sein; die Kartenansicht bleibt trotzdem eine Visualization.

## 4. Semantische, narrative und Präsentationsebene

| Ebene | Inhalt |
|---|---|
| Semantisch | Worlds, Entities, Entity Types, Relations, Relation Types, Events |
| Narrativ | genau ein Hauptartikel je Entity, interne Entity Links, Backlinks, Artikelrevisionen |
| Präsentation | Saved Views, Node-Positionen, Kartenmarker, Whiteboard-Elemente, rein visuelle Verbindungen |

Alle Ebenen referenzieren dieselben Entity-IDs. Präsentationsdaten dürfen keine zweite semantische Wahrheit bilden. Ein Visual-only Connector bleibt rein visuell und erzeugt weder Relation noch Backlink.

## 5. Worlds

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

Entities, Relations, Kategorien, Visualisierungen und Asset-Referenzen dürfen keine World-Grenze überschreiten. Alle World-bezogenen Tabellen führen `world_id`. Same-World-Referenzen werden durch zusammengesetzte Fremdschlüssel auf `(world_id, id)` oder Datenbanktrigger erzwungen. World-Archivierung ist reversibel; physisches Löschen einer World existiert in v1 nicht.

## 6. Entity-Definition und Entscheidungsregel

Eine Entity ist ein eigenständiges Lore-Objekt mit stabiler Identität. Etwas ist typischerweise eine Entity, wenn es unabhängig suchbar, verlinkbar, beschreibbar oder an mehreren Relations beteiligt ist.

Typische Entities sind Charaktere, Personen, Androiden, Klone, sentiente KIs, Orte, Sternensysteme, Planeten, Monde, Stationen, Siedlungen, Organisationen, Staaten, Flotten, Konzerne, Religionen, Fahrzeuge, Raumschiffe, Schiffsklassen, Gegenstände, Artefakte, Technologien, Spezies, Kulturen, Ereignisse, Ideologien und Konzepte.

Keine Entities sind Artikeltext, Kategorien, Tags, Relation Types, Attributwerte, Kartenmarker, Whiteboard-Notizen, Saved Views, Artikelrevisionen und Assets.

## 7. Entity Classes

Die systemdefinierte und in v1 nicht erweiterbare Werteliste lautet:

```text
entity_class = character | place | organization | event | species | culture | vehicle | object | technology | concept
```

Eigene Entity Types werden genau einer dieser Classes zugeordnet. Eine direkte Class-Änderung ist nur erlaubt, solange keine Entity dieses Types existiert. Danach ist ein neuer Type der Ziel-Class plus geführter, vollständig validierter Migrationsbefehl erforderlich.

## 8. Entity Types und Custom Fields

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

`configuration` wird serverseitig als diskriminierte TypeBox-Union mit `additionalProperties: false` validiert. Unbekannte Konfigurationsfelder werden abgelehnt. Gemeinsame optionale Konfigurationsfelder sind `helpText` mit höchstens 500 Zeichen und `placeholder` mit höchstens 200 Zeichen.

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

Nicht zulässig sind Entity Reference oder Listen von Entity-Referenzen, Relation, Script, Formula, Custom Code, beliebiges JSON Schema, reguläre Ausdrücke aus Nutzereingaben und ausführbare Ausdrücke.

Feldschlüssel bleiben stabil. Verwendete Felder werden archiviert, nicht physisch gelöscht. Ein Feldtypwechsel mit bestehenden Werten benötigt eine explizite vollständig validierte Konvertierung; ein nicht konvertierbarer Wert blockiert den gesamten Vorgang. Verschärfte Relation-Type-Constraints werden vorab gegen alle nicht archivierten Bestandsrelations geprüft; ein Verstoß blockiert die Änderung, ein absichtlich ungültiger Zustand ist nicht erlaubt.

## 9. Entities, Aliase, Status, Properties und Archivsemantik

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

```text
entity_status = draft | active | inactive | historical | destroyed | unknown
```

`archived_at` ist kein Lore-Status, sondern ein reversibler Anwendungslebenszyklus. `properties` enthält nur Werte des Type-Field-Schemas. Jeder JSON-String, der als UUID parsebar ist und einer Entity derselben World entspricht, wird durch einen Datenbanktrigger abgelehnt. Cross-Entity-Referenzen gehören ausschließlich in Relations; Entity IDs in Custom-Field-JSONB sind verboten.

### Tabelle `entity_aliases`

- `id UUID`
- `entity_id UUID`
- `alias TEXT`
- `normalized_alias TEXT`
- `kind alias_kind`

```text
alias_kind = alternate_name | former_name | transliteration | designation | merged_name
```

## 10. Entity Merge und Bulk Actions

Entity Merge ist eine atomare Transaktion:

1. Nutzer wählt Survivor und Duplicate.
2. Eine Vorschau zeigt Feld-, Artikel-, Alias-, Link-, Relation-, Karten- und View-Konflikte.
3. Kategorien und Tags werden vereinigt.
4. Name und Aliase des Duplicate werden Aliase des Survivors.
5. `document_links` werden auf den Survivor umgeschrieben und aus Artikeln neu abgeleitet.
6. Relations werden umgebogen; exakt identische Relations werden zusammengeführt.
7. Zyklus-, Duplikat- oder Intervallkonflikte blockieren den Merge bis zur Auflösung.
8. Für den Artikel wählt der Nutzer `Survivor behalten`, `Duplicate übernehmen` oder `Duplicate als Abschnitt anhängen`.
9. Marker, Saved-View-Mitgliedschaften und Asset-Referenzen werden umgebogen.
10. Das Duplicate wird archiviert und erhält `merged_into_entity_id`.
11. Die alte Entity-ID leitet innerhalb derselben World auf den Survivor um.
12. Der gesamte Vorgang wird auditiert.

V1-Bulk-Aktionen sind Tag hinzufügen/entfernen, Kategorie zuordnen/entfernen, Status ändern, archivieren/wiederherstellen und Entity Type innerhalb derselben Entity Class wechseln, sofern alle Felder validieren. Class-Wechsel, Massenänderung von Relations und frei definierbare Transformationsskripte sind nicht enthalten.

## 11. Type Document Templates, Entity Documents, Revisionen und Optimistic Concurrency

Jede Entity besitzt genau einen Hauptartikel. Freistehende Artikel existieren nicht.

### Tabelle `entity_type_document_templates`

- `world_id UUID`
- `entity_type_id UUID PRIMARY KEY`
- `content_json JSONB`
- `content_text TEXT`
- `version BIGINT`
- `created_at TIMESTAMPTZ`
- `updated_at TIMESTAMPTZ`
- `updated_by UUID`

Pro Entity Type existiert höchstens eine optionale statische Vorlage. Eine fehlende Zeile bedeutet ein leeres Tiptap-Dokument. Erlaubt sind nur dieselben statischen Tiptap-Nodes wie im normalen Artikel; Variablen, Platzhalterauswertung, Bedingungen, Formeln, Scripts, Netzwerkzugriffe und ausführbare Nodes sind verboten. Bei der Entity-Erstellung wird die aktuelle `content_json` genau einmal unverändert kopiert. Das initiale Dokument beginnt mit `revision_no = 0` und `version = 1`. Vorlagenänderungen ändern keine bestehenden Dokumente, erzeugen dort keine Revision und werden bei einer späteren Type-Zuordnung nicht rückwirkend angewandt. Die Vorlage ist world-scoped.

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

Jedes erfolgreiche explizite Speichern erzeugt genau eine vollständige Revision. Revision und aktuelles Dokument werden in derselben Transaktion geschrieben. Layout-Autosaves erzeugen keine Artikelrevision. Revisionen werden in v1 unbegrenzt aufbewahrt. World Check meldet die Revisionsanzahl je Entity, die Speichergröße der Artikelhistorie je Entity und die 20 größten Artikelhistorien. Jede spätere Ausdünnung benötigt eine ADR und darf niemals still oder automatisch eingeführt werden.

`entity_documents` besitzt eine eigene `version BIGINT`; `revision_no` ist nicht die Concurrency-Version. Jeder Save sendet `expectedVersion`. Das Update prüft die erwartete Version und erhöht `version` atomar. Null betroffene Zeilen liefern `409 DOCUMENT_VERSION_CONFLICT`; die UI überschreibt nie still und bietet Neu laden, Kopieren der eigenen Version und lesbaren Vergleich.

## 12. Interne Entity Links und Backlinks

Ein Tiptap-Link-Node speichert `entityId` und `displayText`. `displayText = null` oder leer rendert den aktuellen Entity-Namen. Ein bewusster Override bleibt bei Umbenennung unverändert. Das Ziel wird per Entity-ID aufgelöst.

### Tabelle `document_links`

- `world_id UUID`
- `source_entity_id UUID`
- `target_entity_id UUID`
- `occurrence_count INTEGER`
- `updated_at TIMESTAMPTZ`

`document_links` ist eine abgeleitete Projektion und darf bei jedem Artikelsave für die Source-Entity vollständig neu aufgebaut werden. Same-World-Fremdschlüssel schützen Source und Target. Backlinks werden daraus gelesen.

`@` und Linkdialog öffnen nur während aktiven Verlinkens eine Suche nach Name und Alias. Quick Create verlangt mindestens World, Entity Type und Name und legt die Entity vor Linkeinfügung an. Eine aus dem Editor neu erstellte Entity bleibt gespeichert, auch wenn der aktuelle Artikel anschließend nicht gespeichert wird; die UI warnt den Nutzer ausdrücklich vor dieser Persistenz. Normaler Fließtext wird nie automatisch erkannt oder verlinkt.

## 13. Kategorien und Tags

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

Kategorien bilden einen Baum; Tags bleiben flach.

## 14. Relation Types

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

```text
relation_directionality = directed | symmetric
temporal_mode = none | optional | required
relation_constraint_profile = none | acyclic | single_active_target | acyclic_single_active_target
```

Die benannten Unique Keys sind `relation_types_directionality_key (world_id,id,directionality)` und `relation_types_constraint_profile_key (world_id,id,constraint_profile)`. Für `symmetric` müssen `forward_label` und `inverse_label` identisch sein; die UI zeigt keine Pfeilrichtung. `directionality` ist nach der ersten nicht archivierten Relation unveränderlich. `constraint_profile` darf nur über den vorgesehenen Change-Command geändert werden.

Custom Relation Types dürfen Name, Labels, Directionality, Kategorie, Class-Constraints, Temporal Mode, Farbe, Linienstil und ein begrenztes Property-Schema definieren. Custom Code, Trigger, Scripts und frei programmierbare Constraint-Ausdrücke sind ausgeschlossen.

## 15. Relations

Alle semantischen Verbindungen werden genau in der gemeinsamen Tabelle `relations` gespeichert. Separate Family-, Diplomacy-, Organization-, Crew/Fleet-, Relationship-, Stellar-Route- oder System-Hierarchy-Relationstabellen sind verboten.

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

```text
relation_status = confirmed | rumored | disputed | unknown
relation_temporal_bound_kind = exact | unbounded | unknown
```

`status` ist epistemisch. Aktuell oder historisch wird ausschließlich über Zeitgrenzen und den sicheren Kernzeitraum bestimmt.

Die denormalisierten Type-Felder werden durch `relations_type_directionality_fk` auf `(world_id, relation_type_id, directionality)` mit `ON UPDATE RESTRICT ON DELETE RESTRICT` und `relations_type_constraint_profile_fk` auf `(world_id, relation_type_id, constraint_profile)` mit `ON UPDATE CASCADE ON DELETE RESTRICT` geschützt.

## 16. Unabhängige temporale Grenzarten und sichere Aktivität

Jede Grenze besitzt unabhängig eine Bedeutung:

- `exact`: Grenze bekannt; der zugehörige `BIGINT`-Wert ist gesetzt.
- `unbounded`: fachlich keine Grenze; der numerische Wert ist `NULL`.
- `unknown`: Grenze möglicherweise vorhanden, Wert unbekannt; der numerische Wert ist `NULL`.

Alle neun Kombinationen aus Beginn und Ende sind darstellbar. `relations_temporal_bounds_shape_chk` verlangt je `exact` einen Wert und je `unbounded` oder `unknown` einen `NULL`-Wert. Sind beide exakten Werte gesetzt, verlangt `relations_valid_interval_chk` `valid_from_order < valid_to_order`.

Sobald mindestens eine Grenze `unknown` ist, muss `known_active_at_order` gesetzt sein. Ohne unbekannte Grenze muss es `NULL` sein. `relations_temporal_anchor_chk` verlangt, dass der Belegtick innerhalb des konservativ möglichen Intervalls liegt.

- `validity_range` ist der konservativ mögliche Bereich. `exact` verwendet den Wert; `unbounded` und `unknown` bilden auf die offene Grenze ab.
- `definite_validity_range` ist der sichere Kern. Bei unbekanntem Beginn beginnt er bei `known_active_at_order`; bei unbekanntem Ende endet er wegen diskreter Ticks exklusiv bei `known_active_at_order + 1`. Exakte und unbegrenzte Grenzen bleiben unverändert.

Beispiele:

- `unknown → unbounded`, Belegtick 500: vor 500 `possible`, ab 500 `definite`.
- `unbounded → unknown`, Belegtick 500: bis einschließlich 500 `definite`, danach `possible`.
- `unknown → unknown`, Belegtick 500: Tick 500 `definite`, sonst `possible`.

Zeitabfragen klassifizieren außerhalb `validity_range` als `none`, innerhalb `definite_validity_range` als `definite` und sonst innerhalb `validity_range` als `possible`. Duplikat-, Cardinality- und Zyklusprüfungen verwenden immer `validity_range` und bleiben konservativ sowie fail-closed. Eine unbekannte Grenze darf nie still als echte Unbegrenztheit interpretiert werden.

## 17. Symmetrische Kanonisierung

PostgreSQLs UUID-Sortierung bestimmt die Reihenfolge. Für `symmetric` gilt immer `source_entity_id < target_entity_id`. `relations_10_write_guard_trg` kanonisiert vor Insert und Update; `relations_symmetric_order_chk` verhindert nicht kanonische Persistenz, falls die Kanonisierung fehlt oder deaktiviert ist.

Die API liefert `participantEntityIds` und in Entity-zentrierten Antworten `otherEntityId`. UI und Graph zeigen keine fachliche Source-/Target-Richtung und keine Pfeilspitze. Das Anlegen in umgekehrter Reihenfolge trifft denselben Datenbank-Constraint.

## 18. Duplikat- und `single_active_target`-Schutz

`btree_gist` ermöglicht zwei benannte Exclusion Constraints:

- `relations_no_overlapping_pair_excl` schließt für nicht archivierte Relations überlappende `validity_range` derselben Kombination aus `world_id`, `relation_type_id`, `source_entity_id` und `target_entity_id` aus. Nicht überlappende historische Zeiträume derselben Paarung bleiben erlaubt.
- `relations_single_active_target_excl` schließt für nicht archivierte Relations mit `constraint_profile` `single_active_target` oder `acyclic_single_active_target` überlappende `validity_range` derselben Kombination aus `world_id`, `relation_type_id` und `source_entity_id` aus. Das Ziel ist bewusst nicht Teil des Constraints.

Weitere benannte Checks sind `relations_no_self_chk`, `relations_valid_interval_chk`, `relations_symmetric_order_chk`, `relations_temporal_bounds_shape_chk` und `relations_temporal_anchor_chk`. `PARENT_OF` verwendet kein `single_active_target` und erlaubt mehrere Elternziele.

## 19. `SERIALIZABLE`, World Advisory Lock, Retry, Write Guard, Cycle Trigger, Bulk-Pfad und Migrationen

Jeder relationenverändernde Application Command startet eine PostgreSQL-Transaktion mit Isolation `SERIALIZABLE`, erwirbt `pg_advisory_xact_lock` auf dem stabilen 64-Bit-Schlüssel der `world_id`, lädt Relation Type und Entities erneut und lässt die Datenbank als letzte fachliche Instanz prüfen.

`relations_10_write_guard_trg` läuft als `BEFORE INSERT OR UPDATE` bei jedem Insert und Update. Er prüft `current_setting('transaction_isolation') = 'serializable'`, erwirbt den reentranten World-Advisory-Lock, prüft einen internen Bulk-Kontext, kanonisiert symmetrische Endpunkte und lässt danach CHECK, FK und EXCLUDE wirken. Andere Isolation wird mit `RELATION_WRITE_REQUIRES_SERIALIZABLE` abgelehnt. SQLSTATE `40001` wird mit Jitter höchstens dreimal wiederholt; danach antwortet die API `409 CONCURRENT_RELATION_UPDATE`. Fachliche Triggerfehler werden nicht wiederholt.

Die rekursive Zyklusprüfung ist getrennt:

- `relations_20_acyclic_insert_trg` läuft nur für nicht archivierte Inserts mit wirksamem Profil `acyclic` oder `acyclic_single_active_target` und ohne verifizierten Bulk-Kontext. Er ruft `relations_validate_acyclic_fn` auf.
- `relations_20_acyclic_update_trg` ist auf Updates der Felder `source_entity_id`, `target_entity_id`, `valid_from_order`, `valid_to_order`, `valid_from_kind`, `valid_to_kind`, `known_active_at_order`, `relation_type_id` und `archived_at` begrenzt. Die `WHEN`-Bedingung verknüpft die jeweiligen `OLD.<feld> IS DISTINCT FROM NEW.<feld>`-Vergleiche mit logischem `OR`. Die rekursive Prüfung läuft daher, sobald mindestens eines dieser Felder geändert wurde, sofern das Zielrecord nicht archiviert ist, das wirksame Profil azyklisch ist und kein verifizierter interner Bulk-Kontext aktiv ist. Der Trigger ruft `relations_validate_acyclic_fn` auf.

Änderungen ausschließlich an Beschreibung, Status, Properties, Labels, Version, Zeitstempeln, Directionality oder `constraint_profile` starten keine rekursive Cycle-CTE. Eine reine `constraint_profile`-Kaskade erhält genau eine set-basierte Prüfung im Profilwechsel-Command und nicht eine rekursive CTE je betroffener Relation. Guard, Advisory Lock und Kanonisierung laufen trotzdem.

Für `PARENT_OF` und `REPORTS_TO` wird zu jedem möglichen Zeitpunkt geprüft. Die CTE startet beim Target, folgt nur demselben Relation Type, trägt die Schnittmenge aller `validity_range` als `path_range` und bricht leere Pfade ab. Erreicht sie die Source mit nicht leerem Bereich, wird der Write wegen Zyklus abgelehnt; der normative Domain-Fehler ist `RELATION_WOULD_CREATE_CYCLE`. Besuche werden als `(entity_id, path_range)` dedupliziert. Bei Rekursionstiefe 512 gilt fail-closed: `409 RELATION_VALIDATION_DEPTH_LIMIT` und ein World-Check-Befund.

Der ausschließlich interne Pfad `internal_relation_bulk` ist nur für Benchmark-Seeding, Entity Merge und Entity-Massenaktionen erlaubt, die Relations umschreiben. Er ist weder API-Feld noch UI-Schalter oder frei aufrufbarer Command. Nur allowlistierte `SECURITY DEFINER`-Prozeduren unter dem NOLOGIN-Owner `worldbuilder_internal_bulk_owner` setzen den transaktionslokalen Kontext. `relation_bulk_runs` führt `operation_id`, `world_id`, `operation_kind`, `actor_id`, `started_at`, `affected_relation_count`, `validated_at` und `status`.

Im Bulk-Kontext bleiben `SERIALIZABLE`, World-Lock, Guard, Kanonisierung, CHECK, FK und EXCLUDE pro Zeile aktiv; nur die rekursive CTE wird ausgelassen. `validate_relation_bulk_operation(operation_id)` führt vor Transaktionsende genau einmal die set-basierte Abschlussprüfung aus. `relation_bulk_runs_90_require_validated_trg` ist `DEFERRABLE INITIALLY DEFERRED` und verhindert Commit ohne `status = validated` und gesetztes `validated_at`. Erfolg und Ablehnung werden auditiert.

Eine `constraint_profile`-Änderung läuft ebenfalls unter World-Lock und `SERIALIZABLE`, prüft Zyklen und Intervallüberlappungen genau einmal set-basiert und antwortet bei Konflikten mit `409 RELATION_TYPE_CONSTRAINT_PROFILE_CONFLICT`, ohne etwas zu ändern. Andernfalls propagiert `relations_type_constraint_profile_fk` atomar per `ON UPDATE CASCADE`; Exclusion Constraints revalidieren den Endzustand. Es läuft keine rekursive CTE je betroffener Relation.

Migrationen haben keinen Isolation-Bypass. `worldbuilder_migrate` führt jede committed Migration in genau einer Transaktion mit `BEGIN ISOLATION LEVEL SERIALIZABLE` unter globalem Migration-Advisory-Lock aus. Zyklusrelevante Backfills durchlaufen dieselben Trigger und Invarianten. Nicht transaktionale Anweisungen, insbesondere `CREATE INDEX CONCURRENTLY`, sind in v1 verboten und benötigen vor Einführung ADR und eigenen Deploymentablauf.

## 20. Chronologie und Events

Ein Event ist eine Entity der Class `event`. `worlds.current_time_order`, `event_details.start_order`, `event_details.end_order`, `relations.valid_from_order`, `relations.valid_to_order` und `visualizations.time_order` sind PostgreSQL `BIGINT`. Die JSON-API überträgt Orders als signierte Dezimal-Strings (`ChronologyOrder`), nie als JavaScript-`number`.

Ein kanonischer World-Tag hat `1_000_000` Ticks: `order = day_index * 1_000_000 + tick_within_day`, wobei `tick_within_day` `0..999_999` ist. Negative Orders liegen vor der frei benannten Epoche mit Tag 0. Die Einheit ist kein Erdsekundenmaß. Fließkommawerte sind verboten; Gleichstände werden nach Entity-UUID stabil sortiert.

### Tabelle `event_details`

- `entity_id UUID PRIMARY KEY`
- `start_order BIGINT NULL`
- `start_label TEXT NULL`
- `end_order BIGINT NULL`
- `end_label TEXT NULL`
- `precision event_precision`
- `uncertainty_ticks BIGINT NULL`

```text
event_precision = exact | approximate | range | before | after | unknown
```

- `exact`: `start_order` erforderlich; optionales Ende ist exakte Dauer, sonst ein Tick `[start,start+1)`.
- `approximate`: Start und positives `uncertainty_ticks` erforderlich; wirksamer Bereich wird beidseitig erweitert.
- `range`: Start und Ende erforderlich; Zeitpunkt innerhalb des Bereichs unbekannt.
- `before`: nur Ende, wirksam `(-∞,end)`.
- `after`: nur Start, wirksam `[start,+∞)`.
- `unknown`: beide Orders `NULL`, Anzeige unter „Undatiert“, Ausschluss aus chronologischen Bereichsfiltern.

Zeitfilter verwenden Intervallüberlappung. Ungenaue Daten dürfen nie als exakte Punkte gezeichnet werden.

## 21. Visualizations und Saved Views

Visualizations sind keine Lore-Entities.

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

```text
visualization_kind = relationship_graph | family_graph | diplomacy_graph | organization_chart | crew_fleet_graph | system_hierarchy_graph | timeline | image_map | stellar_map | whiteboard
```

Die sieben abschließenden Graph View Kinds sind `relationship`, `family`, `diplomacy`, `organization`, `crew_fleet`, `stellar_route` und `system_hierarchy`.

Eine Saved View besteht aus reproduzierbarer `query_config`, optional gepinnten Entities, einer Exclusion-Liste, Positions-/Style-Overrides und nicht semantischen Board-Elementen.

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

Query-basierte Entity Nodes erhalten nur bei Position-/Style-Override eine Zeile. Notes und Frames besitzen keine `entity_id`.

### Tabelle `visualization_edges`

- `id UUID`
- `visualization_id UUID`
- `relation_id UUID NULL`
- `source_node_id UUID`
- `target_node_id UUID`
- `edge_kind visual_edge_kind`: `semantic` oder `visual_only`
- `label TEXT NULL`
- `style JSONB`

Beim Öffnen wird die Query mit gespeichertem Filter und Zeitstand erneut ausgeführt, `pinned` wird vereinigt, `excluded` entfernt, Archiviertes als nicht verfügbar gezählt, Overrides werden angewandt und neue Treffer deterministisch platziert. Stale Overrides bleiben für Restore erhalten. Entfernen eines Query-Treffers erzeugt `excluded`; Entfernen einer nur gepinnten Entity entfernt Pin und Override. Die Entity wird nie archiviert oder gelöscht.

Die verwendete UI-Bibliothek bestimmt niemals das Domain Model. Der konzeptionelle Projektionsvertrag lautet:

```ts
type ChronologyOrder = string;
type TemporalMatch = "definite" | "possible";
type UncertainTemporalMode = "include" | "exclude";

type GraphProjection = {
  nodes: GraphNode[];
  edges: GraphEdge[];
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
  uncertainTemporalMode?: UncertainTemporalMode;
  maxNodes?: number;
  maxEdges?: number;
};
```

`uncertainTemporalMode` hat den Default `include`. Relations außerhalb von `validity_range` fehlen vollständig. Treffer innerhalb von `validity_range`, aber außerhalb von `definite_validity_range`, erhalten `temporalMatch = possible`. Serverseitige Grenzen beschränken `depth`, `maxNodes` und `maxEdges`; Clientwerte dürfen diese Grenzen nur reduzieren. Der Sidepanel-Minigraph ist read-only und auf höchstens 20 sichtbare Nachbarn begrenzt.

### Deterministische Expansion und Abschneidung

Graph-Projektionen verwenden Breadth-First Search in exakt dieser Reihenfolge:

1. Tiefe aufsteigend,
2. UUID der Parent Entity aufsteigend,
3. `relation_types.sort_order` aufsteigend,
4. Key des Relation Types aufsteigend,
5. Richtungsrang `outgoing`, `symmetric`, `incoming`,
6. Relation-UUID aufsteigend,
7. UUID der benachbarten Entity aufsteigend.

Request-Roots behalten ihre Request-Reihenfolge; ohne explizite Reihenfolge werden Roots nach UUID sortiert. Ein Node wird beim ersten deterministischen Besuch aufgenommen. Ist `maxNodes` erreicht, werden spätere Kandidaten nicht aufgenommen. Erst danach werden Edges betrachtet, deren beide Endpunkte im aufgenommenen Node-Set liegen. Edges werden nach Relation-Type-Reihenfolge und Relation-UUID sortiert; ist `maxEdges` erreicht, werden spätere Edges abgeschnitten.

`continuation` ist signiert und enthält den letzten vollständigen Frontier-Cursor, den Query-Hash und den Chronologiezustand. Identische Daten, Query und Limits liefern byte-identische Node-/Edge-ID-Sequenzen und Reihenfolgen. Das Umbenennen einer Entity beeinflusst die Abschneidereihenfolge nicht.

### Geschlossene Graph-Arten in v1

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

Weitere Graph-Arten sind post-v1 und benötigen Scope Review und ADR.

## 22. Image Maps

V1 unterstützt pro Map-Visualization eine Rasterkarte, Pan/Zoom, Entity Marker, Notizmarker, Marker-Icons, Filter und normalisierte Koordinaten `0..1`. Ein Marker ist Präsentationszustand. Er erzeugt niemals automatisch `LOCATED_IN`; diese Relation braucht einen separaten bestätigten Command.

## 23. Stellar Maps und Route Networks

Stellar Maps sind abstrakte 2D-Netzwerkansichten für Place Entities und Route Relations. Typische Nodes sind Galaxie, Sektor, Sternensystem, Stern, Planet, Mond, Station, Jump Gate, Wurmloch und Anomalie.

Typische Relations sind `ORBITS`, `PART_OF`, `FTL_ROUTE_TO`, `WORMHOLE_TO`, `GATE_LINK_TO`, `TRADE_ROUTE_TO`, `COMM_LINK_TO`, `BLOCKADED_BY` und `CONTROLLED_BY`. Route Properties dürfen Entfernung, sichtbares Label, manuell gepflegte Reisezeit, Technologieanforderung, Kapazität, Gefahr, Zugang, Status und Notizen enthalten. V1 berechnet weder Physik, Route noch Reisezeit automatisch. Route Edges bleiben semantische Datensätze in `relations`, nicht in einer spezialisierten Stellar-Tabelle.

## 24. Assets

V1 akzeptiert ausschließlich `image/jpeg`, `image/png` und `image/webp`; SVG, GIF, PDF, Audio, Video, Archive und Office-Dateien sind ausgeschlossen.

Uploadablauf: nicht öffentliches temporäres Verzeichnis, Prüfung von Signatur/MIME/Abmessungen/Größe, SHA-256 der tatsächlichen Bytes, Dekodierung mit `sharp`, Erzeugung von Original, `thumbnail_320` und `preview_1280`, danach erst Persistenz. Temporäre Dateien älter als 24 Stunden sind keine Assets und werden entfernt.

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

```text
asset_status = processing | active | retained | orphaned | failed | archived
```

`active` hat aktuelle Referenzen, `retained` nur Historien-/Revisionsreferenzen, `orphaned` keine persistente Referenz und `failed` eine unvollständige Verarbeitung. `UNIQUE (world_id, sha256, size_bytes)` dedupliziert pro World; vor Wiederverwendung wird der Hash gegen die Datei geprüft.

`asset_variants` führt `asset_id`, `kind` (`original`, `thumbnail_320`, `preview_1280`), `storage_key`, `width`, `height`, `size_bytes` und `sha256`. `asset_references` hält explizite Referenzen aus Entity Cover, aktuellem Artikel, Artikelrevision, Bildkarte, Marker-/Node-Konfiguration und Visualization. Artikelsaves bauen aktuelle und revisionsbezogene Referenzen transaktional auf.

Dauerhaft nicht referenzierte persistente Assets wechseln zu `orphaned`. Sie werden in v1 nicht physisch gelöscht, erscheinen in der Operations-Oberfläche und werden von World Check gemeldet. Dadurch bleiben alte Revisionen geschützt und stille Referenzfehler sichtbar.

## 25. Search

Die Datenbank verwendet `unaccent`, `pg_trgm` und `btree_gist`. Full-Text Search nutzt die Konfiguration `simple`; normalisierte Felder nutzen `lower(unaccent(text))`, Fuzzy Name Search `pg_trgm` auf Namen und Aliasen.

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

Nur der synchrone `SearchProjectionService` aktualisiert die Projektion im Application Flow; es gibt keinen Suchindex-Trigger. Jeder relevante Command tut dies innerhalb derselben fachlichen Transaktion. Eine committed `search-source-command-matrix` muss später alle indexrelevanten Commands und Entity-IDs abdecken. Merge, Bulk Actions und Benchmarkgenerator nutzen denselben Service. Archivierte Entities fehlen in normalen Ergebnissen; World Check rekonstruiert den erwarteten Index und meldet Drift.

## Operations- und Integritätsverträge

Alle in diesem Abschnitt beschriebenen Commands, Routen, Schemaobjekte und Tests sind in Phase 0 ausdrücklich `planned / not implemented`.

### Start- und Migrationsverhalten

- `migrate` wartet auf eine gesunde Datenbank.
- `app` wartet auf `migrate: service_completed_successfully`.
- Beim Start außerhalb von Docker Compose prüft die App die erwartete Schema-Version, bevor der HTTP-Listener geöffnet wird.
- Bei inkompatibler Schema-Version beendet sich der Prozess mit Exit Code `78`.
- Readiness bleibt nicht verfügbar, bis Schema-, Authentifizierungs- und Storage-Prüfung erfolgreich sind.
- Der Reverse Proxy liefert währenddessen `503`, statt eine teilweise gestartete Anwendung freizugeben.

### World-Check-Schnittstellen

Die geplanten Schnittstellen lauten:

```bash
pnpm world:check --world <world-uuid> --format text
```

```bash
docker compose exec app pnpm world:check --world <world-uuid> --format text
```

```text
/admin/operations/world-check
```

World Check ist ausschließlich lesend und repariert in v1 niemals automatisch Daten. Die Ausgabe erfolgt als Text und optional als JSON. World Check läuft bei jedem Phasenabschluss, vor jedem finalisierten Backup und vor jeder Performance-Messung.

### Schema-Fingerabdruck

World Check vergleicht den tatsächlichen Zustand aus `pg_catalog` mit der versionierten Erwartungsliste `drizzle/schema-expectations.json`. Der Fingerabdruck enthält:

1. benannte `CHECK`-, `UNIQUE`-, `EXCLUDE`- und Foreign-Key-Constraints,
2. Indizes einschließlich Methode und Predicate,
3. Trigger einschließlich Aktivierungszustand,
4. normalisierte Hashes der Triggerfunktionen,
5. PostgreSQL-Enums mit vollständiger geordneter Werteliste,
6. die Extensions `unaccent`, `pg_trgm` und `btree_gist`,
7. Tabellen- und Sequenzrechte,
8. das fehlende `DELETE`-Recht der App-Rolle auf identitätstragenden Domain-Tabellen.

Jeder Eintrag besitzt eine stabile `objectId` und optionale `ruleIds`; die Erwartungsliste enthält zusätzlich den Hash des Regelregisters. Die Normalisierung verwendet `pg_get_constraintdef`, `pg_get_indexdef`, `pg_get_triggerdef` und `pg_get_functiondef`; flüchtige OIDs, Ownernamen und Whitespace sind nicht Teil des Vergleichs.

Der geplante Befehl `pnpm db:schema-expectations:verify` migriert eine leere Wegwerf-Datenbank, erzeugt den Ist-Fingerabdruck und verlangt Bytegleichheit zur committed Erwartungsliste. Der Required Check `schema-register-linkage` verknüpft jede Database Object ID des Rule Registers bytegenau mit einer `objectId`, prüft den Register-Hash und schließt zusammen mit World Check die Kette Spezifikation → Rule Register → Migration → Erwartungsliste → Live-Datenbank.

### Die 14 World-Check-Datenprüfungen

World Check prüft den vollständigen Bestand auf:

1. temporale Zyklen in `PARENT_OF` und `REPORTS_TO`,
2. Verletzungen von `single_active_target`,
3. nicht kanonisch gespeicherte symmetrische Relations,
4. Relations über World-Grenzen,
5. ungültige Kombinationen von `valid_from_kind`, `valid_to_kind`, numerischen Grenzen und `known_active_at_order`,
6. `document_links` mit fehlender oder fremder Ziel-Entity,
7. Entity-UUIDs in `entities.properties`,
8. Asset-Referenzen ohne Asset sowie Assets ohne Referenz,
9. fehlende Originaldateien oder Bildvarianten im Storage,
10. Abweichungen des Suchindex vom Datenbestand,
11. ungültige Saved-View-Mitgliedschaften,
12. ungültige Chronologieintervalle,
13. veraltete Schema- oder Anwendungsversionen in Backup-Metadaten,
14. Artikelvorlagen mit verbotenen, dynamischen oder ausführbaren Editor-Nodes.

Der Exit-Vertrag lautet:

```text
0 = Schema-Fingerabdruck und Daten sind sauber
2 = mindestens eine Schema- oder Datenintegritätsverletzung
1 = World Check konnte nicht vollständig ausgeführt werden
```

### Read-only-Wartungs-Lease

Der geplante Wartungszustand liegt in `system_runtime_state` mit diesen Feldern:

```text
maintenance_mode BOOLEAN
maintenance_reason TEXT NULL
maintenance_lease_id UUID NULL
maintenance_started_at TIMESTAMPTZ NULL
maintenance_heartbeat_at TIMESTAMPTZ NULL
maintenance_lease_expires_at TIMESTAMPTZ NULL
expected_end_at TIMESTAMPTZ NULL
version BIGINT
```

`system_runtime_state_maintenance_lease_chk` erzwingt die gültige Lease-Form. Die Lease-Dauer beträgt exakt fünf Minuten. Der Backup-Prozess sendet alle 30 Sekunden einen Heartbeat und verlängert atomar auf:

```sql
clock_timestamp() + interval '5 minutes'
```

`maintenance_write_guard_trg` schützt mutierende Domain-, Asset- und Visualisierungstabellen. Ausgenommen sind die Operations-Tabellen `system_runtime_state`, `backup_runs` und `audit_entries`; sie werden über dedizierte Rollenrechte und `SECURITY DEFINER`-Funktionen geschützt.

Nach Ablauf ruft Middleware beziehungsweise Guard `expire_maintenance_lease_fn()` auf. Die Funktion beendet den Wartungsmodus atomar, markiert den zugehörigen Backup-Lauf als `failed`, setzt den Fehlercode `MAINTENANCE_LEASE_EXPIRED`, erzeugt Audit und gibt den ursprünglichen Write frei. Writes werden spätestens fünf Minuten nach dem letzten Heartbeat automatisch wieder freigegeben. Startup und Readiness führen dieselbe Ablaufprüfung aus.

Bei einem Schreibversuch während einer aktiven Lease gilt:

```text
HTTP 503 Service Unavailable
SYSTEM_MAINTENANCE_READ_ONLY
Retry-After
details.startedAt
details.leaseExpiresAt
details.expectedEndAt
details.reason
```

Es gibt keine partielle Domain-Mutation und keine neue Artikelrevision. Ein abgewiesener Artikelsave speichert `entityId`, vollständiges `content_json`, `expectedVersion` und lokalen Zeitstempel in IndexedDB. Der Draft bleibt bis zum erfolgreichen Speichern oder ausdrücklichen Verwerfen erhalten. Nach Ende der Wartung kann normal erneut gespeichert werden. Bei einer zwischenzeitlichen Serveränderung greift der normale `409 DOCUMENT_VERSION_CONFLICT`; auch während dieses Konflikts bleibt der Draft erhalten.

Der einzige dokumentierte Recovery-Befehl lautet:

```bash
docker compose run --rm migrate pnpm maintenance:recover
```

Er darf ausschließlich eine abgelaufene Lease freigeben, den Backup-Lauf als fehlgeschlagen markieren, temporäre Artefakte verwerfen und einen Audit-Eintrag erzeugen. Eine noch gültige Lease darf er nicht gewaltsam beenden.

## 26. Archive- und Delete-Semantik

Hartes Löschen identitätstragender Domain-Daten ist in v1 ausgeschlossen. Dazu gehören Worlds, Entity Types und Fields, Entities und Aliase, Entity Documents und Revisions, Relation Types und Relations, Visualizations, Assets und Varianten sowie Audit Entries.

Die normale DB-App-Role besitzt dort kein `DELETE`-Recht. Fremdschlüssel verwenden `ON DELETE RESTRICT` oder `NO ACTION`. API und CLI bieten nur Archivieren/Wiederherstellen. Entity-Archivierung behält Relations, Links, Marker und View-Overrides und blendet sie nur aus normalen Ansichten aus.

Abgeleitete oder reine Zuordnungstabellen wie `entity_tags`, `entity_categories`, `document_links`, Suchindex und aktuelle Asset-Referenzen dürfen transaktional ersetzt oder gelöscht werden. Physische Bereinigung benötigt eine spätere ADR, ein eigenes Maintenance Tool und ein geprüftes Backup.

## 27. Audit Log

### Tabelle `audit_entries`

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

Mindestens auditiert werden Archivieren/Wiederherstellen, Entity Merge, Relation Create/Update/Archive, Type- und Constraint-Änderungen, Field-Archivierung, Revision Restore, World Export, Backup-/Restore-Start und -Ergebnis, Auth-/Recovery-Aktionen sowie fehlgeschlagene Integritäts- und Concurrency-Prüfungen.

## 28. Relation Invariants und feste Testnamen

Die folgende Reihenfolge ist normativ. Die Testnamen sind unveränderlich und in Phase 0 ausschließlich geplant; sie sind nicht implementiert.

| Nr. | Relation Invariant | Fester Testname |
|---:|---|---|
| 1 | Eine semantische Relation wird je überlappendem Zeitraum genau einmal gespeichert. | `relations_stores_semantic_edge_once` |
| 2 | Die inverse Richtung gerichteter Relations wird beim Lesen abgeleitet; es existiert keine zweite inverse Zeile. | `relations_derives_inverse_without_second_row` |
| 3 | Symmetrische Relations werden kanonisch gespeichert. | `relations_canonicalizes_symmetric_endpoints` |
| 4 | Self Relations sind verboten. | `relations_rejects_self_relation` |
| 5 | Relations dürfen keine World-Grenze überschreiten. | `relations_rejects_cross_world_endpoint` |
| 6 | `PARENT_OF` ist zu jedem möglichen Zeitpunkt zyklenfrei. | `relations_rejects_temporal_parent_cycle` |
| 7 | `REPORTS_TO` ist zu jedem möglichen Zeitpunkt zyklenfrei. | `relations_rejects_temporal_reports_to_cycle` |
| 8 | `single_active_target` verhindert überlappende mögliche Ziele je Source und Relation Type. | `relations_rejects_overlapping_single_active_target` |
| 9 | `PARENT_OF` erlaubt mehrere Elternziele. | `relations_allows_multiple_parent_targets` |
| 10 | Nicht überlappende historische Zeiträume derselben Paarung sind erlaubt. | `relations_allows_non_overlapping_history` |
| 11 | Archivierte Entities und Relations werden aus normalen Graph-Projektionen ausgeschlossen. | `relations_excludes_archived_entities_from_projection` |
| 12 | Unbekannte und unbegrenzte Zeitgrenzen bleiben unabhängig unterscheidbar; Integritätsprüfungen sind konservativ, Projektionen unterscheiden `definite` und `possible`. | `relations_temporal_bound_kinds_are_independent_conservative_and_visible` |
| 13 | Eine Profiländerung propagiert atomar und darf keinen ungültigen Zwischen- oder Endzustand hinterlassen. | `relation_type_profile_update_cascades_and_rechecks_constraints` |
| 14 | Die rekursive Zyklusprüfung läuft nur bei fachlich relevanten Feldänderungen und azyklischem wirksamen Profil. | `relations_cycle_validation_runs_only_for_material_acyclic_changes` |
| 15 | Ein interner Bulk-Lauf darf nur nach einmaliger set-basierter Abschlussvalidierung und Audit committen. | `relations_bulk_internal_path_validates_before_commit` |

## 29. Rule Register Schema

Künftige normative Regeln werden mindestens mit diesen Spalten erfasst:

| Spalte | Bedeutung |
|---|---|
| Rule ID | Stabiler eindeutiger Regelbezeichner, zum Beispiel `REL-01` |
| Normative statement | Vollständige normative Aussage ohne Abschwächung |
| Primary enforcement | Primäre Durchsetzungsart, etwa DB-Constraint, Trigger, Policy, Test oder ausdrücklich reine Konvention |
| Database object ID, when applicable | Kanonische Objekt-ID `kind:schema.table.object` oder `privilege:role:schema.table:rule`; bei mehreren IDs eindeutige Liste |
| Automated test name | Stabiler benannter automatisierter Nachweis |
| First due phase | Erste Phase, deren Gate den Nachweis verlangt |
| Manual acceptance reference, when user-visible | Verweis auf URL → Aktion → erwartetes Ergebnis der zuständigen Abnahme |

Eine DB-bezogene primäre Durchsetzung darf später keine leere Database Object ID besitzen. Diese Phase definiert nur das Schema des Registers; Datenbankobjekte, Tests, Schema-Erwartungsliste und CI-Linkage sind noch nicht implementiert.

## 30. Explizite v1-Domain-Non-Goals

- keine freistehenden Artikel; genau ein Hauptartikel je Entity
- keine frei erstellbaren Entity Classes
- keine Entity Reference Fields oder Entity IDs in Custom-Field-JSONB
- keine spezialisierten Relationstabellen oder konkurrierende semantische Modelle je Graphansicht
- keine automatische Relation aus Fließtext, Marker oder Visual-only Connector
- keine automatische Entity-Erkennung, NLP-Extraktion oder Vector Search
- keine weiteren Genre-Presets außer `core` und `sci_fi`
- keine weiteren spezialisierten Graph-Presets neben den sieben abschließenden Kinds
- kein ungefilterter Full-World-Graph, keine 3D-Graphen, Graph Analytics, Community Detection oder Centrality Scores
- kein allgemeiner/restorable World-JSON-Import und kein Import-Endpunkt
- kein Domain Hard Delete und kein physischer Asset-Purge
- keine Formeln, Scripts, Custom Code, dynamische Variablen oder Ausführung in Entity Types oder Artikelvorlagen
- keine Graphdatenbank, kein zweites Persistenzsystem und kein zweiter Graph-Renderer
- keine GIS-, Orbitalphysik-, automatische Reisezeit- oder Routenoptimierungsfunktionen
- keine Realtime-Collaboration, Kommentare/Track Changes, AI Writing oder autonome AI-Änderungen
