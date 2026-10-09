import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { Markdown } from '../components/Markdown';
import { useI18n } from '../i18n';
import { formatDate, subjectLabel } from '../labels';

export function HistoryPage() {
  const { t, lang } = useI18n();
  const [sessions, setSessions] = useState<Awaited<ReturnType<typeof api.sessions>>['sessions'] | null>(null);
  const [bookmarks, setBookmarks] = useState<Awaited<ReturnType<typeof api.bookmarks>>['bookmarks']>([]);
  const load = () => {
    api.sessions().then((r) => setSessions(r.sessions));
    api.bookmarks().then((r) => setBookmarks(r.bookmarks));
  };
  useEffect(load, []);

  return (
    <div className="stack">
      <h1>{t.history.title}</h1>
      <section className="card">
        <h2>{t.history.bookmarks}</h2>
        {bookmarks.length === 0 ? (
          <p className="muted">{t.history.none}</p>
        ) : (
          <div className="stack">
            {bookmarks.map((b) => (
              <details key={b.id} className="card" style={{ marginTop: 0 }}>
                <summary dir="auto">
                  <strong>{b.title}</strong> <span className="small muted">{formatDate(b.createdAt, lang)}</span>
                </summary>
                {b.content && <Markdown>{b.content}</Markdown>}
                <div className="row">
                  {b.sessionId && (
                    <Link className="btn small" to={`/learn/${b.sessionId}`}>
                      {t.history.open}
                    </Link>
                  )}
                  <button
                    className="btn small ghost danger"
                    onClick={async () => {
                      await api.deleteBookmark(b.id);
                      load();
                    }}
                  >
                    {t.common.delete}
                  </button>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
      <section className="card">
        <h2>{t.history.sessions}</h2>
        {sessions === null ? (
          <p>{t.common.loading}</p>
        ) : sessions.length === 0 ? (
          <p className="muted">{t.history.none}</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="small">{formatDate(s.started_at, lang)}</td>
                    <td dir="auto">
                      {subjectLabel(t, s.subject)} · {s.topic}
                    </td>
                    <td>{t.modes[s.mode]}</td>
                    <td>{t.levels[s.level]}</td>
                    <td className="small muted">{Math.round(s.active_seconds / 60)} min</td>
                    <td>
                      <Link className="btn small" to={`/learn/${s.id}`}>
                        {t.history.open}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
