// Pure map helpers: building colours and floor-plan loading.
import type { FeatureCollection } from 'geojson';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACTIVE, INACTIVE, SELECTED, SELECTED_UNDER_PLAN, styleForBuilding } from '../../src/ui/map/buildingStyles';
import {
  clearFloorPlanCache,
  findRoomFeatures,
  floorPlanUrl,
  loadFloorPlan,
} from '../../src/ui/map/floorPlans';

describe('styleForBuilding', () => {
  const active = new Set(['kilburn', 'simon']);

  it('colours buildings with an event today purple', () => {
    expect(styleForBuilding('kilburn', active)).toBe(ACTIVE);
  });

  it('colours other buildings grey', () => {
    expect(styleForBuilding('roscoe', active)).toBe(INACTIVE);
    expect(styleForBuilding(null, active)).toBe(INACTIVE);
  });

  it('marks the selected building', () => {
    expect(styleForBuilding('simon', active, 'simon')).toBe(SELECTED);
    expect(styleForBuilding('kilburn', active, 'simon')).toBe(ACTIVE);
  });

  it('keeps amber for the room, not the building, while a floor plan is shown', () => {
    expect(styleForBuilding('simon', active, 'simon', true)).toBe(SELECTED_UNDER_PLAN);
    expect(SELECTED_UNDER_PLAN.fillColor).not.toBe(SELECTED.fillColor);
    expect(styleForBuilding('kilburn', active, 'simon', true)).toBe(ACTIVE);
  });
});

describe('floor plans', () => {
  const plan: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { kind: 'floor' }, geometry: { type: 'Point', coordinates: [0, 0] } },
      { type: 'Feature', properties: { kind: 'room', ref: 'kilburn-lf31' }, geometry: { type: 'Point', coordinates: [0, 0] } },
      { type: 'Feature', properties: { kind: 'room', ref: 'kilburn-2.19' }, geometry: { type: 'Point', coordinates: [0, 0] } },
    ],
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    clearFloorPlanCache();
  });

  it('builds the URL from building id and level', () => {
    expect(floorPlanUrl('kilburn', 0.5)).toBe('/floorplans/kilburn/0.5.geojson');
  });

  it('finds room shapes by ref', () => {
    expect(findRoomFeatures(plan, ['kilburn-2.19']).map((f) => f.properties?.ref)).toEqual(['kilburn-2.19']);
    expect(findRoomFeatures(plan, ['nowhere'])).toEqual([]);
  });

  it('loads a plan once and caches it', async () => {
    const fetchMock = vi.fn(async () => Response.json(plan, { headers: { 'Content-Type': 'application/geo+json' } }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await loadFloorPlan('kilburn', 1)).toEqual(plan);
    expect(await loadFloorPlan('kilburn', 1)).toEqual(plan);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('treats a 404 as "no plan"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not found', { status: 404 })));
    expect(await loadFloorPlan('simon', 0)).toBeUndefined();
  });

  it("treats Vite's index.html fallback as \"no plan\"", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })),
    );
    expect(await loadFloorPlan('simon', -1)).toBeUndefined();
  });
});
