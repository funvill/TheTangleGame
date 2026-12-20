import { distanceKm, type LngLat } from './geo';
import type { Network } from './network';
import { AIRPORTS, AQUARIUMS, LANDMARKS, THEME_PARKS, ZOOS, type Place } from './places';

export type Category = 'radar' | 'thermometer' | 'matching' | 'measuring' | 'photo';
export type Answer = 'yes' | 'no' | 'closer' | 'further' | 'hotter' | 'colder';

export interface AskContext {
  net: Network;
  hider: number; // station index
  seeker: number; // station index when asked
  prevSeeker: number; // station index at the seeker's previous question (thermometer)
}

export type PhotoKind = 'surroundings' | 'sky' | 'street' | 'tallest';

export interface Question {
  id: string;
  category: Category;
  title: string;
  prompt: string;
  /** Thermometer only: you must be at least this far (km) from where you asked your last question. */
  minMoveKm?: number;
  radiusKm?: number;
  photo?: PhotoKind;
  evaluate?: (ctx: AskContext) => Answer;
}

/** Simulated minutes each question type costs the seeker, like the answer time in the show. */
export const QUESTION_COST_MIN: Record<Category, number> = {
  matching: 5,
  measuring: 5,
  radar: 5,
  thermometer: 5,
  photo: 15,
};

/** How many cards the hider draws, and keeps, when it answers each type (home game rules). */
export const CARD_DRAW: Record<Category, { draw: number; keep: number }> = {
  matching: { draw: 3, keep: 1 },
  measuring: { draw: 3, keep: 1 },
  radar: { draw: 2, keep: 1 },
  thermometer: { draw: 2, keep: 1 },
  photo: { draw: 1, keep: 1 },
};

export const CATEGORY_INFO: Record<Category, { name: string; ja: string; color: string; icon: string; blurb: string }> = {
  matching: { name: 'Matching', ja: '一致', color: '#2f6fdf', icon: '🔗', blurb: 'Is your nearest ___ the same as mine?' },
  measuring: { name: 'Measuring', ja: '計測', color: '#18a058', icon: '📏', blurb: 'Are you closer to ___ than me?' },
  radar: { name: 'Radar', ja: 'レーダー', color: '#e8590c', icon: '📡', blurb: 'Are you within ___ of me?' },
  thermometer: { name: 'Thermometer', ja: '温度計', color: '#d6336c', icon: '🌡️', blurb: 'I moved. Am I hotter or colder?' },
  photo: { name: 'Photo', ja: '写真', color: '#7048e8', icon: '📷', blurb: 'Send me a photo of ___' },
};

