// Structure of a World file, one step per version. Never change a step that
// has been released; add a new one. The position in the list is the version
// stored in the file (PRAGMA user_version).

import type { WorldDb } from './world-db';

export const MIGRATIONS: ReadonlyArray<(db: WorldDb) => void> = [
  // 1: the World itself (exactly one row)
  (db) => {
    db.exec(`
      CREATE TABLE world (
        singleton    INTEGER PRIMARY KEY CHECK (singleton = 1),
        id           TEXT NOT NULL,
        name         TEXT NOT NULL,
        era_suffix   TEXT NOT NULL DEFAULT '',
        present_year INTEGER NOT NULL,
        created_by   TEXT NOT NULL,
        created_at   TEXT NOT NULL,
        updated_at   TEXT NOT NULL
      ) STRICT;
    `);
  },

  // 2: Entries, their types and Aliases, and each Author's Favorites (M1.2)
  (db) => {
    db.exec(`
      -- Entry Types are data (ADR 0005). The Base Types are added here as built-in
      -- rows without a name of their own; own types (M1.3) add rows with a name.
      CREATE TABLE entry_type (
        id        TEXT PRIMARY KEY,
        base_type TEXT NOT NULL,
        name      TEXT,
        position  INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE entry (
        id         TEXT PRIMARY KEY,
        type_id    TEXT NOT NULL REFERENCES entry_type(id),
        name       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL,
        -- Trash: the Entry stays complete, only these are set (restore view in M5).
        trashed_at TEXT,
        trashed_by TEXT
      ) STRICT;
      CREATE INDEX entry_by_type ON entry(type_id, trashed_at);

      CREATE TABLE entry_alias (
        entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        name     TEXT NOT NULL,
        PRIMARY KEY (entry_id, position)
      ) STRICT;

      -- Favorites belong to an Author, not to the World. Stored in the World so
      -- they travel with the folder (Handover) and work the same in Server Mode.
      CREATE TABLE favorite (
        author     TEXT NOT NULL,
        entry_id   TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (author, entry_id)
      ) STRICT;
    `);
    // Written out instead of using BASE_TYPES: a released step must never change.
    const baseTypes = ['character', 'life-form', 'place', 'organization', 'state', 'event', 'vehicle', 'item', 'technology', 'culture', 'concept', 'note'];
    const insert = db.prepare('INSERT INTO entry_type (id, base_type, name, position) VALUES (?, ?, NULL, ?)');
    baseTypes.forEach((t, i) => insert.run(t, t, i));
  },

  // 3: Templates, Fields, Extra Fields, their values and choice lists (M1.3, ADR 0005)
  (db) => {
    db.exec(`
      -- Options of 'choice' Fields. Place Kinds and Organization Categories are shared
      -- lists (builtin set); every other choice Field has a list of its own.
      CREATE TABLE choice_list (
        id      TEXT PRIMARY KEY,
        builtin TEXT UNIQUE
      ) STRICT;

      -- Options that came with the World have a key and no name: their name comes from
      -- the language file until an author renames them. Same for fields below.
      CREATE TABLE choice_option (
        id       TEXT PRIMARY KEY,
        list_id  TEXT NOT NULL REFERENCES choice_list(id) ON DELETE CASCADE,
        key      TEXT,
        name     TEXT,
        position INTEGER NOT NULL,
        CHECK (key IS NOT NULL OR name IS NOT NULL)
      ) STRICT;

      -- A Template Field (type_id set) or an Extra Field of one Entry (entry_id set).
      CREATE TABLE field (
        id       TEXT PRIMARY KEY,
        type_id  TEXT REFERENCES entry_type(id) ON DELETE CASCADE,
        entry_id TEXT REFERENCES entry(id) ON DELETE CASCADE,
        key      TEXT,
        name     TEXT,
        kind     TEXT NOT NULL CHECK (kind IN ('text', 'number', 'boolean', 'choice')),
        list_id  TEXT REFERENCES choice_list(id),
        multiple INTEGER NOT NULL DEFAULT 0,
        unit     TEXT NOT NULL DEFAULT '',
        position INTEGER NOT NULL,
        CHECK ((type_id IS NULL) <> (entry_id IS NULL)),
        CHECK (key IS NOT NULL OR name IS NOT NULL),
        CHECK ((kind = 'choice') = (list_id IS NOT NULL))
      ) STRICT;
      CREATE INDEX field_by_type ON field(type_id, position);
      CREATE INDEX field_by_entry ON field(entry_id, position);

      -- One row per filled Field. JSON: text, number, true/false or a list of option ids.
      CREATE TABLE field_value (
        entry_id TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        field_id TEXT NOT NULL REFERENCES field(id) ON DELETE CASCADE,
        value    TEXT NOT NULL,
        PRIMARY KEY (entry_id, field_id)
      ) STRICT;
      CREATE INDEX field_value_by_field ON field_value(field_id);
    `);

    // Start values, written out: a released step must never change.
    const lists: Array<[id: string, builtin: string | null, options: string[]]> = [
      ['place-kind', 'place-kind', ['galaxy', 'sector', 'system', 'star', 'planet', 'moon', 'station', 'region', 'city', 'district', 'building']],
      ['organization-category', 'organization-category', ['producer', 'government', 'military', 'rebellion', 'private-army', 'gang', 'racing-club']],
      ['note-status', null, ['idea', 'draft', 'used', 'discarded']],
    ];
    const insertList = db.prepare('INSERT INTO choice_list (id, builtin) VALUES (?, ?)');
    const insertOption = db.prepare('INSERT INTO choice_option (id, list_id, key, name, position) VALUES (?, ?, ?, NULL, ?)');
    for (const [id, builtin, options] of lists) {
      insertList.run(id, builtin);
      options.forEach((key, i) => insertOption.run(`${id}.${key}`, id, key, i));
    }

    // [type, key, kind, list, multiple, unit]
    const fields: Array<[string, string, string, string | null, number, string]> = [
      ['character', 'gender', 'text', null, 0, ''],
      ['character', 'occupation', 'text', null, 0, ''],
      ['character', 'title', 'text', null, 0, ''],
      ['life-form', 'sapient', 'boolean', null, 0, ''],
      ['life-form', 'lifespan', 'number', null, 0, ''],
      ['life-form', 'habitat', 'text', null, 0, ''],
      ['place', 'place-kind', 'choice', 'place-kind', 0, ''],
      ['place', 'climate', 'text', null, 0, ''],
      ['place', 'gravity', 'number', null, 0, 'g'],
      ['place', 'population', 'number', null, 0, ''],
      ['organization', 'categories', 'choice', 'organization-category', 1, ''],
      ['organization', 'members', 'number', null, 0, ''],
      ['organization', 'motto', 'text', null, 0, ''],
      ['state', 'government', 'text', null, 0, ''],
      ['state', 'population', 'number', null, 0, ''],
      ['state', 'currency', 'text', null, 0, ''],
      ['event', 'outcome', 'text', null, 0, ''],
      ['vehicle', 'class', 'text', null, 0, ''],
      ['vehicle', 'crew', 'number', null, 0, ''],
      ['vehicle', 'length', 'number', null, 0, 'm'],
      ['vehicle', 'armed', 'boolean', null, 0, ''],
      ['item', 'material', 'text', null, 0, ''],
      ['technology', 'purpose', 'text', null, 0, ''],
      ['culture', 'language', 'text', null, 0, ''],
      ['culture', 'beliefs', 'text', null, 0, ''],
      ['note', 'status', 'choice', 'note-status', 0, ''],
    ];
    const insertField = db.prepare(
      `INSERT INTO field (id, type_id, entry_id, key, name, kind, list_id, multiple, unit, position)
       VALUES (?, ?, NULL, ?, NULL, ?, ?, ?, ?, ?)`,
    );
    const positions = new Map<string, number>();
    for (const [type, key, kind, list, multiple, unit] of fields) {
      const pos = positions.get(type) ?? 0;
      positions.set(type, pos + 1);
      insertField.run(`${type}.${key}`, type, key, kind, list, multiple, unit, pos);
    }
  },

  // 4: Text of an Entry, its Mentions and Revisions (M1.4, ADR 0004)
  (db) => {
    db.exec(`
      -- Kept apart from 'entry' so listing Entries never reads their texts.
      -- doc: the editor's JSON. plain: text version for the search, with the current
      -- names of mentioned Entries (rebuilt when one of them is renamed).
      CREATE TABLE entry_text (
        entry_id TEXT PRIMARY KEY REFERENCES entry(id) ON DELETE CASCADE,
        doc      TEXT NOT NULL,
        plain    TEXT NOT NULL
      ) STRICT;

      -- Which Entry's text mentions which Entry. Derived from entry_text on every save.
      -- No reference on target_id: a Mention may point to an Entry deleted later.
      CREATE TABLE mention (
        entry_id  TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        target_id TEXT NOT NULL,
        PRIMARY KEY (entry_id, target_id)
      ) STRICT;
      CREATE INDEX mention_by_target ON mention(target_id);

      -- Earlier states of a text. One row per writing session of an Author: saves of the
      -- same Author shortly after each other update the newest row instead of adding one.
      CREATE TABLE entry_revision (
        id         INTEGER PRIMARY KEY,
        entry_id   TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        doc        TEXT NOT NULL,
        author     TEXT NOT NULL,
        started_at TEXT NOT NULL,
        saved_at   TEXT NOT NULL
      ) STRICT;
      CREATE INDEX entry_revision_by_entry ON entry_revision(entry_id, id);
    `);
  },

  // 5: Search over names, Aliases and texts (M1.5). Derived data only: kept up to date
  // by triggers, so no code path can forget it, and rebuilt from the tables here.
  (db) => {
    db.exec(`
      -- The full-text table needs whole numbers as row ids; Entries have text ids.
      -- An explicit INTEGER PRIMARY KEY keeps these numbers stable (also after VACUUM).
      CREATE TABLE search_key (
        doc      INTEGER PRIMARY KEY,
        entry_id TEXT NOT NULL UNIQUE
      ) STRICT;

      -- trigram: finds any part of a word ("schiff" in "Raumschiff"), ignores case and
      -- accents. Needs at least 3 characters per search word.
      CREATE VIRTUAL TABLE entry_search USING fts5(name, aliases, plain, tokenize = 'trigram remove_diacritics 1');

      CREATE TRIGGER entry_search_insert AFTER INSERT ON entry BEGIN
        INSERT INTO search_key (entry_id) VALUES (new.id);
        INSERT INTO entry_search (rowid, name, aliases, plain)
          VALUES ((SELECT doc FROM search_key WHERE entry_id = new.id), new.name, '', '');
      END;

      CREATE TRIGGER entry_search_rename AFTER UPDATE OF name ON entry BEGIN
        UPDATE entry_search SET name = new.name WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = new.id);
      END;

      CREATE TRIGGER entry_search_delete AFTER DELETE ON entry BEGIN
        DELETE FROM entry_search WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = old.id);
        DELETE FROM search_key WHERE entry_id = old.id;
      END;

      CREATE TRIGGER entry_search_alias_insert AFTER INSERT ON entry_alias BEGIN
        UPDATE entry_search
          SET aliases = (SELECT group_concat(name, char(10)) FROM (SELECT name FROM entry_alias WHERE entry_id = new.entry_id ORDER BY position))
          WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = new.entry_id);
      END;

      CREATE TRIGGER entry_search_alias_delete AFTER DELETE ON entry_alias BEGIN
        UPDATE entry_search
          SET aliases = coalesce((SELECT group_concat(name, char(10)) FROM (SELECT name FROM entry_alias WHERE entry_id = old.entry_id ORDER BY position)), '')
          WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = old.entry_id);
      END;

      CREATE TRIGGER entry_search_text_insert AFTER INSERT ON entry_text BEGIN
        UPDATE entry_search SET plain = new.plain WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = new.entry_id);
      END;

      CREATE TRIGGER entry_search_text_update AFTER UPDATE OF plain ON entry_text BEGIN
        UPDATE entry_search SET plain = new.plain WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = new.entry_id);
      END;

      -- Worlds from M1.2 to M1.4 already have Entries.
      INSERT INTO search_key (entry_id) SELECT id FROM entry ORDER BY rowid;
      INSERT INTO entry_search (rowid, name, aliases, plain)
        SELECT k.doc, e.name,
               coalesce((SELECT group_concat(name, char(10)) FROM (SELECT name FROM entry_alias a WHERE a.entry_id = e.id ORDER BY position)), ''),
               coalesce((SELECT plain FROM entry_text t WHERE t.entry_id = e.id), '')
        FROM search_key k JOIN entry e ON e.id = k.entry_id;
    `);
  },

  // 6: Field values in the search (M1.6, Issue #24). Text Fields with their value,
  // choice Fields with the names of the chosen options ("Climate: Cold desert").
  // Like step 5 only derived data, kept up to date by triggers.
  (db) => {
    db.exec(`
      -- English names of the Fields and options that came with the World (they have a
      -- key and no name). Copied from the language file each time the World is opened
      -- (syncBuiltinNames), because the World file cannot read the language file itself.
      CREATE TABLE builtin_name (
        kind TEXT NOT NULL CHECK (kind IN ('field', 'option')),
        key  TEXT NOT NULL,
        name TEXT NOT NULL,
        PRIMARY KEY (kind, key)
      ) STRICT;

      -- One line per filled text or choice Field: "Name: value". Numbers, yes/no and
      -- (later) dates are left out, searching them brings nothing.
      CREATE VIEW entry_fields_text AS
        SELECT entry_id, group_concat(line, char(10)) AS text FROM (
          SELECT v.entry_id,
                 coalesce(f.name, fn.name, f.key) || ': ' ||
                 CASE f.kind
                   WHEN 'text' THEN json_extract(v.value, '$')
                   ELSE (SELECT group_concat(n, ', ') FROM (
                           SELECT coalesce(o.name, onm.name, o.key) AS n
                           FROM json_each(v.value) j
                           JOIN choice_option o ON o.id = j.value
                           LEFT JOIN builtin_name onm ON onm.kind = 'option' AND onm.key = o.key
                           ORDER BY o.position))
                 END AS line
          FROM field_value v
          JOIN field f ON f.id = v.field_id
          LEFT JOIN builtin_name fn ON fn.kind = 'field' AND fn.key = f.key
          WHERE f.kind IN ('text', 'choice')
          ORDER BY v.entry_id, f.entry_id IS NOT NULL, f.position
        )
        WHERE line IS NOT NULL
        GROUP BY entry_id;

      -- A full-text table cannot get a new column: build it again with 'fields'.
      DROP TABLE entry_search;
      CREATE VIRTUAL TABLE entry_search USING fts5(name, aliases, fields, plain, tokenize = 'trigram remove_diacritics 1');

      DROP TRIGGER entry_search_insert;
      CREATE TRIGGER entry_search_insert AFTER INSERT ON entry BEGIN
        INSERT INTO search_key (entry_id) VALUES (new.id);
        INSERT INTO entry_search (rowid, name, aliases, fields, plain)
          VALUES ((SELECT doc FROM search_key WHERE entry_id = new.id), new.name, '', '', '');
      END;

      CREATE TRIGGER entry_search_value_insert AFTER INSERT ON field_value BEGIN
        UPDATE entry_search SET fields = coalesce((SELECT text FROM entry_fields_text WHERE entry_id = new.entry_id), '')
          WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = new.entry_id);
      END;

      CREATE TRIGGER entry_search_value_update AFTER UPDATE ON field_value BEGIN
        UPDATE entry_search SET fields = coalesce((SELECT text FROM entry_fields_text WHERE entry_id = new.entry_id), '')
          WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = new.entry_id);
      END;

      -- Also fires when a Field or an Entry is deleted (the values go with them).
      CREATE TRIGGER entry_search_value_delete AFTER DELETE ON field_value BEGIN
        UPDATE entry_search SET fields = coalesce((SELECT text FROM entry_fields_text WHERE entry_id = old.entry_id), '')
          WHERE rowid = (SELECT doc FROM search_key WHERE entry_id = old.entry_id);
      END;

      CREATE TRIGGER entry_search_field_rename AFTER UPDATE OF name ON field BEGIN
        UPDATE entry_search SET fields = coalesce((SELECT text FROM entry_fields_text t
                                                   JOIN search_key k ON k.entry_id = t.entry_id
                                                   WHERE k.doc = entry_search.rowid), '')
          WHERE rowid IN (SELECT k.doc FROM field_value v JOIN search_key k ON k.entry_id = v.entry_id WHERE v.field_id = new.id);
      END;

      CREATE TRIGGER entry_search_option_rename AFTER UPDATE OF name ON choice_option BEGIN
        UPDATE entry_search SET fields = coalesce((SELECT text FROM entry_fields_text t
                                                   JOIN search_key k ON k.entry_id = t.entry_id
                                                   WHERE k.doc = entry_search.rowid), '')
          WHERE rowid IN (SELECT k.doc FROM field_value v, json_each(v.value) j
                          JOIN search_key k ON k.entry_id = v.entry_id
                          JOIN field f ON f.id = v.field_id
                          WHERE f.kind = 'choice' AND j.value = new.id);
      END;

      INSERT INTO entry_search (rowid, name, aliases, fields, plain)
        SELECT k.doc, e.name,
               coalesce((SELECT group_concat(name, char(10)) FROM (SELECT name FROM entry_alias a WHERE a.entry_id = e.id ORDER BY position)), ''),
               coalesce((SELECT text FROM entry_fields_text f WHERE f.entry_id = e.id), ''),
               coalesce((SELECT plain FROM entry_text t WHERE t.entry_id = e.id), '')
        FROM search_key k JOIN entry e ON e.id = k.entry_id;
    `);
  },

  // 7: Relation Groups, Relation Types, Relations and Reference Fields (M2.1, ADR 0005, ADR 0006).
  // Runs with foreign keys switched off (see migrate), because the field table is built anew.
  (db) => {
    db.exec(`
      -- Groups and types that came with the World have a key and no name: their labels come
      -- from the language file until an author renames them (same as Fields and options).
      CREATE TABLE relation_group (
        id       TEXT PRIMARY KEY,
        key      TEXT,
        name     TEXT,
        position INTEGER NOT NULL,
        CHECK (key IS NOT NULL OR name IS NOT NULL)
      ) STRICT;

      -- source_types / target_types: JSON lists of Base Types. Two-way types (directed = 0)
      -- have the same list on both sides and no backward label.
      CREATE TABLE relation_type (
        id            TEXT PRIMARY KEY,
        key           TEXT,
        group_id      TEXT NOT NULL REFERENCES relation_group(id),
        position      INTEGER NOT NULL,
        directed      INTEGER NOT NULL CHECK (directed IN (0, 1)),
        forward_name  TEXT,
        backward_name TEXT,
        source_types  TEXT NOT NULL,
        target_types  TEXT NOT NULL,
        no_cycles     INTEGER NOT NULL DEFAULT 0 CHECK (no_cycles IN (0, 1)),
        single_target INTEGER NOT NULL DEFAULT 0 CHECK (single_target IN (0, 1)),
        has_parentage INTEGER NOT NULL DEFAULT 0 CHECK (has_parentage IN (0, 1)),
        CHECK (key IS NOT NULL OR forward_name IS NOT NULL),
        CHECK (directed = 1 OR (backward_name IS NULL AND no_cycles = 0 AND single_target = 0))
      ) STRICT;
      CREATE INDEX relation_type_by_group ON relation_type(group_id, position);

      -- One Relation of one type between two Entries. Two-way Relations are stored with the
      -- smaller id as source, so A-B and B-A are the same row. Time Spans follow in M3.
      CREATE TABLE relation (
        id         TEXT PRIMARY KEY,
        type_id    TEXT NOT NULL REFERENCES relation_type(id) ON DELETE CASCADE,
        source_id  TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        target_id  TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        certainty  TEXT NOT NULL DEFAULT 'confirmed' CHECK (certainty IN ('confirmed', 'rumor', 'disputed')),
        role       TEXT NOT NULL DEFAULT '',
        parentage  TEXT CHECK (parentage IN ('biological', 'adopted', 'step', 'foster')),
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL,
        CHECK (source_id <> target_id),
        UNIQUE (type_id, source_id, target_id)
      ) STRICT;
      CREATE INDEX relation_by_source ON relation(source_id, type_id);
      CREATE INDEX relation_by_target ON relation(target_id, type_id);

      -- The field kind was fixed to four values: build the table anew with 'reference'.
      -- A Reference Field stores no values; its content are Relations (ADR 0006).
      DROP VIEW entry_fields_text;
      CREATE TABLE field_new (
        id               TEXT PRIMARY KEY,
        type_id          TEXT REFERENCES entry_type(id) ON DELETE CASCADE,
        entry_id         TEXT REFERENCES entry(id) ON DELETE CASCADE,
        key              TEXT,
        name             TEXT,
        kind             TEXT NOT NULL CHECK (kind IN ('text', 'number', 'boolean', 'choice', 'reference')),
        list_id          TEXT REFERENCES choice_list(id),
        multiple         INTEGER NOT NULL DEFAULT 0,
        unit             TEXT NOT NULL DEFAULT '',
        relation_type_id TEXT REFERENCES relation_type(id),
        direction        TEXT CHECK (direction IN ('source', 'target')),
        position         INTEGER NOT NULL,
        CHECK ((type_id IS NULL) <> (entry_id IS NULL)),
        CHECK (key IS NOT NULL OR name IS NOT NULL),
        CHECK ((kind = 'choice') = (list_id IS NOT NULL)),
        CHECK ((kind = 'reference') = (relation_type_id IS NOT NULL)),
        CHECK ((relation_type_id IS NULL) = (direction IS NULL))
      ) STRICT;
      INSERT INTO field_new (id, type_id, entry_id, key, name, kind, list_id, multiple, unit, position)
        SELECT id, type_id, entry_id, key, name, kind, list_id, multiple, unit, position FROM field;
      DROP TABLE field;
      PRAGMA legacy_alter_table = ON;
      ALTER TABLE field_new RENAME TO field;
      PRAGMA legacy_alter_table = OFF;
      CREATE INDEX field_by_type ON field(type_id, position);
      CREATE INDEX field_by_entry ON field(entry_id, position);

      -- Built-in names of Relation Groups and Relation Types join those of Fields and options.
      DROP TABLE builtin_name;
      CREATE TABLE builtin_name (
        kind TEXT NOT NULL CHECK (kind IN ('field', 'option', 'relation-group', 'relation-forward', 'relation-backward')),
        key  TEXT NOT NULL,
        name TEXT NOT NULL,
        PRIMARY KEY (kind, key)
      ) STRICT;

      -- Same as in step 6.
      CREATE VIEW entry_fields_text AS
        SELECT entry_id, group_concat(line, char(10)) AS text FROM (
          SELECT v.entry_id,
                 coalesce(f.name, fn.name, f.key) || ': ' ||
                 CASE f.kind
                   WHEN 'text' THEN json_extract(v.value, '$')
                   ELSE (SELECT group_concat(n, ', ') FROM (
                           SELECT coalesce(o.name, onm.name, o.key) AS n
                           FROM json_each(v.value) j
                           JOIN choice_option o ON o.id = j.value
                           LEFT JOIN builtin_name onm ON onm.kind = 'option' AND onm.key = o.key
                           ORDER BY o.position))
                 END AS line
          FROM field_value v
          JOIN field f ON f.id = v.field_id
          LEFT JOIN builtin_name fn ON fn.kind = 'field' AND fn.key = f.key
          WHERE f.kind IN ('text', 'choice')
          ORDER BY v.entry_id, f.entry_id IS NOT NULL, f.position
        )
        WHERE line IS NOT NULL
        GROUP BY entry_id;

      -- Same as in step 6; it went with the old field table.
      CREATE TRIGGER entry_search_field_rename AFTER UPDATE OF name ON field BEGIN
        UPDATE entry_search SET fields = coalesce((SELECT text FROM entry_fields_text t
                                                   JOIN search_key k ON k.entry_id = t.entry_id
                                                   WHERE k.doc = entry_search.rowid), '')
          WHERE rowid IN (SELECT k.doc FROM field_value v JOIN search_key k ON k.entry_id = v.entry_id WHERE v.field_id = new.id);
      END;
    `);

    // Start list, written out: a released step must never change.
    const groups = ['family', 'personal', 'organization', 'places', 'economy', 'diplomacy', 'events', 'general'];
    const insertGroup = db.prepare('INSERT INTO relation_group (id, key, name, position) VALUES (?, ?, NULL, ?)');
    groups.forEach((g, i) => insertGroup.run(g, g, i));

    const C = 'character';
    const L = 'life-form';
    const P = 'place';
    const O = 'organization';
    const S = 'state';
    const E = 'event';
    const V = 'vehicle';
    const I = 'item';
    const T = 'technology';
    const allButNote = [C, L, P, O, S, E, V, I, T, 'culture', 'concept'];
    // [key, group, directed, source types, target types, no cycles, single target, parentage]
    const types: Array<[string, string, number, string[], string[], number, number, number]> = [
      ['parent-of', 'family', 1, [C], [C], 1, 0, 1],
      ['married-to', 'family', 0, [C], [C], 0, 0, 0],
      ['partner-of', 'family', 0, [C], [C], 0, 0, 0],
      ['sibling-of', 'family', 0, [C], [C], 0, 0, 0],
      ['friend-of', 'personal', 0, [C], [C], 0, 0, 0],
      ['rival-of', 'personal', 0, [C], [C], 0, 0, 0],
      ['enemy-of', 'personal', 0, [C], [C], 0, 0, 0],
      ['loves', 'personal', 1, [C], [C], 0, 0, 0],
      ['hates', 'personal', 1, [C], [C], 0, 0, 0],
      ['mentor-of', 'personal', 1, [C], [C], 0, 0, 0],
      ['serves', 'personal', 1, [C], [C, O, S], 0, 0, 0],
      ['member-of', 'organization', 1, [C], [O, S], 0, 0, 0],
      ['works-for', 'organization', 1, [C], [O, S], 0, 0, 0],
      ['leads', 'organization', 1, [C], [O, S], 0, 0, 0],
      ['founded', 'organization', 1, [C, O, S], [O, S], 0, 0, 0],
      ['part-of', 'organization', 1, [O, S], [O, S], 1, 0, 0],
      ['located-in', 'places', 1, [P], [P], 1, 1, 0],
      ['comes-from', 'places', 1, [C, L], [P], 0, 0, 0],
      ['lives-in', 'places', 1, [C], [P], 0, 0, 0],
      ['based-in', 'places', 1, [O, S], [P], 0, 0, 0],
      ['controls', 'places', 1, [O, S], [P], 0, 0, 0],
      ['has-capital', 'places', 1, [S], [P], 0, 1, 0],
      ['owns', 'economy', 1, [C, O, S], [P, O, V, I], 0, 0, 0],
      ['produces', 'economy', 1, [O, S], [V, I, T], 0, 0, 0],
      ['supplies', 'economy', 1, [O, S], [O, S], 0, 0, 0],
      ['trades-with', 'economy', 0, [O, S], [O, S], 0, 0, 0],
      ['allied-with', 'diplomacy', 0, [O, S], [O, S], 0, 0, 0],
      ['at-war-with', 'diplomacy', 0, [O, S], [O, S], 0, 0, 0],
      ['hostile-to', 'diplomacy', 0, [O, S], [O, S], 0, 0, 0],
      ['vassal-of', 'diplomacy', 1, [S], [S], 1, 0, 0],
      ['took-part-in', 'events', 1, [C, O, S, V], [E], 0, 0, 0],
      ['took-place-at', 'events', 1, [E], [P], 0, 0, 0],
      ['is-a', 'general', 1, [C], [L], 0, 0, 0],
      ['successor-of', 'general', 1, allButNote, allButNote, 1, 0, 0],
    ];
    const insertType = db.prepare(
      `INSERT INTO relation_type (id, key, group_id, position, directed, forward_name, backward_name,
                                  source_types, target_types, no_cycles, single_target, has_parentage)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
    );
    const positions = new Map<string, number>();
    for (const [key, group, directed, sources, targets, noCycles, single, parentage] of types) {
      const pos = positions.get(group) ?? 0;
      positions.set(group, pos + 1);
      insertType.run(key, key, group, pos, directed, JSON.stringify(sources), JSON.stringify(targets), noCycles, single, parentage);
    }

    // Start Reference Fields, appended to the Templates of the Base Type and of every own
    // type built on it. Existing Fields stay as they are. [base type, key, relation type, direction]
    const refs: Array<[string, string, string, string]> = [
      ['character', 'species', 'is-a', 'source'],
      ['character', 'homeworld', 'comes-from', 'source'],
      ['place', 'located-in', 'located-in', 'source'],
      ['state', 'capital', 'has-capital', 'source'],
    ];
    const typesOf = db.prepare('SELECT id FROM entry_type WHERE base_type = ? ORDER BY position');
    const nextPos = db.prepare('SELECT coalesce(MAX(position), -1) + 1 AS p FROM field WHERE type_id = ?');
    const insertField = db.prepare(
      `INSERT INTO field (id, type_id, entry_id, key, name, kind, list_id, multiple, unit, relation_type_id, direction, position)
       VALUES (?, ?, NULL, ?, NULL, 'reference', NULL, 0, '', ?, ?, ?)`,
    );
    for (const [base, key, relationType, direction] of refs) {
      for (const { id } of typesOf.all(base) as Array<{ id: string }>) {
        const { p } = nextPos.get(id) as { p: number };
        // The built-in type of a Base Type has the Base Type as its id (step 2).
        insertField.run(id === base ? `${base}.${key}` : `${id}.${key}`, id, key, relationType, direction, p);
      }
    }
  },
  // 8: Lifespans, Existences and Event dates. Existing Entries are Undated.
  (db) => {
    db.exec(`
      CREATE TABLE entry_time_span (
        entry_id TEXT PRIMARY KEY NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        start_kind TEXT NOT NULL CHECK (start_kind IN ('date', 'unknown')),
        start_value INTEGER,
        start_granularity TEXT,
        start_precision TEXT,
        start_value2 INTEGER,
        start_granularity2 TEXT,
        end_kind TEXT CHECK (end_kind IN ('date', 'unknown', 'open')),
        end_value INTEGER,
        end_granularity TEXT,
        end_precision TEXT,
        end_value2 INTEGER,
        end_granularity2 TEXT
      ) STRICT;
    `);
  },
  // 9: Present becomes a World Date. Existing years keep year granularity.
  (db) => {
    // Calendar conversion, written out: a released step must never change.
    const secondsAtYearStart = (year: number) => {
      const days = 365 * year + Math.floor((year + 3) / 4) - Math.floor((year + 99) / 100) + Math.floor((year + 399) / 400);
      return days * 86_400;
    };
    const world = db.prepare('SELECT present_year FROM world WHERE singleton = 1').get() as { present_year: number } | undefined;
    db.exec(`
      ALTER TABLE world RENAME COLUMN present_year TO present_value;
      ALTER TABLE world ADD COLUMN present_granularity TEXT NOT NULL DEFAULT 'year'
        CHECK (present_granularity IN ('year', 'month', 'day'));
    `);
    if (world) {
      db.prepare('UPDATE world SET present_value = ? WHERE singleton = 1').run(secondsAtYearStart(world.present_year));
    }
  },
  // 10: Relations can recur. Existing Relations keep their IDs and remain timeless.
  (db) => {
    db.exec(`
      CREATE TABLE relation_new (
        id         TEXT PRIMARY KEY,
        type_id    TEXT NOT NULL REFERENCES relation_type(id) ON DELETE CASCADE,
        source_id  TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        target_id  TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        certainty  TEXT NOT NULL DEFAULT 'confirmed' CHECK (certainty IN ('confirmed', 'rumor', 'disputed')),
        role       TEXT NOT NULL DEFAULT '',
        parentage  TEXT CHECK (parentage IN ('biological', 'adopted', 'step', 'foster')),
        created_at TEXT NOT NULL,
        created_by TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL,
        start_kind TEXT CHECK (start_kind IN ('date', 'unknown')),
        start_value INTEGER,
        start_granularity TEXT,
        start_precision TEXT,
        start_value2 INTEGER,
        start_granularity2 TEXT,
        end_kind TEXT CHECK (end_kind IN ('date', 'unknown', 'open')),
        end_value INTEGER,
        end_granularity TEXT,
        end_precision TEXT,
        end_value2 INTEGER,
        end_granularity2 TEXT,
        CHECK (source_id <> target_id),
        CHECK ((start_kind IS NULL) = (end_kind IS NULL))
      ) STRICT;
      INSERT INTO relation_new (id, type_id, source_id, target_id, certainty, role, parentage, created_at, created_by, updated_at, updated_by)
        SELECT id, type_id, source_id, target_id, certainty, role, parentage, created_at, created_by, updated_at, updated_by FROM relation;
      DROP TABLE relation;
      ALTER TABLE relation_new RENAME TO relation;
      CREATE INDEX relation_by_source ON relation(source_id, type_id);
      CREATE INDEX relation_by_target ON relation(target_id, type_id);
      CREATE INDEX relation_by_type ON relation(type_id);
    `);
  },
  // 11: Image Files live alongside the World file. Entries only store their reference.
  (db) => {
    db.exec(`
      CREATE TABLE image_file (
        id            TEXT PRIMARY KEY,
        filename      TEXT NOT NULL UNIQUE,
        original_name TEXT NOT NULL,
        media_type    TEXT NOT NULL CHECK (media_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
        size          INTEGER NOT NULL,
        width         INTEGER NOT NULL,
        height        INTEGER NOT NULL,
        created_by    TEXT NOT NULL,
        created_at    TEXT NOT NULL
      ) STRICT;
      ALTER TABLE entry ADD COLUMN entry_image_id TEXT REFERENCES image_file(id);
    `);
  },
  // 12: Replace stored Author names with references without changing any other world data.
  (db) => {
    const authorColumns = {
      world: ['created_by'],
      entry: ['created_by', 'updated_by', 'trashed_by'],
      favorite: ['author'],
      entry_revision: ['author'],
      relation: ['created_by', 'updated_by'],
      image_file: ['created_by'],
    };
    db.exec(`
      CREATE TABLE author_list (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL
      ) STRICT;
      CREATE INDEX author_list_by_name ON author_list(name);
      CREATE TABLE change_log (
        id INTEGER PRIMARY KEY,
        changed_at TEXT NOT NULL,
        author_id TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        -- Keep the Entry's ID even after Delete Forever.
        entry_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN (
          'text', 'field', 'alias', 'image', 'relation', 'trash', 'restore',
          'delete_forever', 'settings', 'create', 'rename'
        )),
        revision_id INTEGER REFERENCES entry_revision(id) ON DELETE SET NULL,
        UNIQUE (revision_id, kind)
      ) STRICT;
    `);
    const names = Object.entries(authorColumns).flatMap(([table, columns]) =>
      columns.map((column) => `SELECT ${column} AS name FROM ${table}`)).join(' UNION ');
    db.exec(`
      INSERT INTO author_list (id, name)
      SELECT 'legacy:' || lower(hex(randomblob(16))), name FROM (${names}) WHERE name IS NOT NULL;
    `);

    // Rebuild these tables to add foreign keys. Copy their rowids so existing sort
    // order survives, and recreate their explicit indexes and triggers after the copy.
    // Other tables and views keep referring to the original table names.
    db.exec('PRAGMA legacy_alter_table = ON');
    try {
      for (const [table, authors] of Object.entries(authorColumns)) {
        const schema = db.prepare(`
          SELECT type, sql FROM sqlite_schema WHERE tbl_name = ? AND sql IS NOT NULL ORDER BY type = 'table' DESC
        `).all(table) as { type: string; sql: string }[];
        const [definition, ...objects] = schema;
        const copy = `${table}_with_authors`;
        const definitionSql = definition!.sql;
        const body = definitionSql.slice(definitionSql.indexOf('('));
        const withAuthorKeys = body.replace(/\) STRICT$/, `, ${authors.map((column) =>
            `FOREIGN KEY (${column}) REFERENCES author_list(id) ON UPDATE CASCADE`).join(', ')}) STRICT`);
        if (withAuthorKeys === body) throw new Error(`Migration 12 could not add author references to ${table}`);
        const columns = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string; pk: number }[]);
        const keepRowid = !columns.some((column) => column.type === 'INTEGER' && column.pk === 1);
        const names = columns.map((column) => column.name);
        const values = names.map((column) => authors.includes(column)
          ? `(SELECT id FROM author_list WHERE name = old.${column})` : `old.${column}`);
        db.exec(`
          CREATE TABLE ${copy} ${withAuthorKeys};
          INSERT INTO ${copy} (${keepRowid ? 'rowid, ' : ''}${names.join(', ')})
          SELECT ${keepRowid ? 'old.rowid, ' : ''}${values.join(', ')} FROM ${table} old;
          DROP TABLE ${table};
          ALTER TABLE ${copy} RENAME TO ${table};
        `);
        for (const object of objects) db.exec(object.sql);
      }
    } finally {
      db.exec('PRAGMA legacy_alter_table = OFF');
    }
  },
  // 13: the Owner's AI Access preference travels with the World file.
  (db) => {
    db.exec('ALTER TABLE world ADD COLUMN allow_ai_access INTEGER NOT NULL DEFAULT 1 CHECK (allow_ai_access IN (0, 1))');
  },
  // 14: Maps of Places and their Markers (M10, ADR 0009). The Change Log learns the kind 'map'.
  (db) => {
    db.exec(`
      -- One Map per Place: the Place is the key. The image itself stays in image_file (never deleted).
      CREATE TABLE map (
        place_id   TEXT PRIMARY KEY REFERENCES entry(id) ON DELETE CASCADE,
        image_id   TEXT NOT NULL REFERENCES image_file(id),
        created_by TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        created_at TEXT NOT NULL,
        updated_by TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        updated_at TEXT NOT NULL
      ) STRICT;

      -- A position as a share of the image's width and height, so it survives Replace image.
      CREATE TABLE marker (
        id           TEXT PRIMARY KEY,
        map_place_id TEXT NOT NULL REFERENCES map(place_id) ON DELETE CASCADE,
        entry_id     TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        x            REAL NOT NULL CHECK (x BETWEEN 0 AND 1),
        y            REAL NOT NULL CHECK (y BETWEEN 0 AND 1),
        created_by   TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        created_at   TEXT NOT NULL,
        updated_by   TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        updated_at   TEXT NOT NULL,
        UNIQUE (map_place_id, entry_id)
      ) STRICT;
      CREATE INDEX marker_by_entry ON marker(entry_id);

      -- SQLite cannot change a CHECK: rebuild change_log with every row and its id.
      CREATE TABLE change_log_with_map (
        id INTEGER PRIMARY KEY,
        changed_at TEXT NOT NULL,
        author_id TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        -- Keep the Entry's ID even after Delete Forever.
        entry_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN (
          'text', 'field', 'alias', 'image', 'relation', 'trash', 'restore',
          'delete_forever', 'settings', 'create', 'rename', 'map'
        )),
        revision_id INTEGER REFERENCES entry_revision(id) ON DELETE SET NULL,
        UNIQUE (revision_id, kind)
      ) STRICT;
      INSERT INTO change_log_with_map (id, changed_at, author_id, entry_id, kind, revision_id)
        SELECT id, changed_at, author_id, entry_id, kind, revision_id FROM change_log;
      DROP TABLE change_log;
      ALTER TABLE change_log_with_map RENAME TO change_log;
    `);
  },
  // 15: Canon Status (M12). Existing Entries were written as canon, new ones start where the World says.
  // The Change Log learns the kind 'canon_status' and keeps the value before and after it.
  (db) => {
    db.exec(`
      ALTER TABLE entry ADD COLUMN canon_status TEXT NOT NULL DEFAULT 'canon'
        CHECK (canon_status IN ('idea', 'draft', 'canon', 'discarded'));
      ALTER TABLE world ADD COLUMN canon_status_enabled INTEGER NOT NULL DEFAULT 1 CHECK (canon_status_enabled IN (0, 1));
      ALTER TABLE world ADD COLUMN new_entry_canon_status TEXT NOT NULL DEFAULT 'draft'
        CHECK (new_entry_canon_status IN ('idea', 'draft', 'canon'));

      -- SQLite cannot change a CHECK: rebuild change_log with every row and its id.
      CREATE TABLE change_log_with_canon_status (
        id INTEGER PRIMARY KEY,
        changed_at TEXT NOT NULL,
        author_id TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        -- Keep the Entry's ID even after Delete Forever.
        entry_id TEXT,
        kind TEXT NOT NULL CHECK (kind IN (
          'text', 'field', 'alias', 'image', 'relation', 'trash', 'restore',
          'delete_forever', 'settings', 'create', 'rename', 'map', 'canon_status'
        )),
        revision_id INTEGER REFERENCES entry_revision(id) ON DELETE SET NULL,
        -- Only for 'canon_status': the Canon Status before and after the change.
        old_value TEXT,
        new_value TEXT,
        UNIQUE (revision_id, kind)
      ) STRICT;
      INSERT INTO change_log_with_canon_status (id, changed_at, author_id, entry_id, kind, revision_id)
        SELECT id, changed_at, author_id, entry_id, kind, revision_id FROM change_log;
      DROP TABLE change_log;
      ALTER TABLE change_log_with_canon_status RENAME TO change_log;
    `);
  },
  // 16: Changes and Link Suggestions (M11). The Change Log keeps old and new values, a Revision
  // knows whether it ever was the Entry's text, and ignored Link Suggestions belong to the World.
  (db) => {
    db.exec(`
      -- JSON with the values before and after the change. NULL for older rows and kinds without values.
      ALTER TABLE change_log ADD COLUMN details TEXT;
      CREATE INDEX change_log_by_entry ON change_log(entry_id, changed_at);

      -- 0: Not applied. The server only rescued this text, it never was the Entry's text.
      ALTER TABLE entry_revision ADD COLUMN applied INTEGER NOT NULL DEFAULT 1 CHECK (applied IN (0, 1));
      -- The Revision that Restore brought back with this one.
      ALTER TABLE entry_revision ADD COLUMN restored_from INTEGER REFERENCES entry_revision(id) ON DELETE SET NULL;
      -- So far only the missing Change Log row told a rescued text. Revisions older than
      -- the Change Log (before M6) never had one, although they were the Entry's text.
      -- One that is the Entry's text right now was applied, whatever the Change Log says.
      UPDATE entry_revision SET applied = 0
        WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.revision_id = entry_revision.id)
          AND saved_at >= (SELECT min(changed_at) FROM change_log)
          AND NOT EXISTS (SELECT 1 FROM entry_text t WHERE t.entry_id = entry_revision.entry_id AND t.doc = entry_revision.doc);

      -- "Don't suggest in this entry": for every Author. The name in the form linkNameForm() gives it.
      CREATE TABLE ignored_link_suggestion (
        entry_id   TEXT NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
        name       TEXT NOT NULL,
        ignored_by TEXT NOT NULL REFERENCES author_list(id) ON UPDATE CASCADE,
        ignored_at TEXT NOT NULL,
        PRIMARY KEY (entry_id, name)
      ) STRICT;
    `);
  },
];
