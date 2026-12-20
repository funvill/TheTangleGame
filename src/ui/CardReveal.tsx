import type { Game, LogEntry } from '../engine/game';
import { QUESTION_BY_ID } from '../engine/questions';

export function CardReveal({ game, entry, onDone }: { game: Game; entry: LogEntry; onDone: (playCurse: boolean) => void }) {
  let title = '';
  let ja = '';
  let body = '';
  let kind = 'power';
  let isMinigame = false;
  if (entry.type === 'curse') {
    title = entry.card.name;
    ja = entry.card.ja;
    body = entry.card.text + (entry.detail ? ` ${entry.detail}` : '');
    kind = 'curse';
    isMinigame = entry.card.effect.type === 'minigame';
  } else if (entry.type === 'veto') {
    title = 'Veto';
    ja = '拒否';
    body = `The hider refuses to answer “${QUESTION_BY_ID.get(entry.questionId)!.title}”. You still spent the time.`;
  } else if (entry.type === 'randomize') {
    title = 'Randomize';
    ja = 'ランダム';
    body = `Your question was swapped for “${QUESTION_BY_ID.get(entry.to)!.title}”.`;
  } else if (entry.type === 'move') {
    title = 'Move';
    ja = '移動';
    body = `The hider ran! They were hiding at ${game.net.station(entry.oldStation).en} (${game.net.station(entry.oldStation).ja}). Earlier answers no longer count.`;
  }
  return (
    <div className="modal-backdrop">
      <div className={`reveal-card ${kind}`}>
        <div className="reveal-kicker">The hider played a card!</div>
        <div className="reveal-title">{title}</div>
        <div className="reveal-ja ja">{ja}</div>
        <p>{body}</p>
        {isMinigame ? (
          <div className="modal-actions">
            <button className="primary" onClick={() => onDone(true)}>
              Face the curse ▶
            </button>
            <button onClick={() => onDone(false)}>Later</button>
          </div>
        ) : (
          <button className="primary" onClick={() => onDone(false)}>
            OK
          </button>
        )}
      </div>
    </div>
  );
}
