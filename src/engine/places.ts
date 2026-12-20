import type { LngLat } from './geo';

export interface Place {
  id: string;
  en: string;
  ja: string;
  at: LngLat; // [lon, lat], approximate
}

// Hand-picked places used by matching and measuring questions.
// Coordinates are approximate (within a few hundred metres).
export const AIRPORTS: Place[] = [
  { id: 'haneda', en: 'Haneda Airport', ja: '羽田空港', at: [139.7798, 35.5494] },
  { id: 'narita', en: 'Narita Airport', ja: '成田空港', at: [140.3929, 35.772] },
  { id: 'ibaraki', en: 'Ibaraki Airport', ja: '茨城空港', at: [140.4147, 36.1811] },
  { id: 'chofu', en: 'Chofu Airfield', ja: '調布飛行場', at: [139.5281, 35.6717] },
  { id: 'shizuoka', en: 'Mt. Fuji Shizuoka Airport', ja: '富士山静岡空港', at: [138.1894, 34.7961] },
];

export const ZOOS: Place[] = [
  { id: 'ueno-zoo', en: 'Ueno Zoo', ja: '上野動物園', at: [139.7714, 35.7164] },
  { id: 'tama-zoo', en: 'Tama Zoological Park', ja: '多摩動物公園', at: [139.4022, 35.6489] },
  { id: 'zoorasia', en: 'Zoorasia', ja: 'よこはま動物園ズーラシア', at: [139.5265, 35.495] },
  { id: 'nogeyama', en: 'Nogeyama Zoo', ja: '野毛山動物園', at: [139.6213, 35.4462] },
  { id: 'chiba-zoo', en: 'Chiba Zoological Park', ja: '千葉市動物公園', at: [140.165, 35.6303] },
  { id: 'tobu-zoo', en: 'Tobu Zoo', ja: '東武動物公園', at: [139.7203, 36.0258] },
  { id: 'kanazawa-zoo', en: 'Kanazawa Zoo', ja: '金沢動物園', at: [139.6215, 35.3359] },
  { id: 'gunma-safari', en: 'Gunma Safari Park', ja: '群馬サファリパーク', at: [138.8781, 36.2253] },
];

export const AQUARIUMS: Place[] = [
  { id: 'sumida', en: 'Sumida Aquarium', ja: 'すみだ水族館', at: [139.8107, 35.7101] },
  { id: 'sunshine', en: 'Sunshine Aquarium', ja: 'サンシャイン水族館', at: [139.7193, 35.7289] },
  { id: 'shinagawa', en: 'Shinagawa Aquarium', ja: 'しながわ水族館', at: [139.734, 35.5895] },
  { id: 'kasai', en: 'Kasai Rinkai Aquarium', ja: '葛西臨海水族園', at: [139.8624, 35.6403] },
  { id: 'sea-paradise', en: 'Hakkeijima Sea Paradise', ja: '八景島シーパラダイス', at: [139.6435, 35.3369] },
  { id: 'enoshima', en: 'Enoshima Aquarium', ja: '新江ノ島水族館', at: [139.4803, 35.3086] },
  { id: 'kamogawa', en: 'Kamogawa Sea World', ja: '鴨川シーワールド', at: [140.126, 35.1146] },
  { id: 'aqua-world', en: 'Aqua World Oarai', ja: 'アクアワールド大洗', at: [140.5932, 36.3317] },
];

export const THEME_PARKS: Place[] = [
  { id: 'disney', en: 'Tokyo Disney Resort', ja: '東京ディズニーリゾート', at: [139.8804, 35.6329] },
  { id: 'fujiq', en: 'Fuji-Q Highland', ja: '富士急ハイランド', at: [138.7797, 35.4866] },
  { id: 'yomiuriland', en: 'Yomiuriland', ja: 'よみうりランド', at: [139.5174, 35.625] },
  { id: 'seibuen', en: 'Seibu-en', ja: '西武園ゆうえんち', at: [139.441, 35.7686] },
  { id: 'tokyo-dome-city', en: 'Tokyo Dome City', ja: '東京ドームシティ', at: [139.7531, 35.7056] },
  { id: 'sanrio', en: 'Sanrio Puroland', ja: 'サンリオピューロランド', at: [139.4292, 35.6248] },
  { id: 'tobu-world-square', en: 'Tobu World Square', ja: '東武ワールドスクウェア', at: [139.7127, 36.8483] },
];

export const LANDMARKS = {
  fuji: { id: 'fuji', en: 'Mt. Fuji', ja: '富士山', at: [138.7274, 35.3606] as LngLat },
  tokyoStation: { id: 'tokyo-station', en: 'Tokyo Station', ja: '東京駅', at: [139.7671, 35.6812] as LngLat },
  skytree: { id: 'skytree', en: 'Tokyo Skytree', ja: '東京スカイツリー', at: [139.8107, 35.7101] as LngLat },
};
