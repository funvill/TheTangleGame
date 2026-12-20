import type { Game, LogEntry } from '../engine/game';
import { CATEGORY_INFO, QUESTION_BY_ID, answerText } from '../engine/questions';
import { timeOfDay } from './format';
import { PhotoAnswer } from './PhotoAnswer';

function Entry({ game, e, i, onSelect }: { game: Game; e: LogEntry; i: number; onSelect: (s: number) => void }) {
  const net = game.net;
  const st = (idx: number) => (
    <button className="link" onClick={() => onSelect(idx)}>
      {net.station(idx).en} <span className="ja">{net.station(idx).ja}</span>
    </button>
  );
  switch (e.type) {
    case 'start':
      return <div className="log-item info">🏁 {e.text}</div>;
    case 'info':
      return <div className="log-item info">ℹ️ {e.text}</div>;
    case 'travel':
      return (
        <div className="log-item travel">
          🚃 Rode to {st(e.to)} ({e.minutes} min)
          {e.extra.map((x, k) => (
            <div key={k} className="sub">🎲 {x}</div>
          ))}
        </div>
      );
    case 'question': {
      const q = QUESTION_BY_ID.get(e.questionId)!;
      const info = CATEGORY_INFO[q.category];
      const stale = game.log.slice(i + 1).some((x) => x.type === 'move');
      return (
        <div className={`log-item question ${stale ? 'stale' : ''}`} style={{ borderLeftColor: info.color }}>
          <div className="q-asked">
            {info.icon} <b>{q.title}</b> <small>asked at {net.station(e.seeker).en}</small>
          </div>
          <div className="q-text">“{q.prompt}”</div>
          {e.answer && <div className={`answer a-${e.answer}`}>{answerText(q, e.answer)}</div>}
          {q.category === 'thermometer' && e.prevSeeker !== undefined && <div className="sub">Compared with {net.station(e.prevSeeker).en}, where you asked before.</div>}
          {e.ruledOut !== undefined && <div className="sub">Ruled out {e.ruledOut} station{e.ruledOut === 1 ? '' : 's'}.</div>}
          {e.photo && <PhotoAnswer game={game} station={e.photo.station} kind={e.photo.kind} entryKey={`${i}`} />}
          {stale && <div className="sub">The hider has moved since this answer.</div>}
        </div>
      );
    }
    case 'veto':
      return <div className="log-item card">🛑 The hider played <b>Veto</b> on “{QUESTION_BY_ID.get(e.questionId)!.title}”. No answer.</div>;
    case 'randomize':
      return (
        <div className="log-item card">
          🎲 The hider played <b>Randomize</b>: “{QUESTION_BY_ID.get(e.from)!.title}” became “{QUESTION_BY_ID.get(e.to)!.title}”.
        </div>
      );
    case 'curse':
      return (
        <div className="log-item curse">
          🧿 The hider cast <b>{e.card.name}</b> <span className="ja">{e.card.ja}</span>. {e.card.text} {e.detail && <div className="sub">{e.detail}</div>}
        </div>
      );
    case 'minigame':
      return <div className={`log-item ${e.success ? 'good' : 'bad'}`}>{e.success ? '✨ Curse cleared!' : `💀 Curse failed: +${e.penalty} min.`}</div>;
    case 'move':
      return <div className="log-item curse">👣 The hider played <b>Move</b>! They were at {st(e.oldStation)} and have run to a new station within reach.</div>;
    case 'search':
      return <div className={`log-item ${e.found ? 'good' : 'bad'}`}>{e.found ? '🎉 Found the hider at ' : '🔎 Searched '}{st(e.station)}{e.found ? '!' : ': nobody here.'}</div>;
  }
}

export function LogView({ game, onSelect }: { game: Game; onSelect: (s: number) => void }) {
  return (
    <div className="log">
      {game.log
        .map((e, i) => ({ e, i }))
        .reverse()
        .map(({ e, i }) => (
          <div key={i} className="log-row">
            <span className="log-time">{timeOfDay(e.at)}</span>
            <Entry game={game} e={e} i={i} onSelect={onSelect} />
          </div>
        ))}
    </div>
  );
}
