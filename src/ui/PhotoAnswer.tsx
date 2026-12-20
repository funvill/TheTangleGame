import { useEffect, useState } from 'react';
import type { Game } from '../engine/game';
import type { PhotoKind } from '../engine/questions';
import { photosFor, type PhotoResult } from '../google/streetview';

export function PhotoAnswer({ game, station, kind, entryKey }: { game: Game; station: number; kind: PhotoKind; entryKey: string }) {
  const [result, setResult] = useState<PhotoResult | null>(null);
  const [big, setBig] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    photosFor(`${game.settings.seed}-${entryKey}`, game.net.coord(station), kind, game.settings.seed % 1000).then((r) => live && setResult(r));
    return () => {
      live = false;
    };
  }, [game, station, kind, entryKey]);

  if (!result) return <div className="photo loading">📷 The hider is taking a photo…</div>;
  if (result.error) return <div className="photo error">📷 {result.error}</div>;
  return (
    <div className="photo">
      {result.urls.map((u) => (
        <img key={u} src={u} alt="Street View photo from the hider" onClick={() => setBig(u)} />
      ))}
      <div className="photo-credit">Imagery © Google{result.pano?.date ? ` · ${result.pano.date}` : ''}</div>
      {big && (
        <div className="modal-backdrop" onClick={() => setBig(null)}>
          <img className="photo-big" src={big} alt="Street View photo, enlarged" />
        </div>
      )}
    </div>
  );
}
