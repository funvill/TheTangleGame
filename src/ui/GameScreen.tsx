import { useEffect, useMemo, useRef, useState } from 'react';
import type { Game, LogEntry } from '../engine/game';
import { CardReveal } from './CardReveal';
import { EndModal } from './EndModal';
import { hm, timeOfDay } from './format';
import { LogView } from './LogView';
import { MapView } from './MapView';
import { MinigameModal } from './minigames/MinigameModal';
import { QuestionsPanel } from './QuestionsPanel';
import { StationPanel } from './StationPanel';
import { StationSearch } from './StationSearch';

type Tab = 'questions' | 'log';

export function GameScreen({ game, version, onChange, onQuit, onSettings }: { game: Game; version: number; onChange: () => void; onQuit: () => void; onSettings: () => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [assist, setAssist] = useState(true);
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [tab, setTab] = useState<Tab>('questions');
  const [hoverQ, setHoverQ] = useState<string | null>(null);
  const seenLog = useRef(game.log.length);
  const [reveals, setReveals] = useState<LogEntry[]>([]);
  const [minigameOpen, setMinigameOpen] = useState<number | null>(null);

  // Show the hider's card plays as they happen.
  useEffect(() => {
    const fresh = game.log.slice(seenLog.current);
    seenLog.current = game.log.length;
    const shown = fresh.filter((e) => e.type === 'curse' || e.type === 'veto' || e.type === 'randomize' || e.type === 'move');
    if (shown.length) setReveals((r) => [...r, ...shown]);
    if (fresh.some((e) => e.type === 'question' || e.type === 'veto')) setTab('log');
  }, [version, game]);

  const candidates = useMemo(() => new Set(game.candidates()), [game, version]);

  const act = (fn: () => void) => {
    fn();
    onChange();
  };

  const pending = game.pendingMinigames[0];
  const pct = Math.min(100, (game.clock / game.settings.limitMinutes) * 100);

  return (
    <div className="game">
      <div className="map-wrap">
        <MapView
          game={game}
          version={version}
          selected={selected}
          onSelect={setSelected}
          candidates={candidates}
          assist={assist}
          marked={marked}
          previewQuestion={tab === 'questions' ? hoverQ : null}
        />
        <div className="map-toolbar">
          <StationSearch net={game.net} onPick={setSelected} />
          <label className="assist">
            <input type="checkbox" checked={assist} onChange={(e) => setAssist(e.target.checked)} /> Grey out ruled-out stations
          </label>
        </div>
        <div className="legend">
          <span>
            <i className="dot cand" /> possible
          </span>
          <span>
            <i className="dot ruled" /> ruled out
          </span>
          <span>
            <i className="dot out" /> outside 1 h zone
          </span>
          <span>🕵️ you</span>
        </div>
      </div>

      <aside className="sidebar">
        <div className="top-bar">
          <div className="clock-card">
            <div className="clock-time">{timeOfDay(game.clock)}</div>
            <div className="clock-sub">
              {hm(game.clock)} elapsed · {hm(game.timeLeft)} left
            </div>
            <div className="clock-bar">
              <div style={{ width: `${pct}%` }} />
            </div>
          </div>
          <div className="hider-card" title="The hider's hand. Contents are hidden; time bonuses in it are added to your time when you find them.">
            <div className="hand">
              {Array.from({ length: game.hand.length }).map((_, i) => (
                <div key={i} className="card-back" style={{ transform: `rotate(${(i - game.hand.length / 2) * 6}deg)` }} />
              ))}
              {game.hand.length === 0 && <div className="card-slot" />}
            </div>
            <div className="hider-sub">
              Hider holds <b>{game.hand.length}</b> card{game.hand.length === 1 ? '' : 's'} · {game.settings.difficulty === 'hard' ? '😈 Hard' : '🙂 Easy'}
            </div>
          </div>
        </div>

        {pending && (
          <button className="curse-banner" onClick={() => setMinigameOpen(pending.id)}>
            🧿 You are cursed: {pending.curse.name}. Clear it before your next question. <b>Play now ▶</b>
          </button>
        )}
        {game.rideEffects.length > 0 && (
          <div className="ride-banner">🎲 Your next ride is cursed: {game.rideEffects.map((r) => r.card.name).join(', ')}</div>
        )}
        {game.locked && (
          <div className="ride-banner">
            🔒 {game.locked.category} questions locked for {game.locked.remaining} more question{game.locked.remaining === 1 ? '' : 's'}
          </div>
        )}

        <StationPanel
          game={game}
          station={selected}
          candidates={candidates}
          marked={marked}
          onToggleMark={(s) =>
            setMarked((m) => {
              const n = new Set(m);
              if (n.has(s)) n.delete(s);
              else n.add(s);
              return n;
            })
          }
          onTravel={(s) => act(() => game.travel(s))}
          onSearch={() => act(() => game.search())}
        />

        <div className="tabs">
          <button className={tab === 'questions' ? 'on' : ''} onClick={() => setTab('questions')}>
            Questions
          </button>
          <button className={tab === 'log' ? 'on' : ''} onClick={() => setTab('log')}>
            Answers &amp; log
          </button>
          <span className="spacer" />
          <span className="cand-count" title="Stations still possible from the answers so far (not counting photos)">
            {candidates.size} possible
          </span>
        </div>
        <div className="tab-body">
          {tab === 'questions' ? <QuestionsPanel game={game} onAsk={(id) => { setHoverQ(null); act(() => game.ask(id)); }} onHover={setHoverQ} /> : <LogView game={game} onSelect={setSelected} />}
        </div>

        <div className="footer-actions">
          <button onClick={onSettings}>⚙️ Settings</button>
          <button onClick={onQuit}>✖ Quit</button>
        </div>
      </aside>

      {reveals.length > 0 && <CardReveal
          game={game}
          entry={reveals[0]}
          onDone={(play) => {
            setReveals((r) => r.slice(1));
            if (play && pending) setMinigameOpen(pending.id);
          }}
        />}
      {reveals.length === 0 && minigameOpen !== null && pending && pending.id === minigameOpen && (
        <MinigameModal
          game={game}
          pending={pending}
          onDone={(ok) => {
            act(() => game.resolveMinigame(pending.id, ok));
            setMinigameOpen(null);
          }}
        />
      )}
      {game.status !== 'playing' && reveals.length === 0 && <EndModal game={game} onAgain={onQuit} />}
    </div>
  );
}
