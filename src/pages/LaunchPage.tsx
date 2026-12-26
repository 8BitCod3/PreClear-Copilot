import { Copy } from 'lucide-react';
import { PublicLayout } from '../components/Layout.tsx';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';

const LAUNCH_POST = `Introducing PreClear: send the insurer a complete request the first time.

Hospital insurance desks lose hours chasing missing ultrasound dates, lab sheets, and payer-specific checklists before a patient's surgery or MRI can be approved.

We built PreClear as a provider-side readiness copilot starting in Dhaka (English + Bangla), with a matching US rule pack (CPT 72148 / ICD-10-CM) running on the exact same engine:
• Pure code checks policy eligibility, waiting periods, limits, date freshness, red flags, and a transparent denial-risk indicator (0–100).
• Guarded AI extracts verbatim quotes (rejecting invented quotes) and drafts English request letters + Bangla patient summaries.
• Human approval is mandatory before submission, appeal, or payer reply.

All demo payers and rules in our live sandbox are fictional — zero real patient data. Try the guided tour or run our T01–T12 evaluation live.`;

export function LaunchPage() {
  const { showToast } = useApp();

  const handleCopy = () => {
    navigator.clipboard?.writeText(LAUNCH_POST);
    showToast('Launch post copied to clipboard.');
  };

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Launch Plan &amp; Go-to-Market
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl">
            Honest go-to-market plan for PreClear. No fabricated customers, testimonials, partnerships, or measured traction claims.
          </p>
        </div>

        {/* Launch Post */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <h2 className="font-display text-lg font-semibold text-slate-900">Launch Post Copy</h2>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy post
            </button>
          </div>
          <pre className="mt-4 whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed">
            {LAUNCH_POST}
          </pre>
        </section>

        {/* First-100 Plan */}
        <section>
          <h2 className="font-display text-2xl font-bold text-slate-900 mb-4">First-100 Customers Plan</h2>
          <div className="grid md:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="font-mono text-xs font-bold text-teal-800">Stage 1 · 5 Design Partners</p>
              <h3 className="mt-1 font-display text-base font-semibold text-slate-900">Co-design in Dhaka</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <strong>Offer:</strong> 60-day no-fee sandbox setup with tailored payer checklists for cholecystectomy and lumbar MRI.
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <strong>Success measure:</strong> Baseline vs pilot packet prep time (target: 45 → 10 min) and completeness (target: 60% → 90%).
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="font-mono text-xs font-bold text-teal-800">Stage 2 · 25 Paid Pilots</p>
              <h3 className="mt-1 font-display text-base font-semibold text-slate-900">Convert to annual contracts</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <strong>Offer:</strong> Annual clinic (US$900 projection) or hospital (US$6,000 projection) subscription with staff training in Bangla &amp; English.
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <strong>Success measure:</strong> &ge; 80% weekly active desk usage and measurable drop in bounce-back rework.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="font-mono text-xs font-bold text-teal-800">Stage 3 · 100 Customers</p>
              <h3 className="mt-1 font-display text-base font-semibold text-slate-900">Referral-led expansion</h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <strong>Offer:</strong> Referral credit for hospitals introducing peer diagnostic centres or branch facilities across BD divisions.
              </p>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                <strong>Success measure:</strong> 30%+ of new accounts sourced from peer referrals and insurer desk introductions.
              </p>
            </div>
          </div>
        </section>

        {/* Channels */}
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900 mb-3">Distribution Channels</h2>
          <ul className="grid sm:grid-cols-2 gap-3 text-sm text-slate-700 list-disc pl-5">
            <li>Direct visits to private hospital insurance desks in Dhaka.</li>
            <li>Private hospital &amp; diagnostic centre healthcare associations.</li>
            <li>LinkedIn product walkthroughs showing real gap-to-complete workflows.</li>
            <li>Insurer referrals (fewer incomplete requests reduces insurer review cost too).</li>
          </ul>
          <div className="mt-6 pt-4 border-t border-slate-100">
            <Link
              to="/demo-user"
              className="inline-block px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
            >
              Try the live demo
            </Link>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
