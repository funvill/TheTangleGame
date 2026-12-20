import { buildDeck, CURSES, HAND_LIMIT, type Card, type CardDef, type CurseEffect, type MinigameKind } from './cards';
import { HiderAI } from './hider';
import type { Network, Route } from './network';
import { CARD_DRAW, QUESTION_BY_ID, QUESTION_COST_MIN, QUESTIONS, consistentWith, type Answer, type Category, type PhotoKind } from './questions';
import { Rng } from './rng';

export type Difficulty = 'easy' | 'hard';

export interface GameSettings {
  difficulty: Difficulty;
  startStation: number;
  hidingMinutes: number;
  limitMinutes: number;
  seed: number;
}

export const DEFAULT_HIDING_MIN = 60;
export const DEFAULT_LIMIT_MIN = 12 * 60;
export const SEARCH_COST_MIN = 10;
/** The seeker's clock starts after the hiding period; this is the time of day it shows at 0. */
export const START_TIME_OF_DAY_MIN = 10 * 60;

export interface AnswerRecord {
  questionId: string;
  seeker: number;
  prevSeeker: number;
  answer: Answer;
  epoch: number;
}

export type LogEntry =
  | { type: 'start'; at: number; text: string }
  | { type: 'travel'; at: number; from: number; to: number; minutes: number; route: Route; extra: string[] }
  | { type: 'question'; at: number; questionId: string; seeker: number; answer?: Answer; prevSeeker?: number; ruledOut?: number; photo?: { station: number; kind: PhotoKind }; note?: string }
  | { type: 'veto'; at: number; questionId: string }
  | { type: 'randomize'; at: number; from: string; to: string }
  | { type: 'curse'; at: number; card: Extract<CardDef, { kind: 'curse' }>; detail?: string }
  | { type: 'minigame'; at: number; game: MinigameKind; success: boolean; penalty: number }
  | { type: 'move'; at: number; oldStation: number }
  | { type: 'search'; at: number; station: number; found: boolean }
  | { type: 'info'; at: number; text: string };

export interface PendingMinigame {
  id: number;
  curse: Extract<CardDef, { kind: 'curse' }>;
  game: MinigameKind;
  penaltyMin: number;
  seconds: number;
}

export type Status = 'playing' | 'won' | 'lost';

export class Game {
  readonly settings: GameSettings;
  readonly net: Network;
  readonly rng: Rng;
  readonly ai: HiderAI;

  hider = -1;
  /** Stations the hider could have reached in the hiding period (known to the seeker). */
  zone: Set<number> = new Set();
  /** Where the current zone was measured from (start, or the hider's old station after a Move). */
  zoneOrigin: number;
  epoch = 0;

  seeker: number;
  lastAskStation: number;
  clock = 0;
  status: Status = 'playing';
  records: AnswerRecord[] = [];
  asked = new Set<string>();
  banned = new Set<string>();
  locked: { category: Category; remaining: number } | null = null;
  searched = new Set<number>();
  visited = new Set<number>();
  log: LogEntry[] = [];

  deck: CardDef[];
  discardPile: CardDef[] = [];
  hand: Card[] = [];
  handLimit = HAND_LIMIT;
  private nextUid = 1;

  pendingMinigames: PendingMinigame[] = [];
  rideEffects: { card: Extract<CardDef, { kind: 'curse' }>; effect: CurseEffect }[] = [];
  /** Seeker-visible list of cards the hider has played. */
  cardsPlayed = 0;
  finalBonus = 0;

  constructor(net: Network, settings: GameSettings) {
    this.net = net;
    this.settings = settings;
    this.rng = new Rng(settings.seed);
    this.deck = buildDeck(this.rng);
    this.seeker = settings.startStation;
    this.lastAskStation = settings.startStation;
    this.zoneOrigin = settings.startStation;
    this.visited.add(settings.startStation);
    this.zone = new Set(net.reachable(settings.startStation, settings.hidingMinutes));
    this.ai = new HiderAI(this, settings.difficulty);
    this.hider = this.ai.hidingOptions()[0];
    this.log.push({ type: 'start', at: 0, text: `The hider left ${net.station(settings.startStation).en} and had ${settings.hidingMinutes} minutes to hide. Find them!` });
  }

  /**
   * Make sure the hider's station has street-level imagery. `hasImagery` is async (Street View
   * metadata, which is free). Tries the hider's ranked options in order.
   */
  async confirmHidingSpot(hasImagery: (station: number) => Promise<boolean>, maxTries = 8): Promise<void> {
    const options = this.ai.hidingOptions();
    for (const s of options.slice(0, maxTries)) {
      if (await hasImagery(s)) {
        this.hider = s;
        return;
      }
    }
  }

