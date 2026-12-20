import { useCallback, useReducer, useRef, useState } from 'react';
import { DEFAULT_HIDING_MIN, DEFAULT_LIMIT_MIN, Game, type Difficulty } from '../engine/game';
import { getNetwork } from '../engine/network';
import { hasApiKey, hasImagery } from '../google/streetview';
import { GameScreen } from './GameScreen';
import { SettingsModal } from './SettingsModal';
import { SetupScreen } from './SetupScreen';

export function App() {
  const net = getNetwork();
  const gameRef = useRef<Game | null>(null);
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  const [screen, setScreen] = useState<'setup' | 'hiding' | 'game'>('setup');
  const [showSettings, setShowSettings] = useState(false);

  const start = useCallback(
    async (difficulty: Difficulty, startStation: number) => {
      const game = new Game(net, {
        difficulty,
        startStation,
        hidingMinutes: DEFAULT_HIDING_MIN,
        limitMinutes: DEFAULT_LIMIT_MIN,
        seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0,
      });
      gameRef.current = game;
      if (import.meta.env.DEV) Object.assign(window, { __game: game, __bump: bump }); // for debugging in the console
      setScreen('hiding');
      const started = Date.now();
      if (hasApiKey()) await game.confirmHidingSpot((s) => hasImagery(net.coord(s)));
      // let the "hider is hiding" animation play for a moment
      await new Promise((r) => setTimeout(r, Math.max(0, 1800 - (Date.now() - started))));
      setScreen('game');
      bump();
    },
    [net],
  );

  return (
    <>
      {screen === 'setup' && <SetupScreen net={net} onStart={start} onSettings={() => setShowSettings(true)} />}
      {screen === 'hiding' && (
        <div className="hiding-screen">
          <div className="hiding-card">
            <div className="hiding-emoji">🚃💨</div>
            <h2>The hider is on the move…</h2>
            <p>They have one hour to ride the rails and pick a station.</p>
            <p className="ja">かくれんぼ開始！</p>
          </div>
        </div>
      )}
      {screen === 'game' && gameRef.current && (
        <GameScreen
          game={gameRef.current}
          version={version}
          onChange={bump}
          onQuit={() => {
            gameRef.current = null;
            setScreen('setup');
          }}
          onSettings={() => setShowSettings(true)}
        />
      )}
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </>
  );
}
