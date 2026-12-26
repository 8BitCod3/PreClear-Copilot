import { useEffect, useState } from 'react';
import { CheckCircle2, Scale, ShieldAlert, XCircle } from 'lucide-react';
import { CaseShell } from '../components/CaseShell.tsx';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import { formatMoney } from '../components/StatusText.tsx';
import type { CaseDetail, CaseStatus, FairnessCheckResult } from '../shared/types.ts';

const ALL_STATUSES: CaseStatus[] = [
  'Draft',
  'Needs documents',
  'Ready for review',
  'Submitted',
  'Needs info',
  'Approved',
  'Denied',
  'Appeal',
];

export function CaseOverviewPage({ caseId }: { caseId: string }) {
  const { role, showToast, t } = useApp();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fairness, setFairness] = useState<FairnessCheckResult | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideErr, setOverrideErr] = useState<string | null>(null);
  const [transitionErr, setTransitionErr] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    apiFetch<{ case: CaseDetail }>(`/api/cases/${encodeURIComponent(caseId)}`)
      .then((res) => {
        setData(res.case);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    setFairness(null);
    setTransitionErr(null);
  }, [caseId]);

  const handleCheckEligibility = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ case: CaseDetail }>(`/api/cases/${data.case_code}/eligibility`, {
        method: 'POST',
      });
      setData(res.case);
      showToast(`Eligibility checked: ${res.case.eligibility?.status}`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Eligibility check failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (next: CaseStatus) => {
    if (!data) return;
    setTransitionErr(null);
    try {
      const res = await apiFetch<{ case: CaseDetail }>(`/api/cases/${data.case_code}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: next }),
      });
      setData(res.case);
      showToast(`Status updated to ${next}.`);
    } catch (e) {
      setTransitionErr(e instanceof Error ? e.message : 'Transition blocked.');
    }
  };

  const handleFairness = async () => {
    if (!data) return;
    try {
      const res = await apiFetch<FairnessCheckResult>(`/api/cases/${data.case_code}/fairness-check`, {
        method: 'POST',
      });
      setFairness(res);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Fairness check failed', 'error');
    }
  };

  const handleOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setOverrideErr(null);
    try {
      const res = await apiFetch<{ case: CaseDetail }>(`/api/cases/${data.case_code}/override`, {
        method: 'POST',
        body: JSON.stringify({ reason: overrideReason }),
      });
      setData(res.case);
      setOverrideReason('');
      showToast('Override logged in append-only audit log.');
    } catch (err) {
      setOverrideErr(err instanceof Error ? err.message : 'Override rejected.');
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <p className="text-sm text-slate-500">Loading case {caseId}…</p>
      </AppLayout>
    );
  }
  if (error || !data) {
    return (
      <AppLayout>
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
          {error || 'Case not found.'} <Link to="/app" className="underline ml-2">Back to cases</Link>
        </div>
      </AppLayout>
    );
  }

  const remainingLimit = Math.max(0, data.policy.annual_limit - data.policy.used_amount);

  return (
    <CaseShell caseData={data} activeTab="overview">
      {/* Edge-case warnings */}
      {(data.is_duplicate_flag === 1 || data.conflict_warning || data.documents.some((d) => d.name_mismatch === 1)) && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-1 text-sm text-amber-950">
          {data.is_duplicate_flag === 1 && (
            <p className="font-medium">Duplicate request notice: another active case exists for this synthetic patient and service.</p>
          )}
          {data.conflict_warning && <p className="font-medium">{data.conflict_warning}</p>}
          {data.documents.some((d) => d.name_mismatch === 1) && (
            <p className="font-medium">Wrong patient name detected on at least one document — that document is excluded from validation.</p>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* F2: Eligibility Check */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                F2. Policy Eligibility Check (Code, not AI)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Policy {data.policy.policy_number} · Active {data.policy.start_date} to {data.policy.expiry_date} · Waiting ends {data.policy.waiting_end_date}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckEligibility}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap"
            >
              {busy ? 'Checking…' : t.checkEligibility}
            </button>
          </div>

          {data.eligibility && (
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-4 mb-4">
                <span
                  className={`text-base font-bold ${
                    data.eligibility.status === 'Eligible'
                      ? 'text-emerald-800'
                      : data.eligibility.status === 'Not eligible'
                      ? 'text-red-800'
                      : 'text-amber-800'
                  }`}
                >
                  Result: {data.eligibility.status}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-600">
                  Remaining limit: {formatMoney(remainingLimit, data.currency)}
                </span>
              </div>
              <p className="text-sm text-slate-700 mb-4">{data.eligibility.reason}</p>

              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {data.eligibility.checks.map((chk) => (
                  <li key={chk.key} className="py-3 flex items-start gap-3">
                    {chk.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    )}
                    <div className="text-sm">
                      <span className="font-medium text-slate-900">{chk.label}</span>
                      <span className={`ml-2 text-xs font-semibold ${chk.passed ? 'text-emerald-800' : 'text-red-800'}`}>
                        {chk.passed ? 'Pass' : 'Fail'}
                      </span>
                      <p className="text-xs text-slate-600 mt-0.5">{chk.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Right column: Criteria Checklist + Fairness Proof */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900 mb-3">
              Criteria Checklist (v{data.rule_version}, fictional demo rules)
            </h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {data.findings.map((f) => (
                <li key={f.rule_id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-semibold text-slate-800">{f.rule_id}</span>
                    <p className="text-xs text-slate-600 mt-0.5">{f.rule_text}</p>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                      f.state === 'met'
                        ? 'text-emerald-800'
                        : f.state === 'outdated'
                        ? 'text-amber-800'
                        : 'text-red-800'
                    }`}
                  >
                    {f.state === 'met' ? 'Met' : f.state === 'outdated' ? 'Outdated' : f.state === 'unclear' ? 'Unclear' : 'Missing'}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
              <Link to={`/app/cases/${data.case_code}/documents`} className="text-teal-800 hover:underline">
                Manage documents
              </Link>
              <Link to={`/app/cases/${data.case_code}/validate`} className="text-teal-800 hover:underline">
                Validate &amp; risk breakdown
              </Link>
              <Link to={`/app/cases/${data.case_code}/packet`} className="text-teal-800 hover:underline">
                Draft &amp; submit packet
              </Link>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-teal-700" />
                  Fairness Check
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Verify that changing patient sex ({data.patient_sex}) leaves the denial-risk score unchanged.
                </p>
              </div>
              <button
                type="button"
                onClick={handleFairness}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                Run test
              </button>
            </div>
            {fairness && (
              <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-700 space-y-1">
                <p className="font-mono tabular-nums">
                  Sex {fairness.original_sex}: <strong>{fairness.original_score} {fairness.original_band}</strong> → Sex {fairness.flipped_sex}: <strong>{fairness.flipped_score} {fairness.flipped_band}</strong> ({fairness.unchanged ? 'PASS: unchanged' : 'FAIL'})
                </p>
                <p className="text-slate-600">{fairness.explanation}</p>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Status transition controls (blocks invalid transitions server-side) */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Workflow Transitions (server-enforced)
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          Current status: <strong>{data.status}</strong>. Allowed next transitions: {data.allowed_transitions.length ? data.allowed_transitions.join(', ') : 'none (terminal)'}. Clicking a disallowed status verifies server-side blocking.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ALL_STATUSES.map((st) => {
            const isCurrent = st === data.status;
            const allowed = data.allowed_transitions.includes(st);
            return (
              <button
                key={st}
                type="button"
                disabled={isCurrent}
                onClick={() => handleStatusChange(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  isCurrent
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : allowed
                    ? 'border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>
        {transitionErr && (
          <p className="mt-3 text-xs font-medium text-red-800">{transitionErr}</p>
        )}
      </section>

      {/* Human Override (Admin/Doctor only, enforced on server) */}
      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-slate-600" />
          Human Override Note (Doctor or Supervisor/Admin only)
        </h2>
        <p className="text-xs text-slate-600 mt-1">
          Current role: <strong>{role}</strong>. Written reason is mandatory and appended permanently to the audit log.
        </p>
        <form onSubmit={handleOverride} className="mt-3 flex flex-col sm:flex-row gap-3">
          <input
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="Written clinical or administrative justification (min 10 chars)…"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 whitespace-nowrap"
          >
            Log override
          </button>
        </form>
        {overrideErr && <p className="mt-2 text-xs font-medium text-red-800">{overrideErr}</p>}
        {data.override_reason && (
          <p className="mt-2 text-xs text-slate-600">Last override reason: &ldquo;{data.override_reason}&rdquo;</p>
        )}
      </section>
    </CaseShell>
  );
}
