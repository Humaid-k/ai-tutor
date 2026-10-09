import { useEffect, useState } from 'react';
import type { ProviderInfo } from '../../../shared/src/types';
import { api, ApiError } from '../api';
import { useAuth } from '../App';
import { useI18n } from '../i18n';
import { formatDate } from '../labels';

export function AdminPage() {
  const { t } = useI18n();
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  const [users, setUsers] = useState<Awaited<ReturnType<typeof api.admin.users>>['users']>([]);
  const [stats, setStats] = useState<Awaited<ReturnType<typeof api.admin.stats>> | null>(null);
  const load = () => {
    api.admin.providers().then((r) => setProviders(r.providers));
    api.admin.users().then((r) => setUsers(r.users));
    api.admin.stats().then(setStats);
  };
  useEffect(load, []);

  return (
    <div className="stack">
      <h1>{t.admin.title}</h1>
      {stats && (
        <div className="grid grid-3">
          {Object.entries(stats).map(([k, v]) => (
            <div key={k} className="card stat">
              <div className="num">{v}</div>
              <div className="muted">{k}</div>
            </div>
          ))}
        </div>
      )}
      <section>
        <h2>{t.admin.providers}</h2>
        <div className="grid grid-2">
          {providers.map((p) => (
            <ProviderCard key={p.id} p={p} onChange={setProviders} />
          ))}
        </div>
      </section>
      <section className="card">
        <h2>{t.admin.users}</h2>
        <UsersTable users={users} reload={load} />
      </section>
    </div>
  );
}

function ProviderCard({ p, onChange }: { p: ProviderInfo; onChange: (p: ProviderInfo[]) => void }) {
  const { t } = useI18n();
  const [models, setModels] = useState(p.models.join(', '));
  const [def, setDef] = useState(p.defaultModel);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (patch: { enabled?: boolean; defaultModel?: string; models?: string[] }) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.admin.updateProvider(p.id, patch);
      onChange(r.providers);
      setMsg('✓');
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : t.common.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card stack" style={{ marginTop: 0 }}>
      <div className="row spread">
        <h3 style={{ margin: 0 }}>{p.label}</h3>
        <label className="check">
          <input type="checkbox" checked={p.enabled} disabled={busy} onChange={(e) => save({ enabled: e.target.checked })} />
          {t.admin.enabled}
        </label>
      </div>
      <p className="small muted">{p.notes}</p>
      {!p.configured && <div className="alert warn small">{t.admin.notConfigured}</div>}
      <div className="field">
        <label htmlFor={`m-${p.id}`}>{t.admin.models}</label>
        <input id={`m-${p.id}`} type="text" dir="ltr" value={models} onChange={(e) => setModels(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`d-${p.id}`}>{t.admin.defaultModel}</label>
        <input id={`d-${p.id}`} type="text" dir="ltr" value={def} onChange={(e) => setDef(e.target.value)} />
      </div>
      <div className="row">
        <button
          className="btn small primary"
          disabled={busy}
          onClick={() => {
            const list = models.split(',').map((m) => m.trim()).filter(Boolean);
            save({ models: list.includes(def) ? list : [def, ...list], defaultModel: def });
          }}
        >
          {t.admin.save}
        </button>
        <button
          className="btn small"
          disabled={busy || !p.configured}
          onClick={async () => {
            setBusy(true);
            const r = await api.admin.test(p.id).catch((e) => ({ ok: false, error: e.message }) as { ok: boolean; error?: string; latencyMs?: number; model?: string });
            setMsg(r.ok ? `✓ ${r.model} · ${r.latencyMs} ms` : `✖ ${r.error}`);
            setBusy(false);
          }}
        >
          {t.admin.test}
        </button>
        <button
          className="btn small"
          disabled={busy || !p.configured}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await api.admin.discover(p.id);
              setModels(r.models.join(', '));
            } catch (e) {
              setMsg(e instanceof ApiError ? e.message : t.common.error);
            }
            setBusy(false);
          }}
        >
          {t.admin.discover}
        </button>
      </div>
      {msg && (
        <p className="small" role="status">
          {msg}
        </p>
      )}
    </article>
  );
}

function UsersTable({ users, reload }: { users: Awaited<ReturnType<typeof api.admin.users>>['users']; reload: () => void }) {
  const { t, lang } = useI18n();
  const { user: me } = useAuth();
  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <thead>
          <tr>
            <th>{t.auth.email}</th>
            <th>{t.admin.role}</th>
            <th>{t.auth.ageGroup}</th>
            <th>{t.auth.guardianEmail}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td dir="ltr">{u.email}</td>
              <td>
                <select
                  value={u.role}
                  disabled={u.id === me?.id}
                  aria-label={t.admin.role}
                  onChange={async (e) => {
                    await api.admin.setRole(u.id, e.target.value as 'learner' | 'admin');
                    reload();
                  }}
                >
                  <option value="learner">learner</option>
                  <option value="admin">admin</option>
                </select>
              </td>
              <td>{t.age[u.age_group as keyof typeof t.age] ?? u.age_group}</td>
              <td dir="ltr">{u.guardian_email ?? '—'}</td>
              <td className="small muted">{formatDate(u.created_at, lang)}</td>
              <td>
                {u.id !== me?.id && (
                  <button
                    className="btn small ghost danger"
                    onClick={async () => {
                      if (confirm(`${t.common.delete} ${u.email}?`)) {
                        await api.admin.deleteUser(u.id);
                        reload();
                      }
                    }}
                  >
                    {t.common.delete}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
