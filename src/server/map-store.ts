// Maps and Markers (M10, ADR 0009). A Place has at most one Map; Markers point to any Entry.
// A Marker is only a position in the image: nothing here touches Relations.
// Trash hides Maps and Markers when reading; Delete Forever removes them through the
// database's ON DELETE CASCADE (migration 14). Image Files are never deleted (M5).

import { randomUUID } from 'node:crypto';
import type { BaseType, ImageFile, ImageMediaType } from '../shared/api';
import type {
  EntryMarker, MapDetail, MapMarker, MapRemovalExpectation, MapSummary, MarkerPosition, NewMarkerInput, RemovedMap, StoredMarker,
} from '../shared/maps';
import { editEntry, now } from './change-log';
import { optionalTimeSpanFromRow, TIME_SPAN_COLUMNS, type TimeSpanRow } from './db/time-span-columns';
import { transaction } from './db/transaction';
import type { WorldDb } from './db/world-db';
import { requireImageFile } from './image-files';
import { notDiscarded } from './canon-status';
import { WorldError } from './world-store';

interface MarkerRow {
  id: string;
  entry_id: string;
  x: number;
  y: number;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
}

// Only the date columns: entry_time_span.entry_id would shadow marker.entry_id when there is no row.
const SPAN_COLUMNS = TIME_SPAN_COLUMNS.map((column) => `s.${column}`).join(', ');

const storedMarker = (r: MarkerRow): StoredMarker => ({
  id: r.id, entryId: r.entry_id, x: r.x, y: r.y,
  createdById: r.created_by, createdAt: r.created_at, updatedById: r.updated_by, updatedAt: r.updated_at,
});

export class MapStore {
  constructor(private readonly db: WorldDb, private readonly authorId: string) {}

  /** Every Map whose Place is not in the Trash, by Place name. Discarded Places stay out (M12), except `keep`, the Place a page is about. */
  list(keep: string | null = null): MapSummary[] {
    const rows = this.db.prepare(`
      SELECT m.place_id, e.name AS place_name, e.type_id AS place_type_id, m.image_id, i.width, i.height,
             m.updated_at, a.name AS updated_by,
             (SELECT count(*) FROM marker k JOIN entry t ON t.id = k.entry_id
              WHERE k.map_place_id = m.place_id AND t.trashed_at IS NULL AND ${notDiscarded('t')}) AS marker_count
      FROM map m JOIN entry e ON e.id = m.place_id JOIN image_file i ON i.id = m.image_id
      JOIN author_list a ON a.id = m.updated_by
      WHERE e.trashed_at IS NULL AND (e.id = ? OR ${notDiscarded('e')}) ORDER BY e.name COLLATE NOCASE, e.id`).all(keep) as unknown as Array<{
        place_id: string; place_name: string; place_type_id: string; image_id: string; width: number; height: number;
        updated_at: string; updated_by: string; marker_count: number;
      }>;
    return rows.map((r) => ({
      placeId: r.place_id, placeName: r.place_name, placeTypeId: r.place_type_id, imageId: r.image_id,
      width: r.width, height: r.height, markerCount: r.marker_count, updatedAt: r.updated_at, updatedBy: r.updated_by,
    }));
  }

