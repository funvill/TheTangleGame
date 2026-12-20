import { useMemo, useState } from 'react';
import type { MinigameProps } from './MinigameModal';
import { hasKanji, pickStations } from './pick';

/** Match station names in kanji to their English names. 5 pairs, 3 mistakes allowed. */
export function KanjiMatch({ game, rng, onWin, onLose }: MinigameProps) {
  const pairs = useMemo(() => pickStations(game, rng, 5, (s) => hasKanji(game.net.station(s).ja) && game.net.station(s).lines.length >= 2), [game, rng]);
  const right = useMemo(() => rng.shuffle([...pairs]), [pairs, rng]);
  const [pick, setPick] = useState<number | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [mistakes, setMistakes] = useState(0);
  const [shake, setShake] = useState<number | null>(null);

  const choose = (s: number) => {
    if (pick === null) return;
    if (s === pick) {
      const d = new Set(done).add(s);
      setDone(d);
      setPick(null);
      if (d.size === pairs.length) onWin();
    } else {
      const m = mistakes + 1;
      setMistakes(m);
      setShake(s);
      setTimeout(() => setShake(null), 400);
      if (m >= 3) onLose();
    }
  };

  return (
    <div className="kanji-match">
      <p>Match each station's kanji to its name. Mistakes: {mistakes} / 3</p>
      <div className="km-cols">
        <div>
          {pairs.map((s) => (
            <button key={s} className={`km-tile ja ${pick === s ? 'on' : ''} ${done.has(s) ? 'done' : ''}`} disabled={done.has(s)} onClick={() => setPick(s)}>
              {game.net.station(s).ja}
            </button>
          ))}
        </div>
        <div>
          {right.map((s) => (
            <button key={s} className={`km-tile ${done.has(s) ? 'done' : ''} ${shake === s ? 'shake' : ''}`} disabled={done.has(s) || pick === null} onClick={() => choose(s)}>
              {game.net.station(s).en}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
