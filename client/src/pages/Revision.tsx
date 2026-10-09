import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Enrollment, Flashcard } from '../../../shared/src/types';
import { api } from '../api';
import { Markdown } from '../components/Markdown';
import { fmt, useI18n } from '../i18n';
import { formatDuration } from '../labels';

export function RevisionPage() {
  const { t, lang } = useI18n();
  const [due, setDue] = useState<Flashcard[] | null>(null);
  const [all, setAll] = useState<Flashcard[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');

  const load = () => {
    api.flashcards(true).then((r) => setDue(r.flashcards));
    api.flashcards(false).then((r) => setAll(r.flashcards));
  };
  useEffect(() => {
    load();
    api.enrollments().then((r) => setEnrollments(r.enrollments));
  }, []);

  const card = due?.[0];
  const grade = async (quality: number) => {
    if (!card) return;
    const r = await api.reviewFlashcard(card.id, quality);
    setLast(fmt(t.revision.nextIn, { d: formatDuration(r.intervalDays, lang) }));
    setFlipped(false);
    setDue((d) => (d ?? []).slice(1));
  };

  return (
    <div className="stack">
      <h1>{t.revision.title}</h1>
      <section className="card stack" aria-labelledby="due-h">
        <div className="row spread">
          <h2 id="due-h" style={{ margin: 0 }}>
            {t.revision.due} ({due?.length ?? 0})
          </h2>
          {last && <span className="small muted">{last}</span>}
        </div>
        {due === null ? (
          <p>{t.common.loading}</p>
        ) : !card ? (
          <p className="muted">{t.revision.none}</p>
        ) : (
          <>
            <div className="card flashcard" aria-live="polite" dir="auto">
              <div>
                <div className="small muted">{card.topic}</div>
                <Markdown>{flipped ? card.back : card.front}</Markdown>
              </div>
            </div>
            {!flipped ? (
              <button className="btn primary" onClick={() => setFlipped(true)} autoFocus>
                {t.revision.show}
              </button>
            ) : (
              <div className="row" role="group" aria-label="grade">
                <button className="btn danger" onClick={() => grade(1)}>
                  {t.revision.again}
                </button>
                <button className="btn" onClick={() => grade(3)}>
                  {t.revision.hard}
                </button>
                <button className="btn primary" onClick={() => grade(4)}>
                  {t.revision.good}
                </button>
                <button className="btn" onClick={() => grade(5)}>
                  {t.revision.easy}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {enrollments.length > 0 && (
        <section className="card">
          <h2>{t.revision.startSession}</h2>
          <div className="row">
            {enrollments.map((e) => (
              <Link key={e.id} className="btn" to={`/learn/new?enrollment=${e.id}&mode=revision`}>
                {e.topic}
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="card stack">
        <h2>{t.revision.add}</h2>
        <form
          className="grid grid-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const en = enrollments[0];
            await api.addFlashcard({ subject: en?.subject ?? 'general_knowledge', topic: en?.topic ?? 'General', front, back });
            setFront('');
            setBack('');
            load();
          }}
        >
          <div className="field">
            <label htmlFor="fc-front">{t.revision.front}</label>
            <input id="fc-front" type="text" dir="auto" required value={front} onChange={(e) => setFront(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="fc-back">{t.revision.back}</label>
            <input id="fc-back" type="text" dir="auto" required value={back} onChange={(e) => setBack(e.target.value)} />
          </div>
          <button className="btn" type="submit">
            + {t.revision.add}
          </button>
        </form>
      </section>

      {all.length > 0 && (
        <section className="card">
          <h2>
            {t.revision.all} ({all.length})
          </h2>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <tbody>
                {all.map((c) => (
                  <tr key={c.id}>
                    <td dir="auto">{c.front}</td>
                    <td dir="auto">{c.back}</td>
                    <td className="small muted">{new Date(c.dueAt).toLocaleDateString(lang)}</td>
                    <td>
                      <button
                        className="btn small ghost"
                        aria-label={t.common.delete}
                        onClick={async () => {
                          await api.deleteFlashcard(c.id);
                          load();
                        }}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
