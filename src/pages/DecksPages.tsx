import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PublicLayout } from '../components/Layout.tsx';

interface Slide {
  title: string;
  subtitle?: string;
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
  note?: string;
}

const PRESENTATION_SLIDES: Slide[] = [
  {
    title: 'PreClear',
    subtitle: 'Send the insurer a complete request the first time.',
    bullets: [
      'AI Healthcare Prior Authorization Copilot for hospital insurance desks.',
      'Starting in Dhaka, Bangladesh (English & Bangla), architected to serve the United States.',
      'Provider-side preparation tool — never decides medical necessity, coverage, or treatment.',
    ],
  },
  {
    title: 'The Pain at the Insurance Desk',
    bullets: [
      'Criteria differ by insurer and update frequently.',
      'Papers are missing, outdated, unreadable, or carry the wrong patient name.',
      'Requests bounce back; staff chase status by phone; patients pay out of pocket or wait.',
    ],
  },
  {
    title: 'Pilot Targets (To Validate, Not Measured Facts)',
    bullets: [
      'Packet preparation time: 45 minutes → 10 minutes.',
      'First-pass completeness: 60% → 90%.',
      'Measured during design-partner pilots with 5 private hospitals/diagnostic centres in Dhaka.',
    ],
  },
  {
    title: 'Scope: One Engine, Two Health Markets',
    bullets: [
      'Bangladesh (Shapla Demo Health, BDT): Laparoscopic Cholecystectomy (CH-01..CH-04) & Lumbar Spine MRI (MR-01..MR-04).',
      'United States (Liberty Demo Health, USD, CPT 72148): Lumbar Spine MRI (US-MR-01..US-MR-04 with ICD-10-CM codes).',
      'Red flags immediately trigger urgent clinical escalation warnings.',
    ],
  },
  {
    title: 'Deterministic Code + Guarded AI Agents',
    bullets: [
      'Pure code computes policy eligibility, date freshness, durations, red flags, and the denial-risk indicator.',
      'AI agents extract verbatim quotes, cross-check rules, draft EN/BN packets, and draft payer query replies.',
      'Every model call strips patient names/IDs first and falls back cleanly if AI is unavailable.',
    ],
  },
  {
    title: 'Mandatory Human Approval Gates',
    bullets: [
      'Submit remains disabled until a human reviewer ticks attestation and clicks Approve.',
      'No agent can approve, submit, delete, change rules, or change case status.',
      'All actions, overrides, rule versions, and AI calls record to an append-only audit log.',
    ],
  },
  {
    title: 'Safety, Edge Cases & Fairness',
    bullets: [
      'T01–T12 live evaluation suite including prompt-injection defense (T11), expired policies (T08), and red flags (T07).',
      'Rejects NID/phone patterns; flags wrong patient names, conflicting dates, and duplicate requests.',
      'Fairness guarantee: age, sex, income, and address never affect the denial-risk score.',
    ],
  },
  {
    title: 'Live Walkthrough & Next Steps',
    bullets: [
      'Enter /demo-user for the 5-step guided Officer tour on case T02 (missing ultrasound).',
      'Open /app/cases/US-DEMO for the US CPT 72148 / ICD-10-CM workflow.',
      'Run /audit to verify T01–T12 live.',
    ],
  },
];

