import { useMemo, useState } from 'react';
import type { Network } from '../engine/network';

export function StationSearch({ net, onPick }: { net: Network; onPick: (s: number) => void }) {
  const [q, setQ] = useState('');
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (t.length < 2) return [];
    return net.stations
      .filter((s) => s.en.toLowerCase().includes(t) || s.ja.includes(q.trim()))
      .sort((a, b) => Number(!a.en.toLowerCase().startsWith(t)) - Number(!b.en.toLowerCase().startsWith(t)) || b.lines.length - a.lines.length)
      .slice(0, 8);
  }, [q, net]);
  return (
    <div className="station-search">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Find a station (English or 日本語)" />
      {results.length > 0 && (
        <ul>
          {results.map((s) => (
            <li key={s.idx}>
              <button
                onClick={() => {
                  onPick(s.idx);
                  setQ('');
                }}
              >
                {s.en} <span className="ja">{s.ja}</span> <small>{net.prefectures[s.pref]?.[0]}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
