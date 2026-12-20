import { cardValue, type Card } from './cards';
import type { Difficulty, Game } from './game';
import { QUESTIONS, type Question } from './questions';

const MOVE_RADIUS_MIN = 45;

/**
 * The computer hider. Easy plays loosely and randomly; Hard picks a station that
 * looks like many others, vetoes the most revealing questions, times its curses
 * and keeps its time bonuses.
 */
export class HiderAI {
  private game: Game;
  readonly difficulty: Difficulty;
  private ranked: number[] | null = null;

  constructor(game: Game, difficulty: Difficulty) {
    this.game = game;
    this.difficulty = difficulty;
  }

  private get hard() {
    return this.difficulty === 'hard';
  }

  // ---------- choosing where to hide ----------
  /** Hiding stations in order of preference. */
  hidingOptions(): number[] {
    if (this.ranked) return this.ranked;
    const g = this.game;
    const start = g.settings.startStation;
    const pool = [...g.zone].filter((s) => g.net.distanceKm(s, start) >= 3);
    const rng = g.rng;
    let ordered: number[];
    if (!this.hard) {
      // weighted toward busy stations (more lines = busier)
      ordered = [];
      const rest = [...pool];
      while (rest.length && ordered.length < 30) {
        const i = rng.weighted(rest.map((s) => g.net.station(s).lines.length ** 1.5));
        ordered.push(rest.splice(i, 1)[0]);
      }
    } else {
      const scores = lookAlikeScores(g, pool);
      const byScore = pool.map((s, i) => [s, scores[i]] as const).sort((a, b) => b[1] - a[1]);
      const top = byScore.slice(0, Math.max(10, Math.floor(byScore.length * 0.15))).map(([s]) => s);
      ordered = rng.shuffle(top);
    }
    this.ranked = ordered;
    return ordered;
  }

  // ---------- reacting to a question ----------
  reactToQuestion(q: Question): { type: 'answer' } | { type: 'veto' } | { type: 'randomize'; to: string } {
    const g = this.game;
    const veto = this.find((c) => c.def.kind === 'powerup' && c.def.power === 'veto');
    const randomize = this.find((c) => c.def.kind === 'powerup' && c.def.power === 'randomize');
    const others = g.unaskedInCategory(q.category, q.id);

    let wantVeto = false;
    let wantRandom = false;
    if (this.hard) {
      if (q.evaluate) {
        const before = g.candidates().length;
        const answer = q.evaluate({ net: g.net, hider: g.hider, seeker: g.seeker, prevSeeker: g.lastAskStation });
        const after = g.candidates([...g.records, { questionId: q.id, seeker: g.seeker, prevSeeker: g.lastAskStation, answer, epoch: g.epoch }]).length;
        const ratio = before ? after / before : 1;
        wantVeto = ratio < 0.35 || (after <= 4 && before > after);
        wantRandom = ratio < 0.5;
      } else {
        // photos are dangerous late in the game
        wantVeto = g.candidates().length <= 12;
        wantRandom = wantVeto;
      }
    } else {
      wantVeto = g.rng.chance(0.12);
      wantRandom = g.rng.chance(0.12);
    }

    if (veto && wantVeto) {
      g.discard(veto);
      return { type: 'veto' };
    }
    if (randomize && wantRandom && others.length) {
      g.discard(randomize);
      return { type: 'randomize', to: g.rng.pick(others) };
    }
    return { type: 'answer' };
  }

  // ---------- cards ----------
  drawCards(draw: number, keep: number) {
    const g = this.game;
    const drawn: Card[] = [];
    for (let i = 0; i < draw; i++) {
      const c = g.drawCard();
      if (c) drawn.push(c);
    }
    let kept: Card[];
    if (this.hard) kept = [...drawn].sort((a, b) => cardValue(b.def) - cardValue(a.def)).slice(0, keep);
    else kept = g.rng.shuffle([...drawn]).slice(0, keep);
    for (const c of drawn) if (!kept.includes(c)) g.discardPile.push(c.def);
    g.hand.push(...kept);
    this.trimHand();
  }

  private trimHand() {
    const g = this.game;
    while (g.hand.length > g.handLimit) {
      const victim = this.hard ? [...g.hand].sort((a, b) => cardValue(a.def) - cardValue(b.def))[0] : g.rng.pick(g.hand);
      g.discard(victim);
    }
  }

  private find(pred: (c: Card) => boolean): Card | undefined {
    return this.game.hand.find(pred);
  }

