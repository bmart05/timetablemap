// Helpers for redrawing only what changed.
//
// render(state) runs on every state change, including the clock tick. If it
// rebuilt the event list every time, the list would lose its scroll position
// and a keyboard user would lose their focus. So each part of the screen
// remembers the inputs it was last drawn with and is only rebuilt when one of
// them is different.

/**
 * Returns a function that answers "did any of these inputs change since the
 * last call?". Inputs are compared with ===, so pass the values a component
 * actually reads (for arrays, the array from the state, not a new copy).
 * The first call always answers true.
 */
export function changeGuard(): (inputs: readonly unknown[]) => boolean {
  let previous: readonly unknown[] | undefined;
  return (inputs) => {
    const changed =
      previous === undefined ||
      previous.length !== inputs.length ||
      inputs.some((value, i) => value !== previous![i]);
    previous = [...inputs];
    return changed;
  };
}

/** Whether two times are in the same clock minute. */
export function sameMinute(a: Date, b: Date): boolean {
  return Math.floor(a.getTime() / 60_000) === Math.floor(b.getTime() / 60_000);
}
