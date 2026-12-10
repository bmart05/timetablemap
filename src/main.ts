// The app's starting point: wires the store, the map and the components.
//
// The flow is one-way, which keeps it easy to follow:
//   user taps something -> store method -> new state -> render(state)
// render() works out everything it needs from the state (the day's events,
// which buildings to colour, the next event) and redraws the screen. Nothing
// else changes the screen.
import './style.css';
import { buildingsInUse, eventsOnDay, nextEvent, ukDayKey } from './core';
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

function render(state: AppState): void {
  const todayKey = ukDayKey(state.now);
  const dayEvents = eventsOnDay(state.events, state.dayKey);
  const selected = dayEvents.find((e) => e.uid === state.selectedEventId);
  const selectedBuilding = selected?.rooms.find((r) => r.building)?.building?.id;

  ui.banner.hidden = !state.error;
  ui.banner.textContent = state.error ?? '';

  // The next card only makes sense for today.
  ui.next.hidden = state.dayKey !== todayKey;
  if (!ui.next.hidden) {
    renderNextCard(ui.next, nextEvent(dayEvents, state.now), state.now, store.selectEvent);
  }
  renderDayHeader(ui.day, state.dayKey, todayKey, store.setDay);
  renderEventList(ui.list, dayEvents, selected?.uid, store.selectEvent);
  renderFloorBadge(ui.badge, state.view === 'event' && selected ? selected.rooms : undefined, store.backToCampus);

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
  // Keep "Next"/"Now" up to date. Every 30 s is plenty for a timetable.
  setInterval(() => store.setState({ now: new Date() }), 30_000);
}

void start();
