// Builds the game's rail network data (src/data/network.json).
//
// Sources (fetched at build time, not at play time):
//  - Mini Tokyo 3D (MIT, https://github.com/nagix/mini-tokyo-3d): Kanto rail lines,
//    stations, coordinates, English + Japanese names, train types (local / rapid / express).
//    Mini Tokyo 3D's data comes from the Public Transportation Open Data Center (ODPT).
//  - open-data-jp-railway-stations (https://github.com/piuccio/open-data-jp-railway-stations):
//    prefecture codes per station (from ekidata).
//  - Natural Earth 1:10m land via the world-atlas npm package: coastline distances.
//  - Shinkansen segments within ~1 hour of Tokyo are added by hand below.
//
// Run: npm run build-data   (needs network access to raw.githubusercontent.com)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';

const require = createRequire(import.meta.url);
const CACHE = new URL('../.data-cache/', import.meta.url);
const OUT = new URL('../src/data/network.json', import.meta.url);

const SOURCES = {
  stations: 'https://raw.githubusercontent.com/nagix/mini-tokyo-3d/master/data/stations.json',
  railways: 'https://raw.githubusercontent.com/nagix/mini-tokyo-3d/master/data/railways.json',
  ekidata: 'https://raw.githubusercontent.com/piuccio/open-data-jp-railway-stations/master/stations.json',
};

