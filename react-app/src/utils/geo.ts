import type { Feature, FeatureCollection, Geometry } from 'geojson';

// Ray-casting point-in-polygon for a single linear ring.
// point is [lng, lat]; ring is an array of [lng, lat] pairs.
function pointInRing(point: [number, number], ring: number[][]): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// A polygon = outer ring + optional holes. Inside outer and outside all holes.
function pointInPolygon(point: [number, number], rings: number[][][]): boolean {
  if (rings.length === 0) return false;
  if (!pointInRing(point, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(point, rings[h])) return false; // in a hole
  }
  return true;
}

function pointInGeometry(point: [number, number], geom: Geometry): boolean {
  if (geom.type === 'Polygon') {
    return pointInPolygon(point, geom.coordinates as number[][][]);
  }
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates as number[][][][]) {
      if (pointInPolygon(point, poly)) return true;
    }
  }
  return false;
}

/**
 * Find the first feature in a collection whose polygon contains the given
 * lat/lng. Returns the feature's `name` property (and the full feature) or null.
 */
export function findJurisdiction(
  lat: number,
  lng: number,
  collection: FeatureCollection
): { name: string; type?: string; feature: Feature } | null {
  const point: [number, number] = [lng, lat];
  for (const feature of collection.features) {
    if (feature.geometry && pointInGeometry(point, feature.geometry)) {
      const props = (feature.properties || {}) as Record<string, unknown>;
      return {
        name: String(props.name ?? props.NAME ?? 'Unknown'),
        type: props.type ? String(props.type) : undefined,
        feature,
      };
    }
  }
  return null;
}

/** Great-circle (straight-line) distance in miles between two lat/lng points. */
export function milesBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(a));
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Eight-point compass direction from the first point toward the second. */
export function compassFrom(lat1: number, lng1: number, lat2: number, lng2: number): string {
  const rad = Math.PI / 180;
  const y = Math.sin((lng2 - lng1) * rad) * Math.cos(lat2 * rad);
  const x =
    Math.cos(lat1 * rad) * Math.sin(lat2 * rad) -
    Math.sin(lat1 * rad) * Math.cos(lat2 * rad) * Math.cos((lng2 - lng1) * rad);
  const deg = (Math.atan2(y, x) / rad + 360) % 360;
  return COMPASS[Math.round(deg / 45) % 8];
}

/**
 * Miles from a point to the nearest outer edge of any polygon in the
 * collection (for "how far is the state line"). Flat-earth, fine at this scale.
 */
export function milesToBoundary(lat: number, lng: number, collection: FeatureCollection): number {
  const kx = 69.17 * Math.cos((lat * Math.PI) / 180);
  const ky = 69.0;
  let best = Infinity;
  const scan = (ring: number[][]) => {
    for (let i = 1; i < ring.length; i++) {
      const ax = (ring[i - 1][0] - lng) * kx;
      const ay = (ring[i - 1][1] - lat) * ky;
      const bx = (ring[i][0] - lng) * kx;
      const by = (ring[i][1] - lat) * ky;
      const dx = bx - ax;
      const dy = by - ay;
      const len = dx * dx + dy * dy;
      const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
      best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
    }
  };
  for (const f of collection.features) {
    const g = f.geometry;
    if (!g) continue;
    // Outer rings only: the dissolved state outline carries sliver holes along
    // old county lines, which are not the state line.
    if (g.type === 'Polygon') scan((g.coordinates as number[][][])[0]);
    else if (g.type === 'MultiPolygon') (g.coordinates as number[][][][]).forEach((p) => scan(p[0]));
  }
  return best;
}
