// Dev-only floor-plan viewer (floorplans.html, `npm run floorplans`).
//
// Shows a traced floor plan on the muted campus map so you can check it:
// every shape coloured by kind and labelled, rooms linked to the timetable
// outlined in amber, the OpenStreetMap outline dashed on top, the control
// points with their residuals, and (optionally) the original plan image
// warped onto the map with the same transform, so mistakes stand out.
//
// Like CampusMap.ts this imports Leaflet; it is the only other place allowed
// to (see tests/architecture.test.ts). The source image comes from the dev
// server's /__sources endpoint (server/sources.ts) and is never committed.
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Feature, FeatureCollection } from 'geojson';
import type { AffineFit } from '../../scripts/lib/affine';
import { fitSpec, type FloorPlanSpec } from '../../scripts/lib/floorplanSpec';
import { FLOOR_PLAN_ROOMS } from '../core/data/floorPlanIndex';
import { floorPlanUrl } from '../ui/map/floorPlans';
import './floorplanViewer.css';
import { cssMatrix, imageCorners, plansByBuilding } from './viewerHelpers';

// Every spec, bundled by Vite at dev time (they are small JSON files).
const specs = Object.values(
  import.meta.glob<FloorPlanSpec>('../../scripts/floorplan-specs/*.json', { eager: true, import: 'default' }),
);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ui = {
  building: $<HTMLSelectElement>('building'),
  level: $<HTMLSelectElement>('level'),
  overlay: $<HTMLInputElement>('overlay'),
  opacity: $<HTMLInputElement>('opacity'),
  overlayNote: $<HTMLParagraphElement>('overlay-note'),
  labels: $<HTMLInputElement>('labels'),
  points: $<HTMLOListElement>('points'),
  rooms: $<HTMLUListElement>('rooms'),
};

const map = L.map('map', { maxZoom: 22, zoomControl: true });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxNativeZoom: 19,
  maxZoom: 22,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  className: 'base-tiles',
}).addTo(map);
map.setView([53.4665, -2.2335], 17);

const KIND_STYLE: Record<string, L.PathOptions> = {
  floor: { color: '#2e0047', weight: 2, fillColor: '#f4eefa', fillOpacity: 0.85 },
  void: { color: '#8a7f99', weight: 1, dashArray: '3 3', fillColor: '#d8d2e0', fillOpacity: 0.4 },
  corridor: { color: '#c9b98f', weight: 1, fillColor: '#efe6cf', fillOpacity: 0.9 },
  stairs: { color: '#2a3f52', weight: 1, fillColor: '#5d6f80', fillOpacity: 0.9 },
  room: { color: '#8a7f99', weight: 1, fillColor: '#ffffff', fillOpacity: 0.9 },
};
const LINKED: L.PathOptions = { color: '#f5a300', weight: 3 };

/**
 * The original plan image, stretched onto the map with a CSS matrix. Leaflet's
 * ImageOverlay can only place an image in an upright rectangle; a traced plan
 * is usually rotated, so we place it by three corners instead.
 */
class AffineImageLayer extends L.Layer {
  private img?: HTMLImageElement;
  constructor(
    private readonly url: string,
    private readonly fit: AffineFit,
    private opacity: number,
  ) {
    super();
  }
  override onAdd(m: L.Map): this {
    const img = L.DomUtil.create('img', 'source-overlay') as HTMLImageElement;
    img.src = this.url;
    img.style.opacity = String(this.opacity);
    img.onload = () => this.update();
    m.getPanes().overlayPane.appendChild(img);
    this.img = img;
    m.on('zoomend viewreset move', this.update, this);
    m.on('zoomstart', this.hide, this);
    return this;
  }
  override onRemove(m: L.Map): this {
    m.off('zoomend viewreset move', this.update, this);
    m.off('zoomstart', this.hide, this);
    this.img?.remove();
    return this;
  }
  setOpacity(opacity: number): void {
    this.opacity = opacity;
    if (this.img) this.img.style.opacity = String(opacity);
  }
  private hide(): void {
    if (this.img) this.img.style.visibility = 'hidden';
  }
  private update(): void {
    const img = this.img;
    if (!img || !img.naturalWidth || !this._map) return;
    const [tl, tr, bl] = imageCorners(this.fit, img.naturalWidth, img.naturalHeight).map((c) =>
      this._map.latLngToLayerPoint(c as L.LatLngTuple),
    );
    img.style.transform = cssMatrix(tl!, tr!, bl!, img.naturalWidth, img.naturalHeight);
    img.style.visibility = 'visible';
  }
}

let planLayer: L.LayerGroup | undefined;
let overlayLayer: AffineImageLayer | undefined;
let osmOutlines: FeatureCollection | undefined;

async function loadOutlines(): Promise<FeatureCollection> {
  osmOutlines ??= (await (await fetch('/campus-buildings.geojson')).json()) as FeatureCollection;
  return osmOutlines;
}

function option(value: string, text: string): HTMLOptionElement {
  const el = document.createElement('option');
  el.value = value;
  el.textContent = text;
  return el;
}

const plans = plansByBuilding(Object.keys(FLOOR_PLAN_ROOMS));
ui.building.replaceChildren(...[...plans.keys()].map((id) => option(id, id)));

