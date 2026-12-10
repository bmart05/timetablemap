// The map itself. This is the only file that imports Leaflet, so if we ever
// swap map libraries (say, to MapLibre for 3D buildings), nothing else in the
// app has to change.
//
// What it draws:
// - a greyed-out OpenStreetMap base map (the grey comes from a CSS filter on
//   the tile layer only, see style.css), so the coloured buildings stand out;
// - every university building from public/campus-buildings.geojson as a solid
//   shape, coloured by buildingStyles.ts;
// - when you tap an event: the floor plan of your room's floor, if we have one.
//
// It never decides *what* to show: main.ts tells it (setActiveBuildings,
// showCampus, focusEvent) whenever the app state changes.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { FeatureCollection } from 'geojson';
import { BUILDINGS, type EnrichedEvent, type RoomRef } from '../../core';
import { FLOOR_OUTLINE, ROOM, ROOM_HIGHLIGHT, VOID, styleForBuilding, type ShapeStyle } from './buildingStyles';
import { findRoomFeatures, loadFloorPlan } from './floorPlans';

/** The middle of the Oxford Road campus, used until the buildings load. */
const CAMPUS_CENTRE: L.LatLngExpression = [53.4665, -2.2335];

/**
 * How far you may pan beyond the outermost campus building, as a fraction of
 * the campus size (0.15 = 15% extra on each side). Enough to see the streets
 * around the edge, not enough to wander off to the rest of the world.
 */
const CAMPUS_MARGIN = 0.15;

/**
 * The properties fetch-buildings.ts writes on each building. One feature is
 * one building, even when OSM maps it as several parts (they are merged into
 * a MultiPolygon), so it highlights, selects and shows its name as a whole.
 */
interface BuildingProperties {
  /** Stable id for the building: our buildingId, else a slug of its name. */
  groupId: string;
  name: string | null;
  buildingId: string | null;
  /** The OSM objects it was made from, e.g. ["way/354359689", "way/354359690"]. */
  osm: string[];
}

export class CampusMap {
  private readonly map: L.Map;
  private readonly buildingLayer: L.GeoJSON;
  private floorLayer?: L.GeoJSON;
  /** Our building id -> its shape(s) on the map (a building can have several). */
  private readonly buildingsById = new Map<string, L.Path[]>();
  /** Every shape, with its building id (null for buildings not in our table). */
  private readonly allShapes: { path: L.Path; buildingId: string | null }[] = [];
  private activeIds: ReadonlySet<string> = new Set();
  /** The building of the event the user tapped, kept so clearFloor can restore its style. */
  private selectedId?: string;
  /**
   * What the camera is showing now ("campus:<ids>" or "event:<uid>"). The app
   * re-renders every minute; this stops the map flying around each time.
   */
  private cameraKey = '';
  /** Bumped on every floor change, so a slow floor-plan download that
   *  finishes after you have moved on is ignored. */
  private floorRequest = 0;

  constructor(container: HTMLElement) {
    this.map = L.map(container, {
      center: CAMPUS_CENTRE,
      zoom: 16,
      maxZoom: 21,
      zoomControl: false, // pinch to zoom on a phone; the +/- buttons get in the way
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      // OSM only draws tiles up to zoom 19. Beyond that Leaflet stretches the
      // zoom-19 tiles, which is fine as a background for floor plans.
      maxNativeZoom: 19,
      maxZoom: 21,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      className: 'base-tiles',
    }).addTo(this.map);
    // Drop Leaflet's own "Leaflet" link; the OSM credit above stays visible,
    // as the OSM tile usage policy requires.
    this.map.attributionControl.setPrefix(false);

    // Leaflet only notices window resizes. The map's box also changes when
    // the sheet below it grows (e.g. the month grid), so watch the box itself.
    new ResizeObserver(() => this.map.invalidateSize()).observe(container);

    this.buildingLayer = L.geoJSON(undefined, {
      style: () => styleForBuilding(null, this.activeIds),
      onEachFeature: (feature, layer) => this.addBuildingShape(feature.properties as BuildingProperties, layer),
    }).addTo(this.map);
  }

  /** Download the building outlines and draw them. */
  async loadBuildings(): Promise<void> {
    const response = await fetch('/campus-buildings.geojson');
    if (!response.ok) throw new Error(`Could not load the campus buildings (${response.status})`);
    this.buildingLayer.addData((await response.json()) as FeatureCollection);
    this.restyle();
    this.lockToCampus();
  }

  /**
   * Keep the map on campus. Being able to zoom out to the whole world is
   * pointless for a campus map and easy to do by accident with a pinch.
   * - maxBounds + maxBoundsViscosity 1 make the edge a hard wall when panning.
   * - minZoom is the zoom at which the whole (padded) campus just fits the
   *   screen, so zooming out stops there. It is worked out from the screen
   *   size, so a phone gets a lower minimum than a laptop.
   */
  private lockToCampus(): void {
    const campus = this.buildingLayer.getBounds();
    if (!campus.isValid()) return;
    const limits = campus.pad(CAMPUS_MARGIN);
    this.map.setMaxBounds(limits);
    this.map.options.maxBoundsViscosity = 1;
    const fitMinZoom = () => this.map.setMinZoom(this.map.getBoundsZoom(limits));
    fitMinZoom();
    // Rotating a phone or resizing a window changes what "fits" means.
    this.map.on('resize', fitMinZoom);
  }

