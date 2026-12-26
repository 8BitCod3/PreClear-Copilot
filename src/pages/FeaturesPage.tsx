import { PublicLayout } from '../components/Layout.tsx';
import { Link } from '../lib/router.tsx';

const FEATURES = [
  { id: 'F1', name: 'Case intake', where: '/app/new', do: 'Choose patient, payer and service', see: 'A new case with its criteria checklist.', status: 'Built & verified' },
  { id: 'F2', name: 'Eligibility check', where: '/app/cases/T01', do: 'Click Check eligibility', see: 'Result and the four checks behind it.', status: 'Built & verified' },
  { id: 'F3', name: 'Document extraction', where: '/app/cases/T01/documents', do: 'Paste or load a sample clinical note, click Extract', see: 'Structured fields, each with the source sentence highlighted.', status: 'Built & verified' },
  { id: 'F4', name: 'Criteria validation', where: '/app/cases/T02/validate', do: 'Click Validate', see: 'Met, Missing or Outdated per rule ID, with evidence.', status: 'Built & verified' },
  { id: 'F5', name: 'Denial-risk indicator', where: '/app/cases/T02/validate', do: 'Add the missing sample document', see: 'Score and band change, with the point breakdown.', status: 'Built & verified' },
  { id: 'F6', name: 'Request drafting', where: '/app/cases/T01/packet', do: 'Click Draft packet', see: 'Editable English request letter and Bangla patient summary; export by print/PDF.', status: 'Built & verified' },
  { id: 'F7', name: 'Human approval and submission', where: '/app/cases/T01/packet', do: 'Tick the attestation, Approve, Submit', see: 'Status Submitted in the simulated payer inbox. Submit stays disabled until approved.', status: 'Built & verified' },
  { id: 'F8', name: 'Payer communication', where: '/app/inbox', do: 'Trigger a simulated "more information" reply', see: 'The query linked to its rule ID and a drafted response.', status: 'Built & verified' },
  { id: 'F9', name: 'Escalation and tracking', where: '/app/queue', do: 'Click Simulate 24 hours', see: 'Overdue cases escalated, sorted by urgency and age.', status: 'Built & verified' },
  { id: 'F10', name: 'US rule pack', where: '/app/cases/US-DEMO', do: 'Validate and draft', see: 'The same flow with US criteria, USD and CPT/ICD-10 codes.', status: 'Built & verified' },
  { id: 'Appeal', name: 'Draft appeal on denial', where: '/app/cases/BD-110/packet', do: 'Click Draft appeal on a Denied case', see: 'Appeal letter citing only evidence already in the case record.', status: 'Built & verified' },
];

export function FeaturesPage() {
  return (
    <PublicLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
          Published Feature Claims (F1–F10)
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-2xl">
          Every claim below links directly to its working screen in the live demo. All payers and criteria are fictional demo rules. Test verification details appear on{' '}
          <Link to="/audit" className="text-teal-800 underline underline-offset-2">/audit</Link>.
        </p>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Feature</th>
                <th className="py-3 px-4">Where</th>
                <th className="py-3 px-4">What to do</th>
                <th className="py-3 px-4">What you see</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {FEATURES.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono font-bold text-teal-800 whitespace-nowrap">{f.id}</td>
                  <td className="py-3.5 px-4 font-medium text-slate-900 whitespace-nowrap">{f.name}</td>
                  <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap">
                    <Link to={f.where} className="text-teal-800 hover:underline">{f.where}</Link>
                  </td>
                  <td className="py-3.5 px-4 text-slate-700">{f.do}</td>
                  <td className="py-3.5 px-4 text-slate-700">{f.see}</td>
                  <td className="py-3.5 px-4 text-xs font-semibold text-emerald-800 whitespace-nowrap">{f.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PublicLayout>
  );
}