  /** The Map of a Place with its Markers. A Place in the Trash has none to show. */
  get(placeId: string): MapDetail {
    const row = this.db.prepare(`
      SELECT e.name AS place_name, e.type_id AS place_type_id, m.created_at, c.name AS created_by, m.updated_at, u.name AS updated_by,
             i.id, i.original_name, i.media_type, i.size, i.width, i.height, i.created_at AS image_created_at, ia.name AS image_created_by,
             (SELECT count(*) FROM marker k WHERE k.map_place_id = m.place_id) AS total_marker_count
      FROM map m JOIN entry e ON e.id = m.place_id JOIN image_file i ON i.id = m.image_id
      JOIN author_list c ON c.id = m.created_by JOIN author_list u ON u.id = m.updated_by
      JOIN author_list ia ON ia.id = i.created_by
      WHERE m.place_id = ? AND e.trashed_at IS NULL`).get(placeId) as {
        place_name: string; place_type_id: string; created_at: string; created_by: string; updated_at: string; updated_by: string;
        id: string; original_name: string; media_type: ImageMediaType; size: number; width: number; height: number;
        image_created_at: string; image_created_by: string; total_marker_count: number;
      } | undefined;
    if (!row) throw new WorldError('map_not_found');
    const image: ImageFile = {
      id: row.id, originalName: row.original_name, mediaType: row.media_type, size: row.size,
      width: row.width, height: row.height, createdBy: row.image_created_by, createdAt: row.image_created_at,
    };
    return {
      placeId, placeName: row.place_name, placeTypeId: row.place_type_id, image,
      createdBy: row.created_by, createdAt: row.created_at, updatedBy: row.updated_by, updatedAt: row.updated_at,
      markers: this.markersOn(placeId),
      totalMarkerCount: row.total_marker_count,
    };
  }

  /** Checks that `placeId` is a Place outside the Trash, before any slow work on its image. */
  requirePlace(placeId: string): void {
    const row = this.db.prepare(`
      SELECT t.base_type FROM entry e JOIN entry_type t ON t.id = e.type_id WHERE e.id = ? AND e.trashed_at IS NULL`)
      .get(placeId) as { base_type: BaseType } | undefined;
    if (!row) throw new WorldError('entry_not_found');
    if (row.base_type !== 'place') throw new WorldError('map_not_place');
  }

  /** "+ Add map" and "Replace image". Markers keep their share of width and height. */
  set(placeId: string, imageId: string, expected?: string | null): MapDetail {
    transaction(this.db, () => {
      this.requirePlace(placeId);
      requireImageFile(this.db, imageId);
      const current = this.imageOf(placeId);
      if (expected !== undefined && expected !== current) throw new WorldError('map_changed');
      if (current === imageId) return;
      const at = now();
      if (current === null) {
        this.db.prepare(`INSERT INTO map (place_id, image_id, created_by, created_at, updated_by, updated_at)
                         VALUES (?, ?, ?, ?, ?, ?)`).run(placeId, imageId, this.authorId, at, this.authorId, at);
      } else {
        this.db.prepare('UPDATE map SET image_id = ?, updated_by = ?, updated_at = ? WHERE place_id = ?')
          .run(imageId, this.authorId, at, placeId);
      }
      editEntry(this.db, this.authorId, placeId, ['map'], at);
    });
    return this.get(placeId);
  }

  /** "Remove map": the Map and every Marker on it. The answer undoes it through `restore`. */
  remove(placeId: string, expected?: MapRemovalExpectation): RemovedMap {
    return transaction(this.db, () => {
      this.requirePlace(placeId);
      const map = this.db.prepare('SELECT image_id, created_by, created_at FROM map WHERE place_id = ?')
        .get(placeId) as { image_id: string; created_by: string; created_at: string } | undefined;
      if (!map) throw new WorldError('map_not_found');
      const markers = (this.db.prepare('SELECT * FROM marker WHERE map_place_id = ? ORDER BY created_at, id')
        .all(placeId) as unknown as MarkerRow[]).map(storedMarker);
      if (expected && (expected.imageId !== map.image_id || expected.markerCount !== markers.length)) {
        throw new WorldError('map_changed');
      }
      this.db.prepare('DELETE FROM map WHERE place_id = ?').run(placeId);
      editEntry(this.db, this.authorId, placeId, ['map']);
      return { placeId, imageId: map.image_id, createdById: map.created_by, createdAt: map.created_at, markers };
    });
  }

