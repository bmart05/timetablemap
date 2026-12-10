// A colour per module, so you can tell your modules apart at a glance in the
// week list and the month grid.
//
// Choosing the palette:
// - Purple and grey are taken: they mean "building in use" and "building not
//   in use" on the map, so no module colour is close to either.
// - Each colour is shown as a thin bar or a small dot on white, so each one
//   needs at least 3:1 contrast with white (WCAG's minimum for graphics; the
//   test checks it). That rules out the light yellows and sky blues that
//   many chart palettes use.
// - Colour is never the only clue: the module name is always written next to
//   the bar, so colour-blind users lose nothing.
//
// Assigning colours:
// The same module must get the same colour every time, across reloads and
// whichever week you look at. So we sort the codes of all your modules
// (from the whole feed, not just the visible week) and hand out colours in
// that order. With up to 9 modules every one gets its own colour. A code we
// have not seen falls back to a hash of the code, which is still stable.

export const MODULE_PALETTE = [
  '#0072b2', // blue
  '#b35900', // burnt orange
  '#2e7d32', // green
  '#c4361f', // red
  '#b0407d', // pink
  '#806600', // olive gold
  '#00796b', // teal
  '#3d5a80', // slate blue
  '#7a4e2d', // brown
] as const;

/** Events with no module, such as room bookings. */
export const NO_MODULE_COLOUR = '#6e6875';

/** A small, stable string hash (FNV-1a), so a code always maps to the same number. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Build the colour lookup for a set of module codes (duplicates and order do
 * not matter). Returns a function from a module code to a CSS colour.
 */
export function moduleColours(codes: Iterable<string>): (code: string | undefined) => string {
  const sorted = [...new Set(codes)].sort();
  const byCode = new Map(sorted.map((code, i) => [code, MODULE_PALETTE[i % MODULE_PALETTE.length]!]));
  return (code) => {
    if (code === undefined) return NO_MODULE_COLOUR;
    return byCode.get(code) ?? MODULE_PALETTE[hash(code) % MODULE_PALETTE.length]!;
  };
}
