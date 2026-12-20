import { offset, type LngLat } from '../engine/geo';
import type { PhotoKind } from '../engine/questions';
import { quota } from './quota';

const KEY_STORAGE = 'hide-and-rail:google-key';
const BASE = 'https://maps.googleapis.com/maps/api/streetview';

/** The Google Maps key: from .env.local (VITE_GOOGLE_MAPS_API_KEY) or pasted in Settings. */
export function getApiKey(): string {
  const fromEnv = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
  if (fromEnv) return fromEnv;
  try {
    return localStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setApiKey(key: string) {
  if (key) localStorage.setItem(KEY_STORAGE, key.trim());
  else localStorage.removeItem(KEY_STORAGE);
}

export function hasApiKey(): boolean {
  return getApiKey().length > 0;
}

export interface Panorama {
  panoId: string;
  at: LngLat;
  date?: string;
  copyright?: string;
  score: number;
}

const metaCache = new Map<string, Promise<Panorama | null>>();

/** Street View metadata (free, no image). Returns null if no imagery or the cap is reached. */
function metadata(at: LngLat, radius: number): Promise<Panorama | null> {
  const key = getApiKey();
  if (!key) return Promise.resolve(null);
  const id = `${at[0].toFixed(5)},${at[1].toFixed(5)},${radius}`;
  const hit = metaCache.get(id);
  if (hit) return hit;
  const p = (async () => {
    if (!quota.tryConsume('streetViewMetadata')) return null;
    const url = `${BASE}/metadata?location=${at[1]},${at[0]}&radius=${radius}&source=outdoor&key=${encodeURIComponent(key)}`;
    try {
      const res = await fetch(url);
      const j = await res.json();
      if (j.status !== 'OK') return null;
      return { panoId: j.pano_id, at: [j.location.lng, j.location.lat] as LngLat, date: j.date, copyright: j.copyright, score: 0 };
    } catch {
      return null;
    }
  })();
  metaCache.set(id, p);
  return p;
}

/** Is there outdoor Street View within 150 m of this point? (free metadata call) */
export async function hasImagery(at: LngLat): Promise<boolean> {
  return (await metadata(at, 150)) !== null;
}

/**
 * Find the best panorama near a station: look at the station and a few points around it,
 * prefer Google's own car imagery (not user uploads), newer dates and spots close to the station.
 */
export async function bestPanorama(at: LngLat): Promise<Panorama | null> {
  const probes: LngLat[] = [at, offset(at, 0.12, 0), offset(at, 0.12, 90), offset(at, 0.12, 180), offset(at, 0.12, 270)];
  const found = (await Promise.all(probes.map((p) => metadata(p, 80)))).filter((p): p is Panorama => p !== null);
  const unique = [...new Map(found.map((p) => [p.panoId, p])).values()];
  for (const p of unique) {
    const official = /google/i.test(p.copyright ?? '') ? 3 : 0;
    const year = p.date ? Number(p.date.slice(0, 4)) : 2012;
    const dLat = (p.at[1] - at[1]) * 111;
    const dLon = (p.at[0] - at[0]) * 91;
    const distM = Math.hypot(dLat, dLon) * 1000;
    p.score = official + (year - 2012) / 4 - distM / 100;
  }
  return unique.sort((a, b) => b.score - a.score)[0] ?? null;
}

interface Shot {
  heading: number;
  pitch: number;
  fov: number;
}

/** Camera shots to fetch for each photo kind, and how many of the best to show. */
function shotsFor(kind: PhotoKind, seed: number): { shots: Shot[]; show: number } {
  const h = (n: number) => Math.round((seed * 137 + n) % 360);
  switch (kind) {
    case 'surroundings':
      return { shots: [0, 120, 240].map((d) => ({ heading: h(d), pitch: 5, fov: 90 })), show: 2 };
    case 'street':
      return { shots: [0, 180].map((d) => ({ heading: h(d), pitch: 0, fov: 70 })), show: 1 };
    case 'tallest':
      return { shots: [0, 180].map((d) => ({ heading: h(d), pitch: 25, fov: 100 })), show: 1 };
    case 'sky':
      return { shots: [{ heading: h(0), pitch: 75, fov: 110 }], show: 1 };
  }
}

export interface PhotoResult {
  urls: string[];
  error?: string;
  pano?: Panorama;
}

const photoCache = new Map<string, Promise<PhotoResult>>();

/**
 * Photos for a photo question, fetched live (Google's terms do not allow storing them).
 * Each image counts against the Street View Static cap. Weak images (dark, blank, blurry)
 * are scored and dropped.
 */
export function photosFor(cacheKey: string, at: LngLat, kind: PhotoKind, seed: number): Promise<PhotoResult> {
  const hit = photoCache.get(cacheKey);
  if (hit) return hit;
  const p = (async (): Promise<PhotoResult> => {
    const key = getApiKey();
    if (!key) return { urls: [], error: 'Add a Google Maps API key in Settings to get photo answers.' };
    const pano = await bestPanorama(at);
    if (!pano) return { urls: [], error: 'The hider could not find a usable photo here. (No Street View nearby, or the daily cap is reached.)' };
    const { shots, show } = shotsFor(kind, seed);
    if (!quota.tryConsume('streetViewStatic', shots.length))
      return { urls: [], error: 'Daily photo limit reached (kept under the Google free tier). Try again tomorrow.' };
    const urls = shots.map(
      (s) => `${BASE}?size=640x400&pano=${pano.panoId}&heading=${s.heading}&pitch=${s.pitch}&fov=${s.fov}&return_error_code=true&key=${encodeURIComponent(key)}`,
    );
    const scored = await Promise.all(urls.map(async (u) => [u, await scoreImage(u)] as const));
    // A clear sky is meant to look plain, so sky shots skip the detail test (but not failed loads).
    const keep = kind === 'sky' ? (s: number) => s >= 0 : (s: number) => s > 0;
    const good = scored.filter(([, s]) => keep(s)).sort((a, b) => b[1] - a[1]);
    if (!good.length) return { urls: [], error: 'All photos from here were too dark or blank, so the hider skipped them.', pano };
    return { urls: good.slice(0, show).map(([u]) => u), pano };
  })();
  photoCache.set(cacheKey, p);
  return p;
}

/** Score an image for detail and brightness. 0 = weak image, -1 = failed to load. */
export function scoreImage(url: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 64;
        c.height = 40;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, 64, 40);
        resolve(scorePixels(ctx.getImageData(0, 0, 64, 40).data, 64, 40));
      } catch {
        resolve(1); // could not read pixels; keep the image
      }
    };
    img.onerror = () => resolve(-1); // no imagery (return_error_code) or blocked
    img.src = url;
  });
}

/** Pixel heuristic, split out for tests: penalise dark, flat and blank images. */
export function scorePixels(data: Uint8ClampedArray, w: number, h: number): number {
  const lum = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  const mean = lum.reduce((a, b) => a + b, 0) / lum.length;
  const sd = Math.sqrt(lum.reduce((a, b) => a + (b - mean) ** 2, 0) / lum.length);
  let edges = 0;
  for (let y = 0; y < h; y++)
    for (let x = 1; x < w; x++) edges += Math.abs(lum[y * w + x] - lum[y * w + x - 1]);
  edges /= h * (w - 1);
  if (mean < 35 || sd < 12 || edges < 3) return 0;
  return sd / 10 + edges / 2 - Math.abs(mean - 130) / 60;
}
