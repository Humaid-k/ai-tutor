import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TEACHING_STYLES, type TeachingStyle } from '../../../shared/src/types';
import { api, ApiError } from '../api';
import { useAuth } from '../App';
import { SubjectForm, type SubjectChoice } from '../components/SubjectForm';
import { fmt, useI18n } from '../i18n';

const TEACHING_LANGUAGES = ['Arabic', 'English', 'French', 'Spanish', 'German', 'Turkish', 'Urdu', 'Chinese', 'Hindi', 'Indonesian'];

export function Onboarding() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  const firstTime = !user?.onboarded;
  const [step, setStep] = useState(firstTime ? 1 : 2);
  const [name, setName] = useState(user?.displayName ?? '');
  const [teachingLanguage, setTeachingLanguage] = useState(user?.teachingLanguage ?? 'English');
  const [style, setStyle] = useState<TeachingStyle>(user?.teachingStyle ?? 'step_by_step');
  const [minutes, setMinutes] = useState(user?.sessionMinutes ?? 30);
  const [subject, setSubject] = useState<SubjectChoice>({ subject: 'mathematics', topic: '', level: 'beginner', goals: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const e = await api.enroll({ subject: subject.subject || 'custom', topic: subject.topic, level: subject.level, goals: subject.goals || null });
      if (firstTime) {
        const r = await api.updateProfile({ displayName: name || null, teachingLanguage, teachingStyle: style, sessionMinutes: minutes, onboarded: true });
        setUser(r.user);
      }
      nav(`/learn/new?enrollment=${e.enrollment.id}&mode=learn`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  const total = firstTime ? 2 : 1;
  return (
    <div className={firstTime ? 'center-page' : ''}>
      <div className="card" style={{ maxWidth: 720, width: '100%' }}>
        <h1>{firstTime ? t.onboarding.title : t.dash.addSubject}</h1>
        {firstTime && (
          <>
            <p className="muted small">{fmt(t.onboarding.step, { n: step, total })}</p>
            <div className="stepper" aria-hidden>
              {Array.from({ length: total }, (_, i) => (
                <span key={i} className={i < step ? 'on' : ''} />
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <div className="stack">
            <div className="field">
              <label htmlFor="name">{t.onboarding.name}</label>
              <input id="name" type="text" maxLength={60} dir="auto" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="tlang">{t.onboarding.language}</label>
              <input id="tlang" type="text" list="tlangs" value={teachingLanguage} onChange={(e) => setTeachingLanguage(e.target.value)} />
              <datalist id="tlangs">
                {TEACHING_LANGUAGES.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </div>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 600, marginBottom: '0.4rem' }}>{t.onboarding.style}</legend>
              <div className="choice-grid">
                {TEACHING_STYLES.map((s) => (
                  <button key={s} type="button" className="choice" aria-pressed={style === s} onClick={() => setStyle(s)}>
                    {t.styles[s]}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="field" style={{ maxWidth: 200 }}>
              <label htmlFor="minutes">{t.onboarding.minutes}</label>
              <input id="minutes" type="number" min={5} max={180} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
            </div>
            <div className="row">
              <button className="btn primary" onClick={() => setStep(2)} disabled={teachingLanguage.trim().length < 2}>
                {t.onboarding.next}
              </button>
            </div>
          </div>
        )}
        {step === 2 && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              finish();
            }}
          >
            <SubjectForm value={subject} onChange={setSubject} />
            {error && (
              <div className="alert error" role="alert">
                {error}
              </div>
            )}
            <div className="row">
              {firstTime && (
                <button type="button" className="btn" onClick={() => setStep(1)}>
                  {t.onboarding.back}
                </button>
              )}
              <button className="btn primary" type="submit" disabled={busy || subject.topic.trim().length < 2 || subject.subject.trim().length < 2}>
                {t.onboarding.finish}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
