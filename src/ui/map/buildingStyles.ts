// How buildings, floors and rooms are coloured on the map.
//
// The look follows Ben's sketch: buildings are solid blocks with no labels.
// Buildings you have an event in today are University of Manchester purple,
// all other university buildings are grey, and the one you tapped is a
// brighter purple with a thicker outline.
//
// The style objects use the same option names as Leaflet's PathOptions
// (color, weight, fillColor...), so CampusMap can pass them straight to
// Leaflet, but this file does not import Leaflet. That keeps it a pure,
// unit-testable function of its inputs.

export interface ShapeStyle {
  /** Outline colour. */
  color: string;
  /** Outline width in pixels. */
  weight: number;
  opacity: number;
  fillColor: string;
  fillOpacity: number;
}

const UOM_PURPLE = '#660099';

export const ACTIVE: ShapeStyle = {
  color: '#4b0070',
  weight: 1,
  opacity: 1,
  fillColor: UOM_PURPLE,
  fillOpacity: 1, // fully solid, so OSM's own labels underneath do not show through
};

export const INACTIVE: ShapeStyle = {
  color: '#7d838a',
  weight: 1,
  opacity: 1,
  fillColor: '#9aa0a6',
  fillOpacity: 1,
};

export const SELECTED: ShapeStyle = {
  color: '#2e0047',
  weight: 3,
  opacity: 1,
  fillColor: '#8e2ad6',
  fillOpacity: 1,
};

/** The outline of one floor, drawn on top of the selected building. */
export const FLOOR_OUTLINE: ShapeStyle = {
  color: '#2e0047',
  weight: 2,
  opacity: 1,
  fillColor: '#f4eefa',
  fillOpacity: 0.95,
};

/** Every room on that floor. */
export const ROOM: ShapeStyle = {
  color: '#8a7f99',
  weight: 1,
  opacity: 1,
  fillColor: '#ffffff',
  fillOpacity: 1,
};

/** The room(s) your event is in. */
export const ROOM_HIGHLIGHT: ShapeStyle = {
  color: '#2e0047',
  weight: 2,
  opacity: 1,
  fillColor: '#ffb81c', // a warm yellow that stands out against the purple
  fillOpacity: 1,
};

/**
 * The style for one building shape.
 * @param buildingId our id from data/buildings.ts, or null for a university
 *   building we have no timetable entry for.
 * @param activeIds buildings with an event on the day shown.
 * @param selectedId the building of the event the user tapped, if any.
 */
export function styleForBuilding(
  buildingId: string | null,
  activeIds: ReadonlySet<string>,
  selectedId?: string,
): ShapeStyle {
  if (buildingId === null) return INACTIVE;
  if (buildingId === selectedId) return SELECTED;
  return activeIds.has(buildingId) ? ACTIVE : INACTIVE;
}
