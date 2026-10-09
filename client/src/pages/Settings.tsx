import { useEffect, useState } from 'react';
import { TEACHING_STYLES, type ProviderId, type TeachingStyle } from '../../../shared/src/types';
import { api, ApiError, type PublicProvider } from '../api';
import { useAuth } from '../App';
import { useI18n } from '../i18n';
import { preferredProvider, savePreferredProvider } from './Tutor';

export function SettingsPage() {
  const { t } = useI18n();
  const { user, setUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [teachingLanguage, setTeachingLanguage] = useState(user?.teachingLanguage ?? 'English');
  const [style, setStyle] = useState<TeachingStyle>(user?.teachingStyle ?? 'step_by_step');
  const [minutes, setMinutes] = useState(user?.sessionMinutes ?? 30);
  const [uiLanguage, setUiLanguage] = useState(user?.uiLanguage ?? 'en');
  const [providers, setProviders] = useState<PublicProvider[]>([]);
  const [pref, setPref] = useState(preferredProvider());
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    api.providers().then((r) => setProviders(r.providers));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await api.updateProfile({ displayName: displayName || null, teachingLanguage, teachingStyle: style, sessionMinutes: minutes, uiLanguage });
      setUser(r.user);
      if (pref.provider) savePreferredProvider(pref.provider, pref.model);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const exportData = async () => {
    const data = await api.exportData();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'my-learning-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const current = providers.find((p) => p.id === pref.provider);

  return (
    <div className="stack">
      <h1>{t.settings.title}</h1>
      <form className="card stack" onSubmit={save} style={{ maxWidth: 640 }}>
        <h2>{t.settings.profile}</h2>
        <div className="field">
          <label htmlFor="s-name">{t.onboarding.name}</label>
          <input id="s-name" type="text" dir="auto" maxLength={60} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="s-ui">{t.settings.uiLanguage}</label>
            <select id="s-ui" value={uiLanguage} onChange={(e) => setUiLanguage(e.target.value as 'en' | 'ar')}>
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-tl">{t.onboarding.language}</label>
            <input id="s-tl" type="text" value={teachingLanguage} onChange={(e) => setTeachingLanguage(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="s-style">{t.onboarding.style}</label>
            <select id="s-style" value={style} onChange={(e) => setStyle(e.target.value as TeachingStyle)}>
              {TEACHING_STYLES.map((s) => (
                <option key={s} value={s}>
                  {t.styles[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-min">{t.onboarding.minutes}</label>
            <input id="s-min" type="number" min={5} max={180} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </div>
        </div>
        <h2>{t.settings.provider}</h2>
        <div className="grid grid-2">
          <div className="field">
            <label htmlFor="s-prov">{t.tutor.provider}</label>
            <select id="s-prov" value={pref.provider ?? ''} onChange={(e) => setPref({ provider: (e.target.value || null) as ProviderId | null, model: null })}>
              <option value="">—</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          {current && (
            <div className="field">
              <label htmlFor="s-model">{t.settings.model}</label>
              <select id="s-model" value={pref.model ?? current.defaultModel} onChange={(e) => setPref({ ...pref, model: e.target.value })}>
                {current.models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        {current && <p className="small muted">{current.notes}</p>}
        <p className="small muted">
          {t.settings.providerNote} {t.settings.thirdParty}
        </p>
        {error && <div className="alert error">{error}</div>}
        <div className="row">
          <button className="btn primary" type="submit">
            {t.settings.save}
          </button>
          {saved && <span role="status">{t.settings.saved}</span>}
        </div>
      </form>

      <section className="card stack" style={{ maxWidth: 640 }}>
        <h2>{t.settings.privacy}</h2>
        <p className="small muted">{t.auth.privacyNote}</p>
        <div className="row">
          <button className="btn" onClick={exportData}>
            ⬇ {t.settings.export}
          </button>
          <button className="btn danger" onClick={() => setShowDelete(true)}>
            {t.settings.delete}
          </button>
        </div>
        {showDelete && (
          <form
            className="stack alert error"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api.deleteAccount(password);
                setUser(null);
              } catch (err) {
                setError(err instanceof ApiError ? err.message : t.common.error);
              }
            }}
          >
            <p>{t.settings.deleteConfirm}</p>
            <label htmlFor="del-pw">{t.auth.password}</label>
            <input id="del-pw" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <div className="row">
              <button className="btn danger" type="submit">
                {t.common.delete}
              </button>
              <button className="btn" type="button" onClick={() => setShowDelete(false)}>
                {t.common.cancel}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