  /** Undo of "Remove map". Markers of Entries deleted forever meanwhile stay gone. */
  restore(removed: RemovedMap): MapDetail {
    const { placeId } = removed;
    transaction(this.db, () => {
      this.requirePlace(placeId);
      requireImageFile(this.db, removed.imageId);
      if (this.imageOf(placeId) !== null) throw new WorldError('map_exists');
      const at = now();
      this.db.prepare(`INSERT INTO map (place_id, image_id, created_by, created_at, updated_by, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?)`)
        .run(placeId, removed.imageId, this.knownAuthor(removed.createdById), removed.createdAt, this.authorId, at);
      // Skip Markers whose Entry was deleted forever, that exist again elsewhere, or that repeat an Entry.
      const taken = this.db.prepare('SELECT 1 FROM marker WHERE id = ? OR (map_place_id = ? AND entry_id = ?)');
      for (const marker of removed.markers) {
        if (!this.entryExists(marker.entryId) || taken.get(marker.id, placeId, marker.entryId)) continue;
        this.insertMarker(placeId, marker);
      }
      editEntry(this.db, this.authorId, placeId, ['map'], at);
    });
    return this.get(placeId);
  }

  /** A Marker for any Entry outside the Trash. One per Entry and Map. No Edit Lock, no Relation. */
  addMarker(placeId: string, input: NewMarkerInput): MapMarker {
    const id = randomUUID();
    transaction(this.db, () => {
      this.requireMap(placeId);
      this.requireActiveEntry(input.entryId);
      if (this.db.prepare('SELECT 1 FROM marker WHERE map_place_id = ? AND entry_id = ?').get(placeId, input.entryId)) {
        throw new WorldError('marker_exists');
      }
      const at = now();
      this.insertMarker(placeId, {
        id, entryId: input.entryId, x: input.x, y: input.y,
        createdById: this.authorId, createdAt: at, updatedById: this.authorId, updatedAt: at,
      });
      editEntry(this.db, this.authorId, placeId, ['map'], at);
    });
    return this.marker(placeId, id);
  }

  /** Whoever saves last wins (spec M10). Undo sends the old position the same way. */
  moveMarker(placeId: string, markerId: string, position: MarkerPosition): MapMarker {
    transaction(this.db, () => {
      this.requireMap(placeId);
      const at = now();
      const changed = this.db.prepare(`
        UPDATE marker SET x = ?, y = ?, updated_by = ?, updated_at = ?
        WHERE id = ? AND map_place_id = ? AND entry_id IN (SELECT id FROM entry WHERE trashed_at IS NULL)`)
        .run(position.x, position.y, this.authorId, at, markerId, placeId).changes;
      if (changed === 0) throw new WorldError('marker_not_found');
      editEntry(this.db, this.authorId, placeId, ['map'], at);
    });
    return this.marker(placeId, markerId);
  }

  /** Removes a Marker. The answer undoes it through `restoreMarker`. */
  removeMarker(placeId: string, markerId: string): StoredMarker {
    return transaction(this.db, () => {
      this.requireMap(placeId);
      const row = this.db.prepare(`
        SELECT k.* FROM marker k JOIN entry e ON e.id = k.entry_id
        WHERE k.id = ? AND k.map_place_id = ? AND e.trashed_at IS NULL`).get(markerId, placeId) as MarkerRow | undefined;
      if (!row) throw new WorldError('marker_not_found');
      this.db.prepare('DELETE FROM marker WHERE id = ?').run(markerId);
      editEntry(this.db, this.authorId, placeId, ['map']);
      return storedMarker(row);
    });
  }

  /** Undo of removing a Marker: the same Marker again, unless its Entry got one here meanwhile. */
  restoreMarker(placeId: string, marker: StoredMarker): MapMarker {
    transaction(this.db, () => {
      this.requireMap(placeId);
      this.requireActiveEntry(marker.entryId);
      if (this.db.prepare('SELECT 1 FROM marker WHERE id = ? OR (map_place_id = ? AND entry_id = ?)')
        .get(marker.id, placeId, marker.entryId)) throw new WorldError('marker_exists');
      this.insertMarker(placeId, marker);
      editEntry(this.db, this.authorId, placeId, ['map']);
    });
    return this.marker(placeId, marker.id);
  }

