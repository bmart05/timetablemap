// Least-squares affine fit used to georeference floor-plan images.
import { describe, expect, it } from 'vitest';
import {
  axisDifferenceDeg,
  fitAffine,
  fitAligned,
  localFrame,
  outlineAxisDeg,
  solve3,
  type ControlPoint,
  type LngLat,
  type Pixel,
} from '../../scripts/lib/affine';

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

// A second made-up truth for the constrained fit: rotated 30°, a different
// scale along each image axis (5 cm/px across, 4 cm/px down), and optionally
// sheared, the way a badly fitted or badly drawn plan would be. It goes
// through the same metres grid as the fit, centred on the box's middle (where
// the fit centres it), so the fit can recover it exactly.
const grid = localFrame([-2.2342, lat0]);
function warped(shearDeg: number) {
  const theta = Math.PI / 6;
  const shear = Math.tan((shearDeg * Math.PI) / 180);
  return ([x, y]: Pixel): LngLat => {
    const lx = 0.05 * x + shear * 0.04 * -y; // shear slides rows along x
    const ly = 0.04 * -y;
    const east = Math.cos(theta) * lx - Math.sin(theta) * ly;
    const north = Math.sin(theta) * lx + Math.cos(theta) * ly;
    return grid.fromLocal([east, north]);
  };
}
const box: Pixel[] = [[0, 0], [2000, 0], [2000, 600], [0, 600], [700, 300]];
const pointsFrom = (truthFn: (p: Pixel) => LngLat): ControlPoint[] =>
  box.map((pixel, i) => ({ name: `P${i}`, pixel, lngLat: truthFn(pixel) }));
// Angles to within 0.001°: the fit centres its flat grid on the points'
// average and this test on the first corner, and that alone shifts angles by
// ~0.0001° (under a tenth of a millimetre across the box).
const ANGLE_DIGITS = 3;
const metresApart = (a: LngLat, b: LngLat) => Math.hypot((a[0] - b[0]) * mLng, (a[1] - b[1]) * mLat);

describe('fitAligned', () => {
  it('recovers a known rotation and two different scales exactly', () => {
    const truthFn = warped(0);
    const fit = fitAligned(pointsFrom(truthFn));
    expect(fit.model).toBe('aligned');
    expect(fit.shape.rotationDeg).toBeCloseTo(30, ANGLE_DIGITS);
    expect(fit.shape.metresPerPixelX).toBeCloseTo(0.05, 6);
    expect(fit.shape.metresPerPixelY).toBeCloseTo(0.04, 6);
    expect(fit.shape.shearDeg).toBeCloseTo(0, 9);
    expect(fit.rms).toBeLessThan(0.001);
    for (const pixel of [[123, 456], [1900, 50]] as Pixel[]) {
      expect(metresApart(fit.toLngLat(pixel), truthFn(pixel))).toBeLessThan(0.001);
    }
  });

  it('works whichever way the plan is turned', () => {
    for (const deg of [-170, -95, -62, 0, 45, 91, 179]) {
      const t = (deg * Math.PI) / 180;
      const truthFn = ([x, y]: Pixel): LngLat => {
        const east = 0.05 * (Math.cos(t) * x + Math.sin(t) * y);
        const north = 0.05 * (Math.sin(t) * x - Math.cos(t) * y);
        return grid.fromLocal([east, north]);
      };
      expect(fitAligned(pointsFrom(truthFn)).shape.rotationDeg).toBeCloseTo(deg, ANGLE_DIGITS);
    }
  });

  it('never puts shear into the output, even when the input is sheared', () => {
    const points = pointsFrom(warped(5));
    // The full affine finds the 5° shear (it is really in the points)...
    expect(fitAffine(points).shape.shearDeg).toBeCloseTo(-5, ANGLE_DIGITS);
    // ...the aligned fit keeps the image square and reports the mismatch as residuals instead.
    const fit = fitAligned(points);
    expect(Math.abs(fit.shape.shearDeg)).toBeLessThan(1e-9);
    expect(fit.rms).toBeGreaterThan(0.5);
  });

  it('leaves check points out of the fit but still reports them', () => {
    const truthFn = warped(0);
    const wrongBy10m: ControlPoint = {
      name: 'neighbour',
      pixel: [500, 500],
      lngLat: [truthFn([500, 500])[0] + 10 / mLng, truthFn([500, 500])[1]],
      checkOnly: true,
    };
    const fit = fitAligned([...pointsFrom(truthFn), wrongBy10m]);
    expect(fit.rms).toBeLessThan(0.001);
    expect(fit.shape.rotationDeg).toBeCloseTo(30, ANGLE_DIGITS);
    const check = fit.residuals.find((r) => r.name === 'neighbour')!;
    expect(check.checkOnly).toBe(true);
    expect(check.metres).toBeCloseTo(10, 3);
  });

  it('needs three fitted points that span both image axes, and refuses a mirrored image', () => {
    const points = pointsFrom(warped(0));
    expect(() => fitAligned([...points.slice(0, 2), { ...points[2]!, checkOnly: true }])).toThrow(/at least 3/);
    expect(() => fitAligned([corner('a', [0, 0]), corner('b', [100, 0]), corner('c', [200, 0])])).toThrow(/one x or one y/);
    const mirrored = points.map((p) => ({ ...p, pixel: [-p.pixel[0], p.pixel[1]] as Pixel }));
    expect(() => fitAligned(mirrored)).toThrow(/mirrored/);
  });
});

describe('outline axes', () => {
  it('finds the long side of a rotated rectangle, and compares axes modulo 90°', () => {
    const fit = fitAligned(pointsFrom(warped(0)));
    const ring = ([[0, 0], [2000, 0], [2000, 600], [0, 600]] as Pixel[]).map((p) => fit.toLngLat(p));
    expect(outlineAxisDeg(ring)).toBeCloseTo(30, 3); // the test's own metres-per-degree is approximate
    expect(axisDifferenceDeg(30, 30.5)).toBeCloseTo(0.5, 9);
    expect(axisDifferenceDeg(30, 120.5)).toBeCloseTo(0.5, 9);
    expect(axisDifferenceDeg(-62, 117.9)).toBeCloseTo(-0.1, 9);
  });
});
