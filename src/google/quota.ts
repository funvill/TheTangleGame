/**
 * Hard caps on Google Maps Platform requests, so the game never leaves the free tier.
 *
 * Google's free allowance is per API per month. We cap each API per day and per month,
 * well under its free amount, and count every request before it is made. Counts live in
 * localStorage, so they cover this browser. Also set the same quotas in the Google Cloud
 * console (see README) as a second, server-side guard.
 */
export type GoogleApi = 'streetViewStatic' | 'streetViewMetadata' | 'dynamicStreetView' | 'placesPhotos';

export interface Cap {
  label: string;
  perDay: number;
  perMonth: number;
  freePerMonth: number | 'unlimited';
}

export const CAPS: Record<GoogleApi, Cap> = {
  streetViewStatic: { label: 'Street View Static (photos)', perDay: 300, perMonth: 9000, freePerMonth: 10000 },
  // Metadata is free and unlimited; capped anyway as a runaway guard.
  streetViewMetadata: { label: 'Street View metadata (free)', perDay: 3000, perMonth: 60000, freePerMonth: 'unlimited' },
  dynamicStreetView: { label: 'Dynamic Street View', perDay: 150, perMonth: 4500, freePerMonth: 5000 },
  placesPhotos: { label: 'Places photos', perDay: 30, perMonth: 900, freePerMonth: 1000 },
};

const KEY = 'hide-and-rail:google-usage';

interface Usage {
  day: string;
  month: string;
  counts: Record<string, { day: number; month: number }>;
}

/** Google resets quotas at midnight Pacific time, so count by Pacific date. */
function pacificDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function memoryStore(): Store {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

export class QuotaGuard {
  private store: Store;
  private now: () => Date;
  constructor(store?: Store, now: () => Date = () => new Date()) {
    this.store = store ?? (typeof localStorage !== 'undefined' ? localStorage : memoryStore());
    this.now = now;
  }

  private load(): Usage {
    const today = pacificDate(this.now());
    const month = today.slice(0, 7);
    let u: Usage;
    try {
      u = JSON.parse(this.store.getItem(KEY) ?? '') as Usage;
    } catch {
      u = { day: today, month, counts: {} };
    }
    if (!u || typeof u !== 'object' || !u.counts) u = { day: today, month, counts: {} };
    if (u.month !== month) u = { day: today, month, counts: {} };
    if (u.day !== today) {
      for (const c of Object.values(u.counts)) c.day = 0;
      u.day = today;
    }
    return u;
  }

  usage(api: GoogleApi): { day: number; month: number } {
    return this.load().counts[api] ?? { day: 0, month: 0 };
  }

  remaining(api: GoogleApi): number {
    const u = this.usage(api);
    const cap = CAPS[api];
    return Math.max(0, Math.min(cap.perDay - u.day, cap.perMonth - u.month));
  }

  /** Reserve `n` requests. Returns false (and reserves nothing) if a cap would be passed. */
  tryConsume(api: GoogleApi, n = 1): boolean {
    const u = this.load();
    const c = u.counts[api] ?? { day: 0, month: 0 };
    const cap = CAPS[api];
    if (c.day + n > cap.perDay || c.month + n > cap.perMonth) return false;
    c.day += n;
    c.month += n;
    u.counts[api] = c;
    this.store.setItem(KEY, JSON.stringify(u));
    return true;
  }
}

export const quota = new QuotaGuard();
