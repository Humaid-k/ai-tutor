import { useEffect, useRef, useState } from 'react';
import type { PublicQuestion } from '../../../shared/src/types';
import { fmt, useI18n } from '../i18n';
import { Markdown } from './Markdown';
import { MathInput } from './MathInput';

/** The answer control for any question type (shared by tutor and exam). */
export function AnswerInput({ q, value, onChange, onEnter, disabled }: { q: PublicQuestion; value: string; onChange: (v: string) => void; onEnter?: () => void; disabled?: boolean }) {
  const { t } = useI18n();
  const id = `ans-${q.id}`;
  if (q.type === 'mcq' && q.options) {
    return (
      <fieldset className="options" disabled={disabled} style={{ border: 0, padding: 0 }}>
        <legend className="sr-only">{t.tutor.yourAnswer}</legend>
        {q.options.map((o, i) => (
          <label key={i} className="option">
            <input type="radio" name={id} value={i} checked={value === String(i)} onChange={() => onChange(String(i))} />
            <span>
              <strong>
                <bdi>{String.fromCharCode(65 + i)}.</bdi>
              </strong>{' '}
              <Markdown>{o}</Markdown>
            </span>
          </label>
        ))}
      </fieldset>
    );
  }
  return (
    <div className="field">
      <label htmlFor={id}>{t.tutor.yourAnswer}</label>
      {q.type === 'numeric' || q.type === 'expression' ? (
        <MathInput id={id} value={value} onChange={onChange} onEnter={onEnter} />
      ) : (
        <textarea
          id={id}
          value={value}
          disabled={disabled}
          dir="auto"
          style={q.type === 'code' ? { fontFamily: 'var(--mono)', direction: 'ltr' } : undefined}
          rows={q.type === 'code' ? 8 : 3}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onEnter) {
              e.preventDefault();
              onEnter();
            }
          }}
        />
      )}
    </div>
  );
}

export function QuestionCard({
  q,
  busy,
  allowHelp = true,
  onSubmit,
  onHint,
  onReveal,
}: {
  q: PublicQuestion;
  busy: boolean;
  allowHelp?: boolean;
  onSubmit: (answer: string, confidence: number | null, timeMs: number) => void;
  onHint: () => void;
  onReveal: () => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const shownAt = useRef(Date.now());
  const open = q.status === 'open';
  useEffect(() => {
    shownAt.current = Date.now();
  }, [q.id]);

  const submit = () => {
    if (!value.trim() || busy) return;
    onSubmit(value, confidence, Date.now() - shownAt.current);
    setValue('');
  };

  return (
    <section className={`question ${open ? '' : 'closed'}`} aria-label={q.concept}>
      <div className="row spread small muted">
        <span>{q.concept}</span>
        <span>
          {t.tutor.difficulty}: {q.difficulty}/5 · {open ? t.tutor.statusOpen : q.status === 'revealed' ? t.tutor.statusRevealed : t.tutor.statusAnswered}
        </span>
      </div>
      <Markdown>{q.prompt}</Markdown>
      {q.hintsShown.map((h, i) => (
        <div key={i} className="hint" role="note">
          <strong>💡 {fmt(t.tutor.hintN, { n: i + 1 })}:</strong> <Markdown>{h}</Markdown>
        </div>
      ))}
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="stack"
          style={{ marginTop: '0.6rem' }}
        >
          <AnswerInput q={q} value={value} onChange={setValue} onEnter={submit} disabled={busy} />
          <div className="row small">
            <span className="muted">
              {t.tutor.confidence} {t.tutor.optional}
            </span>
            {[1, 2, 3, 4, 5].map((c) => (
              <button
                key={c}
                type="button"
                className="btn small"
                aria-pressed={confidence === c}
                style={confidence === c ? { background: 'var(--primary-soft)', borderColor: 'var(--primary)' } : undefined}
                onClick={() => setConfidence(confidence === c ? null : c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="toolbar">
            <button className="btn primary" type="submit" disabled={busy || !value.trim()}>
              ✓ {t.tutor.submit}
            </button>
            {allowHelp && (
              <>
                <button className="btn" type="button" onClick={onHint} disabled={busy || q.hintsShown.length >= q.hintsAvailable}>
                  💡 {t.tutor.hint} ({q.hintsAvailable - q.hintsShown.length})
                </button>
                <button className="btn ghost" type="button" onClick={onReveal} disabled={busy}>
                  {t.tutor.showSolution}
                </button>
              </>
            )}
          </div>
        </form>
      )}
      {q.solution && (
        <details className="solution" open={q.status === 'revealed'}>
          <summary>{t.tutor.solution}</summary>
          <Markdown>{q.solution}</Markdown>
        </details>
      )}
    </section>
  );
}
