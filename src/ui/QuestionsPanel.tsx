import type { Game } from '../engine/game';
import { CATEGORY_INFO, QUESTION_COST_MIN, QUESTIONS, type Category } from '../engine/questions';
import { hasApiKey } from '../google/streetview';

const ORDER: Category[] = ['matching', 'measuring', 'radar', 'thermometer', 'photo'];

export function QuestionsPanel({ game, onAsk, onHover }: { game: Game; onAsk: (id: string) => void; onHover: (id: string | null) => void }) {
  const keyed = hasApiKey();
  return (
    <div className="questions">
      {ORDER.map((cat) => {
        const info = CATEGORY_INFO[cat];
        return (
          <section key={cat} className="q-section">
            <h4 style={{ color: info.color }}>
              {info.icon} {info.name} <span className="ja">{info.ja}</span>
              <small>
                {' '}
                · {QUESTION_COST_MIN[cat]} min · {info.blurb}
              </small>
            </h4>
            <div className="q-grid">
              {QUESTIONS.filter((q) => q.category === cat).map((q) => {
                const check = game.canAsk(q.id);
                const noKey = cat === 'photo' && !keyed;
                const asked = game.asked.has(q.id);
                const banned = game.banned.has(q.id);
                const disabled = !check.ok || noKey;
                const reason = noKey ? 'Needs a Google key (Settings)' : check.reason;
                return (
                  <button
                    key={q.id}
                    className={`q-card ${asked ? 'asked' : ''} ${banned ? 'banned' : ''}`}
                    style={{ '--cat': info.color } as React.CSSProperties}
                    aria-disabled={disabled}
                    onClick={() => !disabled && onAsk(q.id)}
                    onMouseEnter={() => onHover(q.id)}
                    onMouseLeave={() => onHover(null)}
                    onFocus={() => onHover(q.id)}
                    onBlur={() => onHover(null)}
                    title={disabled ? reason : q.prompt}
                  >
                    <span className="q-title">{q.title}</span>
                    <span className="q-prompt">{q.prompt}</span>
                    {disabled && <span className="q-reason">{asked ? '✓ asked' : banned ? '🚫 banned' : reason}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
