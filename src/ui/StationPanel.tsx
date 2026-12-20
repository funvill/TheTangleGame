import { useMemo } from 'react';
import { SEARCH_COST_MIN, type Game } from '../engine/game';
import { hm, prefectureName } from './format';

interface Props {
  game: Game;
  station: number | null;
  candidates: Set<number>;
  marked: Set<number>;
  onToggleMark: (s: number) => void;
  onTravel: (s: number) => void;
  onSearch: () => void;
}

export function StationPanel({ game, station, candidates, marked, onToggleMark, onTravel, onSearch }: Props) {
  const net = game.net;
  const here = net.station(game.seeker);
  const target = station ?? game.seeker;
  const s = net.station(target);
  const route = useMemo(() => (target === game.seeker ? null : game.routeTo(target)), [game, target, game.seeker]);
  const atStation = target === game.seeker;
  const playing = game.status === 'playing';
  const lineChips = [...new Map(s.lines.map((l) => [net.lines[l].en, net.lines[l]])).values()];

  let status = '';
  if (game.searched.has(target)) status = '❌ Searched: not here';
  else if (!game.zone.has(target)) status = 'Outside the hider’s 1 h zone';
  else if (marked.has(target)) status = '✖ You marked this as ruled out';
  else if (!candidates.has(target)) status = 'Ruled out by the answers';
  else status = '✅ Still possible';

  return (
    <div className="station-panel">
      <div className="you-are">
        🕵️ You are at <b>{here.en}</b> <span className="ja">{here.ja}</span>
      </div>
      <div className="station-card">
        <div className="station-name">
          <span className="en">{s.en}</span> <span className="ja big">{s.ja}</span>
        </div>
        <div className="station-meta">
          {prefectureName(net, s.pref)} · {atStation ? 'you are here' : `${net.distanceKm(game.seeker, target).toFixed(1)} km away`} · {status}
        </div>
        <div className="chips">
          {lineChips.map((l) => (
            <span key={l.idx} className="chip" style={{ borderColor: l.color }} title={l.ja}>
              <i style={{ background: l.color }} />
              {l.en}
            </span>
          ))}
        </div>
        {route && (
          <div className="route">
            {route.legs.map((leg, i) => (
              <span key={i} className="leg">
                {leg.line === null ? '🚶 walk' : `🚃 ${net.lines[leg.line].en}`} → {net.station(leg.to).en}
              </span>
            ))}
          </div>
        )}
        <div className="station-actions">
          {atStation ? (
            <button className="primary search" disabled={!playing || game.searched.has(target)} onClick={onSearch}>
              🔎 Search this station (+{SEARCH_COST_MIN} min)
            </button>
          ) : (
            <button className="primary" disabled={!playing || !route} onClick={() => onTravel(target)}>
              🚃 Ride here (+{route ? hm(route.minutes) : '?'})
            </button>
          )}
          {!atStation && (
            <button onClick={() => onToggleMark(target)} title="Your own note; does not affect the game">
              {marked.has(target) ? 'Unmark' : '✖ Mark ruled out'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
