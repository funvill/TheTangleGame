import { START_TIME_OF_DAY_MIN } from '../engine/game';
import type { Network } from '../engine/network';

export function hm(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

export function timeOfDay(elapsed: number): string {
  const t = START_TIME_OF_DAY_MIN + Math.round(elapsed);
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

export function stationLabel(net: Network, idx: number): string {
  const s = net.station(idx);
  return `${s.en} ${s.ja}`;
}

export function prefectureName(net: Network, code: string): string {
  const p = net.prefectures[code];
  return p ? `${p[0]} ${p[1]}` : code;
}