async function load(name) {
  mkdirSync(CACHE, { recursive: true });
  const file = new URL(`${name}.json`, CACHE);
  if (!existsSync(file)) {
    console.log(`fetching ${SOURCES[name]}`);
    const res = await fetch(SOURCES[name]);
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    writeFileSync(file, await res.text());
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

const R = 6371;
function km(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const OPERATORS = {
  'JR-East': ['JR East', 'JR東日本'], 'JR-Central': ['JR Central', 'JR東海'], TWR: ['Rinkai Line (TWR)', '東京臨海高速鉄道'],
  TokyoMetro: ['Tokyo Metro', '東京メトロ'], Toei: ['Toei Subway', '都営'], YokohamaMunicipal: ['Yokohama Subway', '横浜市営地下鉄'],
  Keio: ['Keio', '京王'], Keikyu: ['Keikyu', '京急'], Keisei: ['Keisei', '京成'], Hokuso: ['Hokuso', '北総鉄道'],
  Shibayama: ['Shibayama', '芝山鉄道'], Tobu: ['Tobu', '東武'], Seibu: ['Seibu', '西武'], Odakyu: ['Odakyu', '小田急'],
  OdakyuHakone: ['Hakone Tozan', '箱根登山'], Tokyu: ['Tokyu', '東急'], Minatomirai: ['Minatomirai', 'みなとみらい線'],
  Sotetsu: ['Sotetsu', '相鉄'], SaitamaRailway: ['Saitama Railway', '埼玉高速鉄道'], MIR: ['Tsukuba Express', 'つくばエクスプレス'],
  ToyoRapid: ['Toyo Rapid', '東葉高速'], KantoRailway: ['Kanto Railway', '関東鉄道'], Ryutetsu: ['Ryutetsu', '流鉄'],
  Kominato: ['Kominato', '小湊鐵道'], Isumi: ['Isumi Railway', 'いすみ鉄道'], Choshi: ['Choshi Electric', '銚子電鉄'],
  KashimaRinkai: ['Kashima Rinkai', '鹿島臨海鉄道'], Hitachinaka: ['Hitachinaka Seaside', 'ひたちなか海浜鉄道'], Moka: ['Moka Railway', '真岡鐵道'],
  UtsunomiyaLightRail: ['Utsunomiya Light Rail', '宇都宮ライトレール'], Enoden: ['Enoden', '江ノ電'], IzuHakone: ['Izuhakone', '伊豆箱根'],
  Izukyu: ['Izukyu', '伊豆急'], Fujikyu: ['Fujikyu', '富士急'], Chichibu: ['Chichibu Railway', '秩父鉄道'], Jomo: ['Jomo Electric', '上毛電鉄'],
  Joshin: ['Joshin Electric', '上信電鉄'], WataraseKeikoku: ['Watarase Keikoku', 'わたらせ渓谷鐵道'], Yurikamome: ['Yurikamome', 'ゆりかもめ'],
  YokohamaSeaside: ['Kanazawa Seaside Line', '金沢シーサイドライン'], SaitamaTransit: ['New Shuttle', 'ニューシャトル'],
  Yamaman: ['Yamaman', '山万'], TokyoMonorail: ['Tokyo Monorail', '東京モノレール'], TamaMonorail: ['Tama Monorail', '多摩モノレール'],
  ChibaMonorail: ['Chiba Monorail', '千葉モノレール'], ShonanMonorail: ['Shonan Monorail', '湘南モノレール'], Shinkansen: ['Shinkansen', '新幹線'],
};

const SLOW_OPERATORS = new Set(['TokyoMetro', 'Toei', 'YokohamaMunicipal', 'Yurikamome', 'YokohamaSeaside', 'SaitamaTransit', 'Yamaman',
  'TamaMonorail', 'ChibaMonorail', 'ShonanMonorail', 'Enoden', 'OdakyuHakone', 'UtsunomiyaLightRail', 'Ryutetsu', 'Choshi']);

// Average running speed (km/h) between stops, by train type name.
function speedFor(operator, trainType) {
  const t = trainType.split('.')[1] ?? '';
  const base = SLOW_OPERATORS.has(operator) ? 34 : operator.startsWith('JR') ? 64 : 52;
  if (/Limited|SpecialRapid|AccessExpress|HanedaExpress/.test(t)) return base + 30;
  if (/Express/.test(t)) return base + 18;
  if (/Rapid/.test(t)) return base + 12;
  return base;
}
const STOP_OVERHEAD_MIN = 0.8;

// Hand-made Shinkansen segments (minutes are typical Kodama / local Shinkansen times).
const SHINKANSEN = [
  { id: 'Shinkansen.Tohoku', en: 'Tohoku Shinkansen', ja: '東北新幹線', color: '#1F8A4C',
    stops: [['Tokyo', 0], ['Ueno', 5], ['Omiya', 20], ['Oyama', 17], ['Utsunomiya', 12]] },
  { id: 'Shinkansen.Joetsu', en: 'Joetsu / Hokuriku Shinkansen', ja: '上越・北陸新幹線', color: '#E8318A',
    stops: [['Omiya', 0], ['Kumagaya', 12], ['HonjoWaseda', 9], ['Takasaki', 8]] },
  { id: 'Shinkansen.Tokaido', en: 'Tokaido Shinkansen', ja: '東海道新幹線', color: '#1A4FA3',
    stops: [['Tokyo', 0], ['Shinagawa', 7], ['ShinYokohama', 11], ['Odawara', 16], ['Atami', 9], ['Mishima', 8]] },
];
const EXTRA_STATIONS = [
  { id: 'Shinkansen.HonjoWaseda', coord: [139.1790, 36.2186], en: 'Honjo-Waseda', ja: '本庄早稲田' },
];

const PREFECTURES = {
  '08': ['Ibaraki', '茨城県'], '09': ['Tochigi', '栃木県'], '10': ['Gunma', '群馬県'], '11': ['Saitama', '埼玉県'],
  '12': ['Chiba', '千葉県'], '13': ['Tokyo', '東京都'], '14': ['Kanagawa', '神奈川県'], '19': ['Yamanashi', '山梨県'],
  '20': ['Nagano', '長野県'], '22': ['Shizuoka', '静岡県'], '07': ['Fukushima', '福島県'], '15': ['Niigata', '新潟県'],
};

const mtStations = await load('stations');
const railways = await load('railways');
const ekidata = await load('ekidata');

// ---- physical stations (groups) ----
const parent = new Map();
const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
const union = (a, b) => { const ra = find(a); const rb = find(b); if (ra !== rb) parent.set(ra, rb); };
const nodeInfo = new Map();
const mtStationsWithCoord = mtStations.filter((s) => Array.isArray(s.coord)); // a few far-away stops have no coordinates
for (const s of mtStationsWithCoord) {
  parent.set(s.id, s.id);
  nodeInfo.set(s.id, { coord: s.coord, en: s.title.en ?? s.title.ja, ja: s.title.ja, railway: s.railway });
}
for (const s of EXTRA_STATIONS) { parent.set(s.id, s.id); nodeInfo.set(s.id, { coord: s.coord, en: s.en, ja: s.ja, railway: 'Shinkansen.Joetsu' }); }
for (const s of mtStationsWithCoord) if (s.alternate && parent.has(s.alternate)) union(s.id, s.alternate);
const byJa = new Map();
for (const [id, n] of nodeInfo) { if (!byJa.has(n.ja)) byJa.set(n.ja, []); byJa.get(n.ja).push(id); }
for (const ids of byJa.values())
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++)
      if (km(nodeInfo.get(ids[i]).coord, nodeInfo.get(ids[j]).coord) < 1.2) union(ids[i], ids[j]);

// Shinkansen stops join the JR station with the same Japanese name nearest Tokyo.
const SHINKANSEN_JA = {"Tokyo": "東京", "Ueno": "上野", "Omiya": "大宮", "Oyama": "小山", "Utsunomiya": "宇都宮", "Kumagaya": "熊谷", "Takasaki": "高崎", "Shinagawa": "品川", "ShinYokohama": "新横浜", "Odawara": "小田原", "Atami": "熱海", "Mishima": "三島"};
function nodeByEnglish(name) {
  const ja = SHINKANSEN_JA[name];
  const cands = [...nodeInfo.entries()].filter(([id, n]) => n.ja === ja && (id.startsWith('JR') || name === 'ShinYokohama'));
  if (!cands.length) throw new Error(`no station for Shinkansen stop ${name}`);
  cands.sort((a, b) => km(a[1].coord, [139.767, 35.681]) - km(b[1].coord, [139.767, 35.681]));
  return cands[0][0];
}
const shinNodes = [];
for (const line of SHINKANSEN) {
  for (const [name] of line.stops) {
    const target = name === 'HonjoWaseda' ? 'Shinkansen.HonjoWaseda' : nodeByEnglish(name);
    const id = `${line.id}.${name}`;
    parent.set(id, id);
    nodeInfo.set(id, { ...nodeInfo.get(target), railway: line.id });
    union(id, target);
    shinNodes.push(id);
  }
}

// prefecture lookup
const ekiByCode = new Map();
const ekiPoints = [];
for (const g of ekidata) for (const st of g.stations) {
  if (st.code) ekiByCode.set(st.code, st.prefecture);
  ekiPoints.push([[st.lon, st.lat], st.prefecture]);
}
function prefectureFor(id, coord) {
  if (ekiByCode.has(id)) return ekiByCode.get(id);
  let best = null; let bestD = Infinity;
  for (const [c, p] of ekiPoints) { const d = Math.abs(c[0] - coord[0]) + Math.abs(c[1] - coord[1]); if (d < bestD) { bestD = d; best = p; } }
  return best;
}

const groups = new Map();
for (const id of nodeInfo.keys()) { const r = find(id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(id); }

const stations = [];
const stationOfNode = new Map();
const usedIds = new Set();
for (const ids of groups.values()) {
  const infos = ids.map((i) => nodeInfo.get(i));
  const coord = [infos.reduce((s, n) => s + n.coord[0], 0) / infos.length, infos.reduce((s, n) => s + n.coord[1], 0) / infos.length];
  const main = infos.find((n) => !n.railway.startsWith('Shinkansen')) ?? infos[0];
  let slug = main.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'station';
  let unique = slug; let k = 2;
  while (usedIds.has(unique)) unique = `${slug}-${k++}`;
  usedIds.add(unique);
  const prefs = ids.map((i) => prefectureFor(i, nodeInfo.get(i).coord)).filter(Boolean);
  const pref = prefs.sort((a, b) => prefs.filter((x) => x === b).length - prefs.filter((x) => x === a).length)[0];
  const idx = stations.length;
  stations.push({ id: unique, en: main.en, ja: main.ja, lon: +coord[0].toFixed(5), lat: +coord[1].toFixed(5), pref, lines: [] });
  for (const i of ids) stationOfNode.set(i, idx);
}

// ---- lines ----
const lines = [];
const lineIndex = new Map();
function addLine(id, en, ja, color, operator) {
  lineIndex.set(id, lines.length);
  lines.push({ id, en, ja, color, operator, path: [] });
}
for (const r of railways) {
  const operator = r.id.split('.')[0];
  addLine(r.id, r.title.en ?? r.title.ja, r.title.ja, r.color ?? '#888888', operator);
}
for (const l of SHINKANSEN) addLine(l.id, l.en, l.ja, l.color, 'Shinkansen');

// ---- graph: node = (station, line) ----
const nodes = [];
const nodeKey = new Map();
function nodeFor(stationIdx, lineIdx) {
  const key = `${stationIdx}:${lineIdx}`;
  if (!nodeKey.has(key)) { nodeKey.set(key, nodes.length); nodes.push([stationIdx, lineIdx]); }
  return nodeKey.get(key);
}
const edgeMap = new Map();
function addEdge(a, b, minutes) {
  const key = a < b ? `${a}-${b}` : `${b}-${a}`;
  const prev = edgeMap.get(key);
  if (prev === undefined || minutes < prev) edgeMap.set(key, minutes);
}

for (const r of railways) {
  const li = lineIndex.get(r.id);
  const operator = r.id.split('.')[0];
  const path = r.stations.map((s) => stationOfNode.get(s)).filter((s) => s !== undefined);
  lines[li].path = path;
  for (const s of path) if (!stations[s].lines.includes(li)) stations[s].lines.push(li);
  for (const tt of r.trainTypes ?? [{ id: 'x.Local', stops: r.stations }]) {
    const v = speedFor(operator, tt.id);
    for (let i = 0; i + 1 < tt.stops.length; i++) {
      const a = stationOfNode.get(tt.stops[i]);
      const b = stationOfNode.get(tt.stops[i + 1]);
      if (a === undefined || b === undefined || a === b) continue;
      const d = km([stations[a].lon, stations[a].lat], [stations[b].lon, stations[b].lat]) * 1.1; // track is not straight
      addEdge(nodeFor(a, li), nodeFor(b, li), STOP_OVERHEAD_MIN + (d / v) * 60);
    }
  }
}
for (const l of SHINKANSEN) {
  const li = lineIndex.get(l.id);
  const path = l.stops.map(([name]) => stationOfNode.get(`${l.id}.${name}`));
  lines[li].path = path;
  for (const s of path) if (!stations[s].lines.includes(li)) stations[s].lines.push(li);
  for (let i = 0; i + 1 < path.length; i++) addEdge(nodeFor(path[i], li), nodeFor(path[i + 1], li), l.stops[i + 1][1]);
}

// walking links between different stations that are very close (e.g. Hibiya <-> Yurakucho)
const walks = [];
for (let i = 0; i < stations.length; i++)
  for (let j = i + 1; j < stations.length; j++) {
    const d = km([stations[i].lon, stations[i].lat], [stations[j].lon, stations[j].lat]);
    if (d < 0.35) walks.push([i, j, Math.round((4 + d * 15) * 10) / 10]);
  }

// ---- coastline distance ----
const land = require('world-atlas/land-10m.json');
const landGeo = feature(land, land.objects.land);
const coastPts = [];
const box = [137.5, 33.8, 142.0, 38.0];
for (const f of landGeo.features ?? [landGeo]) {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) for (const ring of poly) for (const p of ring)
    if (p[0] > box[0] && p[0] < box[2] && p[1] > box[1] && p[1] < box[3]) coastPts.push(p);
}
console.log(`coast points: ${coastPts.length}`);
for (const s of stations) {
  let best = Infinity;
  for (const p of coastPts) { const d = km([s.lon, s.lat], p); if (d < best) best = d; }
  s.coastKm = +best.toFixed(2);
}

const out = {
  generated: new Date().toISOString().slice(0, 10),
  attribution: 'Rail data: Mini Tokyo 3D (MIT) / ODPT; prefectures: ekidata via open-data-jp-railway-stations; coastline: Natural Earth.',
  prefectures: PREFECTURES,
  operators: OPERATORS,
  stations,
  lines: lines.filter(() => true),
  nodes,
  edges: [...edgeMap.entries()].map(([k, m]) => { const [a, b] = k.split('-').map(Number); return [a, b, Math.round(m * 10) / 10]; }),
  walks,
};
const missingPref = stations.filter((s) => !PREFECTURES[s.pref]);
if (missingPref.length) console.warn('stations with unnamed prefecture codes:', [...new Set(missingPref.map((s) => s.pref))]);
writeFileSync(OUT, JSON.stringify(out));
console.log(`stations ${stations.length}, lines ${lines.length}, nodes ${nodes.length}, edges ${out.edges.length}, walks ${walks.length}`);
