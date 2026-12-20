import * as maplibregl from 'maplibre-gl';
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import type { Game } from '../engine/game';
import { circleRing, halfPlane } from '../engine/geo';
import { QUESTION_BY_ID } from '../engine/questions';

// Vite moves maplibre into its own bundle, so point it at its worker file explicitly.
maplibregl.setWorkerUrl(workerUrl);

const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/positron';

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef3f8' } }],
};

/** Load the base map style; fall back to a plain background if the tile server is unreachable. */
async function loadStyle(): Promise<StyleSpecification | string> {
  const url = (import.meta.env.VITE_MAP_STYLE_URL as string | undefined) || DEFAULT_STYLE;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as StyleSpecification;
  } catch {
    console.warn('Base map style unavailable; using a plain background.');
    return FALLBACK_STYLE;
  }
}

interface Props {
  game: Game;
  version: number;
  selected: number | null;
  onSelect: (s: number) => void;
  candidates: Set<number>;
  assist: boolean;
  marked: Set<number>;
  /** Question card under the mouse: previewed on the map. */
  previewQuestion: string | null;
}

export function MapView({ game, version, selected, onSelect, candidates, assist, marked, previewQuestion }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const seekerMarker = useRef<maplibregl.Marker | null>(null);
  const extraMarkers = useRef<maplibregl.Marker[]>([]);
  const [ready, setReady] = useState(false);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // create the map once
  useEffect(() => {
    let cancelled = false;
    let map: maplibregl.Map | null = null;
    loadStyle().then((style) => {
      if (cancelled || !el.current) return;
      const net = game.net;
      const start = net.coord(game.settings.startStation);
      map = new maplibregl.Map({ container: el.current, style, center: start, zoom: 8.6, attributionControl: { compact: true } });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.on('load', () => {
        const m = map!;
        m.addSource('lines', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: net.lines
              .filter((l) => l.path.length > 1)
              .map((l) => ({
                type: 'Feature' as const,
                properties: { color: l.color, shinkansen: l.operator === 'Shinkansen' ? 1 : 0 },
                geometry: { type: 'LineString' as const, coordinates: l.path.map((s) => net.coord(s)) },
              })),
          },
        });
        m.addLayer({
          id: 'lines',
          type: 'line',
          source: 'lines',
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 8, ['case', ['==', ['get', 'shinkansen'], 1], 3, 1.2], 13, ['case', ['==', ['get', 'shinkansen'], 1], 5, 3]],
            'line-opacity': 0.55,
          },
          layout: { 'line-cap': 'round', 'line-join': 'round' },
        });
        m.addSource('overlays', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({
          id: 'overlay-fill',
          type: 'fill',
          source: 'overlays',
          paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.08 },
        });
        m.addLayer({
          id: 'overlay-line',
          type: 'line',
          source: 'overlays',
          paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-dasharray': [2, 2] },
        });
        m.addSource('preview', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({ id: 'preview-fill', type: 'fill', source: 'preview', paint: { 'fill-color': '#e8590c', 'fill-opacity': 0.12 } });
        m.addLayer({ id: 'preview-line', type: 'line', source: 'preview', paint: { 'line-color': '#e8590c', 'line-width': 3 } });
        m.addSource('preview-points', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addSource('stations', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        m.addLayer({
          id: 'stations',
          type: 'circle',
          source: 'stations',
          paint: {
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              8,
              ['match', ['get', 'state'], 'cand', 2.6, 'ruled', 1.6, 1.1],
              13,
              ['match', ['get', 'state'], 'cand', 7, 'ruled', 4, 3],
            ],
            'circle-color': ['match', ['get', 'state'], 'cand', '#ffffff', 'ruled', '#b9bec7', 'searched', '#ff6b6b', '#d5d9e0'],
            'circle-stroke-color': ['match', ['get', 'state'], 'cand', '#1d2433', '#9aa1ad'],
            'circle-stroke-width': ['match', ['get', 'state'], 'cand', 1.6, 0.6],
            'circle-opacity': ['match', ['get', 'state'], 'out', 0.5, 'ruled', 0.45, 1],
          },
        });
        m.addLayer({
          id: 'preview-points',
          type: 'circle',
          source: 'preview-points',
          paint: {
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3, 13, 7],
            'circle-color': ['case', ['==', ['get', 'pos'], 1], '#18a058', '#7048e8'],
            'circle-stroke-color': '#fff',
            'circle-stroke-width': 1,
          },
        });
        m.addLayer({
          id: 'station-selected',
          type: 'circle',
          source: 'stations',
          filter: ['==', ['get', 'selected'], 1],
          paint: { 'circle-radius': 11, 'circle-color': 'rgba(255,200,0,0.25)', 'circle-stroke-color': '#ffb400', 'circle-stroke-width': 3 },
        });
        if ((m.getStyle() as StyleSpecification).glyphs) {
          m.addLayer({
            id: 'station-labels',
            type: 'symbol',
            source: 'stations',
            minzoom: 11,
            filter: ['!=', ['get', 'state'], 'out'],
            layout: { 'text-field': ['concat', ['get', 'en'], '\n', ['get', 'ja']], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top' },
            paint: { 'text-color': '#1d2433', 'text-halo-color': '#fff', 'text-halo-width': 1.4 },
          });
        }
        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8, className: 'station-popup' });
        m.on('mousemove', 'stations', (e) => {
          m.getCanvas().style.cursor = 'pointer';
          const f = e.features?.[0];
          if (f) popup.setLngLat(e.lngLat).setHTML(`<b>${f.properties.en}</b> ${f.properties.ja}`).addTo(m);
        });
        m.on('mouseleave', 'stations', () => {
          m.getCanvas().style.cursor = '';
          popup.remove();
        });
        m.on('click', 'stations', (e) => {
          const f = e.features?.[0];
          if (f) onSelectRef.current(Number(f.properties.idx));
        });
        setReady(true);
      });
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
    };
  }, [game]);

  // update data layers
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const net = game.net;
    const over = game.status !== 'playing';
    const features = net.stations.map((s) => {
      let state: string;
      if (game.searched.has(s.idx)) state = 'searched';
      else if (!game.zone.has(s.idx)) state = 'out';
      else if ((assist && !candidates.has(s.idx)) || marked.has(s.idx)) state = 'ruled';
      else state = 'cand';
      return {
        type: 'Feature' as const,
        properties: { idx: s.idx, en: s.en, ja: s.ja, state, selected: s.idx === selected ? 1 : 0 },
        geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
      };
    });
    (m.getSource('stations') as GeoJSONSource).setData({ type: 'FeatureCollection', features });

    // radar circles for answered radar questions in the current epoch
    const overlays = game.records
      .filter((r) => r.epoch === game.epoch && QUESTION_BY_ID.get(r.questionId)?.radiusKm)
      .map((r) => {
        const km = QUESTION_BY_ID.get(r.questionId)!.radiusKm!;
        return {
          type: 'Feature' as const,
          properties: { color: r.answer === 'yes' ? '#18a058' : '#e03131' },
          geometry: { type: 'Polygon' as const, coordinates: [circleRing(net.coord(r.seeker), km)] },
        };
      });
    // thermometer: shade the side of the line the answer ruled out
    for (const r of game.records) {
      if (r.epoch !== game.epoch || !r.questionId.startsWith('thermo-')) continue;
      const now = net.coord(r.seeker);
      const before = net.coord(r.prevSeeker);
      const ring = r.answer === 'hotter' ? halfPlane(now, before) : halfPlane(before, now);
      overlays.push({ type: 'Feature' as const, properties: { color: '#e03131' }, geometry: { type: 'Polygon' as const, coordinates: [ring] } });
    }
    (m.getSource('overlays') as GeoJSONSource).setData({ type: 'FeatureCollection', features: overlays });

    // seeker pawn
    const pos = net.coord(game.seeker);
    if (!seekerMarker.current) {
      const div = document.createElement('div');
      div.className = 'pawn';
      div.textContent = '🕵️';
      seekerMarker.current = new maplibregl.Marker({ element: div, anchor: 'bottom' }).setLngLat(pos).addTo(m);
    } else seekerMarker.current.setLngLat(pos);

    // old hider station after a Move, and the reveal at the end
    extraMarkers.current.forEach((mk) => mk.remove());
    extraMarkers.current = [];
    for (const e of game.log) {
      if (e.type === 'move') {
        const div = document.createElement('div');
        div.className = 'pin old';
        div.textContent = '👣';
        div.title = `The hider used to be at ${net.station(e.oldStation).en}`;
        extraMarkers.current.push(new maplibregl.Marker({ element: div }).setLngLat(net.coord(e.oldStation)).addTo(m));
      }
    }
    if (over) {
      const div = document.createElement('div');
      div.className = 'pin hider';
      div.textContent = '🙈';
      extraMarkers.current.push(new maplibregl.Marker({ element: div, anchor: 'bottom' }).setLngLat(net.coord(game.hider)).addTo(m));
    }
  }, [ready, version, game, candidates, assist, marked, selected]);

  // Preview the question card under the mouse, as if asked from the selected station
  // (or from where you are): which stations would give each answer, plus the radar
  // circle or thermometer line.
  const [previewInfo, setPreviewInfo] = useState<{ from: string; a: string; aCount: number; b: string; bCount: number; note?: string } | null>(null);
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const net = game.net;
    const q = previewQuestion ? QUESTION_BY_ID.get(previewQuestion) : undefined;
    const empty = { type: 'FeatureCollection' as const, features: [] };
    if (!q?.evaluate || game.status !== 'playing') {
      (m.getSource('preview') as GeoJSONSource).setData(empty);
      (m.getSource('preview-points') as GeoJSONSource).setData(empty);
      setPreviewInfo(null);
      return;
    }
    const origin = selected ?? game.seeker;
    const prev = game.lastAskStation;
    const shapes = [];
    if (q.radiusKm)
      shapes.push({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [circleRing(net.coord(origin), q.radiusKm)] } });
    if (q.category === 'thermometer' && origin !== prev)
      shapes.push({
        type: 'Feature' as const,
        properties: {},
        geometry: { type: 'LineString' as const, coordinates: halfPlane(net.coord(origin), net.coord(prev)).slice(0, 2) },
      });
    (m.getSource('preview') as GeoJSONSource).setData({ type: 'FeatureCollection', features: shapes });

    const counts = new Map<string, number>();
    const points = [...candidates].map((s) => {
      const a = q.evaluate!({ net, hider: s, seeker: origin, prevSeeker: prev });
      counts.set(a, (counts.get(a) ?? 0) + 1);
      return {
        type: 'Feature' as const,
        properties: { pos: a === 'yes' || a === 'closer' || a === 'hotter' ? 1 : 0 },
        geometry: { type: 'Point' as const, coordinates: net.coord(s) },
      };
    });
    (m.getSource('preview-points') as GeoJSONSource).setData({ type: 'FeatureCollection', features: points });
    const [a, b] = q.category === 'radar' || q.category === 'matching' ? ['yes', 'no'] : q.category === 'measuring' ? ['closer', 'further'] : ['hotter', 'colder'];
    let note: string | undefined;
    if (q.category === 'thermometer') {
      const moved = net.distanceKm(origin, prev);
      note = origin === prev ? 'Move away first: the thermometer compares with where you last asked.' : `Compared with ${net.station(prev).en} (${moved.toFixed(1)} km${moved < (q.minMoveKm ?? 0) ? `, need ${q.minMoveKm} km` : ''}).`;
    }
    if (selected !== null && selected !== game.seeker) note = `${note ? note + ' ' : ''}You'd need to ride there first.`;
    setPreviewInfo({ from: net.station(origin).en, a, aCount: counts.get(a) ?? 0, b, bCount: counts.get(b) ?? 0, note });
  }, [ready, previewQuestion, selected, candidates, game, version]);

  // follow the seeker after a ride
  const lastSeeker = useRef(game.seeker);
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    if (lastSeeker.current !== game.seeker) {
      lastSeeker.current = game.seeker;
      m.easeTo({ center: game.net.coord(game.seeker), duration: 900 });
    }
  }, [ready, version, game]);

  // fly to a station picked from search
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || selected === null) return;
    const c = game.net.coord(selected);
    if (!m.getBounds().contains(c)) m.easeTo({ center: c, duration: 600 });
  }, [ready, selected, game]);

  return (
    <>
      <div ref={el} className="map" />
      {previewInfo && (
        <div className="preview-info">
          If asked from <b>{previewInfo.from}</b>: <span className="pv-a">● {previewInfo.a} {previewInfo.aCount}</span> ·{' '}
          <span className="pv-b">● {previewInfo.b} {previewInfo.bCount}</span>
          {previewInfo.note && <div className="sub">{previewInfo.note}</div>}
        </div>
      )}
    </>
  );
}
