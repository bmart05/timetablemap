// The UI store: plain observer pattern, no DOM needed.
import { describe, expect, it, vi } from 'vitest';
import { createStore, type AppState } from '../../src/ui/state';

function initial(): AppState {
  return { events: [], dayKey: '2026-12-10', view: 'campus', now: new Date('2026-12-10T09:00:00Z') };
}

describe('createStore', () => {
  it('merges patches and notifies listeners with the new state', () => {
    const store = createStore(initial());
    const listener = vi.fn();
    store.subscribe(listener);
    store.setState({ error: 'oops' });
    expect(store.getState().error).toBe('oops');
    expect(store.getState().dayKey).toBe('2026-12-10');
    expect(listener).toHaveBeenCalledWith(store.getState());
  });

  it('never mutates the previous state object', () => {
    const store = createStore(initial());
    const before = store.getState();
    store.setState({ dayKey: '2026-12-11' });
    expect(before.dayKey).toBe('2026-12-10');
  });

  it('stops notifying after unsubscribe', () => {
    const store = createStore(initial());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.setState({ error: 'x' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('selectEvent switches to the event view', () => {
    const store = createStore(initial());
    store.selectEvent('abc');
    expect(store.getState()).toMatchObject({ view: 'event', selectedEventId: 'abc' });
  });

  it('backToCampus clears the selection', () => {
    const store = createStore(initial());
    store.selectEvent('abc');
    store.backToCampus();
    expect(store.getState().view).toBe('campus');
    expect(store.getState().selectedEventId).toBeUndefined();
  });

  it('setDay changes the day and returns to the campus view', () => {
    const store = createStore(initial());
    store.selectEvent('abc');
    store.setDay('2026-12-11');
    expect(store.getState()).toMatchObject({ dayKey: '2026-12-11', view: 'campus' });
    expect(store.getState().selectedEventId).toBeUndefined();
  });
});
