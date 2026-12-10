// The app's state, kept in one place.
//
// This is the observer pattern, with no framework: the store holds one
// AppState object, and anything that wants to know when it changes
// subscribes a listener. main.ts subscribes a single render(state) function
// that redraws the list, the card and the map from scratch each time. With a
// handful of events per day that is fast enough, and it means the screen can
// never get out of step with the state.
//
// The store knows nothing about the DOM or Leaflet, so it can be unit-tested.
import type { EnrichedEvent } from '../core';
import type { Range } from './range';

export interface AppState {
  /** Every event in the feed (not just today's). */
  events: EnrichedEvent[];
  /**
   * The UK day being shown, "YYYY-MM-DD" (see ukDayKey). In the week and
   * month views it is any day inside the week or month shown, and it is the
   * day you come back to when you switch to the day view.
   */
  dayKey: string;
  /** Show one day, a whole week (Monday to Sunday) or a month grid. */
  range: Range;
  /** 'campus': the whole campus; 'event': zoomed in on one event's building. */
  view: 'campus' | 'event';
  /** uid of the event the user tapped, when view is 'event'. */
  selectedEventId?: string;
  /** The current time, refreshed every minute so "Next" moves on by itself. */
  now: Date;
  /** A message for the error banner, if loading failed. */
  error?: string;
}

export type Listener = (state: AppState) => void;

export interface Store {
  getState(): AppState;
  /** Merge a partial update into the state and notify every listener. */
  setState(patch: Partial<AppState>): void;
  /** Returns a function that removes the listener again. */
  subscribe(listener: Listener): () => void;
  selectEvent(uid: string): void;
  backToCampus(): void;
  /** Show another day (or week, or month); this also goes back to the campus view. */
  setDay(dayKey: string): void;
  /** Switch between the day, week and month views. */
  setRange(range: Range): void;
  /** Open one day in the day view (tapping a day in the week or month view). */
  openDay(dayKey: string): void;
  /** Show an event on another day: switch to that day and select it. */
  showEventOn(dayKey: string, uid: string): void;
}

export function createStore(initial: AppState): Store {
  let state = initial;
  const listeners = new Set<Listener>();

  function setState(patch: Partial<AppState>): void {
    // A new object each time (never mutate), so a listener holding the old
    // state still sees the old values.
    state = { ...state, ...patch };
    for (const listener of listeners) listener(state);
  }

  return {
    getState: () => state,
    setState,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    selectEvent: (uid) => setState({ view: 'event', selectedEventId: uid }),
    backToCampus: () => setState({ view: 'campus', selectedEventId: undefined }),
    setDay: (dayKey) => setState({ dayKey, view: 'campus', selectedEventId: undefined }),
    setRange: (range) => setState({ range, view: 'campus', selectedEventId: undefined }),
    openDay: (dayKey) => setState({ dayKey, range: 'day', view: 'campus', selectedEventId: undefined }),
    showEventOn: (dayKey, uid) => setState({ dayKey, range: 'day', view: 'event', selectedEventId: uid }),
  };
}
