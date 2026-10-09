import { useEffect, useRef, useState } from 'react';
import { SUBJECTS } from '../../../shared/src/types';
import { api, ApiError } from '../api';
import { fmt, useI18n } from '../i18n';
import { formatDate, subjectLabel } from '../labels';

export function DocumentsPage() {
  const { t, lang } = useI18n();
  const [docs, setDocs] = useState<Awaited<ReturnType<typeof api.documents>>['documents'] | null>(null);
  const [subject, setSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = () => api.documents().then((r) => setDocs(r.documents));
  useEffect(() => {
    load();
  }, []);

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.upload(file, subject || null);
      setMsg({ kind: 'ok', text: `${r.document.filename}: ${fmt(t.docs.chunks, { n: r.document.chunks })}` });
      if (fileRef.current) fileRef.current.value = '';
      load();
    } catch (err) {
      setMsg({ kind: 'error', text: err instanceof ApiError ? err.message : t.common.error });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <h1>{t.docs.title}</h1>
      <p className="muted">{t.docs.help}</p>
      <form className="card stack" onSubmit={upload} style={{ maxWidth: 560 }}>
        <div className="field">
          <label htmlFor="file">PDF / TXT / MD</label>
          <input id="file" ref={fileRef} type="file" accept=".pdf,.txt,.md,.markdown,text/plain,application/pdf,text/markdown" required />
        </div>
        <div className="field">
          <label htmlFor="doc-subj">{t.docs.subject}</label>
          <select id="doc-subj" value={subject} onChange={(e) => setSubject(e.target.value)}>
            <option value="">—</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>
                {subjectLabel(t, s)}
              </option>
            ))}
          </select>
        </div>
        <p className="small muted">{t.docs.privacy}</p>
        {msg && (
          <div className={`alert ${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>
            {msg.text}
          </div>
        )}
        <button className="btn primary" disabled={busy}>
          ⬆ {t.docs.upload}
        </button>
      </form>
      <section className="card">
        {docs === null ? (
          <p>{t.common.loading}</p>
        ) : docs.length === 0 ? (
          <p className="muted">{t.docs.none}</p>
        ) : (
          <ul className="stack" style={{ listStyle: 'none', padding: 0 }}>
            {docs.map((d) => (
              <li key={d.id} className="row spread">
                <span dir="auto">
                  📄 {d.filename} <span className="small muted">· {d.subject ? subjectLabel(t, d.subject) : '—'} · {formatDate(d.createdAt, lang)}</span>
                </span>
                <button
                  className="btn small ghost danger"
                  onClick={async () => {
                    await api.deleteDocument(d.id);
                    load();
                  }}
                >
                  {t.common.delete}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
