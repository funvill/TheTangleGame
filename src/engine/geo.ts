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