  private addBuildingShape(properties: BuildingProperties, layer: L.Layer): void {
    if (!(layer instanceof L.Path)) return;
    const { buildingId, name } = properties;
    this.allShapes.push({ path: layer, buildingId });
    if (buildingId) {
      const shapes = this.buildingsById.get(buildingId) ?? [];
      shapes.push(layer);
      this.buildingsById.set(buildingId, shapes);
    }
    // No labels on the map (as in Ben's sketch), but tapping a building tells
    // you its name.
    const label = name ?? BUILDINGS.find((b) => b.id === buildingId)?.name;
    if (label) {
      layer.bindTooltip(label, { direction: 'top' });
      layer.on('click', () => layer.openTooltip());
    }
  }

  /** Colour buildings: purple if they have an event that day, grey if not. */
  setActiveBuildings(ids: ReadonlySet<string>, selectedId?: string): void {
    this.activeIds = ids;
    this.restyle(selectedId);
  }

  private restyle(selectedId?: string): void {
    this.selectedId = selectedId;
    for (const { path, buildingId } of this.allShapes) {
      path.setStyle(styleForBuilding(buildingId, this.activeIds, selectedId, this.floorLayer !== undefined));
    }
    // Draw the selected building on top, so its thick outline is not hidden.
    if (selectedId) this.buildingsById.get(selectedId)?.forEach((path) => path.bringToFront());
    // ...but under its floor plan, if one is shown.
    this.floorLayer?.bringToFront();
  }

  /** Zoom out to show the day's buildings (or the whole campus). */
  showCampus(): void {
    const key = `campus:${[...this.activeIds].sort().join(',')}`;
    if (key === this.cameraKey) return;
    this.cameraKey = key;
    this.clearFloor();

    const active = [...this.activeIds].flatMap((id) => this.buildingsById.get(id) ?? []);
    const bounds = active.length > 0 ? boundsOf(active) : this.buildingLayer.getBounds();
    if (bounds.isValid()) this.map.flyToBounds(bounds, { padding: [32, 32], maxZoom: 17, duration: 0.6 });
  }

  /** Fly to the building of an event's first known room and show its floor. */
  focusEvent(event: EnrichedEvent): void {
    const key = `event:${event.uid}`;
    if (key === this.cameraKey) return;
    this.cameraKey = key;
    this.clearFloor();

    const room = event.rooms.find((r) => r.building);
    const building = room?.building;
    if (!room || !building) return; // online event: nothing to fly to

    const shapes = this.buildingsById.get(building.id) ?? [];
    if (shapes.length > 0) {
      this.map.flyToBounds(boundsOf(shapes), { padding: [24, 24], maxZoom: 19, duration: 0.8 });
    } else {
      // No outline for this building: use its coordinates instead.
      this.map.flyTo([building.lat, building.lng], 18, { duration: 0.8 });
    }
    // The other rooms of the event that are on the same floor of the same building.
    const sameFloor = event.rooms.filter(
      (r) => r.building?.id === building.id && r.floor?.level === room.floor?.level,
    );
    void this.showFloor(room, sameFloor);
  }

  /**
   * Draw the floor plan for `room`'s floor, highlighting `rooms`. If there is
   * no plan, nothing is drawn: the building stays highlighted and the floor
   * badge still says where to go.
   */
  private async showFloor(room: RoomRef, rooms: RoomRef[]): Promise<void> {
    const request = ++this.floorRequest;
    if (!room.building || !room.floor) return;
    const plan = await loadFloorPlan(room.building.id, room.floor.level);
    if (!plan || request !== this.floorRequest) return;

    const highlighted = new Set(
      findRoomFeatures(plan, rooms.flatMap((r) => (r.roomId ? [r.roomId] : []))),
    );
    this.floorLayer = L.geoJSON(plan, {
      style: (feature): ShapeStyle => {
        if (feature && highlighted.has(feature)) return ROOM_HIGHLIGHT;
        const kind: unknown = feature?.properties?.kind;
        if (kind === 'floor') return FLOOR_OUTLINE;
        return kind === 'void' ? VOID : ROOM;
      },
      onEachFeature: (feature, layer) => {
        const name: unknown = feature.properties?.name;
        if (typeof name === 'string') layer.bindTooltip(name);
      },
    }).addTo(this.map);
    this.restyle(this.selectedId); // the building goes pale under its plan
  }

  private clearFloor(): void {
    this.floorRequest++; // cancels any floor plan still downloading
    if (!this.floorLayer) return;
    this.floorLayer.remove();
    this.floorLayer = undefined;
    this.restyle(this.selectedId); // the building turns amber again
  }
}

/** The box around several shapes. */
function boundsOf(paths: L.Path[]): L.LatLngBounds {
  const bounds = L.latLngBounds([]);
  for (const path of paths) {
    if (path instanceof L.Polyline) bounds.extend(path.getBounds());
  }
  return bounds;
}
