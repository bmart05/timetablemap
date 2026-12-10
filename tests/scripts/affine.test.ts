// Least-squares affine fit used to georeference floor-plan images.
import { describe, expect, it } from 'vitest';
import { fitAffine, solve3, type ControlPoint, type LngLat, type Pixel } from '../../scripts/lib/affine';

// A made-up "true" transform near Kilburn: 0.05 m per pixel, rotated 30°,
// image y pointing down (so north = -y). Expressed in degrees directly.
const lat0 = 53.4673;
const mLat = 111_195; // metres per degree of latitude (approximately)
const mLng = mLat * Math.cos((lat0 * Math.PI) / 180);
function truth([x, y]: Pixel): LngLat {
  const s = 0.05;
  const cos = Math.cos(Math.PI / 6);
  const sin = Math.sin(Math.PI / 6);
  const east = s * (cos * x + sin * y);
  const north = s * (sin * x - cos * y);
  return [-2.2342 + east / mLng, lat0 + north / mLat];
}
const corner = (name: string, pixel: Pixel): ControlPoint => ({ name, pixel, lngLat: truth(pixel) });

describe('solve3', () => {
  it('solves a small system', () => {
    expect(solve3([[2, 1, 0], [1, 3, 1], [0, 1, 4]], [3, 5, 5]).map((v) => Math.round(v * 1e9) / 1e9)).toEqual([1, 1, 1]);
  });

  it('refuses a singular system', () => {
    expect(() => solve3([[1, 2, 3], [2, 4, 6], [0, 0, 1]], [1, 2, 3])).toThrow(/line/);
  });
});

describe('fitAffine', () => {
  const corners = [corner('NW', [0, 0]), corner('NE', [2000, 0]), corner('SE', [2000, 1200]), corner('SW', [0, 1200])];

  it('recovers a known transform from 4 exact points', () => {
    const fit = fitAffine(corners);
    for (const pixel of [[500, 300], [1750, 1100]] as Pixel[]) {
      const [lng, lat] = fit.toLngLat(pixel);
      const [tLng, tLat] = truth(pixel);
      // Within a millimetre.
      expect(Math.hypot((lng - tLng) * mLng, (lat - tLat) * mLat)).toBeLessThan(0.001);
    }
    expect(fit.rms).toBeLessThan(0.001);
  });

  it('reports a residual in metres for a misplaced point', () => {
    // Move the SE corner 4 m east on the map.
    const [lng, lat] = truth([2000, 1200]);
    const bad: ControlPoint = { name: 'SE', pixel: [2000, 1200], lngLat: [lng + 4 / mLng, lat] };
    const fit = fitAffine([corners[0]!, corners[1]!, bad, corners[3]!]);
    // Least squares spreads the 4 m error over all four corners (1 m each).
    for (const r of fit.residuals) expect(r.metres).toBeCloseTo(1, 1);
  });

  it('needs three points that are not in a line', () => {
    expect(() => fitAffine(corners.slice(0, 2))).toThrow(/at least 3/);
    expect(() => fitAffine([corner('a', [0, 0]), corner('b', [1, 1]), corner('c', [2, 2])])).toThrow(/line/);
  });
});
