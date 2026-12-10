// Georeferencing a floor-plan image: working out how pixels on the image map
// to longitude/latitude, from a few "control points" that you can find on
// both (usually building corners, matched against the OpenStreetMap outline).
//
// Both models below are affine transforms (straight lines stay straight):
//   east  = a*x + b*y + c
//   north = d*x + e*y + f
// They differ in how much freedom they get:
//
// - fitAligned (the default, 5 unknowns): rotate, shift, and scale along the
//   image's own x and y axes, each by its own amount. No shear: the image's
//   right angles stay right angles. Floor plans are drawn square to the
//   building, so the image axes ARE the building's axes, and a plan that is
//   a little stretched in one direction is still handled.
//
// - fitAffine (6 unknowns): all of the above plus shear. Shear turns
//   rectangles into parallelograms. A real, drawn-to-scale plan has no
//   shear, so when the full fit finds some it is absorbing errors (a
//   simplified plan, a mis-clicked corner) by skewing the whole plan. That
//   is exactly what happened with the first Nancy Rothwell fits: control
//   points on the building next door pulled the plan 3.6-4.6° out of square.
//   Kept for comparison (npm run trace-floorplans -- --compare).
//
// With more control points than unknowns we use *least squares*: the
// transform that makes the total squared error smallest. The leftover error
// at each point (its residual) tells us how well the image and the map agree.
//
// We fit in metres (east/north of the fitted points' average), not in
// degrees: a degree of longitude here is only ~0.6 of a degree of latitude,
// so fitting in degrees would itself squash the plan, and residuals in
// metres mean something.

export type Pixel = [number, number];
/** GeoJSON order: [longitude, latitude]. */
export type LngLat = [number, number];
/** Metres east and north of a local origin. */
export type EastNorth = [number, number];

export interface ControlPoint {
  /** A short label for the report, e.g. "NW corner". */
  name: string;
  pixel: Pixel;
  lngLat: LngLat;
  /**
   * A check point: left out of the fit, but its residual is still reported.
   * Good for corners of a neighbouring building: they test the fit
   * independently instead of bending it.
   */
  checkOnly?: boolean;
}

export type FitModel = 'aligned' | 'affine';

/** What a fitted transform does to the image, in words you can check. */
export interface FitShape {
  /** Direction of the image's x axis, in degrees anticlockwise from east. */
  rotationDeg: number;
  /** Metres per pixel along the image's x axis. */
  metresPerPixelX: number;
  /** Metres per pixel along the image's y axis. */
  metresPerPixelY: number;
  /** How far the image's x and y axes are from a right angle on the map (0 = no shear). */
  shearDeg: number;
}

export interface AffineFit {
  model: FitModel;
  /** Pixel -> [longitude, latitude]. */
  toLngLat(pixel: Pixel): LngLat;
  /**
   * Distance in metres between each control point's map position and where
   * the fit puts it, check points included (flagged).
   */
  residuals: { name: string; metres: number; checkOnly: boolean }[];
  /** Root-mean-square of the fitted (not check-only) points' residuals, in metres. */
  rms: number;
  shape: FitShape;
}

const EARTH_RADIUS = 6_371_008.8; // metres (mean radius)
const DEG = Math.PI / 180;

/**
 * A flat east/north grid in metres around (lng0, lat0). At campus scale the
 * Earth's curvature is far below a centimetre.
 */
export function localFrame([lng0, lat0]: LngLat) {
  const metresPerDegLat = EARTH_RADIUS * DEG;
  const metresPerDegLng = metresPerDegLat * Math.cos(lat0 * DEG);
  return {
    toLocal: ([lng, lat]: LngLat): EastNorth => [(lng - lng0) * metresPerDegLng, (lat - lat0) * metresPerDegLat],
    fromLocal: ([east, north]: EastNorth): LngLat => [lng0 + east / metresPerDegLng, lat0 + north / metresPerDegLat],
  };
}

/**
 * Solve the 3x3 system M v = r by Gaussian elimination with partial pivoting.
 * Throws if the system is singular (control points all in a line).
 */
export function solve3(m: number[][], r: number[]): [number, number, number] {
  const a = m.map((row, i) => [...row, r[i]!]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) if (Math.abs(a[row]![col]!) > Math.abs(a[pivot]![col]!)) pivot = row;
    if (Math.abs(a[pivot]![col]!) < 1e-9) throw new Error('Control points are in a line (or repeated): cannot fit');
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = a[row]![col]! / a[col]![col]!;
      for (let k = col; k < 4; k++) a[row]![k]! -= factor * a[col]![k]!;
    }
  }
  return [a[0]![3]! / a[0]![0]!, a[1]![3]! / a[1]![1]!, a[2]![3]! / a[2]![2]!];
}

