import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LEVELS, MODES, type ChatMessage, type Level, type Mode, type ProviderId, type SessionView, type TutorAction } from '../../../shared/src/types';
import { api, ApiError, type PublicProvider, type TurnResponse } from '../api';
import { Markdown } from '../components/Markdown';
import { QuestionCard } from '../components/QuestionCard';
import { fmt, useI18n } from '../i18n';
import { subjectLabel } from '../labels';

const PREF_KEY = 'preferredProvider';
export function preferredProvider(): { provider: ProviderId | null; model: string | null } {
  try {
    const v = JSON.parse(localStorage.getItem(PREF_KEY) ?? 'null');
    if (v && typeof v.provider === 'string') return v;
  } catch {
    /* ignore */
  }
  return { provider: null, model: null };
}
export function savePreferredProvider(provider: ProviderId, model: string | null) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify({ provider, model }));
  } catch {
    /* ignore */
  }
}

/** /learn/new?enrollment=..&mode=.. creates a session, then opens it. */
export function StartSession() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const enrollmentId = params.get('enrollment');
    const mode = (params.get('mode') ?? 'learn') as Mode;
    if (!enrollmentId) {
      nav('/', { replace: true });
      return;
    }
    const pref = preferredProvider();
    api
      .startSession({ enrollmentId, mode, provider: pref.provider, model: pref.model })
      .then((r) => nav(`/learn/${r.session.id}`, { replace: true, state: { providerError: r.providerError } }))
      .catch((e) => setError(e instanceof ApiError ? e.message : t.common.error));
  }, [nav, params, t]);
  return error ? (
    <div className="alert error" role="alert">
      {error} <Link to="/">{t.nav.dashboard}</Link>
    </div>
  ) : (
    <p role="status" className="typing">
      {t.tutor.thinking}
    </p>
  );
}

