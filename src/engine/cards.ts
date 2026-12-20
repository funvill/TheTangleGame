import type { Rng } from './rng';

export type MinigameKind = 'kanji-match' | 'hangman' | 'labyrinth' | 'map-pin';

export type CardDef =
  | { kind: 'bonus'; id: string; name: string; minutes: number }
  | { kind: 'powerup'; id: string; name: string; power: Powerup; text: string }
  | { kind: 'curse'; id: string; name: string; ja: string; text: string; effect: CurseEffect; discardCost: number };

export type Powerup = 'veto' | 'randomize' | 'discard1draw2' | 'discard2draw3' | 'draw1expand' | 'duplicate' | 'move';

export type CurseEffect =
  | { type: 'minigame'; game: MinigameKind; penaltyMin: number; seconds: number }
  | { type: 'jammed-door' } // next train ride: roll 2 dice, under 7 adds 30 min
  | { type: 'gamblers-feet' } // next train ride: +1d6 x 5 min
  | { type: 'drained-brain'; count: number } // bans questions for the rest of the game
  | { type: 'spotty-memory'; questions: number }; // one random category locked for N questions

export interface Card {
  uid: number;
  def: CardDef;
}

const bonus = (minutes: number): CardDef => ({ kind: 'bonus', id: `bonus-${minutes}`, name: `Time Bonus +${minutes} min`, minutes });

const POWERUPS: Record<Powerup, { name: string; text: string }> = {
  veto: { name: 'Veto', text: 'Refuse to answer a question. No answer, no reward.' },
  randomize: { name: 'Randomize', text: 'Swap the question for a random unasked one of the same type.' },
  discard1draw2: { name: 'Discard 1, Draw 2', text: 'Swap one card for two.' },
  discard2draw3: { name: 'Discard 2, Draw 3', text: 'Swap two cards for three.' },
  draw1expand: { name: 'Draw 1, Expand', text: 'Draw a card and hold one more card from now on.' },
  duplicate: { name: 'Duplicate', text: 'Copy another card in hand.' },
  move: { name: 'Move', text: 'Hide at a new station. The seekers learn the old one.' },
};

export const CURSES: Extract<CardDef, { kind: 'curse' }>[] = [
  {
    kind: 'curse', id: 'curse-kanji', name: 'Curse of the Kanji Board', ja: '漢字の呪い', discardCost: 0,
    text: 'Before your next question, match station kanji to their names. Fail and lose 30 minutes.',
    effect: { type: 'minigame', game: 'kanji-match', penaltyMin: 30, seconds: 45 },
  },
  {
    kind: 'curse', id: 'curse-hangman', name: 'Curse of the Hidden Hangman', ja: '首吊りの呪い', discardCost: 2,
    text: 'Before your next question, win a game of hangman on a station name. Fail and lose 30 minutes.',
    effect: { type: 'minigame', game: 'hangman', penaltyMin: 30, seconds: 60 },
  },
  {
    kind: 'curse', id: 'curse-labyrinth', name: 'Curse of the Labyrinth', ja: '迷宮の呪い', discardCost: 0,
    text: 'Before your next question, escape a maze. Fail and lose 30 minutes.',
    effect: { type: 'minigame', game: 'labyrinth', penaltyMin: 30, seconds: 45 },
  },
  {
    kind: 'curse', id: 'curse-tourist', name: 'Curse of the Unguided Tourist', ja: '迷子の観光客の呪い', discardCost: 0,
    text: 'Before your next question, find stations on an unlabelled map. Fail and lose 30 minutes.',
    effect: { type: 'minigame', game: 'map-pin', penaltyMin: 30, seconds: 45 },
  },
  {
    kind: 'curse', id: 'curse-jammed-door', name: 'Curse of the Jammed Door', ja: '開かずの扉の呪い', discardCost: 2,
    text: 'Before your next train ride, roll two dice. Under 7 and the doors stay shut for 30 minutes.',
    effect: { type: 'jammed-door' },
  },
  {
    kind: 'curse', id: 'curse-gamblers-feet', name: "Curse of the Gambler's Feet", ja: '博打足の呪い', discardCost: 0,
    text: 'Your next train ride is slowed by one die roll times 5 minutes.',
    effect: { type: 'gamblers-feet' },
  },
  {
    kind: 'curse', id: 'curse-drained-brain', name: 'Curse of the Drained Brain', ja: '脳みそ枯渇の呪い', discardCost: 3,
    text: 'Three unasked questions are banned for the rest of the game.',
    effect: { type: 'drained-brain', count: 3 },
  },
  {
    kind: 'curse', id: 'curse-spotty-memory', name: 'Curse of the Spotty Memory', ja: 'まだら記憶の呪い', discardCost: 1,
    text: 'One random question type is locked for your next 3 questions.',
    effect: { type: 'spotty-memory', questions: 3 },
  },
];

/** Build the hider deck: mostly time bonuses, some powerups, some curses. */
export function buildDeck(rng: Rng): CardDef[] {
  const deck: CardDef[] = [];
  const add = (def: CardDef, n: number) => {
    for (let i = 0; i < n; i++) deck.push(def);
  };
  add(bonus(5), 22);
  add(bonus(10), 14);
  add(bonus(15), 9);
  add(bonus(20), 4);
  add(bonus(30), 2);
  const p = (power: Powerup, n: number) => add({ kind: 'powerup', id: `power-${power}`, name: POWERUPS[power].name, text: POWERUPS[power].text, power }, n);
  p('veto', 4);
  p('randomize', 4);
  p('discard1draw2', 4);
  p('discard2draw3', 3);
  p('draw1expand', 2);
  p('duplicate', 2);
  p('move', 1);
  for (const c of CURSES) add(c, c.effect.type === 'minigame' ? 3 : 2);
  return rng.shuffle(deck);
}

export const HAND_LIMIT = 6;

/** A rough "keep value" used by the hider to decide what to discard. */
export function cardValue(def: CardDef): number {
  if (def.kind === 'bonus') return def.minutes;
  if (def.kind === 'curse') return 18;
  switch (def.power) {
    case 'veto':
      return 22;
    case 'move':
      return 25;
    case 'randomize':
      return 14;
    case 'duplicate':
      return 12;
    default:
      return 8;
  }
}