function fillLevels(): void {
  const levels = plans.get(ui.building.value) ?? [];
  ui.level.replaceChildren(...levels.map((level) => option(String(level), `Level ${level}`)));
}

async function show(): Promise<void> {
  const buildingId = ui.building.value;
  const level = Number(ui.level.value);
  planLayer?.remove();
  overlayLayer?.remove();
  overlayLayer = undefined;
  ui.points.replaceChildren();
  ui.rooms.replaceChildren();
  if (!buildingId) return;

  const group = L.layerGroup().addTo(map);
  planLayer = group;
  const linked = new Set(FLOOR_PLAN_ROOMS[`${buildingId}/${level}`] ?? []);
  const plan = (await (await fetch(floorPlanUrl(buildingId, level))).json()) as FeatureCollection;
  const planShapes = L.geoJSON(plan, {
    style: (feature) => {
      const kind = String(feature?.properties?.kind ?? 'room');
      const ref = feature?.properties?.ref as string | undefined;
      return { ...KIND_STYLE[kind], ...(ref && linked.has(ref) ? LINKED : {}) };
    },
    onEachFeature: (feature: Feature, layer) => {
      const { kind, ref, name } = (feature.properties ?? {}) as { kind?: string; ref?: string; name?: string };
      const label = [name, ref && ref !== name ? `(${ref})` : ''].filter(Boolean).join(' ');
      if (label && kind !== 'floor') {
        layer.bindTooltip(label, { permanent: ui.labels.checked, direction: 'center', className: 'plan-label' });
      }
      if (kind !== 'floor') {
        const li = document.createElement('li');
        li.textContent = `${kind}: ${label || '(unnamed)'}${ref && linked.has(ref) ? ' ★' : ''}`;
        ui.rooms.append(li);
      }
    },
  }).addTo(group);
  map.fitBounds(planShapes.getBounds(), { padding: [20, 20] });

  // The OpenStreetMap outline, dashed, on top.
  const outlines = await loadOutlines();
  const outline = outlines.features.filter((f) => f.properties?.buildingId === buildingId);
  L.geoJSON({ type: 'FeatureCollection', features: outline } as FeatureCollection, {
    style: { color: '#d81b60', weight: 2, dashArray: '6 6', fill: false },
    interactive: false,
  }).addTo(group);

  // Control points and residuals.
  const spec = specs.find((s) => s.buildingId === buildingId && s.level === level);
  if (!spec) return;
  const fit = fitSpec(spec);
  fit.residuals.forEach((residual, i) => {
    const point = spec.controlPoints[i]!;
    const marker = L.circleMarker([point.lngLat[1], point.lngLat[0]], {
      radius: 7,
      color: '#fff',
      weight: 2,
      fillColor: residual.metres > 3 ? '#c62828' : '#1565c0',
      // Check points (not fitted) are drawn hollow.
      fillOpacity: residual.checkOnly ? 0.25 : 1,
    }).addTo(group);
    marker.bindTooltip(`${i + 1}: ${residual.metres.toFixed(2)} m`, { permanent: true, direction: 'right' });
    const li = document.createElement('li');
    li.textContent = `${residual.name}: ${residual.metres.toFixed(2)} m${residual.checkOnly ? ' (check point, not fitted)' : ''}`;
    ui.points.append(li);
  });

  // The source image, if the dev server can find it.
  ui.overlay.disabled = true;
  if (!spec.sourceImage) {
    ui.overlayNote.textContent = 'This spec names no sourceImage.';
    return;
  }
  const url = `/__sources/${spec.sourceImage.split('/').map(encodeURIComponent).join('/')}`;
  const available = (await fetch(url, { method: 'HEAD' })).ok;
  if (!available) {
    ui.overlayNote.textContent = `Not found: ${spec.sourceImage} in FLOORPLAN_SOURCES_DIR (default ../TimetableMap-sources).`;
    return;
  }
  ui.overlay.disabled = false;
  ui.overlayNote.textContent = spec.image;
  overlayLayer = new AffineImageLayer(url, fit, Number(ui.opacity.value));
  if (ui.overlay.checked) overlayLayer.addTo(map);
}

ui.building.addEventListener('change', () => {
  fillLevels();
  void show();
});
ui.level.addEventListener('change', () => void show());
ui.labels.addEventListener('change', () => void show());
ui.overlay.addEventListener('change', () => {
  if (!overlayLayer) return;
  if (ui.overlay.checked) overlayLayer.addTo(map);
  else overlayLayer.remove();
});
ui.opacity.addEventListener('input', () => overlayLayer?.setOpacity(Number(ui.opacity.value)));

// Open a given plan from the URL: floorplans.html?plan=nancy-rothwell/3&overlay=1
const params = new URLSearchParams(location.search);
const wanted = params.get('plan');
if (wanted && wanted.includes('/')) {
  ui.building.value = wanted.slice(0, wanted.lastIndexOf('/'));
}
fillLevels();
if (wanted) ui.level.value = wanted.slice(wanted.lastIndexOf('/') + 1);
if (params.get('overlay') === '1') ui.overlay.checked = true;
void show();
