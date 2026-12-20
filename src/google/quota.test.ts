import { expect, test } from 'vitest';
import { CAPS, QuotaGuard, type Store } from './quota';

function store(): Store {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

test('every cap stays under Google free tier', () => {
  for (const cap of Object.values(CAPS)) {
    if (cap.freePerMonth !== 'unlimited') expect(cap.perMonth).toBeLessThan(cap.freePerMonth);
    expect(cap.perDay * 31).toBeGreaterThanOrEqual(cap.perMonth * 0.9);
  }
});

test('daily cap blocks further requests, and resets the next day', () => {
  let now = new Date('2026-12-20T20:00:00Z');
  const q = new QuotaGuard(store(), () => now);
  for (let i = 0; i < CAPS.placesPhotos.perDay; i++) expect(q.tryConsume('placesPhotos')).toBe(true);
  expect(q.tryConsume('placesPhotos')).toBe(false);
  now = new Date('2026-12-21T20:00:00Z');
  expect(q.tryConsume('placesPhotos')).toBe(true);
  expect(q.usage('placesPhotos').month).toBe(CAPS.placesPhotos.perDay + 1);
});

test('monthly cap blocks even when the day is fresh', () => {
  let day = 1;
  const q = new QuotaGuard(store(), () => new Date(Date.UTC(2026, 10, day, 20)));
  let ok = 0;
  for (day = 1; day <= 30; day++) while (q.tryConsume('streetViewStatic')) ok++;
  expect(ok).toBe(CAPS.streetViewStatic.perMonth);
});
