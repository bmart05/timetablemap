// The app's starting point: wires the store, the map and the components.
//
// The flow is one-way, which keeps it easy to follow:
//   user taps something -> store method -> new state -> render(state)
// render() works out everything it needs from the state (the day's events,
// which buildings to colour, the next event) and redraws the screen. Nothing
// else changes the screen.
import './style.css';
import {
  buildingsInUse,
  eventsInRange,
  eventsOnDay,
  nextEvent,
  ukDayKey,
  ukMonthGrid,
  type EnrichedEvent,
} from './core';
import { changeGuard, sameMinute } from './ui/changes';
import { renderEventList, renderRangeHeader } from './ui/components/eventList';
import { renderFloorBadge } from './ui/components/floorBadge';
import { renderMonthGrid } from './ui/components/monthGrid';
import { renderNextCard } from './ui/components/nextCard';
import { renderRangeTabs } from './ui/components/rangeTabs';
import { renderWeekList } from './ui/components/weekList';
import { CampusMap } from './ui/map/CampusMap';
import { moduleColours } from './ui/moduleColours';
import { rangeDays, rangeTitle, stepRange } from './ui/range';
import { createStore, type AppState } from './ui/state';
import { loadEvents } from './ui/timetableApi';

function element(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html is missing #${id}`);
  return el;
}

const ui = {
  app: element('app'),
  map: element('map'),
  banner: element('banner'),
  badge: element('badge'),
  next: element('next'),
  tabs: element('range'),
  header: element('day'),
  list: element('list'),
};

const map = new CampusMap(ui.map);
const now = new Date();
const store = createStore({ events: [], dayKey: ukDayKey(now), range: 'day', view: 'campus', now });

// One guard per part of the screen: each is redrawn only when its inputs change.
const changed = {
  next: changeGuard(),
  tabs: changeGuard(),
  header: changeGuard(),
  list: changeGuard(),
  badge: changeGuard(),
};

// Module colours are worked out from every module in the feed (not just the
// visible week), so a module keeps its colour whichever week you look at.
// Recomputed only when the feed itself changes.
let colourOf = moduleColours([]);
let colouredEvents: EnrichedEvent[] | undefined;

function render(state: AppState): void {
  const todayKey = ukDayKey(state.now);
  if (state.events !== colouredEvents) {
    colouredEvents = state.events;
    colourOf = moduleColours(state.events.flatMap((e) => (e.module ? [e.module.code] : [])));
  }
  const shown = eventsInRange(state.events, rangeDays(state.range, state.dayKey));
  const selected = shown.find((e) => e.uid === state.selectedEventId);
  const selectedBuilding = selected?.rooms.find((r) => r.building)?.building?.id;

  ui.banner.hidden = !state.error;
  ui.banner.textContent = state.error ?? '';
  // The month grid needs more room than a list, so the map gets less (style.css).
  ui.app.dataset.range = state.range;

  // The next card only makes sense in the day view for today. It changes as
  // time passes, so it also depends on the minute ("Next" turns into "Now").
  ui.next.hidden = !(state.range === 'day' && state.dayKey === todayKey);
  if (!ui.next.hidden) {
    const todays = eventsOnDay(state.events, todayKey);
    const today = nextEvent(todays, state.now);
    // Nothing left today: the first event that is still to come, on any day.
    const later = today ? undefined : nextEvent(state.events, state.now);
    const ongoing = state.now.getTime() >= (today?.start.getTime() ?? Infinity);
    if (changed.next([today, later, todays.length > 0, ongoing, todayKey])) {
      renderNextCard(ui.next, { today, later, hadEventsToday: todays.length > 0, now: state.now }, (event) =>
        store.showEventOn(ukDayKey(event.start), event.uid),
      );
    }
  }
  if (changed.tabs([state.range])) renderRangeTabs(ui.tabs, state.range, store.setRange);
  if (changed.header([state.range, state.dayKey, todayKey])) {
    renderRangeHeader(ui.header, state.range, rangeTitle(state.range, state.dayKey, todayKey), (step) =>
      store.setDay(stepRange(state.range, state.dayKey, step)),
    );
  }
  // state.events is only replaced when the feed loads, so comparing it with
  // === is enough to notice new events.
  if (changed.list([state.events, state.range, state.dayKey, selected?.uid, todayKey])) {
    if (state.range === 'day') {
      renderEventList(ui.list, shown, selected?.uid, colourOf, store.selectEvent);
    } else if (state.range === 'week') {
      const week = rangeDays('week', state.dayKey);
      renderWeekList(ui.list, week, shown, todayKey, selected?.uid, colourOf, store.selectEvent, store.openDay);
    } else {
      renderMonthGrid(ui.list, ukMonthGrid(state.dayKey), state.dayKey, shown, todayKey, colourOf, store.openDay);
    }
  }
  const badgeRooms = state.view === 'event' && selected ? selected.rooms : undefined;
  if (changed.badge([badgeRooms])) {
    renderFloorBadge(ui.badge, badgeRooms, store.backToCampus);
  }

  // Buildings in use across everything shown: the day, the week or the month.
  map.setActiveBuildings(buildingsInUse(shown), selectedBuilding);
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
