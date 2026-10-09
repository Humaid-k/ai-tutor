import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import type { PublicUser } from '../../shared/src/types';
import { api } from './api';
import { I18nProvider, useI18n, type Lang } from './i18n';
import { LoginPage } from './pages/Login';
import { Onboarding } from './pages/Onboarding';

// Pages are code-split; the math/markdown renderer loads with the first page that needs it.
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const TutorPage = lazy(() => import('./pages/Tutor').then((m) => ({ default: m.TutorPage })));
const StartSession = lazy(() => import('./pages/Tutor').then((m) => ({ default: m.StartSession })));
const ExamPage = lazy(() => import('./pages/Exam').then((m) => ({ default: m.ExamPage })));
const RevisionPage = lazy(() => import('./pages/Revision').then((m) => ({ default: m.RevisionPage })));
const ProgressPage = lazy(() => import('./pages/Progress').then((m) => ({ default: m.ProgressPage })));
const HistoryPage = lazy(() => import('./pages/History').then((m) => ({ default: m.HistoryPage })));
const DocumentsPage = lazy(() => import('./pages/Documents').then((m) => ({ default: m.DocumentsPage })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsPage })));
const AdminPage = lazy(() => import('./pages/Admin').then((m) => ({ default: m.AdminPage })));

interface AuthState {
  user: PublicUser | null;
  setUser: (u: PublicUser | null) => void;
  lang: Lang;
  setLang: (l: Lang) => void;
}
const AuthCtx = createContext<AuthState>(null as unknown as AuthState);
export const useAuth = () => useContext(AuthCtx);

const storedLang = (): Lang => {
  try {
    const l = localStorage.getItem('lang');
    if (l === 'ar' || l === 'en') return l;
  } catch {
    /* storage unavailable */
  }
  return navigator.language?.startsWith('ar') ? 'ar' : 'en';
};

export function App() {
  const [user, setUserState] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [lang, setLangState] = useState<Lang>(storedLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem('lang', l);
    } catch {
      /* ignore */
    }
  }, []);
  const setUser = useCallback(
    (u: PublicUser | null) => {
      setUserState(u);
      if (u) setLang(u.uiLanguage);
    },
    [setLang],
  );

  useEffect(() => {
    api
      .me()
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, [setUser]);

  useEffect(() => {
    document.body.classList.toggle('kid', user?.ageGroup === 'under13');
  }, [user]);

  return (
    <I18nProvider lang={lang}>
      <AuthCtx.Provider value={{ user, setUser, lang, setLang }}>
        <BrowserRouter>
          {loading ? (
            <div className="center-page" role="status">
              …
            </div>
          ) : !user ? (
            <Routes>
              <Route path="*" element={<LoginPage />} />
            </Routes>
          ) : !user.onboarded ? (
            <Routes>
              <Route path="*" element={<Onboarding />} />
            </Routes>
          ) : (
            <Shell>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/learn/new" element={<StartSession />} />
                <Route path="/learn/:id" element={<TutorPage />} />
                <Route path="/exam" element={<ExamPage />} />
                <Route path="/exam/:id" element={<ExamPage />} />
                <Route path="/revision" element={<RevisionPage />} />
                <Route path="/progress" element={<ProgressPage />} />
                <Route path="/history" element={<HistoryPage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/onboarding" element={<Onboarding />} />
                {user.role === 'admin' && <Route path="/admin" element={<AdminPage />} />}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Shell>
          )}
        </BrowserRouter>
      </AuthCtx.Provider>
    </I18nProvider>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { user, setUser, lang, setLang } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);

  const toggleLang = async () => {
    const next = lang === 'ar' ? 'en' : 'ar';
    setLang(next);
    try {
      const r = await api.updateProfile({ uiLanguage: next });
      setUser(r.user);
    } catch {
      /* keep local choice */
    }
  };

  const links: [string, string][] = [
    ['/', t.nav.dashboard],
    ['/exam', t.nav.exam],
    ['/revision', t.nav.revision],
    ['/progress', t.nav.progress],
    ['/history', t.nav.history],
    ['/documents', t.nav.documents],
    ['/settings', t.nav.settings],
  ];
  if (user?.role === 'admin') links.push(['/admin', t.nav.admin]);

  return (
    <>
      <a href="#main" className="skip">
        {t.skip}
      </a>
      <div className="mobile-bar">
        <button className="btn" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen(!open)}>
          ☰ <span className="sr-only">menu</span>
        </button>
        <strong>{t.appName}</strong>
        <button className="btn small" onClick={toggleLang}>
          {t.common.language}
        </button>
      </div>
      <div className="app">
        <aside id="sidebar" className={`sidebar ${open ? 'open' : ''}`}>
          <div className="brand">
            <div className="brand-logo" aria-hidden>
              {lang === 'ar' ? 'أ' : 'U'}
            </div>
            <div>
              <strong>{t.appName}</strong>
              <small>{t.tagline}</small>
            </div>
          </div>
          <nav className="nav" aria-label="main">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/'}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-footer">
            <button className="btn small" onClick={toggleLang} lang={lang === 'ar' ? 'en' : 'ar'}>
              🌐 {t.common.language}
            </button>
            <button
              className="btn small ghost"
              onClick={async () => {
                await api.logout();
                setUser(null);
              }}
            >
              {t.nav.logout}
            </button>
          </div>
        </aside>
        <main id="main" tabIndex={-1}>
          <Suspense fallback={<p role="status">{t.common.loading}</p>}>{children}</Suspense>
        </main>
      </div>
    </>
  );
}
