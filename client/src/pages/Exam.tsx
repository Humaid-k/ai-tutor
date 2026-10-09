import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LEVELS, type Enrollment, type ExamView, type Level } from '../../../shared/src/types';
import { api, ApiError } from '../api';
import { BarChart } from '../components/Charts';
import { Markdown } from '../components/Markdown';
import { AnswerInput } from '../components/QuestionCard';
import { useI18n } from '../i18n';
import { formatDate, subjectLabel } from '../labels';
import { preferredProvider } from './Tutor';

export function ExamPage() {
  const { id } = useParams<{ id: string }>();
  return id ? <ExamRunner key={id} id={id} /> : <ExamSetup />;
}

function ExamSetup() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [enrollmentId, setEnrollmentId] = useState(params.get('enrollment') ?? '');
  const [count, setCount] = useState(5);
  const [minutes, setMinutes] = useState(15);
  const [level, setLevel] = useState<Level | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previous, setPrevious] = useState<Awaited<ReturnType<typeof api.exams>>['exams']>([]);

  useEffect(() => {
    api.enrollments().then((r) => {
      setEnrollments(r.enrollments);
      if (!enrollmentId && r.enrollments[0]) setEnrollmentId(r.enrollments[0].id);
    });
    api.exams().then((r) => setPrevious(r.exams));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.createExam({ enrollmentId, questionCount: count, durationMin: minutes, level: level || undefined, provider: preferredProvider().provider });
      nav(`/exam/${r.exam.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <h1>{t.exam.title}</h1>
      <section className="card stack" style={{ maxWidth: 560 }}>
        <h2>{t.exam.setup}</h2>
        <div className="field">
          <label htmlFor="ex-subj">{t.onboarding.subject}</label>
          <select id="ex-subj" value={enrollmentId} onChange={(e) => setEnrollmentId(e.target.value)}>
            {enrollments.map((e) => (
              <option key={e.id} value={e.id}>
                {subjectLabel(t, e.subject)} — {e.topic}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-3">
          <div className="field">
            <label htmlFor="ex-n">{t.exam.questions}</label>
            <input id="ex-n" type="number" min={1} max={20} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </div>
          <div className="field">
            <label htmlFor="ex-min">{t.exam.duration}</label>
            <input id="ex-min" type="number" min={1} max={180} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </div>
          <div className="field">
            <label htmlFor="ex-lvl">{t.tutor.level}</label>
            <select id="ex-lvl" value={level} onChange={(e) => setLevel(e.target.value as Level | '')}>
              <option value="">—</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t.levels[l]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}
        <button className="btn primary" onClick={start} disabled={busy || !enrollmentId}>
          {busy ? t.exam.generating : t.exam.start}
        </button>
      </section>
      {previous.length > 0 && (
        <section className="card">
          <h2>{t.exam.previous}</h2>
          <ul>
            {previous.map((x) => (
              <li key={x.id}>
                <Link to={`/exam/${x.id}`}>
                  {x.topic} · {formatDate(x.started_at, lang)} {x.percent !== null ? `· ${x.percent}%` : ''}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ExamRunner({ id }: { id: string }) {
  const { t } = useI18n();
  const [exam, setExam] = useState<ExamView | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitted = useRef(false);

  useEffect(() => {
    api.exam(id).then((r) => setExam(r.exam)).catch((e) => setError(e.message));
  }, [id]);

  const submit = async (auto = false) => {
    if (!exam || submitted.current) return;
    if (!auto && !confirm(t.exam.confirmSubmit)) return;
    submitted.current = true;
    setBusy(true);
    try {
      const r = await api.submitExam(exam.id, answers);
      setExam(r.exam);
    } catch (e) {
      submitted.current = false;
      setError(e instanceof ApiError ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!exam || exam.submittedAt) return;
    const deadline = Date.parse(exam.startedAt) + exam.durationSec * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) submit(true);
    };
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, [exam?.id, exam?.submittedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !exam) return <div className="alert error">{error}</div>;
  if (!exam) return <p role="status">{t.common.loading}</p>;
  const report = exam.report;

  return (
    <div className="stack">
      <div className="row spread">
        <h1 style={{ margin: 0 }}>
          {t.exam.title}: {exam.topic}
        </h1>
        {!report && remaining !== null && (
          <div className={`timer ${remaining < 60 ? 'low' : ''}`} role="timer" aria-live={remaining < 60 ? 'assertive' : 'off'}>
            {t.exam.timeLeft}: {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
          </div>
        )}
      </div>
      {remaining === 0 && !report && <div className="alert warn">{t.exam.timeUp}</div>}
      {error && <div className="alert error">{error}</div>}

      {report && (
        <section className="card stack" aria-labelledby="rep-h">
          <h2 id="rep-h">{t.exam.report}</h2>
          <div className="grid grid-3">
            <div className="stat">
              <div className="num">{report.percent}%</div>
              <div className="muted">
                {t.exam.score}: {report.score} / {report.maxScore}
              </div>
            </div>
            <div className="stat">
              <div className="num">
                {Math.floor(report.timeTakenSec / 60)}:{String(report.timeTakenSec % 60).padStart(2, '0')}
              </div>
              <div className="muted">{t.exam.time}</div>
            </div>
          </div>
          <BarChart labels={report.perQuestion.map((_, i) => `Q${i + 1}`)} values={report.perQuestion.map((p) => p.score)} max={1} />
          {report.strengths.length > 0 && (
            <p>
              <strong>{t.exam.strengths}:</strong> {report.strengths.join(', ')}
            </p>
          )}
          {report.weaknesses.length > 0 && (
            <p>
              <strong>{t.exam.weaknesses}:</strong> {report.weaknesses.join(', ')}
            </p>
          )}
        </section>
      )}

      <ol className="stack" style={{ paddingInlineStart: '1.2rem' }}>
        {exam.questions.map((q, i) => {
          const res = report?.perQuestion.find((p) => p.questionId === q.id);
          return (
            <li key={q.id} className="card">
              <div className="small muted">
                {q.concept} · {t.tutor.difficulty} {q.difficulty}/5
              </div>
              <Markdown>{q.prompt}</Markdown>
              {!report ? (
                <AnswerInput q={q} value={answers[q.id] ?? ''} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} disabled={busy} />
              ) : (
                res && (
                  <>
                    <div className={`eval ${res.verdict}`}>
                      {t.tutor[res.verdict]} ({res.score})
                    </div>
                    <p className="small">{res.feedback}</p>
                    <details className="solution">
                      <summary>{t.tutor.solution}</summary>
                      <Markdown>{res.solution}</Markdown>
                    </details>
                  </>
                )
              )}
              {i === 0 && !report && <span className="sr-only">{`${exam.questions.length} questions`}</span>}
            </li>
          );
        })}
      </ol>
      {!report && (
        <button className="btn primary" onClick={() => submit(false)} disabled={busy}>
          {t.exam.submit} ({Object.values(answers).filter((a) => a.trim()).length}/{exam.questions.length})
        </button>
      )}
    </div>
  );
}
