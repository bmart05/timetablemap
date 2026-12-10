// The app's starting point: wires the store, the map and the components.
//
// The flow is one-way, which keeps it easy to follow:
//   user taps something -> store method -> new state -> render(state)
// render() works out everything it needs from the state (the day's events,
// which buildings to colour, the next event) and redraws the screen. Nothing
// else changes the screen.
import './style.css';
import { buildingsInUse, eventsOnDay, nextEvent, ukDayKey } from './core';
import { changeGuard, sameMinute } from './ui/changes';
import { renderDayHeader, renderEventList } from './ui/components/eventList';
import { renderFloorBadge } from './ui/components/floorBadge';
import { renderNextCard } from './ui/components/nextCard';
import { CampusMap } from './ui/map/CampusMap';
import { createStore, type AppState } from './ui/state';
import { loadEvents } from './ui/timetableApi';

function element(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html is missing #${id}`);
  return el;
}

const ui = {
  map: element('map'),
  banner: element('banner'),
  badge: element('badge'),
  next: element('next'),
  day: element('day'),
  list: element('list'),
};

const map = new CampusMap(ui.map);
const now = new Date();
const store = createStore({ events: [], dayKey: ukDayKey(now), view: 'campus', now });

// One guard per part of the screen: each is redrawn only when its inputs change.
const changed = { next: changeGuard(), day: changeGuard(), list: changeGuard(), badge: changeGuard() };

function render(state: AppState): void {
  const todayKey = ukDayKey(state.now);
  const dayEvents = eventsOnDay(state.events, state.dayKey);
  const selected = dayEvents.find((e) => e.uid === state.selectedEventId);
  const selectedBuilding = selected?.rooms.find((r) => r.building)?.building?.id;

  ui.banner.hidden = !state.error;
  ui.banner.textContent = state.error ?? '';

  // The next card only makes sense for today. It changes as time passes,
  // so it also depends on the minute ("Next" turns into "Now").
  ui.next.hidden = state.dayKey !== todayKey;
  if (!ui.next.hidden) {
    const next = nextEvent(dayEvents, state.now);
    if (changed.next([next, state.now.getTime() >= (next?.start.getTime() ?? Infinity)])) {
      renderNextCard(ui.next, next, state.now, store.selectEvent);
    }
  }
  if (changed.day([state.dayKey, todayKey])) {
    renderDayHeader(ui.day, state.dayKey, todayKey, store.setDay);
  }
  // state.events is only replaced when the feed loads, so comparing it with
  // === is enough to notice new events.
  if (changed.list([state.events, state.dayKey, selected?.uid])) {
    renderEventList(ui.list, dayEvents, selected?.uid, store.selectEvent);
  }
  const badgeRooms = state.view === 'event' && selected ? selected.rooms : undefined;
  if (changed.badge([badgeRooms])) {
    renderFloorBadge(ui.badge, badgeRooms, store.backToCampus);
  }

  map.setActiveBuildings(buildingsInUse(dayEvents), selectedBuilding);
  if (state.view === 'event' && selected) map.focusEvent(selected);
  else map.showCampus();
}

async function start(): Promise<void> {
  // Load both at once: neither needs the other.
  const [buildings, events] = await Promise.allSettled([map.loadBuildings(), loadEvents()]);
  const errors = [buildings, events].flatMap((r) =>
    r.status === 'rejected' ? [r.reason instanceof Error ? r.reason.message : 'Something went wrong'] : [],
  );
  store.subscribe(render);
  store.setState({
    events: events.status === 'fulfilled' ? events.value : [],
    ...(errors.length > 0 ? { error: errors.join(' · ') } : {}),
  });
  // Keep "Next"/"Now" up to date. Check every 15 s, but only update the
  // state when the minute changes, so render() runs once a minute at most.
  setInterval(() => {
    const now = new Date();
    if (!sameMinute(now, store.getState().now)) store.setState({ now });
  }, 15_000);
}

void start();