  /** After each question: use powerups, cast curses, maybe move. Happens out of sight. */
  afterAnswer() {
    const g = this.game;
    if (g.status !== 'playing') return;

    // Draw 1, Expand: always worth it
    let expand = this.find((c) => c.def.kind === 'powerup' && c.def.power === 'draw1expand');
    while (expand) {
      g.discard(expand);
      g.handLimit++;
      const c = g.drawCard();
      if (c) g.hand.push(c);
      expand = this.find((c) => c.def.kind === 'powerup' && c.def.power === 'draw1expand');
    }

    // Duplicate: copy the best time bonus
    const dup = this.find((c) => c.def.kind === 'powerup' && c.def.power === 'duplicate');
    const bestBonus = [...g.hand].filter((c) => c.def.kind === 'bonus').sort((a, b) => cardValue(b.def) - cardValue(a.def))[0];
    if (dup && bestBonus && (this.hard || g.rng.chance(0.5))) {
      g.discard(dup);
      g.hand.push(g.makeCard(bestBonus.def));
    }

    // Discard / draw powerups: swap out weak cards
    for (const power of ['discard1draw2', 'discard2draw3'] as const) {
      const card = this.find((c) => c.def.kind === 'powerup' && c.def.power === power);
      if (!card) continue;
      if (!this.hard && !g.rng.chance(0.4)) continue;
      const n = power === 'discard1draw2' ? 1 : 2;
      const weak = g.hand.filter((c) => c !== card).sort((a, b) => cardValue(a.def) - cardValue(b.def)).slice(0, n);
      if (weak.length < n) continue;
      g.discard(card);
      weak.forEach((w) => g.discard(w));
      for (let i = 0; i < n + 1; i++) {
        const c = g.drawCard();
        if (c) g.hand.push(c);
      }
    }

    // Curses
    const curses = g.hand.filter((c) => c.def.kind === 'curse');
    for (const curse of curses) {
      if (curse.def.kind !== 'curse') continue;
      const cast = this.hard ? this.goodTimeFor(curse) : g.rng.chance(0.35);
      if (!cast) continue;
      const cost = curse.def.discardCost;
      const payWith = g.hand.filter((c) => c !== curse).sort((a, b) => cardValue(a.def) - cardValue(b.def)).slice(0, cost);
      if (payWith.length < cost) continue;
      payWith.forEach((c) => g.discard(c));
      g.castCurse(curse);
    }

    // Move (hard only): when the net is closing in
    const move = this.find((c) => c.def.kind === 'powerup' && c.def.power === 'move');
    if (move && this.hard && g.candidates().length <= 6) {
      const near = g.net.reachable(g.hider, MOVE_RADIUS_MIN).filter((s) => s !== g.hider && !g.searched.has(s) && g.net.distanceKm(s, g.seeker) > 5);
      if (near.length) {
        g.discard(move);
        // prefer stations far from the seeker
        near.sort((a, b) => g.net.distanceKm(b, g.seeker) - g.net.distanceKm(a, g.seeker));
        g.moveHider(g.rng.pick(near.slice(0, 8)));
      }
    }
    this.trimHand();
  }

  private goodTimeFor(curse: Card): boolean {
    const g = this.game;
    if (curse.def.kind !== 'curse') return false;
    const e = curse.def.effect;
    // Ride curses hurt most when the seeker is far away and must travel.
    if (e.type === 'jammed-door' || e.type === 'gamblers-feet') return g.net.distanceKm(g.seeker, g.hider) > 10;
    // Drained Brain is best early, when many questions remain.
    if (e.type === 'drained-brain') return g.asked.size < 10;
    return true;
  }

  /** Pick unasked questions to ban (Drained Brain). Hard bans the most useful ones. */
  pickQuestionsToBan(count: number): string[] {
    const g = this.game;
    const open = QUESTIONS.filter((q) => !g.asked.has(q.id) && !g.banned.has(q.id));
    if (!this.hard) return g.rng.shuffle(open.map((q) => q.id)).slice(0, count);
    const cands = g.candidates();
    const scored = open.map((q) => {
      if (!q.evaluate) return [q.id, 0.3] as const;
      let yes = 0;
      for (const s of cands) {
        const a = q.evaluate({ net: g.net, hider: s, seeker: g.seeker, prevSeeker: g.lastAskStation });
        const truth = q.evaluate({ net: g.net, hider: g.hider, seeker: g.seeker, prevSeeker: g.lastAskStation });
        if (a === truth) yes++;
      }
      // the fewer candidates survive, the more useful the question is to the seeker
      return [q.id, 1 - yes / Math.max(1, cands.length)] as const;
    });
    return scored.sort((a, b) => b[1] - a[1]).slice(0, count).map(([id]) => id);
  }
}

/**
 * For each candidate, how much it "blends in": averaged over likely seeker positions and
 * questions, the share of candidates that would give the same answer. High = hard to find.
 */
export function lookAlikeScores(g: Game, pool: number[]): number[] {
  const net = g.net;
  const hubs = [...pool].sort((a, b) => net.station(b).lines.length - net.station(a).lines.length).slice(0, 8);
  if (!hubs.includes(g.settings.startStation)) hubs.push(g.settings.startStation);
  const qs = QUESTIONS.filter((q) => q.evaluate && q.category !== 'thermometer');
  const scores = new Float64Array(pool.length);
  for (const hub of hubs) {
    for (const q of qs) {
      const answers = pool.map((s) => q.evaluate!({ net, hider: s, seeker: hub, prevSeeker: hub }));
      const counts = new Map<string, number>();
      for (const a of answers) counts.set(a, (counts.get(a) ?? 0) + 1);
      answers.forEach((a, i) => (scores[i] += counts.get(a)! / pool.length));
    }
  }
  return [...scores];
}

