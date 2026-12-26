import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { PublicLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { Link } from '../lib/router.tsx';
import type { AuditLogRecord, EvalResultRecord, FairnessCheckResult } from '../shared/types.ts';

interface AuditResponse {
  logs: AuditLogRecord[];
  evalResults: EvalResultRecord[];
  lastRunId: string | null;
  aiConfigured: boolean;
}

export function AuditPage() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [fairness, setFairness] = useState<FairnessCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    apiFetch<AuditResponse>('/api/audit')
      .then((res) => setData(res))
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    load();
  }, []);

  const handleRunEval = async () => {
    setRunning(true);
    setError(null);
    try {
      await apiFetch('/api/audit/run-eval', { method: 'POST' });
      const fair = await apiFetch<FairnessCheckResult>('/api/cases/T02/fairness-check', { method: 'POST' });
      setFairness(fair);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Evaluation failed');
    } finally {
      setRunning(false);
    }
  };

  const results = data?.evalResults || [];
  const passCount = results.filter((r) => r.passed === 1).length;

  return (
    <PublicLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
              Audit Log &amp; Live Evaluation (T01–T12)
            </h1>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Runs the 12 seeded test cases live against the rules engine and Validator agent, recording expected, actual, pass/fail, and whether the model or deterministic fallback answered.
            </p>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={handleRunEval}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4" />
            {running ? 'Running T01–T12…' : 'Run evaluation'}
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900">{error}</div>
        )}

        {/* Evaluation summary */}
        <section className="mb-8 rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              T01–T12 Evaluation Results {results.length > 0 ? `(${passCount}/${results.length} passed)` : ''}
            </h2>
            <span className="text-xs font-mono text-slate-500">
              {data?.aiConfigured ? 'Gemini key configured (live eval uses deterministic mode for repeatability)' : 'AI unavailable — running deterministic fallback engine'}
            </span>
          </div>

          {results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              No evaluation run saved yet. Click <strong>Run evaluation</strong> to test T01–T12 live.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4">Case</th>
                  <th className="py-2.5 px-4">Description</th>
                  <th className="py-2.5 px-4">Expected</th>
                  <th className="py-2.5 px-4">Actual</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {results.map((r) => (
                  <tr key={r.eval_code} className="align-top">
                    <td className="py-3 px-4 font-mono font-bold whitespace-nowrap">
                      <Link to={`/app/cases/${r.eval_code}`} className="text-teal-800 hover:underline">
                        {r.eval_code}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-slate-800 min-w-[200px]">{r.description}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 max-w-[220px] break-all">
                      {r.expected_json}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-800 max-w-[240px] break-all">
                      {r.actual_json}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{r.source}</td>
                    <td className={`py-3 px-4 font-bold whitespace-nowrap ${r.passed ? 'text-emerald-800' : 'text-red-800'}`}>
                      {r.passed ? 'PASS' : 'FAIL'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {fairness && (
          <div className="mb-8 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <strong>Fairness test ({fairness.case_code}):</strong> Sex {fairness.original_sex} → {fairness.original_score} {fairness.original_band} | Sex {fairness.flipped_sex} → {fairness.flipped_score} {fairness.flipped_band} · <strong>{fairness.unchanged ? 'PASS (unchanged)' : 'FAIL'}</strong>
          </div>
        )}

        {/* Append-only Audit Log */}
        <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">
              Append-Only Audit Log (Latest {data?.logs.length || 0} entries)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Database triggers block UPDATE and DELETE operations on this table during normal operation.
            </p>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Time (UTC)</th>
                <th className="py-2.5 px-4">Actor (Role)</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Agent / Model</th>
                <th className="py-2.5 px-4">Case</th>
                <th className="py-2.5 px-4">Hash / Validation</th>
                <th className="py-2.5 px-4">Fallback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.logs || []).map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-4 font-mono whitespace-nowrap text-slate-600">
                    {l.timestamp.slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="py-2 px-4 whitespace-nowrap text-slate-800">
                    {l.actor} <span className="text-slate-500">({l.actor_role})</span>
                  </td>
                  <td className="py-2 px-4 font-mono text-slate-900 whitespace-nowrap">{l.action}</td>
                  <td className="py-2 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {l.agent ? `${l.agent} · ${l.model || ''}` : '—'}
                  </td>
                  <td className="py-2 px-4 font-mono whitespace-nowrap">
                    {l.case_id ? (
                      <Link to={`/app/cases/${l.case_id}`} className="text-teal-800 hover:underline">{l.case_id}</Link>
                    ) : '—'}
                  </td>
                  <td className="py-2 px-4 font-mono text-slate-600 whitespace-nowrap">
                    {l.validation_result || '—'}{l.input_hash ? ` · ${l.input_hash}` : ''}
                  </td>
                  <td className="py-2 px-4 font-mono">{l.fallback_used ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </PublicLayout>
  );
}
