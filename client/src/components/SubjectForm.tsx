import { useEffect, useState } from 'react';
import { LEVELS, SUBJECTS, type Level } from '../../../shared/src/types';
import { api } from '../api';
import { useI18n } from '../i18n';

export interface SubjectChoice {
  subject: string;
  topic: string;
  level: Level;
  goals: string;
}

export function SubjectForm({ value, onChange }: { value: SubjectChoice; onChange: (v: SubjectChoice) => void }) {
  const { t } = useI18n();
  const [samples, setSamples] = useState<{ subject: string; topic: string; level: Level; language: string }[]>([]);
  const preset = (SUBJECTS as readonly string[]).includes(value.subject) ? value.subject : 'custom';
  const [custom, setCustom] = useState(preset === 'custom' ? value.subject : '');
  useEffect(() => {
    api.catalog().then((r) => setSamples(r.samples)).catch(() => {});
  }, []);

  return (
    <div className="stack">
      <div className="field">
        <label htmlFor="subject">{t.onboarding.subject}</label>
        <select
          id="subject"
          value={preset}
          onChange={(e) => onChange({ ...value, subject: e.target.value === 'custom' ? custom || '' : e.target.value })}
        >
          {SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {t.subjects[s]}
            </option>
          ))}
        </select>
      </div>
      {preset === 'custom' && (
        <div className="field">
          <label htmlFor="custom-subject">{t.onboarding.customSubject}</label>
          <input
            id="custom-subject"
            type="text"
            value={custom}
            onChange={(e) => {
              setCustom(e.target.value);
              onChange({ ...value, subject: e.target.value });
            }}
          />
        </div>
      )}
      <div className="field">
        <label htmlFor="topic">{t.onboarding.topic}</label>
        <input id="topic" type="text" required dir="auto" placeholder={t.onboarding.topicPlaceholder} value={value.topic} onChange={(e) => onChange({ ...value, topic: e.target.value })} />
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 600, marginBottom: '0.4rem' }}>{t.onboarding.level}</legend>
        <div className="choice-grid">
          {LEVELS.map((l) => (
            <button key={l} type="button" className="choice" aria-pressed={value.level === l} onClick={() => onChange({ ...value, level: l })}>
              <strong>{t.levels[l]}</strong>
              <small>{t.levelDesc[l]}</small>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="goals">{t.onboarding.goals}</label>
        <input id="goals" type="text" dir="auto" placeholder={t.onboarding.goalsPlaceholder} value={value.goals} onChange={(e) => onChange({ ...value, goals: e.target.value })} />
      </div>
      {samples.length > 0 && (
        <div className="alert info small">
          <strong>{t.onboarding.samplesTitle}</strong>
          <div className="row" style={{ marginTop: '0.4rem' }}>
            {samples.map((s) => (
              <button
                key={s.topic + s.language}
                type="button"
                className="btn small"
                onClick={() => onChange({ ...value, subject: s.subject, topic: s.topic, level: s.level })}
              >
                {s.topic} · {t.levels[s.level]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
