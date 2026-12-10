// Turning events into the short text the screen shows.
//
// Kept apart from the DOM code so it can be unit-tested, and so the next
// card and the floor badge describe a place in exactly the same words.
import { formatUkDate, type EnrichedEvent, type RoomRef } from '../core';

export interface Place {
  /** Short building name, e.g. "Simon" or "IT Building". */
  building: string;
  floor?: string;
  /** The room without the building in front, e.g. "Theatre B" or "2.19". */
  room: string;
}

/**
 * Split a room into building / floor / room for display.
 * "Simon Theatre B" in the Simon Building -> { building: "Simon", room: "Theatre B" }.
 * The short building name is the alias the room's name starts with, because
 * that is how the timetable (and students) refer to it.
 */
export function placeOf(room: RoomRef): Place {
  const floor = room.floor?.label;
  const building = room.building;
  if (!building) return { building: room.displayName, ...(floor ? { floor } : {}), room: '' };

  const prefix = [...building.aliases]
    .sort((a, b) => b.length - a.length) // try "Nancy Rothwell" before "Nancy"
    .find((alias) => room.displayName.startsWith(`${alias} `));
  const shortName = prefix ?? building.name.replace(/ Building$/, '');
  const roomName = prefix ? room.displayName.slice(prefix.length + 1) : room.displayName;
  return { building: shortName, ...(floor ? { floor } : {}), room: roomName };
}

/** "Simon · Ground floor · Theatre B" (empty parts are left out). */
export function placeText(place: Place): string {
  return [place.building, place.floor, place.room].filter(Boolean).join(' · ');
}

/**
 * Where an event is, in one line. Two rooms on the same floor of the same
 * building share the building and floor: "Kilburn · First floor · 1.8 + 1.10".
 * Otherwise each room is described in full, separated by " / ".
 */
export function whereText(rooms: readonly RoomRef[]): string {
  const places = rooms.map(placeOf);
  const [first] = places;
  if (!first) return 'No location';
  const samePlace = places.every((p) => p.building === first.building && p.floor === first.floor);
  if (samePlace) {
    return placeText({ ...first, room: places.map((p) => p.room).filter(Boolean).join(' + ') });
  }
  return places.map(placeText).join(' / ');
}

/** The event's name: module name, else its title, else its code. */
export function eventName(event: EnrichedEvent): string {
  return event.module?.name ?? event.title ?? event.module?.code ?? 'Event';
}

// --- Day keys ("YYYY-MM-DD") ---

/** Noon UTC on that day: safely inside the same UK day whatever the season. */
function middayOf(dayKey: string): Date {
  return new Date(`${dayKey}T12:00:00Z`);
}

/** Move a day key by whole days: shiftDay("2026-12-31", 1) -> "2027-01-01". */
export function shiftDay(dayKey: string, days: number): string {
  const date = middayOf(dayKey);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** "Today", "Tomorrow", "Yesterday" or a date such as "Mon 14 Dec". */
export function dayLabel(dayKey: string, todayKey: string): string {
  if (dayKey === todayKey) return 'Today';
  if (dayKey === shiftDay(todayKey, 1)) return 'Tomorrow';
  if (dayKey === shiftDay(todayKey, -1)) return 'Yesterday';
  return formatUkDate(middayOf(dayKey));
}