const PITCH_SLIDES: Slide[] = [
  {
    title: 'PreClear — Investor & Partner Deck',
    subtitle: 'Send the insurer a complete request the first time.',
    bullets: [
      'Pre-authorization readiness copilot built for hospitals and diagnostic centres.',
      'All payers in the demo are fictional; every revenue figure in this deck is labeled Projection.',
    ],
  },
  {
    title: 'Problem',
    bullets: [
      'Insurance-desk officers manually assemble packets from scattered PDFs, lab sheets, and surgeon notes.',
      'Missing or outdated evidence causes preventable rework and delayed care.',
      'In Dhaka, bilingual Bangla-English clinical notes add friction and manual transcription.',
    ],
  },
  {
    title: 'Solution',
    bullets: [
      'Versioned payer criteria checklists + deterministic 4-check eligibility engine.',
      'Verbatim-quoted extraction, rule-based denial-risk indicator (0–100), and EN/BN packet drafting.',
      'Human-approved submission, rule-linked payer query replies, and 24h/2h escalation tracking.',
    ],
  },
  {
    title: 'Why Now & Why Us',
    bullets: [
      'Private hospital insurance volume is rising across Bangladesh, India, and UAE alongside strict US prior-auth compliance.',
      'Hybrid architecture (code for math/rules + guarded LLM for text) avoids hallucinated denials and works offline via fallback.',
    ],
  },
  {
    title: 'Product Proof (Working Demo)',
    bullets: [
      '30 synthetic cases across all 8 workflow statuses, 2 countries, 2 demo payers.',
      'Live T01–T12 evaluation suite at /audit, including prompt-injection defense and urgent cauda equina escalation.',
      'No unverified customers, testimonials, or partnerships claimed.',
    ],
  },
  {
    title: 'Who Pays & Pricing (Projection)',
    note: 'Hospitals, diagnostic centres, and clinics pay — never patients.',
    table: {
      headers: ['Segment', 'Annual Price (USD)', 'Notes'],
      rows: [
        ['BD clinic / diagnostic centre', 'US$900', 'Projection'],
        ['BD private hospital', 'US$6,000', 'Projection'],
        ['US outpatient practice', 'US$9,000', 'Projection'],
        ['US health system', 'US$120,000', 'Projection'],
        ['India / UAE provider', 'US$10,000', 'Projection'],
      ],
    },
  },
  {
    title: 'Unit Economics (Projection)',
    bullets: [
      'Assumed variable AI + hosting cost: under US$0.20 per case (Projection).',
      'Plus onboarding and human customer support per hospital account.',
      'Hybrid deterministic engine keeps LLM token volume minimal and predictable.',
    ],
  },
  {
    title: '5-Year Revenue Trajectory (Projection)',
    note: 'Year 5 arithmetic: 2.7 + 3.6 + 72 + 14.4 + 7.3 = US$100M. US growth carries most of this projection and depends on integrations, compliance, and funding.',
    table: {
      headers: ['Year', 'BD clinics', 'BD hospitals', 'US practices', 'US systems', 'India/UAE', 'Revenue (Projection)'],
      rows: [
        ['1', '30', '5', '0', '0', '0', 'US$57K'],
        ['2', '200', '40', '20', '0', '0', 'US$600K'],
        ['3', '800', '150', '500', '5', '50', 'US$7.22M'],
        ['4', '1,800', '350', '2,800', '35', '250', 'US$35.62M'],
        ['5', '3,000', '600', '8,000', '120', '730', 'US$100M'],
      ],
    },
  },
  {
    title: 'Geographic Expansion Roadmap',
    bullets: [
      'Local: Dhaka — Bangla & English, direct hospital insurance-desk visits.',
      'National: All BD divisions — local payment methods, national health-data rules.',
      'Global: United States (English, USD, HIPAA, US hosting), then India (EN/HI, INR, DPDP Act) and UAE (AR/EN, AED, in-country hosting).',
    ],
  },
  {
    title: 'First-100 Customers & Ask',
    bullets: [
      'Stage 1: 5 design partners in Dhaka (co-build checklists, measure baseline prep time).',
      'Stage 2: 25 paid pilots (prove completeness uplift vs baseline).',
      'Stage 3: 100 customers through hospital associations, LinkedIn, and insurer referrals.',
    ],
  },
];

function SlideDeckViewer({ slides, label }: { slides: Slide[]; label: string }) {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        setIdx((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        setIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slides.length]);

  const s = slides[idx];

  return (
    <PublicLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex items-center justify-between gap-4 mb-4">
          <p className="text-xs font-medium text-slate-600">{label} · Slide {idx + 1} of {slides.length}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              aria-label="Previous slide"
              className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={idx === slides.length - 1}
              onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
              aria-label="Next slide"
              className="p-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 sm:p-14 min-h-[420px] flex flex-col justify-center">
          <p className="font-mono text-xs font-semibold text-teal-800 mb-3">
            {String(idx + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            {s.title}
          </h1>
          {s.subtitle && <p className="mt-3 text-lg sm:text-xl text-teal-800 font-medium">{s.subtitle}</p>}

          {s.bullets && (
            <ul className="mt-6 space-y-3 text-sm sm:text-base text-slate-700 leading-relaxed list-disc pl-5">
              {s.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}

          {s.table && (
            <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    {s.table.headers.map((h) => (
                      <th key={h} className="py-2.5 px-3 font-semibold whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {s.table.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {s.note && (
            <p className="mt-5 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
              {s.note}
            </p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              className={`px-2.5 py-1 rounded text-xs font-mono ${
                i === idx ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">Use Left/Right arrow keys to navigate slides.</p>
      </div>
    </PublicLayout>
  );
}

export function PresentationPage() {
  return <SlideDeckViewer slides={PRESENTATION_SLIDES} label="Product Presentation (8 slides)" />;
}

export function PitchDeckPage() {
  return <SlideDeckViewer slides={PITCH_SLIDES} label="Business Pitch Deck (10 slides · Figures labeled Projection)" />;
}
