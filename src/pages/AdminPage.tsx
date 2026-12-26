import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import type { EscalationRecord, PayerRecord, RuleRecord, ServiceRecord, UserRecord } from '../shared/types.ts';

interface AdminOverview {
  rules: (RuleRecord & { payer_name: string; service_name: string })[];
  payers: PayerRecord[];
  services: ServiceRecord[];
  users: UserRecord[];
  escalations: (EscalationRecord & { case_code: string; patient_name: string })[];
}

export function AdminPage() {
  const { role, showToast } = useApp();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [ruleId, setRuleId] = useState('CH-01');
  const [payerId, setPayerId] = useState('payer-shapla');
  const [serviceId, setServiceId] = useState('chol_bd');
  const [text, setText] = useState('');
  const [evidenceType, setEvidenceType] = useState('ultrasound');
  const [maxAgeDays, setMaxAgeDays] = useState('60');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = () => {
    apiFetch<AdminOverview>('/api/admin/overview')
      .then((res) => setData(res))
      .catch((e: Error) => setErr(e.message));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddRuleVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ id: string; version: number }>('/api/admin/rules', {
        method: 'POST',
        body: JSON.stringify({
          id: ruleId,
          payer_id: payerId,
          service_id: serviceId,
          text,
          evidence_type: evidenceType,
          max_age_days: maxAgeDays === '' ? null : Number(maxAgeDays),
        }),
      });
      setText('');
      showToast(`Created ${res.id} v${res.version} (prior version marked inactive).`);
      load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Rule update rejected');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    setErr(null);
    setBusy(true);
    try {
      await apiFetch('/api/admin/reset', { method: 'POST' });
      showToast('Demo data reset to 30 fresh synthetic cases.');
      load();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Reset rejected');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Supervisor &amp; Admin Console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Versioned fictional rule library, demo payers, users/roles, escalations, and sandbox reset. Active role: <strong>{role}</strong>.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-red-800 text-sm font-semibold whitespace-nowrap"
        >
          <RefreshCw className="w-4 h-4" />
          Reset demo data
        </button>
      </div>

      {err && (
        <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          {err} {role !== 'admin' && 'Switch the active demo role in the sidebar to Supervisor / Admin.'}
        </div>
      )}

      {/* New rule version form */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Publish New Rule Version (Admin only)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          AI never changes rules on its own. Publishing increments the version number, keeps prior versions for audit history, and logs the change.
        </p>
        <form onSubmit={handleAddRuleVersion} className="mt-4 grid sm:grid-cols-12 gap-3">
          <input
            value={ruleId}
            onChange={(e) => setRuleId(e.target.value)}
            placeholder="Rule ID"
            required
            className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <select
            value={payerId}
            onChange={(e) => setPayerId(e.target.value)}
            className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="payer-shapla">Shapla Demo Health</option>
            <option value="payer-liberty">Liberty Demo Health</option>
          </select>
          <select
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="chol_bd">chol_bd</option>
            <option value="mri_bd">mri_bd</option>
            <option value="mri_us">mri_us</option>
          </select>
          <input
            value={evidenceType}
            onChange={(e) => setEvidenceType(e.target.value)}
            placeholder="Evidence type"
            className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="number"
            value={maxAgeDays}
            onChange={(e) => setMaxAgeDays(e.target.value)}
            placeholder="Max days"
            className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
            placeholder="Updated rule requirement text (e.g. Ultrasound report within 60 days)"
            className="sm:col-span-9 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="sm:col-span-3 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
          >
            Save new version
          </button>
        </form>
      </section>

      {/* Rule Library */}
      {data && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
              <h2 className="text-sm font-semibold text-slate-900">
                Rule Library ({data.rules.length} versioned records · fictional demo rules)
              </h2>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Rule</th>
                  <th className="py-2.5 px-4">Ver</th>
                  <th className="py-2.5 px-4">Payer / Service</th>
                  <th className="py-2.5 px-4">Requirement</th>
                  <th className="py-2.5 px-4">Max age</th>
                  <th className="py-2.5 px-4">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.rules.map((r) => (
                  <tr key={`${r.id}-v${r.version}`}>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">{r.id}</td>
                    <td className="py-2.5 px-4 font-mono">v{r.version}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-700">
                      {r.payer_name} · {r.service_id}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{r.text}</td>
                    <td className="py-2.5 px-4 font-mono tabular-nums">{r.max_age_days ? `${r.max_age_days}d` : '—'}</td>
                    <td className={`py-2.5 px-4 font-semibold ${r.is_active ? 'text-emerald-800' : 'text-slate-400'}`}>
                      {r.is_active ? 'Active' : 'Archived'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <div className="grid md:grid-cols-2 gap-6">
            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
                <h2 className="text-sm font-semibold text-slate-900">Demo Payers &amp; Users</h2>
              </div>
              <div className="p-5 space-y-4 text-sm">
                <div>
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">Payers</h3>
                  <ul className="space-y-1">
                    {data.payers.map((p) => (
                      <li key={p.id} className="flex justify-between">
                        <span className="font-medium text-slate-900">{p.name}</span>
                        <span className="font-mono text-xs text-slate-600">{p.country} · {p.currency} · demo</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pt-3 border-t border-slate-100">
                  <h3 className="text-xs font-semibold text-slate-500 mb-2">Users &amp; Roles</h3>
                  <ul className="space-y-1.5">
                    {data.users.map((u) => (
                      <li key={u.id} className="flex justify-between text-xs">
                        <span className="font-medium text-slate-900">{u.name}</span>
                        <span className="font-mono text-slate-600">{u.role} · {u.region}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Escalation Queue</h2>
                <Link to="/app/queue" className="text-xs font-semibold text-teal-800 hover:underline">Open queue</Link>
              </div>
              <div className="p-5">
                {data.escalations.length === 0 ? (
                  <p className="text-xs text-slate-500">No escalations recorded.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {data.escalations.map((e) => (
                      <li key={e.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <Link to={`/app/cases/${e.case_code}`} className="font-mono font-bold text-teal-800 hover:underline">
                            {e.case_code}
                          </Link>
                          <span className="ml-2 text-slate-700">{e.patient_name}</span>
                        </div>
                        <span className="font-mono text-slate-600">{e.urgency} · {e.hours_overdue}h · {e.status}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
