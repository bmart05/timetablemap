// Module colours: stable, distinct, and readable on white.
import { describe, expect, it } from 'vitest';
import { MODULE_PALETTE, NO_MODULE_COLOUR, moduleColours } from '../../src/ui/moduleColours';

/** WCAG relative luminance of "#rrggbb". */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

describe('moduleColours', () => {
  it('gives the same colours whatever order the codes arrive in', () => {
    const a = moduleColours(['COMP23111', 'COMP22111', 'COMP24011']);
    const b = moduleColours(['COMP24011', 'COMP22111', 'COMP23111', 'COMP22111']);
    for (const code of ['COMP22111', 'COMP23111', 'COMP24011']) expect(a(code)).toBe(b(code));
  });

  it('gives different modules different colours while the palette lasts', () => {
    const codes = Array.from({ length: MODULE_PALETTE.length }, (_, i) => `COMP2${i}111`);
    const colour = moduleColours(codes);
    expect(new Set(codes.map(colour)).size).toBe(codes.length);
  });

  it('gives an unknown code a stable palette colour', () => {
    const colour = moduleColours([]);
    expect(MODULE_PALETTE).toContain(colour('MATH10001'));
    expect(colour('MATH10001')).toBe(moduleColours(['X'])('MATH10001'));
  });

  it('uses the neutral colour for events without a module', () => {
    expect(moduleColours(['COMP22111'])(undefined)).toBe(NO_MODULE_COLOUR);
  });

  it.each([...MODULE_PALETTE, NO_MODULE_COLOUR])('%s has at least 3:1 contrast with white', (hex) => {
    expect((1 + 0.05) / (luminance(hex) + 0.05)).toBeGreaterThanOrEqual(3);
  });
});
