import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { Link } from '../lib/router.tsx';
import { useApp } from '../lib/context.tsx';
import { formatMoney, riskColorClass, statusColorClass } from '../components/StatusText.tsx';
import type { CaseSummary } from '../shared/types.ts';

const STATUS_OPTIONS = [
  'all',
  'Draft',
  'Needs documents',
  'Ready for review',
  'Submitted',
  'Needs info',
  'Approved',
  'Denied',
  'Appeal',
];

export function AppDashboard() {
  const { t } = useApp();
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [payerFilter, setPayerFilter] = useState('all');

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (payerFilter !== 'all') params.set('payer', payerFilter);
    if (search.trim()) params.set('q', search.trim());

    apiFetch<{ cases: CaseSummary[]; aiConfigured: boolean }>(`/api/cases?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setCases(res.cases);
        setAiConfigured(res.aiConfigured);
        setError(null);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, payerFilter, search]);

  const urgentCount = cases.filter((c) => c.urgency === 'urgent' || c.red_flags.length > 0).length;
  const readyCount = cases.filter((c) => c.status === 'Ready for review').length;
  const needsCount = cases.filter((c) => c.status === 'Needs documents' || c.status === 'Needs info').length;

  return (
    <AppLayout>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Prior Authorization Cases
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {cases.length} synthetic cases · Fictional demo rules for Shapla Demo Health &amp; Liberty Demo Health
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {!aiConfigured && (
            <span className="text-xs font-medium text-amber-900 border border-amber-200 bg-amber-50 px-2.5 py-1.5 rounded-lg whitespace-nowrap">
              {t.aiFallbackBadge}
            </span>
          )}
          <Link
            to="/app/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t.navNewCase}
          </Link>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Shown cases</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900">{cases.length}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Urgent red flags</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-red-800">{urgentCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Ready for review</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-teal-800">{readyCount}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Needs docs / info</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-amber-800">{needsCount}</p>
        </div>
      </div>

      {/* Quick demo shortcuts */}
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="font-medium text-slate-800">Quick jump:</span>
        <Link to="/app/cases/T01" className="hover:text-teal-800 underline underline-offset-2">T01 (0 Low)</Link>
        <Link to="/app/cases/T02" className="hover:text-teal-800 underline underline-offset-2">T02 (Missing US)</Link>
        <Link to="/app/cases/T03" className="hover:text-teal-800 underline underline-offset-2">T03 (Outdated 120d)</Link>
        <Link to="/app/cases/T07" className="hover:text-teal-800 underline underline-offset-2">T07 (Urgent Red Flag)</Link>
        <Link to="/app/cases/T08" className="hover:text-teal-800 underline underline-offset-2">T08 (Expired Policy)</Link>
        <Link to="/app/cases/T11" className="hover:text-teal-800 underline underline-offset-2">T11 (Prompt Injection)</Link>
        <Link to="/app/cases/T12" className="hover:text-teal-800 underline underline-offset-2">T12 (US Missing ICD-10)</Link>
        <Link to="/app/cases/US-DEMO" className="hover:text-teal-800 underline underline-offset-2 font-medium text-teal-800">US-DEMO (CPT 72148)</Link>
        <Link to="/app/cases/BD-110" className="hover:text-teal-800 underline underline-offset-2">BD-110 (Denied / Appeal)</Link>
      </div>

      {/* Filter Toolbar */}
      <div className="mb-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search case code, synthetic patient, service, or payer…"
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s === 'all' ? 'All statuses' : s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by payer"
          value={payerFilter}
          onChange={(e) => setPayerFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
        >
          <option value="all">All demo payers</option>
          <option value="payer-shapla">Shapla Demo Health (BD)</option>
          <option value="payer-liberty">Liberty Demo Health (US)</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900 mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading synthetic cases…
        </div>
      ) : cases.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">No cases match these filters.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('all');
              setPayerFilter('all');
            }}
            className="mt-3 text-sm font-semibold text-teal-700 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-3 px-4">Case</th>
                  <th className="py-3 px-4">Patient (Synthetic)</th>
                  <th className="py-3 px-4">Payer / Service</th>
                  <th className="py-3 px-4">{t.status}</th>
                  <th className="py-3 px-4 text-right">Estimate</th>
                  <th className="py-3 px-4 text-right">{t.completeness}</th>
                  <th className="py-3 px-4 text-right">Denial-risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cases.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <Link
                        to={`/app/cases/${c.case_code}`}
                        className="font-mono font-semibold text-teal-800 hover:underline"
                      >
                        {c.case_code}
                      </Link>
                      {(c.urgency === 'urgent' || c.red_flags.length > 0) && (
                        <div className="text-[11px] font-semibold text-red-800">URGENT</div>
                      )}
                      {c.is_duplicate_flag === 1 && (
                        <div className="text-[11px] text-amber-800">Duplicate flag</div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{c.patient_name}</div>
                      <div className="text-xs text-slate-500 font-mono">
                        {c.patient_synthetic_code} · {c.patient_age}y {c.patient_sex}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-900">{c.service_name}</div>
                      <div className="text-xs text-slate-500">
                        {c.payer_name} ({c.payer_country}){c.cpt_code ? ` · CPT ${c.cpt_code}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`font-medium ${statusColorClass(c.status)}`}>{c.status}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatMoney(c.estimate, c.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                      {c.completeness_pct}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className={`font-semibold ${riskColorClass(c.risk?.band)}`}>
                        {c.risk ? `${c.risk.score} ${c.risk.band}` : '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout (375px friendly) */}
          <div className="md:hidden space-y-3">
            {cases.map((c) => (
              <Link
                key={c.id}
                to={`/app/cases/${c.case_code}`}
                className="block rounded-xl border border-slate-200 bg-white p-4 active:bg-slate-50"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-teal-800">{c.case_code}</span>
                    {(c.urgency === 'urgent' || c.red_flags.length > 0) && (
                      <span className="ml-2 text-xs font-semibold text-red-800">URGENT</span>
                    )}
                  </div>
                  <span className={`text-xs font-semibold ${statusColorClass(c.status)}`}>{c.status}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900 text-sm">{c.patient_name}</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {c.service_name} · {c.payer_name}
                </p>
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-700">{formatMoney(c.estimate, c.currency)}</span>
                  <span className="text-slate-600">{c.completeness_pct}% complete</span>
                  <span className={`font-semibold ${riskColorClass(c.risk?.band)}`}>
                    {c.risk ? `${c.risk.score} ${c.risk.band}` : '—'}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </AppLayout>
  );
}