  /** Every visible Marker of an Entry, for "Show on map". The newest change first. */
  forEntry(entryId: string): EntryMarker[] {
    this.requireActiveEntry(entryId);
    const rows = this.db.prepare(`
      SELECT k.id, k.map_place_id, p.name AS map_place_name, k.x, k.y, k.updated_at
      FROM marker k JOIN entry p ON p.id = k.map_place_id JOIN entry e ON e.id = k.entry_id
      WHERE k.entry_id = ? AND p.trashed_at IS NULL AND ${notDiscarded('p')} AND ${notDiscarded('e')}
      ORDER BY k.updated_at DESC, k.id`).all(entryId) as unknown as Array<{
        id: string; map_place_id: string; map_place_name: string; x: number; y: number; updated_at: string;
      }>;
    return rows.map((r) => ({
      markerId: r.id, mapPlaceId: r.map_place_id, mapPlaceName: r.map_place_name, x: r.x, y: r.y, updatedAt: r.updated_at,
    }));
  }

  /** Visible Markers on a Map, by Entry name. Markers of Discarded Entries are hidden (M12), unless asked for by id. */
  private markersOn(placeId: string, markerId?: string): MapMarker[] {
    const rows = this.db.prepare(`
      SELECT k.*, e.name AS entry_name, e.type_id AS entry_type_id, t.base_type, ${SPAN_COLUMNS},
             EXISTS (SELECT 1 FROM map own WHERE own.place_id = e.id) AS has_map
      FROM marker k JOIN entry e ON e.id = k.entry_id JOIN entry_type t ON t.id = e.type_id
      LEFT JOIN entry_time_span s ON s.entry_id = e.id
      WHERE k.map_place_id = ? AND e.trashed_at IS NULL AND (? IS NULL OR k.id = ?) AND (k.id = ? OR ${notDiscarded('e')})
      ORDER BY e.name COLLATE NOCASE, k.id`).all(placeId, markerId ?? null, markerId ?? null, markerId ?? null) as unknown as Array<MarkerRow & TimeSpanRow & {
        entry_name: string; entry_type_id: string; base_type: BaseType; has_map: number;
      }>;
    return rows.map((r) => ({
      ...storedMarker(r), entryName: r.entry_name, entryTypeId: r.entry_type_id, baseType: r.base_type,
      timeSpan: optionalTimeSpanFromRow(r), hasMap: r.has_map === 1,
    }));
  }

  private marker(placeId: string, markerId: string): MapMarker {
    const [marker] = this.markersOn(placeId, markerId);
    if (!marker) throw new WorldError('marker_not_found');
    return marker;
  }

  /** Markers only go on a Map whose Place is outside the Trash. */
  private requireMap(placeId: string): void {
    const row = this.db.prepare('SELECT 1 FROM map m JOIN entry e ON e.id = m.place_id WHERE m.place_id = ? AND e.trashed_at IS NULL').get(placeId);
    if (!row) throw new WorldError('map_not_found');
  }

  private requireActiveEntry(entryId: string): void {
    if (!this.db.prepare('SELECT 1 FROM entry WHERE id = ? AND trashed_at IS NULL').get(entryId)) throw new WorldError('entry_not_found');
  }

  private imageOf(placeId: string): string | null {
    const row = this.db.prepare('SELECT image_id FROM map WHERE place_id = ?').get(placeId) as { image_id: string } | undefined;
    return row?.image_id ?? null;
  }

  private entryExists(entryId: string): boolean {
    return this.db.prepare('SELECT 1 FROM entry WHERE id = ?').get(entryId) !== undefined;
  }

  /** An Author from an Undo payload must be in the World's Author List, as for Relations. */
  private knownAuthor(authorId: string): string {
    if (!this.db.prepare('SELECT 1 FROM author_list WHERE id = ?').get(authorId)) throw new WorldError('invalid_input');
    return authorId;
  }

  private insertMarker(placeId: string, m: StoredMarker): void {
    this.db.prepare(`INSERT INTO marker (id, map_place_id, entry_id, x, y, created_by, created_at, updated_by, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(m.id, placeId, m.entryId, m.x, m.y, this.knownAuthor(m.createdById), m.createdAt,
        this.knownAuthor(m.updatedById), m.updatedAt);
  }
}
