// Maps and Markers (M10, ADR 0009). A Place has at most one Map; Markers on it point to Entries.
// Markers are only positions in the image and never Relations.

import type { BaseType, ImageFile } from './api';
import type { TimeSpan } from './time-span';

/** Longest side of a Map Version (spec M10). Smaller originals are not enlarged. */
export const MAP_VERSION_MAX_PX = 8192;

/** Longest side of the preview every Image File has (M5). Smaller originals are not enlarged. */
export const PREVIEW_MAX_PX = 1600;

/**
 * The Atlas draws the preview until the sheet on screen is larger than the preview itself,
 * then the Map Version. Switching at a fixed zoom would stretch the preview up to five times.
 */
export function atlasUsesPreview(width: number, height: number, drawnLongestPx: number): boolean {
  return drawnLongestPx <= Math.min(PREVIEW_MAX_PX, Math.max(width, height));
}

/** Size of the Map Version of an original of this size, as the server creates it. */
export function mapVersionSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAP_VERSION_MAX_PX / Math.max(width, height));
  // sharp rounds to the nearest pixel when fitting inside the box.
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** A position in the image as a share of its width and height, 0 to 1. Never pixels. */
export interface MarkerPosition {
  x: number;
  y: number;
}

export const isMarkerPosition = (value: unknown): value is MarkerPosition => {
  if (!value || typeof value !== 'object') return false;
  const { x, y } = value as Record<string, unknown>;
  return [x, y].every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1);
};

/** A Marker as it is stored. Sent back unchanged to undo "remove marker" or "Remove map". */
export interface StoredMarker extends MarkerPosition {
  id: string;
  entryId: string;
  createdById: string;
  createdAt: string;
  updatedById: string;
  updatedAt: string;
}

/** A Marker on a Map, with what the Atlas shows of its Entry. */
export interface MapMarker extends StoredMarker {
  entryName: string;
  entryTypeId: string;
  baseType: BaseType;
  /** Lifespan, Existence or Event date of the Entry, for paler Markers. Null when Undated. */
  timeSpan: TimeSpan | null;
  /** The Entry is a Place with a Map of its own: map symbol on the Marker, double-click opens it. */
  hasMap: boolean;
}

/** One Map in the World's Map selection. Maps of Places in the Trash are left out. */
export interface MapSummary {
  placeId: string;
  placeName: string;
  placeTypeId: string;
  imageId: string;
  /** Size of the original image. See mapVersionSize for the Map Version. */
  width: number;
  height: number;
  /** Markers whose Entry is not in the Trash. */
  markerCount: number;
  updatedAt: string;
  updatedBy: string;
}

/** A Map with all its visible Markers. */
export interface MapDetail {
  placeId: string;
  placeName: string;
  placeTypeId: string;
  image: ImageFile;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  markers: MapMarker[];
  /** Includes Markers of trashed Entries that Remove map will also remove. */
  totalMarkerCount: number;
}

export interface MapRemovalExpectation {
  imageId: string;
  markerCount: number;
}

/** Where an Entry has Markers, for "Show on map". */
export interface EntryMarker extends MarkerPosition {
  markerId: string;
  mapPlaceId: string;
  mapPlaceName: string;
  updatedAt: string;
}

/** What "Remove map" took away. Sent back unchanged to undo it. */
export interface RemovedMap {
  placeId: string;
  imageId: string;
  createdById: string;
  createdAt: string;
  /** Includes Markers of Entries in the Trash, so Restore brings them back too. */
  markers: StoredMarker[];
}

export interface SetMapInput {
  imageId: string;
  /** The image the program last saw: null for "no Map yet". Answers map_changed when it differs. */
  expected?: string | null;
}

export interface NewMarkerInput extends MarkerPosition {
  entryId: string;
}
