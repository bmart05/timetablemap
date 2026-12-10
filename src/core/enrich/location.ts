// Decodes the LOCATION line into rooms, buildings and floors.
//
// Formats seen in the feed:
//   "Simon_TH B"                          Building_Room (the usual case)
//   "Nancy Rothwell_2A.013 M&T, Nancy Rothwell_2A.012 M&T"   two rooms
//   "Sugden Sports Centre", "Academy 1"   exam venues without "_"
//   (missing)                             online / asynchronous events
//
// Each room is looked up in data/rooms.ts. If a room is unknown, we still try
// to recognise the building from the text before the "_", so a new room in a
// known building still gets a pin, and a warning tells us to add it.
import type { RoomRef } from '../model';
import { findBuildingByAlias, findBuildingById } from '../data/buildings';
import { findRoom } from '../data/rooms';
import { FLOOR_PLAN_ROOMS } from '../data/floorPlanIndex';

export interface LocationResult {
  rooms: RoomRef[];
  warnings: string[];
}

export function parseLocation(location: string | undefined): LocationResult {
  const result: LocationResult = { rooms: [], warnings: [] };
  if (!location) return result;

  // Multiple rooms are separated by commas (written "\," in the raw file;
  // ical.js has already turned that into a plain ",").
  const parts = location.split(',').map((part) => part.trim()).filter(Boolean);
  for (const raw of parts) {
    result.rooms.push(toRoomRef(raw, result.warnings));
  }
  return result;
}

/** Whether scripts/georef-trace.ts has traced this room's shape. */
function hasFloorPlan(roomId: string, buildingId: string, level: number | undefined): boolean {
  if (level === undefined) return false;
  return FLOOR_PLAN_ROOMS[`${buildingId}/${level}`]?.includes(roomId) ?? false;
}

function toRoomRef(raw: string, warnings: string[]): RoomRef {
  const room = findRoom(raw);
  if (room) {
    const building = findBuildingById(room.buildingId);
    return {
      raw,
      roomId: room.id,
      ...(building ? { building } : {}),
      ...(room.floor ? { floor: room.floor } : {}),
      displayName: room.displayName,
      hasFloorPlan: hasFloorPlan(room.id, room.buildingId, room.floor?.level),
    };
  }

  // Unknown room: try the building name before the "_".
  const underscore = raw.indexOf('_');
  const buildingName = underscore > 0 ? raw.slice(0, underscore) : raw;
  const building = findBuildingByAlias(buildingName);
  warnings.push(
    building
      ? `Unknown room "${raw}" in ${building.name}: add it to data/rooms.ts`
      : `Unknown location "${raw}": add it to data/rooms.ts and data/buildings.ts`,
  );
  return {
    raw,
    ...(building ? { building } : {}),
    displayName: raw.replace('_', ' '),
    hasFloorPlan: false,
  };
}
