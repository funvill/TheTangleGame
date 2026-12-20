export interface ScoreEntry {
  date: string;
  difficulty: string;
  minutes: number;
  station: string;
  questions: number;
}

const KEY = 'hide-and-rail:scores';

export function loadScores(): ScoreEntry[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as ScoreEntry[];
  } catch {
    return [];
  }
}

export function saveScore(e: ScoreEntry): ScoreEntry[] {
  const all = [...loadScores(), e].sort((a, b) => a.minutes - b.minutes).slice(0, 20);
  localStorage.setItem(KEY, JSON.stringify(all));
  return all;
}