/** The fitted points, each with its map position in local metres. */
interface Prepared {
  fitted: { pixel: Pixel; en: EastNorth }[];
  frame: ReturnType<typeof localFrame>;
}

function prepare(points: readonly ControlPoint[]): Prepared {
  const used = points.filter((p) => !p.checkOnly);
  if (used.length < 3) throw new Error(`Need at least 3 control points (not counting check points), got ${used.length}`);
  const lng0 = used.reduce((s, p) => s + p.lngLat[0], 0) / used.length;
  const lat0 = used.reduce((s, p) => s + p.lngLat[1], 0) / used.length;
  const frame = localFrame([lng0, lat0]);
  return { frame, fitted: used.map((p) => ({ pixel: p.pixel, en: frame.toLocal(p.lngLat) })) };
}

/** Turn pixel -> local metres into a full AffineFit (residuals, shape, toLngLat). */
function finish(
  model: FitModel,
  points: readonly ControlPoint[],
  frame: Prepared['frame'],
  toEastNorth: (pixel: Pixel) => EastNorth,
): AffineFit {
  const residuals = points.map((p) => {
    const [fe, fn] = toEastNorth(p.pixel);
    const [te, tn] = frame.toLocal(p.lngLat);
    return { name: p.name, metres: Math.hypot(fe - te, fn - tn), checkOnly: p.checkOnly === true };
  });
  const fitted = residuals.filter((r) => !r.checkOnly);
  const rms = Math.sqrt(fitted.reduce((s, r) => s + r.metres ** 2, 0) / fitted.length);
  return {
    model,
    toLngLat: (pixel) => frame.fromLocal(toEastNorth(pixel)),
    residuals,
    rms,
    shape: describeShape(toEastNorth),
  };
}

/**
 * Read rotation, the two scales and shear off any pixel -> metres affine
 * transform, by looking at where it sends the image's two axes.
 */
export function describeShape(toEastNorth: (pixel: Pixel) => EastNorth): FitShape {
  const [oe, on] = toEastNorth([0, 0]);
  const [xe, xn] = toEastNorth([1, 0]);
  // Image y points down, so "up the image" is pixel (0, -1).
  const [ye, yn] = toEastNorth([0, -1]);
  const xAxis = Math.atan2(xn - on, xe - oe);
  const yAxis = Math.atan2(yn - on, ye - oe);
  // Wrap to (-180°, 180°] before measuring how far from 90° the axes are.
  const between = Math.atan2(Math.sin(yAxis - xAxis), Math.cos(yAxis - xAxis));
  return {
    rotationDeg: xAxis / DEG,
    metresPerPixelX: Math.hypot(xe - oe, xn - on),
    metresPerPixelY: Math.hypot(ye - oe, yn - on),
    shearDeg: between / DEG - 90,
  };
}

/** The full 6-unknown affine fit (rotation, shift, two scales AND shear). */
export function fitAffine(points: readonly ControlPoint[]): AffineFit {
  const { fitted, frame } = prepare(points);

  // Normal equations: (AᵀA) v = Aᵀb, where each row of A is [x, y, 1].
  // The same AᵀA serves east and north; only the right-hand side differs.
  const ata = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const atEast = [0, 0, 0];
  const atNorth = [0, 0, 0];
  for (const { pixel, en } of fitted) {
    const row = [pixel[0], pixel[1], 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) ata[i]![j]! += row[i]! * row[j]!;
      atEast[i]! += row[i]! * en[0];
      atNorth[i]! += row[i]! * en[1];
    }
  }
  const [a, b, c] = solve3(ata, atEast);
  const [d, e, f] = solve3(ata, atNorth);
  return finish('affine', points, frame, ([x, y]) => [a * x + b * y + c, d * x + e * y + f]);
}

/**
 * The constrained fit: rotation θ, shift, and a separate scale along each
 * image axis (sx, sy), with no shear:
 *
 *   [east, north] = R(θ) · [sx·x, sy·(−y)] + shift
 *
 * (−y because image y points down and north points up.)
 *
 * θ makes this non-linear, but it still has an exact solution:
 * 1. Centre both point sets on their averages; the best shift is then
 *    whatever lines the averages up, so we can forget it for now.
 * 2. Rotate the map points back by θ: u = R(−θ)·q. For a fixed θ, the best
 *    sx is just a 1-D least-squares slope, Σ(u₁·x) / Σ(x²), and likewise sy.
 * 3. Put those back into the squared error: what is left to choose is θ,
 *    and the error is smallest when vᵀMv is largest, where v = (cos θ, sin θ)
 *    and M is a 2x2 matrix built from the points. The unit vector that
 *    maximises vᵀMv is M's top eigenvector, which for a 2x2 symmetric
 *    matrix has a closed form: θ = ½·atan2(2·M₁₂, M₁₁ − M₂₂).
 */
