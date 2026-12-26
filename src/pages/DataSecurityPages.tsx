import { useState } from 'react';
import { PublicLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import type { FairnessCheckResult } from '../shared/types.ts';

const SCHEMA_TABLES = [
  ['users', 'id, name, email, role (CHECK officer|doctor|admin), region'],
  ['patients', 'id, synthetic_code, name, age, sex, region (no NID or phone numbers)'],
  ['payers', 'id, name, country (BD|US), currency (BDT|USD), is_demo'],
  ['services', 'id, code, name, country, cpt_code, default_estimate'],
  ['policies', 'id, patient_id FK, payer_id FK, policy_number, start_date, waiting_end_date, expiry_date, covered_services_json, annual_limit, used_amount'],
  ['rules', 'PK(id, version), payer_id FK, service_id FK, text, evidence_type, max_age_days, required, is_active, created_by FK'],
  ['cases', 'id, case_code, patient_id FK, policy_id FK, payer_id FK, service_id FK, owner_id FK, status CHECK, urgency CHECK, estimate, service_date, rule_version, due_at, submitted_at, red_flags_json, eligibility_json, risk_json, completeness_pct, override_reason'],
  ['documents', 'id, case_id FK, type, doc_date, title, patient_name_in_doc, text, extracted_json, extraction_source, name_mismatch'],
  ['findings', 'id, case_id FK, rule_id, rule_version, state CHECK (met|missing|outdated|unclear), quote, document_id FK, reason, validated_at, validated_by, override_reason'],
  ['packets', 'id, case_id FK, version, body_en, summary_bn, cited_rule_ids_json, kind CHECK (request|appeal), generation_source, doctor_attested_by FK, officer_approved_by FK, approved_at, submitted_at'],
  ['messages', 'id, case_id FK, direction, kind, linked_rule_id, body, draft_reply, generation_source, approved_by FK, sent_at'],
  ['escalations', 'id, case_id FK, reason, urgency, assigned_to FK, hours_overdue, status CHECK (open|resolved)'],
  ['audit_log', 'id AUTOINCREMENT, timestamp, actor, actor_role, action, agent, model, case_id, rule_version, input_hash, output_json, validation_result, fallback_used, reason (BEFORE UPDATE/DELETE triggers enforce append-only)'],
  ['eval_cases / eval_results', 'T01–T12 evaluation definitions and live run records with expected, actual, passed, and source'],
];

export function DataPage() {
  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Data Schema &amp; Synthetic Data Statement
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            PreClear uses a relational SQLite database with enforced foreign keys, CHECK constraints, unique indexes, and append-only audit triggers.
          </p>
        </div>

        <section className="rounded-xl border border-teal-200 bg-teal-50/60 p-6 text-sm text-teal-950 space-y-2">
          <h2 className="font-display text-base font-semibold">Synthetic Data Statement</h2>
          <p>
            All 30 cases, patient names, policy numbers, payers (Shapla Demo Health, Liberty Demo Health), clinical notes, and rules in this deployment are 100% synthetic and fictional. No real patient information, national ID numbers, or phone numbers are stored or permitted.
          </p>
          <p>
            <strong>Case memory &amp; isolation:</strong> History, officer corrections, and packet versions persist per case only. No memory crosses patients, and AI models never modify rules or learn from patient notes.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">Relational Tables &amp; Constraints</h2>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Table</th>
                <th className="py-2.5 px-4">Columns &amp; Constraints</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {SCHEMA_TABLES.map(([name, cols]) => (
                <tr key={name}>
                  <td className="py-3 px-4 font-mono font-bold text-teal-800 whitespace-nowrap">{name}</td>
                  <td className="py-3 px-4 font-mono text-slate-700 leading-relaxed">{cols}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700 space-y-2">
          <h2 className="font-display text-base font-semibold text-slate-900">Data Flow &amp; Regional Isolation (Planned Production)</h2>
          <p>
            1. Officer registers synthetic case → 2. Documents stored locally in case record (checked for NID/phone patterns and patient-name mismatch) → 3. Before any model call, patient name and identifier-like tokens are stripped → 4. Rules lookup is exact by payer + service + active version → 5. Deterministic code computes dates, eligibility, red flags, and denial-risk score → 6. Production design isolates each country&rsquo;s data (Bangladesh, United States, India, UAE) in its own hosting region.
          </p>
        </section>
      </div>
    </PublicLayout>
  );
}

export function SecurityPage() {
  const [fairness, setFairness] = useState<FairnessCheckResult | null>(null);
  const runFairness = async () => {
    const res = await apiFetch<FairnessCheckResult>('/api/cases/T02/fairness-check', { method: 'POST' });
    setFairness(res);
  };

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Security, Privacy &amp; Responsible AI
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600">
            Built with server-enforced role checks, prompt-injection defense, identifier redaction, and transparent rule-based scoring.
          </p>
        </div>

        {/* Role permissions */}
        <section className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50">
            <h2 className="text-sm font-semibold text-slate-900">Role Permissions (Enforced Server-Side)</h2>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-4">Permitted Actions</th>
                <th className="py-2.5 px-4">Blocked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Officer</td>
                <td className="py-3 px-4 text-slate-700">Create cases, upload/extract docs, validate, draft, attest, approve and submit packets, reply drafts.</td>
                <td className="py-3 px-4 text-slate-600">Rule version publishing, overrides, resolving escalations, demo reset (HTTP 403).</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Doctor</td>
                <td className="py-3 px-4 text-slate-700">Confirm clinical facts, attest packets, log clinical overrides with written reason.</td>
                <td className="py-3 px-4 text-slate-600">Rule changes, resolving escalations, demo reset (HTTP 403).</td>
              </tr>
              <tr>
                <td className="py-3 px-4 font-semibold text-slate-900">Supervisor / Admin</td>
                <td className="py-3 px-4 text-slate-700">Manage versioned rules, overrides, escalations, audit review, and one-click demo reset.</td>
                <td className="py-3 px-4 text-slate-600">Cannot modify or delete existing rows in append-only audit_log.</td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Fairness Proof */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">Fairness Test (Age, Sex, Income, Address Never Used)</h2>
              <p className="text-xs text-slate-600 mt-1">
                Prove live that flipping patient sex on case T02 leaves the denial-risk score completely unchanged.
              </p>
            </div>
            <button
              type="button"
              onClick={runFairness}
              className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
            >
              Run fairness test
            </button>
          </div>
          {fairness && (
            <p className="mt-4 pt-3 border-t border-slate-100 text-xs font-mono text-emerald-900">
              {fairness.case_code}: sex {fairness.original_sex} → {fairness.original_score} {fairness.original_band} | sex {fairness.flipped_sex} → {fairness.flipped_score} {fairness.flipped_band} · {fairness.unchanged ? 'PASS (identical)' : 'FAIL'}
            </p>
          )}
        </section>

        {/* Production Plan vs Demo */}
        <div className="grid md:grid-cols-2 gap-6 text-sm">
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">Active Demo Safeguards</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-700 text-xs leading-relaxed">
              <li>Synthetic data only; visible warning banner across all screens.</li>
              <li>Server rejects inputs resembling Bangladesh/US national IDs or phone numbers.</li>
              <li>Patient names and IDs are stripped before any Gemini API call.</li>
              <li>All SQL queries are parameterized; React escapes rendered text.</li>
              <li>AI rate limit (30 req/min/IP) and 20-second timeout with deterministic fallback.</li>
              <li>Secrets stay exclusively in server environment variables.</li>
              <li>Prompt injection inside notes (T11) is treated as untrusted data and ignored.</li>
            </ul>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
            <h2 className="font-display text-base font-semibold text-slate-900">Production Plan (Planned, Not Certified)</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-slate-700 text-xs leading-relaxed">
              <li>Explicit patient consent before processing &amp; strict purpose limitation.</li>
              <li>Encryption in transit (TLS 1.3) and at rest (KMS-managed keys).</li>
              <li>Configurable retention per hospital contract &amp; deletion on request.</li>
              <li>In-country hosting &amp; Postgres Row-Level Security per tenant/country.</li>
              <li>Legal review under Bangladesh data protection law before live BD data.</li>
              <li>HIPAA readiness assessment &amp; Business Associate Agreements (BAAs) before any US patient data.</li>
            </ul>
          </section>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 text-xs text-slate-600 space-y-1">
          <h2 className="font-display text-sm font-semibold text-slate-900">Known Limits</h2>
          <p>Fictional payer rules only · Simulated payer inbox (no real insurer API) · Pasted text only (no scanned PDF/image OCR) · No live EHR integration · Public demo uses role headers rather than real hospital SSO.</p>
        </section>
      </div>
    </PublicLayout>
  );
}
