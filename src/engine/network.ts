import raw from '../data/network.json';
import { distanceKm, type LngLat } from './geo';

export interface Station {
  idx: number;
  id: string;
  en: string;
  ja: string;
  lon: number;
  lat: number;
  pref: string;
  lines: number[];
  coastKm: number;
}

export interface Line {
  idx: number;
  id: string;
  en: string;
  ja: string;
  color: string;
  operator: string;
  path: number[];
}

export interface RouteLeg {
  line: number | null; // null = walk / transfer
  from: number;
  to: number;
  stops: number;
}

export interface Route {
  minutes: number;
  legs: RouteLeg[];
}

/** Minutes to wait for the first train. */
export const INITIAL_WAIT_MIN = 4;
/** Minutes to change between lines inside one station (walk + wait). */
export const TRANSFER_MIN = 6;

interface RawNetwork {
  prefectures: Record<string, [string, string]>;
  operators: Record<string, [string, string]>;
  stations: Omit<Station, 'idx'>[];
  lines: Omit<Line, 'idx'>[];
  nodes: [number, number][];
  edges: [number, number, number][];
  walks: [number, number, number][];
}

export class Network {
  readonly stations: Station[];
  readonly lines: Line[];
  readonly prefectures: Record<string, [string, string]>;
  readonly operators: Record<string, [string, string]>;
  private nodes: [number, number][];
  /** adjacency per node: [neighbourNode, minutes] */
  private adj: [number, number][][];
  private nodesOfStation: number[][];
  private byId = new Map<string, number>();

  constructor(data: RawNetwork) {
    this.prefectures = data.prefectures;
    this.operators = data.operators;
    this.stations = data.stations.map((s, idx) => ({ ...s, idx }));
    this.lines = data.lines.map((l, idx) => ({ ...l, idx }));
    this.stations.forEach((s) => this.byId.set(s.id, s.idx));

    // Station nodes: one "platform" node per (station, line) plus a hub node per station
    // so transfers and walks are simple. Node ids: platform nodes first, then hubs.
    this.nodes = data.nodes;
    const hubBase = this.nodes.length;
    const total = hubBase + this.stations.length;
    this.adj = Array.from({ length: total }, () => []);
    this.nodesOfStation = this.stations.map(() => []);
    this.nodes.forEach(([s], n) => this.nodesOfStation[s].push(n));
    for (const [a, b, m] of data.edges) {
      this.adj[a].push([b, m]);
      this.adj[b].push([a, m]);
    }
    // platform <-> hub: boarding costs half a transfer each way, so a change costs TRANSFER_MIN
    this.nodes.forEach(([s], n) => {
      const hub = hubBase + s;
      this.adj[n].push([hub, TRANSFER_MIN / 2]);
      this.adj[hub].push([n, TRANSFER_MIN / 2]);
    });
    for (const [a, b, m] of data.walks) {
      this.adj[hubBase + a].push([hubBase + b, m]);
      this.adj[hubBase + b].push([hubBase + a, m]);
    }
  }

  station(idx: number): Station {
    return this.stations[idx];
  }

  stationById(id: string): Station | undefined {
    const i = this.byId.get(id);
    return i === undefined ? undefined : this.stations[i];
  }

  findByName(en: string): Station | undefined {
    const matches = this.stations.filter((s) => s.en === en);
    // prefer the busiest station with that name
    return matches.sort((a, b) => b.lines.length - a.lines.length)[0];
  }

  coord(idx: number): LngLat {
    const s = this.stations[idx];
    return [s.lon, s.lat];
  }

  distanceKm(a: number, b: number): number {
    return distanceKm(this.coord(a), this.coord(b));
  }

  operatorsAt(idx: number): string[] {
    return [...new Set(this.stations[idx].lines.map((l) => this.lines[l].operator))];
  }

  /** Distinct line names at a station (some lines appear twice for through-services). */
  lineNamesAt(idx: number): string[] {
    return [...new Set(this.stations[idx].lines.map((l) => this.lines[l].en))];
  }

  /**
   * Shortest travel time in minutes from `from` to every station.
   * Includes the first wait, line changes and short walks.
   */
  travelTimesFrom(from: number, maxMinutes = Infinity): { minutes: Float64Array; prev: Int32Array } {
    const hubBase = this.nodes.length;
    const n = this.adj.length;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const start = hubBase + from;
    // leaving the start hub costs the initial wait instead of a transfer
    dist[start] = INITIAL_WAIT_MIN - TRANSFER_MIN / 2;
    const heap = new MinHeap();
    heap.push(start, dist[start]);
    while (heap.size) {
      const [u, d] = heap.pop()!;
      if (d > dist[u] || d > maxMinutes) continue;
      for (const [v, w] of this.adj[u]) {
        const nd = d + w;
        if (nd < dist[v]) {
          dist[v] = nd;
          prev[v] = u;
          heap.push(v, nd);
        }
      }
    }
    const minutes = new Float64Array(this.stations.length);
    for (let s = 0; s < this.stations.length; s++) minutes[s] = s === from ? 0 : Math.max(0, dist[hubBase + s]);
    return { minutes, prev };
  }

  route(from: number, to: number): Route | null {
    if (from === to) return { minutes: 0, legs: [] };
    const { minutes, prev } = this.travelTimesFrom(from);
    if (!Number.isFinite(minutes[to])) return null;
    const hubBase = this.nodes.length;
    // walk back through nodes, collecting platform nodes
    const chain: number[] = [];
    for (let u = hubBase + to; u !== -1; u = prev[u]) chain.push(u);
    chain.reverse();
    const legs: RouteLeg[] = [];
    for (let i = 0; i < chain.length; i++) {
      const u = chain[i];
      if (u >= hubBase) {
        const next = chain[i + 1];
        if (next !== undefined && next >= hubBase)
          legs.push({ line: null, from: u - hubBase, to: next - hubBase, stops: 0 });
        continue;
      }
      const [st, line] = this.nodes[u];
      const last = legs[legs.length - 1];
      if (last && last.line === line) {
        last.to = st;
        last.stops++;
      } else {
        legs.push({ line, from: st, to: st, stops: 0 });
      }
    }
    return { minutes: Math.round(minutes[to]), legs: legs.filter((l) => l.from !== l.to) };
  }

  /** Stations reachable from `from` within `maxMinutes`. */
  reachable(from: number, maxMinutes: number): number[] {
    const { minutes } = this.travelTimesFrom(from, maxMinutes);
    const out: number[] = [];
    minutes.forEach((m, i) => {
      if (m <= maxMinutes) out.push(i);
    });
    return out;
  }
}

class MinHeap {
  private items: [number, number][] = [];
  get size() {
    return this.items.length;
  }
  push(v: number, p: number) {
    const a = this.items;
    a.push([v, p]);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent][1] <= a[i][1]) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      i = parent;
    }
  }
  pop(): [number, number] | undefined {
    const a = this.items;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][1] < a[m][1]) m = l;
        if (r < a.length && a[r][1] < a[m][1]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

let shared: Network | null = null;
export function getNetwork(): Network {
  if (!shared) shared = new Network(raw as unknown as RawNetwork);
  return shared;
}
