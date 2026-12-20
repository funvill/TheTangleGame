import { useEffect, useMemo, useState } from 'react';
import type { MinigameProps } from './MinigameModal';
import { pickStations } from './pick';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const MAX_WRONG = 6;

/** Guess a station name letter by letter. The hint is one of its lines. */
export function Hangman({ game, rng, onWin, onLose }: MinigameProps) {
  const station = useMemo(() => pickStations(game, rng, 1, (s) => game.net.station(s).en.replace(/[^A-Za-z]/g, '').length >= 6)[0], [game, rng]);
  const st = game.net.station(station);
  const word = st.en.toUpperCase();
  const hint = game.net.lines[st.lines[0]];
  const [guessed, setGuessed] = useState<Set<string>>(new Set());
  const wrong = [...guessed].filter((l) => !word.includes(l)).length;
  const solved = word.split('').every((ch) => !/[A-Z]/.test(ch) || guessed.has(ch));

  useEffect(() => {
    if (solved) onWin();
    else if (wrong >= MAX_WRONG) onLose();
  }, [solved, wrong, onWin, onLose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      if (/^[A-Z]$/.test(k)) setGuessed((g) => new Set(g).add(k));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="hangman">
      <p>
        A station on the <b style={{ color: hint.color }}>{hint.en}</b>. Wrong guesses: {wrong} / {MAX_WRONG}
      </p>
      <div className="hm-word">
        {word.split('').map((ch, i) => (
          <span key={i} className={/[A-Z]/.test(ch) ? 'hm-slot' : 'hm-gap'}>
            {!/[A-Z]/.test(ch) ? ch : guessed.has(ch) ? ch : ''}
          </span>
        ))}
      </div>
      <div className="hm-lives">{'🚃'.repeat(MAX_WRONG - wrong)}{'💥'.repeat(wrong)}</div>
      <div className="hm-keys">
        {LETTERS.map((l) => (
          <button key={l} disabled={guessed.has(l)} className={guessed.has(l) ? (word.includes(l) ? 'hit' : 'miss') : ''} onClick={() => setGuessed((g) => new Set(g).add(l))}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}
