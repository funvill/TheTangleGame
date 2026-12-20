import { useEffect, useRef, useState } from 'react';
import type { Game, PendingMinigame } from '../../engine/game';
import { Rng } from '../../engine/rng';
import { Hangman } from './Hangman';
import { KanjiMatch } from './KanjiMatch';
import { Labyrinth } from './Labyrinth';
import { MapPin } from './MapPin';

export interface MinigameProps {
  game: Game;
  rng: Rng;
  onWin: () => void;
  onLose: () => void;
}

export function MinigameModal({ game, pending, onDone }: { game: Game; pending: PendingMinigame; onDone: (ok: boolean) => void }) {
  const [left, setLeft] = useState(pending.seconds);
  const [result, setResult] = useState<boolean | null>(null);
  const rng = useRef(new Rng(game.settings.seed ^ (pending.id * 7919)));

  useEffect(() => {
    if (result !== null) return;
    if (left <= 0) {
      setResult(false);
      return;
    }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left, result]);

  const props: MinigameProps = { game, rng: rng.current, onWin: () => setResult((r) => r ?? true), onLose: () => setResult((r) => r ?? false) };
  const Comp = { 'kanji-match': KanjiMatch, hangman: Hangman, labyrinth: Labyrinth, 'map-pin': MapPin }[pending.game];

  return (
    <div className="modal-backdrop">
      <div className="modal minigame">
        <div className="mg-head">
          <div>
            <div className="mg-title">🧿 {pending.curse.name}</div>
            <div className="ja">{pending.curse.ja}</div>
          </div>
          <div className={`mg-timer ${left <= 10 ? 'hurry' : ''}`}>{left}s</div>
        </div>
        {result === null ? (
          <Comp {...props} />
        ) : (
          <div className={`mg-result ${result ? 'good' : 'bad'}`}>
            <div className="end-emoji">{result ? '✨' : '💀'}</div>
            <h3>{result ? 'Curse cleared!' : `Curse failed: +${pending.penaltyMin} minutes`}</h3>
            <button className="primary" onClick={() => onDone(result)}>
              Continue
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