export function fitAligned(points: readonly ControlPoint[]): AffineFit {
  const { fitted, frame } = prepare(points);
  const n = fitted.length;
  // Pixels with y flipped to point up, so both sets are right-handed.
  const px = fitted.map(({ pixel }) => [pixel[0], -pixel[1]] as const);
  const mx = px.reduce((s, p) => s + p[0], 0) / n;
  const my = px.reduce((s, p) => s + p[1], 0) / n;
  const me = fitted.reduce((s, p) => s + p.en[0], 0) / n;
  const mn = fitted.reduce((s, p) => s + p.en[1], 0) / n;

  // Sums over the centred points.
  let xx = 0;
  let yy = 0;
  let ex = 0;
  let nx = 0;
  let ey = 0;
  let ny = 0;
  fitted.forEach(({ en }, i) => {
    const x = px[i]![0] - mx;
    const y = px[i]![1] - my;
    const e = en[0] - me;
    const nn = en[1] - mn;
    xx += x * x;
    yy += y * y;
    ex += e * x;
    nx += nn * x;
    ey += e * y;
    ny += nn * y;
  });
  if (xx < 1e-9 || yy < 1e-9) {
    throw new Error('Control points all share one x or one y on the image: cannot fit two scales');
  }

  // With v = (cos θ, sin θ):  Σ(u₁·x) = v·[ex, nx]  and  Σ(u₂·y) = v·[ny, −ey].
  const p: [number, number] = [ex, nx];
  const q: [number, number] = [ny, -ey];
  const m11 = (p[0] * p[0]) / xx + (q[0] * q[0]) / yy;
  const m22 = (p[1] * p[1]) / xx + (q[1] * q[1]) / yy;
  const m12 = (p[0] * p[1]) / xx + (q[0] * q[1]) / yy;
  let theta = 0.5 * Math.atan2(2 * m12, m11 - m22);
  const dot = (a: [number, number]) => Math.cos(theta) * a[0] + Math.sin(theta) * a[1];
  let sx = dot(p) / xx;
  let sy = dot(q) / yy;
  // v and −v are the same eigenvector; pick the one with a positive x scale.
  if (sx < 0) {
    theta += Math.PI;
    sx = -sx;
    sy = -sy;
  }
  if (sy <= 0) {
    throw new Error('The control points say the image is mirrored (or squashed flat): check that their order matches');
  }

  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return finish('aligned', points, frame, ([x, y]) => {
    const lx = sx * (x - mx);
    const ly = sy * (-y - my);
    return [me + cos * lx - sin * ly, mn + sin * lx + cos * ly];
  });
}

export function fit(points: readonly ControlPoint[], model: FitModel = 'aligned'): AffineFit {
  return model === 'affine' ? fitAffine(points) : fitAligned(points);
}

/**
 * The main direction of a building outline, in degrees anticlockwise from
 * east, in [−90°, 90°). Each edge votes for its direction weighted by its
 * length; directions are doubled first so that an edge and its reverse
 * (θ and θ+180°) agree, and halved at the end. For a rectangle this is
 * exactly its long side; short sides vote against it, so it stays sound for
 * an L or a notch as long as one direction dominates.
 */
export function outlineAxisDeg(ring: readonly LngLat[]): number {
  const n = ring.length;
  const lng0 = ring.reduce((s, p) => s + p[0], 0) / n;
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / n;
  const { toLocal } = localFrame([lng0, lat0]);
  let c = 0;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const [ae, an] = toLocal(ring[i]!);
    const [be, bn] = toLocal(ring[(i + 1) % n]!);
    const length = Math.hypot(be - ae, bn - an);
    const angle = Math.atan2(bn - an, be - ae);
    c += length * Math.cos(2 * angle);
    s += length * Math.sin(2 * angle);
  }
  return Math.atan2(s, c) / 2 / DEG;
}

/**
 * The smallest angle from direction a to direction b, treating directions
 * 90° apart as the same axis (a rectangle's sides), in (−45°, 45°].
 */
export function axisDifferenceDeg(a: number, b: number): number {
  const d = (((b - a) % 90) + 90) % 90;
  return d > 45 ? d - 90 : d;
}