function nearest(places: Place[], at: LngLat): Place {
  let best = places[0];
  let bestD = Infinity;
  for (const p of places) {
    const d = distanceKm(p.at, at);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function nearestDistance(points: LngLat[], at: LngLat): number {
  let best = Infinity;
  for (const p of points) best = Math.min(best, distanceKm(p, at));
  return best;
}

const shinkansenCache = new WeakMap<Network, LngLat[]>();
function shinkansenStations(net: Network): LngLat[] {
  let pts = shinkansenCache.get(net);
  if (!pts) {
    pts = net.stations.filter((s) => s.lines.some((l) => net.lines[l].operator === 'Shinkansen')).map((s) => [s.lon, s.lat] as LngLat);
    shinkansenCache.set(net, pts);
  }
  return pts;
}

const yesNo = (b: boolean): Answer => (b ? 'yes' : 'no');
const closer = (hiderD: number, seekerD: number): Answer => (hiderD <= seekerD ? 'closer' : 'further');

function matchingPlace(id: string, label: string, ja: string, places: Place[]): Question {
  return {
    id,
    category: 'matching',
    title: `Nearest ${label}`,
    prompt: `Is your nearest ${label.toLowerCase()} (${ja}) the same as mine?`,
    evaluate: ({ net, hider, seeker }) => yesNo(nearest(places, net.coord(hider)).id === nearest(places, net.coord(seeker)).id),
  };
}

function measuringTo(id: string, title: string, prompt: string, dist: (net: Network, at: number) => number): Question {
  return {
    id,
    category: 'measuring',
    title,
    prompt,
    evaluate: ({ net, hider, seeker }) => closer(dist(net, hider), dist(net, seeker)),
  };
}

const radar = (km: number): Question => ({
  id: `radar-${km}`,
  category: 'radar',
  title: `Radar ${km} km`,
  prompt: `Are you within ${km} km of me?`,
  radiusKm: km,
  evaluate: ({ net, hider, seeker }) => yesNo(net.distanceKm(hider, seeker) <= km),
});

const thermometer = (km: number): Question => ({
  id: `thermo-${km}`,
  category: 'thermometer',
  title: `Thermometer ${km} km`,
  prompt: `I've moved at least ${km} km since my last question. Am I hotter or colder?`,
  minMoveKm: km,
  evaluate: ({ net, hider, seeker, prevSeeker }) =>
    net.distanceKm(hider, seeker) < net.distanceKm(hider, prevSeeker) ? 'hotter' : 'colder',
});

const photo = (kind: PhotoKind, title: string, prompt: string): Question => ({
  id: `photo-${kind}`,
  category: 'photo',
  title,
  prompt,
  photo: kind,
});

export const QUESTIONS: Question[] = [
  radar(1),
  radar(3),
  radar(5),
  radar(10),
  radar(25),
  radar(50),
  thermometer(3),
  thermometer(10),
  thermometer(30),
  {
    id: 'match-prefecture',
    category: 'matching',
    title: 'Same prefecture',
    prompt: 'Is your station in the same prefecture (都道府県) as mine?',
    evaluate: ({ net, hider, seeker }) => yesNo(net.station(hider).pref === net.station(seeker).pref),
  },
  {
    id: 'match-line',
    category: 'matching',
    title: 'Same train line',
    prompt: 'Does any train line at your station also stop at mine?',
    evaluate: ({ net, hider, seeker }) => {
      const mine = new Set(net.lineNamesAt(seeker));
      return yesNo(net.lineNamesAt(hider).some((l) => mine.has(l)));
    },
  },
  {
    id: 'match-operator',
    category: 'matching',
    title: 'Same rail company',
    prompt: 'Is your station served by any of the same rail companies as mine?',
    evaluate: ({ net, hider, seeker }) => {
      const mine = new Set(net.operatorsAt(seeker));
      return yesNo(net.operatorsAt(hider).some((o) => mine.has(o)));
    },
  },
  {
    id: 'match-name-length',
    category: 'matching',
    title: 'Name length',
    prompt: "Does your station's Japanese name have the same number of characters as mine?",
    evaluate: ({ net, hider, seeker }) => yesNo([...net.station(hider).ja].length === [...net.station(seeker).ja].length),
  },
  matchingPlace('match-airport', 'Airport', '空港', AIRPORTS),
  matchingPlace('match-zoo', 'Zoo', '動物園', ZOOS),
  matchingPlace('match-aquarium', 'Aquarium', '水族館', AQUARIUMS),
  matchingPlace('match-theme-park', 'Theme park', '遊園地', THEME_PARKS),
  measuringTo('measure-coast', 'Coastline', 'Are you closer to the sea coast than I am?', (net, s) => net.station(s).coastKm),
  measuringTo('measure-shinkansen', 'Shinkansen station', 'Are you closer to a Shinkansen (新幹線) station than I am?', (net, s) =>
    nearestDistance(shinkansenStations(net), net.coord(s)),
  ),
  measuringTo('measure-airport', 'Airport', 'Are you closer to an airport than I am?', (net, s) =>
    nearestDistance(AIRPORTS.map((a) => a.at), net.coord(s)),
  ),
  measuringTo('measure-fuji', 'Mt. Fuji', 'Are you closer to Mt. Fuji (富士山) than I am?', (net, s) => distanceKm(LANDMARKS.fuji.at, net.coord(s))),
  measuringTo('measure-tokyo', 'Tokyo Station', 'Are you closer to Tokyo Station than I am?', (net, s) =>
    distanceKm(LANDMARKS.tokyoStation.at, net.coord(s)),
  ),
  photo('surroundings', 'Station surroundings', 'Send me a photo of what you see outside your station.'),
  photo('street', 'Down the street', 'Send me a photo looking down the street from your station.'),
  photo('sky', 'The sky', 'Send me a photo of the sky above you.'),
  photo('tallest', 'Tallest thing in view', 'Send me a photo of the tallest structure you can see.'),
];

export const QUESTION_BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

export function answerText(q: Question, a: Answer): string {
  switch (q.category) {
    case 'radar':
      return a === 'yes' ? `Yes, I'm within ${q.radiusKm} km.` : `No, I'm more than ${q.radiusKm} km away.`;
    case 'thermometer':
      return a === 'hotter' ? "You're hotter (closer than before)." : "You're colder (further than before).";
    case 'measuring':
      return a === 'closer' ? "I'm closer (or the same)." : "I'm further away.";
    default:
      return a === 'yes' ? 'Yes.' : 'No.';
  }
}

/** Whether a station could be the hider's, given one recorded answer. Photos never rule stations out. */
export function consistentWith(net: Network, station: number, rec: { questionId: string; seeker: number; prevSeeker: number; answer: Answer }): boolean {
  const q = QUESTION_BY_ID.get(rec.questionId);
  if (!q?.evaluate) return true;
  return q.evaluate({ net, hider: station, seeker: rec.seeker, prevSeeker: rec.prevSeeker }) === rec.answer;
}