export function TutorPage() {
  const { t, lang } = useI18n();
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const location = useLocation();
  const [session, setSession] = useState<SessionView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerError, setProviderError] = useState<TurnResponse['providerError'] | null>((location.state as { providerError?: TurnResponse['providerError'] } | null)?.providerError ?? null);
  const [text, setText] = useState('');
  const [work, setWork] = useState('');
  const [providers, setProviders] = useState<PublicProvider[]>([]);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const lastOp = useRef<(() => Promise<TurnResponse>) | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) return;
    api.session(id).then((r) => setSession(r.session)).catch((e) => setError(e.message));
    api.providers().then((r) => setProviders(r.providers)).catch(() => {});
  }, [id]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    const last = session?.messages.filter((m) => m.role !== 'learner').at(-1);
    if (last && liveRef.current) liveRef.current.textContent = last.content.replace(/[*_#`>$|\\]/g, '').slice(0, 300);
  }, [session?.messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = useCallback(
    async (op: () => Promise<TurnResponse>) => {
      setBusy(true);
      setError(null);
      setProviderError(null);
      lastOp.current = op;
      try {
        const r = await op();
        setSession(r.session);
        if (r.providerError) setProviderError(r.providerError);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : t.common.error);
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  if (error && !session) return <div className="alert error">{error}</div>;
  if (!session) return <p role="status">{t.common.loading}</p>;

  const sid = session.id;
  const act = (action: TutorAction, opts: { text?: string; force?: boolean } = {}) => run(() => api.act(sid, action, opts));
  const openQ = [...session.messages].reverse().find((m) => m.question?.status === 'open')?.question ?? null;
  const diagnosing = session.phase === 'diagnose' && session.messages.some((m) => m.question?.status === 'open');
  const latestNotice = session.notices.at(-1);
  const ended = Boolean(session.endedAt);

  const sendMessage = () => {
    if (!text.trim() || busy) return;
    const msg = text;
    setText('');
    act('message', { text: msg });
  };

  const bookmark = async (m: ChatMessage) => {
    try {
      await api.bookmark({ kind: 'message', refId: m.id, title: `${session.topic}: ${m.content.replace(/[#*$`>]/g, '').slice(0, 60)}` });
      setSaved(new Set(saved).add(m.id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    }
  };

  const switchMode = (mode: Mode) => {
    if (mode === 'exam') return nav(`/exam?enrollment=${session.enrollmentId}`);
    nav(`/learn/new?enrollment=${session.enrollmentId}&mode=${mode}`);
  };

  return (
    <div className="tutor">
      <div className="stack">
        <header className="row spread">
          <div>
            <div className="small muted">
              {subjectLabel(t, session.subject)} · {t.modes[session.mode]}
              {diagnosing && <> · {t.tutor.diagnostic}</>}
            </div>
            <h1 style={{ margin: 0 }} dir="auto">
              {session.topic}
            </h1>
          </div>
          <span className="badge level">{t.levels[session.level]}</span>
        </header>

        {session.provider === 'mock' && <div className="alert info small">{t.tutor.demoNote}</div>}

        {latestNotice && (
          <div className="alert warn" role="status">
            <strong>{t.dash.why} </strong>
            {latestNotice.reason}
            {latestNotice.kind === 'level_suggestion' && latestNotice.suggestedLevel && latestNotice.suggestedLevel !== session.level && (
              <button className="btn small" style={{ marginInlineStart: '0.5rem' }} disabled={busy} onClick={() => run(() => api.setLevel(sid, latestNotice.suggestedLevel as Level))}>
                {fmt(t.tutor.acceptLevel, { level: t.levels[latestNotice.suggestedLevel] })}
              </button>
            )}
            {latestNotice.kind === 'prerequisite_block' && (
              <button className="btn small" style={{ marginInlineStart: '0.5rem' }} disabled={busy} onClick={() => act('next', { force: true })}>
                {t.tutor.blockedForce}
              </button>
            )}
          </div>
        )}

        <div className="chat" aria-label="conversation">
          {session.messages.map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>
              <div className="bubble" dir="auto">
                {m.evaluation && (
                  <div className={`eval ${m.evaluation.verdict}`}>
                    {m.evaluation.verdict === 'correct' ? '✅' : m.evaluation.verdict === 'incorrect' ? '✖' : '◐'} {t.tutor[m.evaluation.verdict]}
                    <span className="small" style={{ fontWeight: 400 }}>
                      {' '}
                      · {t.tutor.checkedBy[m.evaluation.checkedBy]}
                    </span>
                  </div>
                )}
                <Markdown>{m.content}</Markdown>
                {m.question && (
                  <QuestionCard
                    q={m.question}
                    busy={busy || ended}
                    allowHelp={!diagnosing}
                    onSubmit={(answer, confidence, timeMs) => run(() => api.answer(sid, { questionId: m.question!.id, answer, confidence, timeMs }))}
                    onHint={() => run(() => api.hint(sid, m.question!.id))}
                    onReveal={() => run(() => api.reveal(sid, m.question!.id))}
                  />
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="small muted" style={{ marginTop: '0.5rem' }}>
                    📎 {t.tutor.sources}: {m.sources.map((s, i) => `[S${i + 1}] ${s.filename}`).join(', ')}
                  </div>
                )}
              </div>
              {m.role === 'tutor' && (
                <div className="msg-meta">
                  <button className="btn small ghost" onClick={() => bookmark(m)} disabled={saved.has(m.id)} aria-label={t.tutor.bookmark}>
                    {saved.has(m.id) ? `★ ${t.tutor.saved}` : `☆ ${t.tutor.bookmark}`}
                  </button>
                </div>
              )}
            </div>
          ))}
          {busy && (
            <p className="typing" role="status">
              {t.tutor.thinking}
            </p>
          )}
          <div ref={endRef} />
          <div ref={liveRef} className="sr-only" aria-live="polite" />
        </div>

        {providerError && (
          <div className="alert error" role="alert">
            {providerError.message}
            <div className="row" style={{ marginTop: '0.5rem' }}>
              {providerError.retryable && lastOp.current && (
                <button className="btn small" onClick={() => lastOp.current && run(lastOp.current)} disabled={busy}>
                  ↻ {t.tutor.retry}
                </button>
              )}
              {!lastOp.current && (
                <button className="btn small" onClick={() => act('start')} disabled={busy}>
                  ↻ {t.tutor.retry}
                </button>
              )}
              <a className="btn small" href="#provider-select">
                {t.tutor.switchProvider}
              </a>
            </div>
          </div>
        )}
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}

        {!ended && (
          <div className="composer stack">
            <div className="toolbar" role="toolbar" aria-label="tutor actions">
              <button className="btn" onClick={() => openQ && run(() => api.hint(sid, openQ.id))} disabled={busy || !openQ || diagnosing || openQ.hintsShown.length >= openQ.hintsAvailable}>
                💡 {t.tutor.hint}
              </button>
              <button className="btn" onClick={() => act('explain_differently')} disabled={busy || diagnosing}>
                🔄 {t.tutor.explainDifferently}
              </button>
              <button className="btn" onClick={() => act('another_example')} disabled={busy || diagnosing}>
                ➕ {t.tutor.anotherExample}
              </button>
              <button className="btn" onClick={() => act('harder')} disabled={busy || diagnosing}>
                ⬆ {t.tutor.harder}
              </button>
              <button className="btn" onClick={() => act('easier')} disabled={busy || diagnosing}>
                ⬇ {t.tutor.easier}
              </button>
              <button className="btn" onClick={() => act('quiz')} disabled={busy || diagnosing}>
                ❓ {t.tutor.quiz}
              </button>
              <button className="btn" onClick={() => act('next')} disabled={busy || diagnosing}>
                ➡ {t.tutor.next}
              </button>
              <button className="btn" onClick={() => act('summary')} disabled={busy || diagnosing}>
                📝 {t.tutor.summary}
              </button>
            </div>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
            >
              <label htmlFor="chat-input" className="sr-only">
                {t.tutor.typeMessage}
              </label>
              <textarea
                id="chat-input"
                dir="auto"
                style={{ flex: 1 }}
                placeholder={t.tutor.typeMessage}
                value={text}
                maxLength={4000}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <button className="btn primary" type="submit" disabled={busy || !text.trim()}>
                {t.tutor.send}
              </button>
            </form>
          </div>
        )}
      </div>

      <aside className="side-panel" aria-label="lesson tools">
        {session.plan.length > 0 && (
          <section className="card">
            <h2>{t.tutor.plan}</h2>
            <ol className="plan">
              {session.plan.map((c) => (
                <li key={c.name} className={c.status} aria-current={c.status === 'current' ? 'step' : undefined} dir="auto">
                  {c.name}
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="card stack">
          <div>
            <h2>{t.tutor.difficulty}</h2>
            <div className="diff" role="meter" aria-valuemin={1} aria-valuemax={5} aria-valuenow={session.workingDifficulty} aria-label={t.tutor.difficulty}>
              {[1, 2, 3, 4, 5].map((d) => (
                <span key={d} className={d <= session.workingDifficulty ? 'on' : ''} />
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="level-select">{t.tutor.level}</label>
            <select id="level-select" value={session.level} disabled={busy || diagnosing} onChange={(e) => run(() => api.setLevel(sid, e.target.value as Level))}>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t.levels[l]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="mode-select">{t.tutor.mode}</label>
            <select id="mode-select" value={session.mode} onChange={(e) => switchMode(e.target.value as Mode)}>
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {t.modes[m]}
                </option>
              ))}
            </select>
          </div>
          <div className="field" id="provider-select">
            <label htmlFor="prov">{t.tutor.provider}</label>
            <select
              id="prov"
              value={`${session.provider}|${session.model}`}
              disabled={busy}
              onChange={(e) => {
                const [p, m] = e.target.value.split('|') as [ProviderId, string];
                savePreferredProvider(p, m);
                run(() => api.switchProvider(sid, p, m));
              }}
            >
              {!providers.some((p) => p.id === session.provider && p.models.includes(session.model)) && (
                <option value={`${session.provider}|${session.model}`}>
                  {session.provider} · {session.model}
                </option>
              )}
              {providers.flatMap((p) =>
                p.models.map((m) => (
                  <option key={p.id + m} value={`${p.id}|${m}`}>
                    {p.label} · {m}
                  </option>
                )),
              )}
            </select>
          </div>
        </section>

        <section className="card stack">
          <h2>{t.tutor.workspace}</h2>
          <p className="small muted">{t.tutor.workspaceHelp}</p>
          <label htmlFor="work" className="sr-only">
            {t.tutor.workspace}
          </label>
          <textarea id="work" dir="auto" rows={6} style={{ fontFamily: 'var(--mono)' }} value={work} onChange={(e) => setWork(e.target.value)} />
          <button
            className="btn"
            disabled={busy || !work.trim() || ended}
            onClick={() => {
              act('message', { text: `${t.tutor.workingPrefix}\n\n${work}` });
            }}
          >
            ✔ {t.tutor.checkWork}
          </button>
        </section>

        <div className="row">
          {!ended && (
            <button
              className="btn small"
              onClick={async () => {
                await api.endSession(sid);
                nav('/');
              }}
            >
              {t.tutor.endSession}
            </button>
          )}
          <button className="btn small" onClick={() => switchMode(session.mode)}>
            {t.tutor.newSession}
          </button>
        </div>
        <p className="small muted" lang={lang}>
          {session.provider} · {session.model}
        </p>
      </aside>
    </div>
  );
}
