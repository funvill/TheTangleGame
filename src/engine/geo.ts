export type LngLat = [number, number];

const R = 6371;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km between two [lon, lat] points. */
export function distanceKm(a: LngLat, b: LngLat): number {
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Point `km` away from `from` along compass `bearingDeg`. */
export function offset(from: LngLat, km: number, bearingDeg: number): LngLat {
  const b = toRad(bearingDeg);
  const dLat = (km * Math.cos(b)) / 111.32;
  const dLon = (km * Math.sin(b)) / (111.32 * Math.cos(toRad(from[1])));
  return [from[0] + dLon, from[1] + dLat];
}

/** Polygon ring approximating a circle, for map overlays. */
export function circleRing(center: LngLat, km: number, steps = 64): LngLat[] {
  const ring: LngLat[] = [];
  for (let i = 0; i <= steps; i++) ring.push(offset(center, km, (360 * i) / steps));
  return ring;
}

/**
 * Polygon covering the half of the map that is nearer to `cold` than to `hot`
 * (the side ruled out by a thermometer answer), cut off at `km` from the midpoint.
 */
export function halfPlane(hot: LngLat, cold: LngLat, km = 400): LngLat[] {
  const k = Math.cos(toRad((hot[1] + cold[1]) / 2));
  const mid: LngLat = [(hot[0] + cold[0]) / 2, (hot[1] + cold[1]) / 2];
  // direction from hot to cold, in a local flat frame
  let dx = (cold[0] - hot[0]) * k;
  let dy = cold[1] - hot[1];
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const deg = km / 111.32;
  const px = -dy;
  const py = dx;
  const pt = (along: number, side: number): LngLat => [mid[0] + ((px * side + dx * along) * deg) / k, mid[1] + (py * side + dy * along) * deg];
  return [pt(0, -1), pt(0, 1), pt(1, 1), pt(1, -1), pt(0, -1)];
}
