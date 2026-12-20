import { useEffect, useRef, useState } from 'react';
import type { Game } from '../engine/game';
import { hm } from './format';
import { saveScore } from './scores';

export function EndModal({ game, onAgain }: { game: Game; onAgain: () => void }) {
  const net = game.net;
  const h = net.station(game.hider);
  const won = game.status === 'won';
  const saved = useRef(false);
  const [peek, setPeek] = useState(false);
  const questions = game.log.filter((e) => e.type === 'question' || e.type === 'veto').length;
  useEffect(() => {
    if (won && !saved.current) {
      saved.current = true;
      saveScore({ date: new Date().toISOString(), difficulty: game.settings.difficulty, minutes: game.score, station: h.en, questions });
    }
  }, [won, game, h.en, questions]);

  if (peek)
    return (
      <button className="primary peek-back" onClick={() => setPeek(false)}>
        Show result
      </button>
    );
  return (
    <div className="modal-backdrop">
      <div className={`modal end ${won ? 'won' : 'lost'}`}>
        <div className="end-emoji">{won ? '🎉' : '🙈'}</div>
        <h2>{won ? 'Found them!' : 'The hider wins'}</h2>
        <p>
          The hider was at <b>{h.en}</b> <span className="ja">{h.ja}</span>.
        </p>
        <div className="end-hand">
          {game.hand.length === 0 && <span className="sub">The hider's hand was empty.</span>}
          {game.hand.map((c) => (
            <div key={c.uid} className={`mini-card ${c.def.kind}`}>
              {c.def.name}
            </div>
          ))}
        </div>
        <table className="score-table">
          <tbody>
            <tr>
              <td>Your clock</td>
              <td>{hm(game.clock)}</td>
            </tr>
            <tr>
              <td>Hider time bonuses</td>
              <td>+{game.finalBonus} min</td>
            </tr>
            <tr className="total">
              <td>{won ? 'Score (lower is better)' : 'Hider survived'}</td>
              <td>{hm(game.score)}</td>
            </tr>
            <tr>
              <td>Questions asked</td>
              <td>{questions}</td>
            </tr>
          </tbody>
        </table>
        <div className="modal-actions">
          <button className="primary" onClick={onAgain}>
            Play again ▶
          </button>
          <button onClick={() => setPeek(true)}>Look at the map</button>
        </div>
      </div>
    </div>
  );
}