  // ---------- clock ----------
  get timeLeft(): number {
    return this.settings.limitMinutes - this.clock;
  }

  private spend(minutes: number) {
    this.clock += minutes;
    if (this.clock >= this.settings.limitMinutes && this.status === 'playing') {
      this.clock = this.settings.limitMinutes;
      this.status = 'lost';
      this.finalBonus = this.bonusInHand();
      this.log.push({ type: 'info', at: this.clock, text: "Time's up! The hider survived 12 hours." });
    }
  }

  bonusInHand(): number {
    return this.hand.reduce((sum, c) => sum + (c.def.kind === 'bonus' ? c.def.minutes : 0), 0);
  }

  // ---------- cards ----------
  drawCard(): Card | null {
    if (!this.deck.length) {
      if (!this.discardPile.length) return null;
      this.deck = this.rng.shuffle(this.discardPile);
      this.discardPile = [];
    }
    const def = this.deck.pop()!;
    return { uid: this.nextUid++, def };
  }

  makeCard(def: CardDef): Card {
    return { uid: this.nextUid++, def };
  }

  discard(card: Card) {
    this.hand = this.hand.filter((c) => c.uid !== card.uid);
    this.discardPile.push(card.def);
  }

  // ---------- questions ----------
  canAsk(id: string): { ok: boolean; reason?: string } {
    const q = QUESTION_BY_ID.get(id);
    if (!q) return { ok: false, reason: 'Unknown question' };
    if (this.status !== 'playing') return { ok: false, reason: 'The game is over' };
    if (this.asked.has(id)) return { ok: false, reason: 'Already asked' };
    if (this.banned.has(id)) return { ok: false, reason: 'Banned by a curse' };
    if (this.pendingMinigames.length) return { ok: false, reason: 'Clear the curse first' };
    if (this.locked && this.locked.category === q.category) return { ok: false, reason: `Locked for ${this.locked.remaining} more question(s)` };
    if (q.minMoveKm !== undefined) {
      const moved = this.net.distanceKm(this.seeker, this.lastAskStation);
      if (moved < q.minMoveKm) return { ok: false, reason: `Move ${q.minMoveKm} km from where you last asked (now ${moved.toFixed(1)} km)` };
    }
    return { ok: true };
  }

  ask(id: string): void {
    if (!this.canAsk(id).ok) return;
    let q = QUESTION_BY_ID.get(id)!;
    this.asked.add(id);
    if (this.locked) {
      this.locked.remaining--;
      if (this.locked.remaining <= 0) this.locked = null;
    }

    const reaction = this.ai.reactToQuestion(q);
    if (reaction.type === 'veto') {
      this.spend(QUESTION_COST_MIN[q.category]);
      this.log.push({ type: 'veto', at: this.clock, questionId: q.id });
      this.cardsPlayed++;
      this.lastAskStation = this.seeker;
      this.ai.afterAnswer();
      return;
    }
    if (reaction.type === 'randomize') {
      const to = reaction.to;
      this.asked.add(to);
      this.log.push({ type: 'randomize', at: this.clock, from: q.id, to });
      this.cardsPlayed++;
      q = QUESTION_BY_ID.get(to)!;
    }

    this.spend(QUESTION_COST_MIN[q.category]);
    if (q.evaluate) {
      const answer = q.evaluate({ net: this.net, hider: this.hider, seeker: this.seeker, prevSeeker: this.lastAskStation });
      const before = this.candidates().length;
      this.records.push({ questionId: q.id, seeker: this.seeker, prevSeeker: this.lastAskStation, answer, epoch: this.epoch });
      const ruledOut = before - this.candidates().length;
      this.log.push({ type: 'question', at: this.clock, questionId: q.id, seeker: this.seeker, prevSeeker: this.lastAskStation, answer, ruledOut });
    } else {
      this.log.push({ type: 'question', at: this.clock, questionId: q.id, seeker: this.seeker, photo: { station: this.hider, kind: q.photo! } });
    }
    this.lastAskStation = this.seeker;

    const { draw, keep } = CARD_DRAW[q.category];
    this.ai.drawCards(draw, keep);
    this.ai.afterAnswer();
  }

  /** Questions the hider could still be asked (used by Randomize). */
  unaskedInCategory(cat: Category, except: string): string[] {
    return QUESTIONS.filter((q) => q.category === cat && q.id !== except && !this.asked.has(q.id) && !this.banned.has(q.id)).map((q) => q.id);
  }

