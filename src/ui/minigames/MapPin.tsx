import { useMemo, useState } from 'react';
import { distanceKm, type LngLat } from '../../engine/geo';
import type { MinigameProps } from './MinigameModal';
import { pickStations } from './pick';

const W = 520;
const H = 360;
const ROUNDS = 3;
const NEED = 2;
const PASS_KM = 10;

/** Unguided Tourist: click where a station is on an unlabelled map of the zone. */
export function MapPin({ game, rng, onWin, onLose }: MinigameProps) {
  const net = game.net;
  const zone = useMemo(() => [...game.zone], [game]);
  const targets = useMemo(() => pickStations(game, rng, ROUNDS, (s) => net.station(s).lines.length >= 3), [game, rng, net]);
  const [round, setRound] = useState(0);
  const [hits, setHits] = useState(0);
  const [last, setLast] = useState<{ at: LngLat; ok: boolean; km: number } | null>(null);

  const bounds = useMemo(() => {
    const lons = zone.map((s) => net.station(s).lon);
    const lats = zone.map((s) => net.station(s).lat);
    return { minLon: Math.min(...lons), maxLon: Math.max(...lons), minLat: Math.min(...lats), maxLat: Math.max(...lats) };
  }, [zone, net]);
  const sx = (lon: number) => ((lon - bounds.minLon) / (bounds.maxLon - bounds.minLon)) * (W - 20) + 10;
  const sy = (lat: number) => (1 - (lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * (H - 20) + 10;
  const unproject = (x: number, y: number): LngLat => [
    bounds.minLon + ((x - 10) / (W - 20)) * (bounds.maxLon - bounds.minLon),
    bounds.minLat + (1 - (y - 10) / (H - 20)) * (bounds.maxLat - bounds.minLat),
  ];

  const target = targets[round];
  const click = (e: React.MouseEvent<SVGSVGElement>) => {
    if (last || round >= ROUNDS) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = unproject(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
    const km = distanceKm(at, net.coord(target));
    const ok = km <= PASS_KM;
    setLast({ at, ok, km });
    const h = hits + (ok ? 1 : 0);
    setHits(h);
    setTimeout(() => {
      setLast(null);
      const next = round + 1;
      setRound(next);
      if (h >= NEED) onWin();
      else if (h + (ROUNDS - next) < NEED) onLose();
    }, 1100);
  };

  if (!target) return null;
  const t = net.station(target);
  return (
    <div className="map-pin">
      <p>
        Round {Math.min(round + 1, ROUNDS)} / {ROUNDS} · Click where <b>{t.en}</b> <span className="ja">{t.ja}</span> is (within {PASS_KM} km). Hits: {hits} / {NEED} needed
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} className="pin-map" onClick={click}>
        {zone.map((s) => (
          <circle key={s} cx={sx(net.station(s).lon)} cy={sy(net.station(s).lat)} r={1.6} fill="#9aa7bd" />
        ))}
        <circle cx={sx(net.station(game.settings.startStation).lon)} cy={sy(net.station(game.settings.startStation).lat)} r={5} fill="#ffb400" />
        {last && (
          <>
            <circle cx={sx(last.at[0])} cy={sy(last.at[1])} r={6} fill={last.ok ? '#18a058' : '#e03131'} />
            <circle cx={sx(t.lon)} cy={sy(t.lat)} r={6} fill="none" stroke="#1d2433" strokeWidth={2} />
            <text x={sx(t.lon) + 9} y={sy(t.lat) + 4} fontSize={13} fontWeight={700}>
              {last.km.toFixed(1)} km
            </text>
          </>
        )}
      </svg>
      <small>The yellow dot is your start station.</small>
    </div>
  );
}
