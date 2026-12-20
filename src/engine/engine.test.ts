import { describe, expect, test } from 'vitest';
import { Game, DEFAULT_HIDING_MIN, DEFAULT_LIMIT_MIN, type Difficulty } from './game';
import { getNetwork } from './network';
import { QUESTIONS, QUESTION_BY_ID } from './questions';

const net = getNetwork();
const tokyo = net.findByName('Tokyo')!;

function newGame(seed: number, difficulty: Difficulty = 'easy') {
  return new Game(net, { difficulty, startStation: tokyo.idx, hidingMinutes: DEFAULT_HIDING_MIN, limitMinutes: DEFAULT_LIMIT_MIN, seed });
}

describe('network', () => {
  test('has Tokyo-area stations with English and Japanese names', () => {
    expect(net.stations.length).toBeGreaterThan(1500);
    expect(tokyo.ja).toBe('東京');
    expect(net.findByName('Shinjuku')!.ja).toBe('新宿');
  });

  test('estimated travel times are in a sensible range', () => {
    const t = (name: string) => net.route(tokyo.idx, net.findByName(name)!.idx)!.minutes;
    expect(t('Shinjuku')).toBeGreaterThan(10);
    expect(t('Shinjuku')).toBeLessThan(30);
    expect(t('Odawara')).toBeLessThan(60); // Shinkansen
    expect(t('Hachioji')).toBeGreaterThan(35);
    expect(t('Hachioji')).toBeLessThan(75);
  });

  test('the 1 hour zone from Tokyo is a real subset of the network', () => {
    const zone = net.reachable(tokyo.idx, 60);
    expect(zone.length).toBeGreaterThan(300);
    expect(zone.length).toBeLessThan(net.stations.length);
  });
});

describe('questions', () => {
  test('there are about 20+ questions across all five types', () => {
    const cats = new Set(QUESTIONS.map((q) => q.category));
    expect(cats.size).toBe(5);
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(20);
  });

  test('radar answers by straight-line distance', () => {
    const q = QUESTION_BY_ID.get('radar-10')!;
    const shinjuku = net.findByName('Shinjuku')!.idx;
    expect(q.evaluate!({ net, hider: shinjuku, seeker: tokyo.idx, prevSeeker: tokyo.idx })).toBe('yes');
    const odawara = net.findByName('Odawara')!.idx;
    expect(q.evaluate!({ net, hider: odawara, seeker: tokyo.idx, prevSeeker: tokyo.idx })).toBe('no');
  });
});

describe('game', () => {
  test('the hider hides inside the reachable zone', () => {
    for (const d of ['easy', 'hard'] as const) {
      const g = newGame(7, d);
      expect(g.zone.has(g.hider)).toBe(true);
    }
  });

  test('questions cost clock time and give the hider cards', () => {
    const g = newGame(3);
    g.ask('radar-25');
    expect(g.clock).toBeGreaterThanOrEqual(5);
    expect(g.hand.length + g.cardsPlayed).toBeGreaterThan(0);
  });

  test('travelling jumps the clock', () => {
    const g = newGame(4);
    const shinjuku = net.findByName('Shinjuku')!.idx;
    g.travel(shinjuku);
    expect(g.seeker).toBe(shinjuku);
    expect(g.clock).toBeGreaterThan(10);
  });

  test('searching the right station wins', () => {
    const g = newGame(5);
    g.travel(g.hider);
    g.search();
    expect(['won', 'lost']).toContain(g.status); // lost only if bonuses push past 12h
    expect(g.status).toBe('won');
  });

  test('the game ends at 12 simulated hours', () => {
    const g = newGame(6);
    const far = [...g.zone].sort((a, b) => net.distanceKm(b, tokyo.idx) - net.distanceKm(a, tokyo.idx));
    for (let i = 0; g.status === 'playing' && i < 200; i++) g.travel(far[i % 2 === 0 ? 0 : 1] === g.seeker ? far[2] : far[i % 2]);
    expect(g.status).toBe('lost');
    expect(g.clock).toBe(DEFAULT_LIMIT_MIN);
  });

  test('the hider is never ruled out by honest answers (random play, both levels)', () => {
    for (const difficulty of ['easy', 'hard'] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const g = newGame(seed * 101, difficulty);
        const zone = [...g.zone];
        for (let turn = 0; turn < 40 && g.status === 'playing'; turn++) {
          for (const m of [...g.pendingMinigames]) g.resolveMinigame(m.id, seed % 2 === 0);
          const open = QUESTIONS.filter((q) => g.canAsk(q.id).ok);
          if (turn % 3 === 0 || !open.length) g.travel(zone[(turn * 37 + seed) % zone.length]);
          else g.ask(open[(turn * 13 + seed) % open.length].id);
          if (g.status === 'playing') expect(g.candidates()).toContain(g.hider);
        }
      }
    }
  });
});
