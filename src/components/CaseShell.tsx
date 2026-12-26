import React from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AppLayout } from './Layout.tsx';
import { Link, useRouter } from '../lib/router.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney, riskColorClass, statusColorClass } from './StatusText.tsx';
import type { CaseDetail } from '../shared/types.ts';

const TOUR_STEPS = [
  {
    title: 'Step 1 of 5 — Check eligibility (deterministic)',
    body: 'On Overview, click "Check eligibility" to verify policy dates, waiting period, covered service, and remaining annual limit in pure code.',
    target: (code: string) => `/app/cases/${code}`,
  },
  {
    title: 'Step 2 of 5 — Inspect & extract documents',
    body: 'Open Documents to view pasted notes and click "Extract". Every extracted field highlights its exact verbatim quote from the source text.',
    target: (code: string) => `/app/cases/${code}/documents`,
  },
  {
    title: 'Step 3 of 5 — Validate criteria & denial-risk',
    body: 'Open Validate & Risk and click "Validate". Case T02 is missing CH-01 (ultrasound), so the rule-based denial-risk indicator is 30 Medium.',
    target: (code: string) => `/app/cases/${code}/validate`,
  },
  {
    title: 'Step 4 of 5 — Add missing sample ultrasound',
    body: 'Click "Add missing sample ultrasound" on Validate & Risk. Watch CH-01 flip to Met and the denial-risk score drop from 30 Medium to 0 Low.',
    target: (code: string) => `/app/cases/${code}/validate`,
  },
  {
    title: 'Step 5 of 5 — Draft, attest, approve & submit',
    body: 'Open Packet & Submit, draft the English request letter and Bangla patient summary, tick attestation, Approve, and Submit to the simulated payer inbox.',
    target: (code: string) => `/app/cases/${code}/packet`,
  },
];

export function CaseShell({
  caseData,
  activeTab,
  children,
}: {
  caseData: CaseDetail;
  activeTab: 'overview' | 'documents' | 'validate' | 'packet';
  children: React.ReactNode;
}) {
  const { t, tourActive, tourStep, nextTourStep, prevTourStep, endTour } = useApp();
  const { navigate } = useRouter();

  const tabs: Array<{ key: typeof activeTab; label: string; to: string }> = [
    { key: 'overview', label: t.overview, to: `/app/cases/${caseData.case_code}` },
    { key: 'documents', label: `${t.documents} (${caseData.documents.length})`, to: `/app/cases/${caseData.case_code}/documents` },
    { key: 'validate', label: t.criteriaRisk, to: `/app/cases/${caseData.case_code}/validate` },
    { key: 'packet', label: t.packetSubmit, to: `/app/cases/${caseData.case_code}/packet` },
  ];

  const currentTour = TOUR_STEPS[tourStep];

  return (
    <AppLayout>
      {/* 5-step Guided Tour Banner (/demo-user) */}
      {tourActive && currentTour && (
        <div className="mb-5 rounded-xl border border-teal-300 bg-teal-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-teal-900">{currentTour.title}</p>
            <p className="text-sm text-teal-800 mt-0.5">{currentTour.body}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={tourStep === 0}
              onClick={() => {
                prevTourStep();
                navigate(TOUR_STEPS[Math.max(0, tourStep - 1)].target(caseData.case_code));
              }}
              className="p-1.5 rounded border border-teal-300 bg-white text-teal-900 disabled:opacity-40"
              aria-label="Previous tour step"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate(currentTour.target(caseData.case_code))}
              className="px-3 py-1.5 rounded bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              Go to step
            </button>
            <button
              type="button"
              disabled={tourStep === TOUR_STEPS.length - 1}
              onClick={() => {
                nextTourStep();
                navigate(TOUR_STEPS[Math.min(TOUR_STEPS.length - 1, tourStep + 1)].target(caseData.case_code));
              }}
              className="p-1.5 rounded border border-teal-300 bg-white text-teal-900 disabled:opacity-40"
              aria-label="Next tour step"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={endTour}
              aria-label="Close tour"
              className="p-1.5 rounded text-teal-800 hover:bg-teal-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Mandatory Red Flag Urgent Banner */}
      {caseData.red_flags.length > 0 && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-900">
              URGENT: do not delay care while waiting for approval. Escalate to the doctor now.
            </p>
            <p className="text-xs text-red-800 mt-1">
              Detected red flag(s): {caseData.red_flags.join(', ')}. Urgent cases escalate after 2 hours without payer response.
            </p>
          </div>
        </div>
      )}

      {/* Case Header */}
      <div className="mb-5 no-print">
        <div className="text-xs text-slate-500 mb-2">
          <Link to="/app" className="hover:text-teal-800 hover:underline">Cases</Link>
          <span className="mx-1.5">/</span>
          <span className="font-mono text-slate-700">{caseData.case_code}</span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                {caseData.case_code} · {caseData.patient_name}
              </h1>
              {caseData.ai_unavailable_badge && (
                <span className="text-xs font-medium text-amber-900 border border-amber-200 bg-amber-50 px-2 py-0.5 rounded">
                  {t.aiFallbackBadge}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {caseData.service_name}
              {caseData.cpt_code ? ` (CPT ${caseData.cpt_code})` : ''} · {caseData.payer_name} (fictional demo rules, v{caseData.rule_version}) ·{' '}
              <span className="font-mono tabular-nums">{formatMoney(caseData.estimate, caseData.currency)}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-sm shrink-0">
            <div>
              <p className="text-xs text-slate-500">{t.status}</p>
              <p className={`font-semibold ${statusColorClass(caseData.status)}`}>{caseData.status}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.completeness}</p>
              <p className="font-mono font-semibold tabular-nums text-slate-900">{caseData.completeness_pct}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Denial-risk</p>
              <p className={`font-mono font-semibold tabular-nums ${riskColorClass(caseData.risk?.band)}`}>
                {caseData.risk ? `${caseData.risk.score} ${caseData.risk.band}` : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Sub-route Navigation Tabs */}
        <div className="mt-5 border-b border-slate-200 flex gap-6 overflow-x-auto">
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <Link
                key={tab.key}
                to={tab.to}
                className={`pb-3 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-teal-700 text-teal-800'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </div>

      {children}
    </AppLayout>
  );
}
