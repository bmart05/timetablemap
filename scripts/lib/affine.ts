// Georeferencing a floor-plan image: working out how pixels on the image map
// to longitude/latitude, from a few "control points" that you can find on
// both (usually building corners, matched against the OpenStreetMap outline).
//
// The model is an affine transform:
//   east  = a*x + b*y + c
//   north = d*x + e*y + f
// It can shift, rotate, scale (differently along each axis) and shear, which
// covers a scanned or exported plan drawn to scale, whatever its rotation.
// Six unknowns, and each control point gives two equations, so 3 points pin
// it down exactly. With more points we use *least squares*: the transform
// that makes the total squared error smallest. The leftover error at each
// point (its residual) tells us how well the image and the map agree.
//
// We fit in metres (east/north of the control points' average), not in
// degrees, so the residuals come out in metres and mean something.

export type Pixel = [number, number];
/** GeoJSON order: [longitude, latitude]. */
export type LngLat = [number, number];

export interface ControlPoint {
  /** A short label for the report, e.g. "NW corner". */
  name: string;
  pixel: Pixel;
  lngLat: LngLat;
}

export interface AffineFit {
  /** Pixel -> [longitude, latitude]. */
  toLngLat(pixel: Pixel): LngLat;
  /** Distance in metres between each control point's map position and where the fit puts it. */
  residuals: { name: string; metres: number }[];
  /** Root-mean-square of the residuals, in metres. */
  rms: number;
}

const EARTH_RADIUS = 6_371_008.8; // metres (mean radius)
const DEG = Math.PI / 180;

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

export function fitAffine(points: readonly ControlPoint[]): AffineFit {
  if (points.length < 3) throw new Error(`Need at least 3 control points, got ${points.length}`);

  // A local flat grid in metres, centred on the control points. At campus
  // scale the Earth's curvature is far below a centimetre.
  const lng0 = points.reduce((s, p) => s + p.lngLat[0], 0) / points.length;
  const lat0 = points.reduce((s, p) => s + p.lngLat[1], 0) / points.length;
  const metresPerDegLat = EARTH_RADIUS * DEG;
  const metresPerDegLng = metresPerDegLat * Math.cos(lat0 * DEG);
  const toLocal = ([lng, lat]: LngLat): [number, number] => [
    (lng - lng0) * metresPerDegLng,
    (lat - lat0) * metresPerDegLat,
  ];
  const fromLocal = ([east, north]: [number, number]): LngLat => [
    lng0 + east / metresPerDegLng,
    lat0 + north / metresPerDegLat,
  ];

  // Normal equations: (AᵀA) v = Aᵀb, where each row of A is [x, y, 1].
  // The same AᵀA serves east and north; only the right-hand side differs.
  const ata = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const atEast = [0, 0, 0];
  const atNorth = [0, 0, 0];
  for (const p of points) {
    const row = [p.pixel[0], p.pixel[1], 1];
    const [east, north] = toLocal(p.lngLat);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) ata[i]![j]! += row[i]! * row[j]!;
      atEast[i]! += row[i]! * east;
      atNorth[i]! += row[i]! * north;
    }
  }
  const [a, b, c] = solve3(ata, atEast);
  const [d, e, f] = solve3(ata, atNorth);
  const toLocalFromPixel = ([x, y]: Pixel): [number, number] => [a * x + b * y + c, d * x + e * y + f];

  const residuals = points.map((p) => {
    const [fe, fn] = toLocalFromPixel(p.pixel);
    const [te, tn] = toLocal(p.lngLat);
    return { name: p.name, metres: Math.hypot(fe - te, fn - tn) };
  });
  const rms = Math.sqrt(residuals.reduce((s, r) => s + r.metres ** 2, 0) / residuals.length);
  return { toLngLat: (pixel) => fromLocal(toLocalFromPixel(pixel)), residuals, rms };
}
