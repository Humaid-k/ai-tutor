import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LEVELS, MODES, type Enrollment, type Level, type Mode, type ProgressSummary } from '../../../shared/src/types';
import { api, ApiError } from '../api';
import { useAuth } from '../App';
import { fmt, useI18n } from '../i18n';
import { subjectLabel } from '../labels';

export function Dashboard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const nav = useNavigate();
  const [enrollments, setEnrollments] = useState<Enrollment[] | null>(null);
  const [progress, setProgress] = useState<ProgressSummary | null>(null);
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    api.enrollments().then((r) => setEnrollments(r.enrollments)).catch((e) => setError(e.message));
    api.progress().then((r) => setProgress(r.progress)).catch(() => {});
  };
  useEffect(load, []);

  const start = (e: Enrollment) => {
    const mode = modes[e.id] ?? 'learn';
    if (mode === 'exam') return nav(`/exam?enrollment=${e.id}`);
    nav(`/learn/new?enrollment=${e.id}&mode=${mode}`);
  };

  const changeLevel = async (e: Enrollment, level: Level) => {
    try {
      await api.updateEnrollment(e.id, { level });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    }
  };

  return (
    <div className="stack" style={{ gap: '1.25rem' }}>
      <div className="row spread">
        <h1 style={{ margin: 0 }}>{user?.displayName ? fmt(t.dash.helloName, { name: user.displayName }) : t.dash.hello}</h1>
        <Link className="btn primary" to="/onboarding">
          + {t.dash.addSubject}
        </Link>
      </div>
      {error && (
        <div className="alert error" role="alert">
          {error}
        </div>
      )}

      {progress && progress.recommendations.length > 0 && (
        <section className="card" aria-labelledby="rec-h">
          <h2 id="rec-h">{t.dash.recommended}</h2>
          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {progress.recommendations.slice(0, 4).map((r, i) => (
              <li key={i} className="row spread" style={{ borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                <div>
                  <strong>
                    {r.kind === 'revise_flashcards' ? t.nav.revision : r.topic ? `${r.topic}${r.concept ? ` — ${r.concept}` : ''}` : t.dash.addSubject}
                  </strong>
                  <div className="small muted">{r.reason}</div>
                </div>
                {r.kind === 'revise_flashcards' ? (
                  <Link className="btn small" to="/revision">
                    {t.revision.title}
                  </Link>
                ) : r.enrollmentId ? (
                  <Link className="btn small" to={`/learn/new?enrollment=${r.enrollmentId}&mode=${r.kind === 'review' ? 'revision' : 'learn'}`}>
                    {r.kind === 'review' ? t.dash.review : t.dash.continue}
                  </Link>
                ) : (
                  <Link className="btn small" to="/onboarding">
                    {t.dash.addSubject}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="subj-h">
        <h2 id="subj-h">{t.dash.subjects}</h2>
        {enrollments === null ? (
          <p role="status">{t.common.loading}</p>
        ) : enrollments.length === 0 ? (
          <p className="muted">{t.dash.noSubjects}</p>
        ) : (
          <div className="grid grid-2">
            {enrollments.map((e) => (
              <article key={e.id} className="card stack" style={{ marginTop: 0 }}>
                <div className="row spread">
                  <div>
                    <div className="small muted">{subjectLabel(t, e.subject)}</div>
                    <h3 style={{ margin: 0 }} dir="auto">
                      {e.topic}
                    </h3>
                  </div>
                  <span className={`badge band-${e.masteryBand}`} title={t.bandNote}>
                    {t.bands[e.masteryBand ?? 'not_started']}
                  </span>
                </div>
                <div className="row">
                  <label htmlFor={`lvl-${e.id}`} className="small">
                    {t.dash.level}
                  </label>
                  <select id={`lvl-${e.id}`} value={e.level} onChange={(ev) => changeLevel(e, ev.target.value as Level)} style={{ width: 'auto' }}>
                    {LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {t.levels[l]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="row">
                  <label htmlFor={`mode-${e.id}`} className="sr-only">
                    {t.dash.chooseMode}
                  </label>
                  <select
                    id={`mode-${e.id}`}
                    value={modes[e.id] ?? 'learn'}
                    onChange={(ev) => setModes({ ...modes, [e.id]: ev.target.value as Mode })}
                    style={{ width: 'auto', flex: 1 }}
                    title={t.modeDesc[modes[e.id] ?? 'learn']}
                  >
                    {MODES.map((m) => (
                      <option key={m} value={m}>
                        {t.modes[m]} — {t.modeDesc[m]}
                      </option>
                    ))}
                  </select>
                  <button className="btn primary" onClick={() => start(e)}>
                    {t.dash.start}
                  </button>
                </div>
                <button
                  className="btn small ghost danger"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={async () => {
                    if (confirm(`${t.dash.remove}: ${e.topic}?`)) {
                      await api.deleteEnrollment(e.id);
                      load();
                    }
                  }}
                >
                  {t.dash.remove}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {progress && progress.dueFlashcards > 0 && (
        <Link to="/revision" className="alert info" style={{ textDecoration: 'none' }}>
          🗂 {fmt(t.dash.due, { n: progress.dueFlashcards })}
        </Link>
      )}
    </div>
  );
}
