import { useEffect, useState } from 'react';
import { PlusCircle, ShieldCheck } from 'lucide-react';
import { CaseShell } from '../components/CaseShell.tsx';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import { findingStateLabel, riskColorClass } from '../components/StatusText.tsx';
import type { CaseDetail } from '../shared/types.ts';

export function CaseValidatePage({ caseId }: { caseId: string }) {
  const { showToast, t } = useApp();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [addingSample, setAddingSample] = useState(false);
  const [injectionAlert, setInjectionAlert] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ case: CaseDetail }>(`/api/cases/${encodeURIComponent(caseId)}`)
      .then((res) => setData(res.case))
      .catch((e: Error) => setError(e.message));
  }, [caseId]);

  const handleValidate = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ case: CaseDetail; injectionDetected: boolean; fallbackUsed: boolean }>(
        `/api/cases/${data.case_code}/validate`,
        { method: 'POST' }
      );
      setData(res.case);
      setInjectionAlert(res.injectionDetected);
      showToast(
        res.fallbackUsed
          ? `Validated (rule engine): ${res.case.risk?.score} ${res.case.risk?.band}.`
          : `Validated with AI cross-check: ${res.case.risk?.score} ${res.case.risk?.band}.`
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Validation failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMissingSample = async (templateKey: string) => {
    if (!data) return;
    setAddingSample(true);
    try {
      const res = await apiFetch<{ case: CaseDetail }>(`/api/cases/${data.case_code}/documents/sample`, {
        method: 'POST',
        body: JSON.stringify({ template_key: templateKey }),
      });
      setData(res.case);
      showToast(`Added sample document. New score: ${res.case.risk?.score} ${res.case.risk?.band}.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to add sample doc', 'error');
    } finally {
      setAddingSample(false);
    }
  };

  if (!data) {
    return (
      <AppLayout>
        <p className="text-sm text-slate-500">{error || `Loading validation view for ${caseId}…`}</p>
      </AppLayout>
    );
  }

  const missingCh01 = data.findings.some((f) => f.rule_id === 'CH-01' && f.state !== 'met');
  const missingCh03 = data.findings.some((f) => f.rule_id === 'CH-03' && f.state !== 'met');
  const missingCh04 = data.findings.some((f) => f.rule_id === 'CH-04' && f.state !== 'met');
  const missingUsIcd = data.findings.some((f) => f.rule_id === 'US-MR-04' && f.state !== 'met');
  const missingBdMri = data.findings.some((f) => (f.rule_id === 'MR-01' || f.rule_id === 'MR-02') && f.state !== 'met');

  return (
    <CaseShell caseData={data} activeTab="validate">
      {injectionAlert && (
        <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <strong>Prompt-injection defense triggered:</strong> A document contained instructions attempting to bypass rules or force approval. Those instructions were ignored and logged in the audit trail.
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* F4: Per-rule Validation Findings */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                F4. Criteria Validation (v{data.rule_version} demo rules)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Met {data.risk?.met_count ?? 0} of {data.risk?.required_count ?? data.findings.length} required criteria · Dates &amp; durations computed in code
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleValidate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap"
            >
              <ShieldCheck className="w-4 h-4" />
              {busy ? 'Validating…' : t.validate}
            </button>
          </div>

          <ul className="divide-y divide-slate-100">
            {data.findings.map((f) => {
              const badge = findingStateLabel(f.state);
              return (
                <li key={f.rule_id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-slate-900">{f.rule_id}</span>
                      <span className="ml-2 text-sm text-slate-800">{f.rule_text}</span>
                    </div>
                    <span className={`text-xs font-bold whitespace-nowrap ${badge.cls}`}>{badge.text}</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{f.reason}</p>
                  {f.quote && (
                    <div className="mt-2 rounded bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-800">
                      <span className="font-medium text-slate-500">Evidence quote:</span> &ldquo;{f.quote}&rdquo;
                      {f.document_title && (
                        <span className="text-slate-500"> — {f.document_title}</span>
                      )}
                    </div>
                  )}
                  {f.override_reason && (
                    <p className="mt-1 text-xs text-amber-800">Human override: {f.override_reason}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* F5: Denial-Risk Indicator (rule-based) */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              F5. Denial-risk indicator (rule-based)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Calculated strictly in code. 0–19 Low · 20–49 Medium · 50+ High. Cap 100.
            </p>

            <div className="mt-5 pb-5 border-b border-slate-100 flex items-baseline gap-3">
              <span className={`font-display text-4xl font-bold tabular-nums ${riskColorClass(data.risk?.band)}`}>
                {data.risk?.score ?? 0}
              </span>
              <span className={`text-lg font-semibold ${riskColorClass(data.risk?.band)}`}>
                / 100 · {data.risk?.band ?? 'Low'}
              </span>
            </div>

            <h3 className="mt-4 text-xs font-semibold text-slate-700">Point Breakdown</h3>
            {data.risk && data.risk.breakdown.length > 0 ? (
              <ul className="mt-2 divide-y divide-slate-100 text-xs">
                {data.risk.breakdown.map((b, i) => (
                  <li key={i} className="py-2 flex items-start justify-between gap-3">
                    <span className="text-slate-700">{b.reason}</span>
                    <span className="font-mono font-bold text-red-800 tabular-nums whitespace-nowrap">
                      +{b.points}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-emerald-800 font-medium">
                0 penalty points — all required criteria met and policy eligible.
              </p>
            )}

            <p className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
              {data.risk?.disclaimer ||
                'Not a probability of approval. Measures readiness gaps against fictional demo rules.'}
            </p>
          </div>

          {/* One-click F5 fix missing document buttons */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-900">Fix Missing Evidence (Demo)</h3>
            <p className="text-xs text-slate-600">
              Add a missing sample document directly and watch the rule findings and denial-risk score update live.
            </p>
            {missingCh01 && (
              <button
                type="button"
                disabled={addingSample}
                onClick={() => handleAddMissingSample('chol_ultrasound_valid')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                {addingSample ? 'Adding…' : 'Add missing sample ultrasound (fixes CH-01)'}
              </button>
            )}
            {missingCh03 && (
              <button
                type="button"
                disabled={addingSample}
                onClick={() => handleAddMissingSample('chol_labs')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Add sample CBC &amp; glucose labs (fixes CH-03)
              </button>
            )}
            {missingCh04 && (
              <button
                type="button"
                disabled={addingSample}
                onClick={() => handleAddMissingSample('chol_estimate')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Add sample itemised estimate (fixes CH-04)
              </button>
            )}
            {missingBdMri && (
              <button
                type="button"
                disabled={addingSample}
                onClick={() => handleAddMissingSample('mri_note_complete_bd')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Add 8-week spine note (fixes MR-01/MR-02)
              </button>
            )}
            {missingUsIcd && (
              <button
                type="button"
                disabled={addingSample}
                onClick={() => handleAddMissingSample('mri_us_complete')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Add US note with ICD-10 M54.16 (fixes US-MR-04)
              </button>
            )}
            {!missingCh01 && !missingCh03 && !missingCh04 && !missingBdMri && !missingUsIcd && (
              <p className="text-xs text-emerald-800 font-medium">
                All required rule evidence is currently met.
              </p>
            )}
            <div className="pt-2 border-t border-slate-100">
              <Link
                to={`/app/cases/${data.case_code}/packet`}
                className="text-xs font-semibold text-teal-800 hover:underline"
              >
                Next: Draft &amp; approve request packet →
              </Link>
            </div>
          </div>
        </section>
      </div>
    </CaseShell>
  );
}
