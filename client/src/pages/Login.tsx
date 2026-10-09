import { useState } from 'react';
import { AGE_GROUPS, type AgeGroup } from '../../../shared/src/types';
import { api, ApiError } from '../api';
import { useAuth } from '../App';
import { useI18n } from '../i18n';

export function LoginPage() {
  const { t, lang } = useI18n();
  const { setUser, setLang } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('adult');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({
              email,
              password,
              ageGroup,
              uiLanguage: lang,
              ...(ageGroup === 'under13' ? { guardianEmail, guardianConsent: consent } : {}),
            });
      setUser(r.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="center-page">
      <div className="card auth-card">
        <div className="row spread">
          <div className="brand" style={{ padding: 0 }}>
            <div className="brand-logo" aria-hidden>
              {lang === 'ar' ? 'أ' : 'U'}
            </div>
            <div>
              <strong>{t.appName}</strong>
              <small>{t.tagline}</small>
            </div>
          </div>
          <button className="btn small" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>
            🌐 {t.common.language}
          </button>
        </div>
        <h1 style={{ marginTop: '1rem' }}>{mode === 'login' ? t.auth.login : t.auth.register}</h1>
        <form onSubmit={submit} className="stack">
          <div className="field">
            <label htmlFor="email">{t.auth.email}</label>
            <input id="email" type="email" autoComplete="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">{t.auth.password}</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={mode === 'register' ? 10 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={mode === 'register' ? 'pw-hint' : undefined}
            />
            {mode === 'register' && (
              <small id="pw-hint" className="muted">
                {t.auth.passwordHint}
              </small>
            )}
          </div>
          {mode === 'register' && (
            <>
              <div className="field">
                <label htmlFor="age">{t.auth.ageGroup}</label>
                <select id="age" value={ageGroup} onChange={(e) => setAgeGroup(e.target.value as AgeGroup)}>
                  {AGE_GROUPS.map((a) => (
                    <option key={a} value={a}>
                      {t.age[a]}
                    </option>
                  ))}
                </select>
              </div>
              {ageGroup === 'under13' && (
                <>
                  <div className="field">
                    <label htmlFor="guardian">{t.auth.guardianEmail}</label>
                    <input id="guardian" type="email" dir="ltr" required value={guardianEmail} onChange={(e) => setGuardianEmail(e.target.value)} />
                  </div>
                  <label className="check">
                    <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    {t.auth.guardianConsent}
                  </label>
                </>
              )}
              <p className="small muted">{t.auth.privacyNote}</p>
            </>
          )}
          {error && (
            <div className="alert error" role="alert">
              {error}
            </div>
          )}
          <button className="btn primary" type="submit" disabled={busy}>
            {mode === 'login' ? t.auth.login : t.auth.register}
          </button>
          <button type="button" className="btn ghost" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? t.auth.noAccount : t.auth.haveAccount}
          </button>
        </form>
      </div>
    </div>
  );
}