  // ---------- deduction helpers ----------
  /** Stations still possible given everything the seeker knows (current epoch). */
  candidates(records: AnswerRecord[] = this.records): number[] {
    const live = records.filter((r) => r.epoch === this.epoch);
    const out: number[] = [];
    for (const s of this.zone) {
      if (this.searched.has(s)) continue;
      if (live.every((r) => consistentWith(this.net, s, r))) out.push(s);
    }
    return out;
  }

  // ---------- travel ----------
  routeTo(to: number): Route | null {
    return this.net.route(this.seeker, to);
  }

  travel(to: number): void {
    if (this.status !== 'playing' || to === this.seeker) return;
    const route = this.routeTo(to);
    if (!route) return;
    const extra: string[] = [];
    let minutes = route.minutes;
    for (const { card, effect } of this.rideEffects) {
      if (effect.type === 'jammed-door') {
        const a = 1 + this.rng.int(6);
        const b = 1 + this.rng.int(6);
        if (a + b < 7) {
          minutes += 30;
          extra.push(`${card.name}: rolled ${a}+${b}=${a + b}, doors jammed for 30 min.`);
        } else extra.push(`${card.name}: rolled ${a}+${b}=${a + b}, the doors opened.`);
      } else if (effect.type === 'gamblers-feet') {
        const d = 1 + this.rng.int(6);
        minutes += d * 5;
        extra.push(`${card.name}: rolled ${d}, +${d * 5} min.`);
      }
    }
    this.rideEffects = [];
    const from = this.seeker;
    this.seeker = to;
    this.visited.add(to);
    this.spend(minutes);
    this.log.push({ type: 'travel', at: this.clock, from, to, minutes, route, extra });
  }

  // ---------- search / win ----------
  search(): void {
    if (this.status !== 'playing') return;
    this.spend(SEARCH_COST_MIN);
    if (this.status !== 'playing') return;
    const found = this.seeker === this.hider;
    this.log.push({ type: 'search', at: this.clock, station: this.seeker, found });
    if (found) {
      this.finalBonus = this.bonusInHand();
      const total = this.clock + this.finalBonus;
      if (total > this.settings.limitMinutes) {
        this.status = 'lost';
        this.log.push({ type: 'info', at: this.clock, text: `Found, but the hider's time bonuses (+${this.finalBonus} min) push them past 12 hours. The hider wins!` });
      } else {
        this.status = 'won';
      }
    } else {
      this.searched.add(this.seeker);
    }
  }

  get score(): number {
    return this.clock + this.finalBonus;
  }

  // ---------- curses ----------
  castCurse(card: Card) {
    const def = card.def;
    if (def.kind !== 'curse') return;
    this.discard(card);
    this.cardsPlayed++;
    const e = def.effect;
    let detail: string | undefined;
    switch (e.type) {
      case 'minigame':
        this.pendingMinigames.push({ id: card.uid, curse: def, game: e.game, penaltyMin: e.penaltyMin, seconds: e.seconds });
        break;
      case 'jammed-door':
      case 'gamblers-feet':
        this.rideEffects.push({ card: def, effect: e });
        break;
      case 'drained-brain': {
        const ids = this.ai.pickQuestionsToBan(e.count);
        ids.forEach((id) => this.banned.add(id));
        detail = `Banned: ${ids.map((id) => QUESTION_BY_ID.get(id)!.title).join(', ')}`;
        break;
      }
      case 'spotty-memory': {
        const cats: Category[] = ['matching', 'measuring', 'radar', 'thermometer', 'photo'];
        const category = this.rng.pick(cats);
        this.locked = { category, remaining: e.questions };
        detail = `${category} questions are locked for ${e.questions} questions.`;
        break;
      }
    }
    this.log.push({ type: 'curse', at: this.clock, card: def, detail });
  }

  resolveMinigame(id: number, success: boolean) {
    const m = this.pendingMinigames.find((p) => p.id === id);
    if (!m) return;
    this.pendingMinigames = this.pendingMinigames.filter((p) => p.id !== id);
    const penalty = success ? 0 : m.penaltyMin;
    this.log.push({ type: 'minigame', at: this.clock, game: m.game, success, penalty });
    if (penalty) this.spend(penalty);
  }

  // ---------- move ----------
  moveHider(to: number) {
    const old = this.hider;
    this.hider = to;
    this.epoch++;
    this.zoneOrigin = old;
    this.zone = new Set(this.net.reachable(old, this.settings.hidingMinutes));
    this.zone.delete(old);
    for (const c of [...this.hand]) this.discard(c);
    this.cardsPlayed++;
    this.log.push({ type: 'move', at: this.clock, oldStation: old });
  }

  static curseDefs = CURSES;
}
