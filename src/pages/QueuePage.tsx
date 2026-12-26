import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import type { CaseSummary, EscalationRecord } from '../shared/types.ts';

export function QueuePage() {
  const { role, showToast, t } = useApp();
  const [escalations, setEscalations] = useState<EscalationRecord[]>([]);
  const [submitted, setSubmitted] = useState<CaseSummary[]>([]);
  const [busy, setBusy] = useState(false);

  const load = () => {
    apiFetch<{ escalations: EscalationRecord[]; submitted: CaseSummary[] }>('/api/queue')
      .then((res) => {
        setEscalations(res.escalations);
        setSubmitted(res.submitted);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const handleSimulate24h = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ shifted: number; escalated: number }>('/api/queue/simulate-24h', {
        method: 'POST',
      });
      showToast(`Simulated +24 hours across ${res.shifted} submitted case(s). ${res.escalated} overdue escalation(s) active.`);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Simulation failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResolve = async (id: string) => {
    try {
      await apiFetch(`/api/queue/${id}/resolve`, { method: 'POST' });
      showToast('Escalation marked resolved.');
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Only Supervisor/Admin can resolve escalations', 'error');
    }
  };

  return (
    <AppLayout>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            F9. Escalation &amp; Tracking Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Routine Submitted cases escalate after 24 hours with no payer response; urgent cases escalate after 2 hours.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleSimulate24h}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap"
        >
          <Clock className="w-4 h-4" />
          {busy ? 'Simulating…' : t.simulate24h}
        </button>
      </div>

      {/* Escalations sorted by urgency and overdue age */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden mb-6">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Supervisor Escalations ({escalations.filter((e) => e.status === 'open').length} open)
          </h2>
          <span className="text-xs text-slate-500">Sorted by urgency, then hours overdue</span>
        </div>

        {escalations.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No escalations yet. Click &ldquo;{t.simulate24h}&rdquo; to flag overdue cases.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {escalations.map((e) => (
              <div key={e.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Link to={`/app/cases/${e.case_code}`} className="font-mono font-bold text-teal-800 hover:underline">
                      {e.case_code}
                    </Link>
                    <span className="text-slate-400">·</span>
                    <span className={e.urgency === 'urgent' ? 'font-bold text-red-800' : 'font-semibold text-amber-800'}>
                      {e.urgency.toUpperCase()}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono tabular-nums text-slate-700">{e.hours_overdue}h overdue</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600">Assigned: {e.assigned_to_name}</span>
                  </div>
                  <p className="text-sm text-slate-900 mt-1">{e.patient_name} — {e.service_name} ({e.payer_name})</p>
                  <p className="text-xs text-slate-600 mt-0.5">{e.reason}</p>
                </div>
                <div className="shrink-0">
                  {e.status === 'open' ? (
                    <button
                      type="button"
                      onClick={() => handleResolve(e.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                    >
                      {role === 'admin' ? 'Resolve' : 'Resolve (Admin)'}
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-800">Resolved</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Submitted cases currently tracked */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
          <h2 className="text-sm font-semibold text-slate-900">
            Submitted Cases Awaiting Payer Decision ({submitted.length})
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {submitted.map((c) => {
            const ageHrs = c.submitted_at
              ? Math.round(((Date.now() - new Date(c.submitted_at).getTime()) / 3600_000) * 10) / 10
              : 0;
            return (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                <div>
                  <Link to={`/app/cases/${c.case_code}`} className="font-mono font-bold text-teal-800 hover:underline">
                    {c.case_code}
                  </Link>
                  <span className="ml-2 text-slate-700">{c.patient_name} · {c.payer_name}</span>
                  {c.urgency === 'urgent' && <span className="ml-2 text-xs font-bold text-red-800">URGENT</span>}
                </div>
                <span className="font-mono tabular-nums text-xs text-slate-600">{ageHrs}h since submit</span>
              </div>
            );
          })}
        </div>
      </section>
    </AppLayout>
  );
}
