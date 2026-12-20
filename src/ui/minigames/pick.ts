import type { Game } from '../../engine/game';
import type { Rng } from '../../engine/rng';

/** Random distinct stations from the play zone, optionally filtered. */
export function pickStations(game: Game, rng: Rng, n: number, filter: (idx: number) => boolean = () => true): number[] {
  const pool = rng.shuffle([...game.zone].filter(filter));
  const out: number[] = [];
  const seenJa = new Set<string>();
  const seenEn = new Set<string>();
  for (const s of pool) {
    const st = game.net.station(s);
    if (seenJa.has(st.ja) || seenEn.has(st.en)) continue;
    seenJa.add(st.ja);
    seenEn.add(st.en);
    out.push(s);
    if (out.length === n) break;
  }
  return out;
}

export const hasKanji = (s: string) => /[\u4e00-\u9faf]/.test(s);
