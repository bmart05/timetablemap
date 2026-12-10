// How buildings, floors and rooms are coloured on the map.
//
// The look follows Ben's sketch: buildings are solid blocks with no labels.
// Buildings you have an event in today are University of Manchester purple,
// all other university buildings are grey, and the one you tapped is amber.
//
// Why amber for the selected building: in the week and month views many
// buildings are purple at once, and a lighter purple did not stand out from
// them. Amber differs from purple in hue *and* in lightness (it is much
// lighter), so it stands out for colour-blind users too, and it is far from
// the grey of unused buildings. The thick dark outline keeps its edge clear
// against the light grey base map.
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
  /** Dash pattern for the outline, e.g. '3 3'; solid when absent. */
  dashArray?: string;
  /**
   * How overlapping shapes are filled. A building merged from several OSM
   * parts (University Place's block and drum) is one MultiPolygon whose parts
   * overlap. Leaflet's default, 'evenodd', leaves overlaps *unfilled* (the
   * drum showed as a hole). 'nonzero' fills them, and still leaves real
   * holes (courtyards) empty, because GeoJSON draws holes the other way round.
   */
  fillRule?: 'nonzero' | 'evenodd';
}

/** Every building shape uses this, see fillRule above. */
const BUILDING_FILL = { fillRule: 'nonzero' } as const;

const UOM_PURPLE = '#660099';

export const ACTIVE: ShapeStyle = {
  ...BUILDING_FILL,
  color: '#4b0070',
  weight: 1,
  opacity: 1,
  fillColor: UOM_PURPLE,
  fillOpacity: 1, // fully solid, so OSM's own labels underneath do not show through
};

export const INACTIVE: ShapeStyle = {
  ...BUILDING_FILL,
  color: '#7d838a',
  weight: 1,
  opacity: 1,
  fillColor: '#9aa0a6',
  fillOpacity: 1,
};

export const SELECTED: ShapeStyle = {
  ...BUILDING_FILL,
  color: '#2e0047',
  weight: 3,
  opacity: 1,
  fillColor: '#f5a300', // amber; keep in step with --amber in style.css
  fillOpacity: 1,
};

/**
 * The selected building while its floor plan is shown. The plan rarely covers
 * the OSM outline exactly (a floor set back from the facade, or a schematic
 * plan a few metres off), and amber peeking out round the edges looked like a
 * second highlighted room. So the room is the only amber thing on screen.
 */
export const SELECTED_UNDER_PLAN: ShapeStyle = {
  ...SELECTED,
  fillColor: '#f4eefa', // the floor's own fill
  fillOpacity: 0.95,
};

/** The outline of one floor, drawn on top of the selected building. */
export const FLOOR_OUTLINE: ShapeStyle = {
  color: '#2e0047',
  weight: 2,
  opacity: 1,
  fillColor: '#f4eefa',
  fillOpacity: 0.95,
};

/** Open space with no floor (an atrium): mostly see-through. */
export const VOID: ShapeStyle = {
  color: '#8a7f99',
  weight: 1,
  opacity: 1,
  dashArray: '3 3',
  fillColor: '#d8d2e0',
  fillOpacity: 0.4,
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
 * @param planShown whether a floor plan is drawn over the selected building.
 */
export function styleForBuilding(
  buildingId: string | null,
  activeIds: ReadonlySet<string>,
  selectedId?: string,
  planShown = false,
): ShapeStyle {
  if (buildingId === null) return INACTIVE;
  if (buildingId === selectedId) return planShown ? SELECTED_UNDER_PLAN : SELECTED;
  return activeIds.has(buildingId) ? ACTIVE : INACTIVE;
}
