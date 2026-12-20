import { useState } from 'react';
import type { Difficulty } from '../engine/game';
import type { Network } from '../engine/network';
import { hasApiKey } from '../google/streetview';
import { hm } from './format';
import { loadScores } from './scores';

const STARTS = ['Tokyo', 'Shinjuku', 'Yokohama', 'Omiya'];

export function SetupScreen({ net, onStart, onSettings }: { net: Network; onStart: (d: Difficulty, start: number) => void; onSettings: () => void }) {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [start, setStart] = useState('Tokyo');
  const scores = loadScores().slice(0, 5);
  const keyed = hasApiKey();

  return (
    <div className="setup">
      <div className="setup-card">
        <div className="logo">
          <span className="logo-emoji">🚃</span>
          <h1>
            Hide <span className="amp">&amp;</span> Rail
          </h1>
          <div className="ja logo-ja">かくれんぼ鉄道</div>
        </div>
        <p className="tagline">A computer hider rode the trains for one hour and is hiding at a station. Ask questions, read the photos, ride the rails and find them.</p>

        <div className="setup-row">
          <label>Hider skill</label>
          <div className="toggle">
            {(['easy', 'hard'] as const).map((d) => (
              <button key={d} className={difficulty === d ? 'on' : ''} onClick={() => setDifficulty(d)}>
                {d === 'easy' ? '🙂 Easy' : '😈 Hard'}
              </button>
            ))}
          </div>
        </div>
        <p className="hint">
          {difficulty === 'easy'
            ? 'Easy hides at busy stations and plays its cards at random.'
            : 'Hard hides where many stations look alike, vetoes your best questions, and keeps its time bonuses.'}
        </p>

        <div className="setup-row">
          <label>Start at</label>
          <div className="toggle">
            {STARTS.map((s) => (
              <button key={s} className={start === s ? 'on' : ''} onClick={() => setStart(s)}>
                {s} <span className="ja">{net.findByName(s)?.ja}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={`key-status ${keyed ? 'ok' : 'warn'}`}>
          {keyed ? '📷 Google key found: photo questions are on.' : '📷 No Google key: photo questions are off.'}{' '}
          <button className="link" onClick={onSettings}>
            Settings
          </button>
        </div>

        <button className="big-play" onClick={() => onStart(difficulty, net.findByName(start)!.idx)}>
          Start hiding round ▶
        </button>

        <details className="how">
          <summary>How to play</summary>
          <ul>
            <li>The hider had <b>1 hour</b> to travel from the start, so only stations inside the bright zone are possible.</li>
            <li>
              Ask questions from anywhere. Each costs clock time: matching, measuring, radar and thermometer <b>5 min</b>, photos <b>15 min</b>. Each question can be asked once.
            </li>
            <li>Click a station to ride there; the clock jumps by the estimated travel time.</li>
            <li>When you think you know, travel to the station and <b>Search</b> it (10 min).</li>
            <li>
              Every answer lets the hider draw cards. You see how many it holds, not what they are. Time bonuses in its hand are added to your time when you find it. Curses
              are quick minigames: fail and lose time.
            </li>
            <li>
              Your score is the time you took: <b>lower is better</b>. At <b>12 hours</b> the hider wins.
            </li>
          </ul>
        </details>

        {scores.length > 0 && (
          <div className="scores">
            <h3>Best times</h3>
            <ol>
              {scores.map((s, i) => (
                <li key={i}>
                  <b>{hm(s.minutes)}</b> · {s.difficulty} · {s.station} · {s.questions} questions
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
