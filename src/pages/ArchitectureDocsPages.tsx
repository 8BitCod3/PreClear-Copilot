import { PublicLayout } from '../components/Layout.tsx';
import { Link } from '../lib/router.tsx';

export function ArchitecturePage() {
  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            System Architecture
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl">
            Deterministic code handles eligibility, dates, red flags, and denial-risk scoring. Guarded AI agents only extract quoted text, cross-check rules, and draft letters/replies—always gated behind human approval.
          </p>
        </div>

        {/* Clean inline SVG architecture diagram */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-8 overflow-x-auto">
          <svg viewBox="0 0 920 380" className="w-full min-w-[700px] h-auto" role="img" aria-label="PreClear architecture diagram showing UI, Express API, SQLite database, Orchestrator, 4 AI agents, deterministic engine, and human approval gates">
            <defs>
              <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#0F766E" />
              </marker>
            </defs>

            {/* Layer labels */}
            <text x="20" y="26" fontSize="11" fontWeight="600" fill="#64748B">CLIENT UI</text>
            <text x="235" y="26" fontSize="11" fontWeight="600" fill="#64748B">SERVER API &amp; GUARDS</text>
            <text x="485" y="26" fontSize="11" fontWeight="600" fill="#64748B">ORCHESTRATOR &amp; AGENTS</text>
            <text x="735" y="26" fontSize="11" fontWeight="600" fill="#64748B">HUMAN GATES &amp; DB</text>

            {/* UI box */}
            <rect x="20" y="45" width="165" height="220" rx="10" fill="#F0FDFA" stroke="#0F766E" strokeWidth="1.5" />
            <text x="36" y="72" fontSize="13" fontWeight="700" fill="#115E59">React + TypeScript</text>
            <text x="36" y="96" fontSize="11" fill="#334155">· Public landing &amp; decks</text>
            <text x="36" y="116" fontSize="11" fill="#334155">· Intake / Cases / Docs</text>
            <text x="36" y="136" fontSize="11" fill="#334155">· Validate &amp; Risk view</text>
            <text x="36" y="156" fontSize="11" fill="#334155">· Packet &amp; Print/PDF</text>
            <text x="36" y="176" fontSize="11" fill="#334155">· Payer Inbox &amp; Queue</text>
            <text x="36" y="196" fontSize="11" fill="#334155">· Admin &amp; Live Audit</text>
            <text x="36" y="222" fontSize="10" fill="#0F766E">EN / BN toggle · 375px OK</text>

            {/* Express API */}
            <rect x="235" y="45" width="195" height="145" rx="10" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
            <text x="252" y="72" fontSize="13" fontWeight="700" fill="#0F172A">Express API (server.ts)</text>
            <text x="252" y="96" fontSize="11" fill="#334155">· Role checks (officer/doc/admin)</text>
            <text x="252" y="116" fontSize="11" fill="#334155">· NID / phone pattern blocker</text>
            <text x="252" y="136" fontSize="11" fill="#334155">· PII stripper before LLM calls</text>
            <text x="252" y="156" fontSize="11" fill="#334155">· State transition validator</text>
            <text x="252" y="176" fontSize="11" fill="#334155">· Per-IP AI rate limiter</text>

            {/* Deterministic Rules Engine */}
            <rect x="235" y="210" width="195" height="140" rx="10" fill="#ECFDF5" stroke="#047857" strokeWidth="1.5" />
            <text x="252" y="236" fontSize="13" fontWeight="700" fill="#065F46">Deterministic Code</text>
            <text x="252" y="258" fontSize="11" fill="#064E3B">· 4-check Eligibility engine</text>
            <text x="252" y="278" fontSize="11" fill="#064E3B">· Date/duration math (90d/30d)</text>
            <text x="252" y="298" fontSize="11" fill="#064E3B">· Red-flag detector (urgent)</text>
            <text x="252" y="318" fontSize="11" fill="#064E3B">· Denial-risk indicator (0–100)</text>
            <text x="252" y="338" fontSize="10" fill="#047857">Never uses age, sex, or income</text>

            {/* AI Orchestrator */}
            <rect x="485" y="45" width="200" height="235" rx="10" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
            <text x="502" y="72" fontSize="13" fontWeight="700" fill="#0F172A">Agent Orchestrator</text>
            <text x="502" y="92" fontSize="10" fill="#64748B">Strict JSON · 1 retry · 20s timeout</text>

            <rect x="500" y="106" width="170" height="32" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="510" y="126" fontSize="11" fontWeight="600" fill="#0F172A">A. Extractor (verbatim)</text>

            <rect x="500" y="146" width="170" height="32" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="510" y="166" fontSize="11" fontWeight="600" fill="#0F172A">B. Validator (rule citations)</text>

            <rect x="500" y="186" width="170" height="32" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="510" y="206" fontSize="11" fontWeight="600" fill="#0F172A">C. Drafter (EN + BN)</text>

            <rect x="500" y="226" width="170" height="32" rx="6" fill="#F8FAFC" stroke="#CBD5E1" />
            <text x="510" y="246" fontSize="11" fontWeight="600" fill="#0F172A">D. Communicator (draft)</text>

            {/* Fallback Box */}
            <rect x="485" y="295" width="200" height="55" rx="8" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.2" />
            <text x="500" y="318" fontSize="11" fontWeight="700" fill="#92400E">Deterministic Fallback</text>
            <text x="500" y="336" fontSize="10" fill="#78350F">Template + regex + visible badge</text>

            {/* Human Gates */}
            <rect x="735" y="45" width="165" height="145" rx="10" fill="#FEF2F2" stroke="#B91C1C" strokeWidth="1.3" />
            <text x="750" y="72" fontSize="13" fontWeight="700" fill="#7F1D1D">Human Gates</text>
            <text x="750" y="96" fontSize="11" fill="#7F1D1D">· Attestation + Approve</text>
            <text x="750" y="116" fontSize="11" fill="#7F1D1D">· Submit packet / appeal</text>
            <text x="750" y="136" fontSize="11" fill="#7F1D1D">· Send payer reply</text>
            <text x="750" y="156" fontSize="11" fill="#7F1D1D">· Written overrides</text>
            <text x="750" y="176" fontSize="11" fill="#7F1D1D">· Admin rule versions</text>

            {/* SQLite DB */}
            <rect x="735" y="210" width="165" height="140" rx="10" fill="#FFFFFF" stroke="#475569" strokeWidth="1.5" />
            <text x="750" y="236" fontSize="13" fontWeight="700" fill="#0F172A">SQLite (node:sqlite)</text>
            <text x="750" y="258" fontSize="11" fill="#334155">· 15 relational tables</text>
            <text x="750" y="278" fontSize="11" fill="#334155">· PRAGMA foreign_keys</text>
            <text x="750" y="298" fontSize="11" fill="#334155">· CHECK constraints</text>
            <text x="750" y="318" fontSize="11" fill="#334155">· Append-only audit_log</text>
            <text x="750" y="338" fontSize="10" fill="#64748B">Triggers block UPD/DEL</text>

            {/* Arrows */}
            <line x1="185" y1="115" x2="233" y2="115" stroke="#0F766E" strokeWidth="1.8" markerEnd="url(#arrow)" />
            <line x1="430" y1="115" x2="483" y2="115" stroke="#0F766E" strokeWidth="1.8" markerEnd="url(#arrow)" />
            <line x1="332" y1="190" x2="332" y2="208" stroke="#0F766E" strokeWidth="1.8" markerEnd="url(#arrow)" />
            <line x1="430" y1="280" x2="733" y2="280" stroke="#0F766E" strokeWidth="1.6" strokeDasharray="4 3" markerEnd="url(#arrow)" />
            <line x1="585" y1="280" x2="585" y2="293" stroke="#D97706" strokeWidth="1.5" markerEnd="url(#arrow)" />
            <line x1="685" y1="115" x2="733" y2="115" stroke="#0F766E" strokeWidth="1.8" markerEnd="url(#arrow)" />
            <line x1="818" y1="190" x2="818" y2="208" stroke="#0F766E" strokeWidth="1.8" markerEnd="url(#arrow)" />
          </svg>
        </div>

        <div className="grid md:grid-cols-3 gap-5 text-sm">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display font-semibold text-slate-900">Read-Only Agent Limits</h2>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              No AI agent has permission to approve a packet, submit to the payer inbox, delete data, change rule versions, or transition case status.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display font-semibold text-slate-900">Gemini Interactions API</h2>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              Server-side calls use <code className="font-mono">@google/genai</code> with <code className="font-mono">gemini-helium</code>, strict JSON schema output, <code className="font-mono">store: false</code>, and zero client exposure of API keys.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display font-semibold text-slate-900">Zero-Downtime Fallback</h2>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              If the API key is absent, rate-limited, or times out, deterministic extraction and template drafting keep the workflow 100% functional with a visible fallback badge.
            </p>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}

export function DocsPage() {
  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8 text-sm text-slate-700 leading-relaxed">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Documentation &amp; Assumptions
          </h1>
          <p className="mt-2 text-slate-600">Setup, user guide, architecture assumptions, API reference, and known limits.</p>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
          <h2 className="font-display text-lg font-semibold text-slate-900">1. Quick Start &amp; User Guide</h2>
          <p>
            Start at <Link to="/demo-user" className="text-teal-800 underline">/demo-user</Link> for a 5-step guided Officer tour on case <code className="font-mono">T02</code> (missing ultrasound). Or open <Link to="/demo-admin" className="text-teal-800 underline">/demo-admin</Link> to inspect versioned rules, users, escalations, and reset the 30-case synthetic database.
          </p>
          <p>
            Run the live test suite (T01–T12 + fairness check) anytime on <Link to="/audit" className="text-teal-800 underline">/audit</Link>.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
          <h2 className="font-display text-lg font-semibold text-slate-900">2. Recorded Assumptions</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li><strong>Embedded relational database:</strong> Uses Node 22 built-in <code className="font-mono">node:sqlite</code> (<code className="font-mono">.data/preclear.db</code>) with foreign keys, CHECK constraints, and append-only audit triggers so the entire app boots immediately with zero external provisioning blockers. Production design targets PostgreSQL with Row-Level Security and in-country regional isolation.</li>
            <li><strong>Service date anchor:</strong> Synthetic test cases evaluate against planned service date <code className="font-mono">2026-12-26</code> so freshness windows (90-day ultrasound, 30-day labs, T03 120-day outdated ultrasound) stay deterministic and reproducible.</li>
            <li><strong>AI fallback mode:</strong> When <code className="font-mono">GEMINI_API_KEY</code> is absent or unreachable, deterministic extraction and template letters run automatically and display &ldquo;AI unavailable, manual review&rdquo; while logging <code className="font-mono">fallback_used: true</code> in <code className="font-mono">audit_log</code>.</li>
            <li><strong>Demo authentication:</strong> No login wall on public demo routes; role switching uses <code className="font-mono">x-demo-role</code> headers enforced server-side. Production requires SSO/OAuth + MFA.</li>
            <li><strong>Rule pack versioning:</strong> Publishing a new rule version preserves prior versions as inactive for auditability.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
          <h2 className="font-display text-lg font-semibold text-slate-900">3. REST API Reference</h2>
          <div className="font-mono text-xs space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto">
            <div>GET  /api/bootstrap — payers, services, synthetic patients, sampleTemplates</div>
            <div>GET  /api/cases?status=&amp;payer=&amp;q= — list synthetic cases</div>
            <div>POST /api/cases — F1 intake (creates checklist &amp; flags duplicates)</div>
            <div>GET  /api/cases/:id — full case detail, policy, rules, docs, findings, packets</div>
            <div>POST /api/cases/:id/eligibility — F2 deterministic 4-check eligibility</div>
            <div>POST /api/cases/:id/documents — save doc (NID/phone guard, mismatch check)</div>
            <div>POST /api/cases/:id/documents/:docId/extract — F3 Extractor agent</div>
            <div>POST /api/cases/:id/validate — F4/F5 Validator + denial-risk indicator</div>
            <div>POST /api/cases/:id/packet/draft — F6 request or appeal draft (EN + BN)</div>
            <div>POST /api/cases/:id/packet/:pktId/approve — F7 human attestation &amp; approve</div>
            <div>POST /api/cases/:id/packet/:pktId/submit — F7 submit (blocked if unapproved)</div>
            <div>POST /api/cases/:id/fairness-check — proves flipping sex leaves score unchanged</div>
            <div>POST /api/cases/:id/override — Admin/Doctor override with written reason</div>
            <div>GET  /api/inbox · POST /api/inbox/simulate-reply · POST /api/inbox/:id/approve-send</div>
            <div>GET  /api/queue · POST /api/queue/simulate-24h · POST /api/queue/:id/resolve</div>
            <div>GET  /api/admin/overview · POST /api/admin/rules · POST /api/admin/reset</div>
            <div>GET  /api/audit · POST /api/audit/run-eval — live T01–T12 evaluation</div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-1.5">
          <h2 className="font-display text-lg font-semibold text-slate-900">4. Known Limits</h2>
          <p className="text-xs sm:text-sm">
            Fictional demo payers and criteria only · Simulated payer inbox (no live insurer EDI/FHIR integration) · Pasted text only (no scanned PDF/image OCR) · No EHR connection · No real patient data permitted · Git repository URL is managed outside this container environment.
          </p>
        </section>
      </div>
    </PublicLayout>
  );
}

