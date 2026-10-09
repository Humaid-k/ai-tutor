import { useEffect, useState } from 'react';
import type { ProgressSummary } from '../../../shared/src/types';
import { api } from '../api';
import { BarChart, LinePlot } from '../components/Charts';
import { useI18n } from '../i18n';
import { formatDate, subjectLabel } from '../labels';

export function ProgressPage() {
  const { t, lang } = useI18n();
  const [p, setP] = useState<ProgressSummary | null>(null);
  const [events, setEvents] = useState<Awaited<ReturnType<typeof api.adaptEvents>>['events']>([]);
  useEffect(() => {
    api.progress().then((r) => setP(r.progress));
    api.adaptEvents().then((r) => setEvents(r.events));
  }, []);
  if (!p) return <p role="status">{t.common.loading}</p>;
  const acc = p.totals.attempts ? Math.round(((p.totals.correct + p.totals.partial * 0.5) / p.totals.attempts) * 100) : 0;

  return (
    <div className="stack">
      <h1>{t.progress.title}</h1>
      <div className="grid grid-3">
        <div className="card stat">
          <div className="num">{p.totals.attempts}</div>
          <div className="muted">{t.progress.attempts}</div>
        </div>
        <div className="card stat">
          <div className="num">{acc}%</div>
          <div className="muted">{t.progress.accuracy}</div>
        </div>
        <div className="card stat">
          <div className="num">{p.totals.hintsUsed}</div>
          <div className="muted">{t.progress.hints}</div>
        </div>
        <div className="card stat">
          <div className="num">{p.totals.minutes}</div>
          <div className="muted">{t.progress.minutes}</div>
        </div>
      </div>

      {p.totals.attempts === 0 ? (
        <p className="muted">{t.progress.noData}</p>
      ) : (
        <section className="card">
          <h2>{t.progress.accuracyChart}</h2>
          {p.accuracyByDay.length > 1 ? (
            <LinePlot points={p.accuracyByDay.map((d, i) => ({ x: i + 1, y: Math.round(d.accuracy * 100) }))} yMin={0} yMax={100} ariaLabel={t.progress.accuracyChart} />
          ) : (
            <BarChart labels={p.accuracyByDay.map((d) => d.day.slice(5))} values={p.accuracyByDay.map((d) => Math.round(d.accuracy * 100))} max={100} />
          )}
        </section>
      )}

      {p.concepts.length > 0 && (
        <section className="card">
          <h2>{t.progress.concepts}</h2>
          <p className="small muted">{t.bandNote}</p>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>{t.onboarding.topic}</th>
                  <th>{t.tutor.concept}</th>
                  <th>{t.dash.level}</th>
                  <th>✓</th>
                  <th>💡</th>
                </tr>
              </thead>
              <tbody>
                {p.concepts.map((c) => (
                  <tr key={c.subject + c.topic + c.concept}>
                    <td dir="auto">
                      {subjectLabel(t, c.subject)} · {c.topic}
                    </td>
                    <td dir="auto">{c.concept}</td>
                    <td>
                      <span className={`badge band-${c.band}`}>{t.bands[c.band]}</span>
                    </td>
                    <td>
                      {c.correct}/{c.attempts}
                    </td>
                    <td>{c.hintsUsed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {p.misconceptions.length > 0 && (
        <section className="card">
          <h2>{t.progress.misconceptions}</h2>
          <ul>
            {p.misconceptions.map((m, i) => (
              <li key={i} dir="auto">
                {m.description} <span className="muted small">×{m.count}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {events.length > 0 && (
        <section className="card">
          <h2>{t.progress.events}</h2>
          <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {events.slice(0, 15).map((e) => (
              <li key={e.id}>
                <div className="small muted">
                  {formatDate(e.created_at, lang)} · {e.topic}
                  {e.from_value && e.to_value ? ` · ${e.from_value} → ${e.to_value}` : ''}
                </div>
                <div>{e.reason}</div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
