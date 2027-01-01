import type { GpxDocument, Point, Position, Route, Track } from "./model";

const radians = Math.PI / 180;
const radiusM = 6371008.8;
export function distanceM(a: Position, b: Position) {
  const dLat = (b.lat - a.lat) * radians;
  const dLon = (b.lon - a.lon) * radians;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * radians) *
      Math.cos(b.lat * radians) *
      Math.sin(dLon / 2) ** 2;
  return 2 * radiusM * Math.asin(Math.sqrt(Math.min(1, h)));
}
function lengthM(points: readonly Position[]) {
  let previous: Position | undefined;
  let sum = 0;
  for (const p of points) {
    if (previous) sum += distanceM(previous, p);
    previous = p;
  }
  return sum;
}
export function trackDistanceM(track: Track) {
  return track.segments.reduce((total, s) => total + lengthM(s.points), 0);
}
export function routeEstimateM(route: Route) {
  return lengthM(route.points);
}

export function embeddedPaths(route: Route) {
  return route.points.flatMap((p) => p.embedded ?? []);
}
export function embeddedDistanceM(route: Route) {
  return embeddedPaths(route).reduce(
    (sum, path) => sum + lengthM(path.points),
    0,
  );
}

export function endpoints(points: readonly Position[]) {
  const position = (p?: Position) => (p ? { lat: p.lat, lon: p.lon } : null);
  return { start: position(points[0]), end: position(points.at(-1)) };
}

// The complement of the largest circular gap covers all sampled longitudes.
export function bounds(points: readonly Position[]) {
  const first = points[0];
  if (!first) return null;
  let south = 90,
    north = -90;
  const sorted = points
    .map(({ lat, lon }) => {
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      return lon === 180 ? -180 : lon;
    })
    .sort((a, b) => a - b);
  let west = sorted[0] ?? first.lon,
    east = sorted.at(-1) ?? west;
  let gap = 360 + west - east;
  let previous = west;
  for (const lon of sorted) {
    if (lon - previous > gap) {
      gap = lon - previous;
      west = lon;
      east = previous;
    }
    previous = lon;
  }
  return { south, north, west, east, crossesAntimeridian: west > east };
}

export function elevationStats(points: readonly Point[]) {
  let minM = Infinity,
    maxM = -Infinity,
    samples = 0;
  for (const { elevationM } of points) {
    if (elevationM === undefined) continue;
    minM = Math.min(minM, elevationM);
    maxM = Math.max(maxM, elevationM);
    samples++;
  }
  return samples ? { minM, maxM, samples } : null;
}

export function analyzeGpx(doc: GpxDocument) {
  const segments = doc.tracks.flatMap((t) => t.segments);
  const trackPoints = segments.flatMap((s) => s.points);
  const routePoints = doc.routes.flatMap((r) => r.points);
  const all = [...trackPoints, ...routePoints, ...doc.waypoints];
  const embedded = doc.routes
    .flatMap(embeddedPaths)
    .flatMap((path) => path.points);
  return {
    counts: {
      tracks: doc.tracks.length,
      segments: segments.length,
      routes: doc.routes.length,
      waypoints: doc.waypoints.length,
      trackPoints: trackPoints.length,
      routePoints: routePoints.length,
      points: all.length,
      embeddedPoints: embedded.length,
    },
    bounds: bounds([...all, ...embedded]),
    embeddedDistanceM: doc.routes.reduce(
      (sum, r) => sum + embeddedDistanceM(r),
      0,
    ),
    elevation: elevationStats(all),
    trackDistanceM: doc.tracks.reduce((sum, t) => sum + trackDistanceM(t), 0),
    routeEstimateM: doc.routes.reduce((sum, r) => sum + routeEstimateM(r), 0),
    tracks: doc.tracks.map((t) => ({
      segments: t.segments.map((s) => endpoints(s.points)),
    })),
    routes: doc.routes.map((r) => endpoints(r.points)),
  };
}