export function PromptPage() {
  return (
    <PublicLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          Build Prompt Specification
        </h1>
        <p className="mt-2 text-sm text-slate-600 mb-6">
          Summary of the product specification used to build, test, and document PreClear.
        </p>
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-xs font-mono leading-relaxed text-slate-800 whitespace-pre-wrap">
{`ROLE & GOAL:
Build PreClear — AI Healthcare Prior Authorization Copilot.
One-line message: "Send the insurer a complete request the first time."
Provider-side only. Never decides medical necessity, coverage, or treatment.

SCOPE & RULES (FICTIONAL DEMO):
- Shapla Demo Health (BD, BDT): Laparoscopic Cholecystectomy (CH-01..CH-04), Lumbar Spine MRI (MR-01..MR-04).
- Liberty Demo Health (US, USD, CPT 72148): Lumbar Spine MRI (US-MR-01..US-MR-04 with ICD-10-CM code).
- Red flags: suspected cauda equina, cancer history with new back pain, suspected spinal infection, significant trauma, progressive neurological deficit.

DETERMINISTIC ENGINE (CODE, NOT AI):
- Eligibility: active policy on service date, waiting period complete, service covered, remaining annual limit vs estimate.
- Denial-risk indicator (rule-based): missing/unclear +30, outdated +20, over annual limit +25, inactive/waiting/not covered = 100. Cap 100. 0-19 Low, 20-49 Medium, 50+ High.
- Escalation: Submitted >24h routine (urgent >2h) flagged to supervisor.

AGENTS (STRICT JSON, 1 RETRY, 20s TIMEOUT, FALLBACK):
- A. Extractor (verbatim quotes only)
- B. Validator (rule IDs + deterministic date/red-flag math)
- C. Drafter (English letter + Bangla summary, validated findings only)
- D. Communicator (payer query linked to rule ID + reply draft)
No agent can approve, submit, delete, change rules, or change status.

FEATURES & EVALS:
- F1..F10 published at /features; T01..T12 evaluated live at /audit.
- 30 synthetic cases across all statuses, both payers, both services, including US-DEMO.
- Routes: /, /app, /features, /demo-user, /demo-admin, /admin, /data, /security, /architecture, /docs, /prompt, /presentation (8 slides), /pitchdeck (10 slides), /audit, /launch.`}
        </div>
      </div>
    </PublicLayout>
  );
}
