import { useEffect, useState } from 'react';
import { Printer, Send } from 'lucide-react';
import { CaseShell } from '../components/CaseShell.tsx';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import type { CaseDetail, PacketRecord } from '../shared/types.ts';

export function CasePacketPage({ caseId }: { caseId: string }) {
  const { showToast, t } = useApp();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [activePacketId, setActivePacketId] = useState<string | null>(null);
  const [bodyEn, setBodyEn] = useState('');
  const [summaryBn, setSummaryBn] = useState('');
  const [attested, setAttested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const syncPacket = (d: CaseDetail, pickId?: string) => {
    const pkt = (pickId && d.packets.find((p) => p.id === pickId)) || d.packets[0] || null;
    setActivePacketId(pkt?.id ?? null);
    setBodyEn(pkt?.body_en ?? '');
    setSummaryBn(pkt?.summary_bn ?? '');
    setAttested(Boolean(pkt?.approved_at));
  };

  useEffect(() => {
    apiFetch<{ case: CaseDetail }>(`/api/cases/${encodeURIComponent(caseId)}`)
      .then((res) => {
        setData(res.case);
        syncPacket(res.case);
      })
      .catch((e: Error) => setError(e.message));
  }, [caseId]);

  const handleDraft = async (kind: 'request' | 'appeal') => {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ packetId: string; fallbackUsed: boolean; case: CaseDetail }>(
        `/api/cases/${data.case_code}/packet/draft`,
        {
          method: 'POST',
          body: JSON.stringify({ kind }),
        }
      );
      setData(res.case);
      syncPacket(res.case, res.packetId);
      showToast(
        res.fallbackUsed
          ? `Drafted ${kind} packet using template fallback.`
          : `Drafted ${kind} packet from validated findings.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Draft failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!data || !activePacketId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ case: CaseDetail }>(`/api/cases/${data.case_code}/packet/${activePacketId}`, {
        method: 'PUT',
        body: JSON.stringify({ body_en: bodyEn, summary_bn: summaryBn }),
      });
      setData(res.case);
      showToast('Packet edits saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save edits');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    if (!data || !activePacketId) return;
    if (!attested) {
      setError('Please tick the human attestation checkbox before approving.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/cases/${data.case_code}/packet/${activePacketId}`, {
        method: 'PUT',
        body: JSON.stringify({ body_en: bodyEn, summary_bn: summaryBn }),
      });
      const res = await apiFetch<{ case: CaseDetail }>(
        `/api/cases/${data.case_code}/packet/${activePacketId}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ attested: true }),
        }
      );
      setData(res.case);
      showToast('Packet approved by human reviewer. Submit is now enabled.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!data || !activePacketId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ case: CaseDetail }>(
        `/api/cases/${data.case_code}/packet/${activePacketId}/submit`,
        { method: 'POST' }
      );
      setData(res.case);
      showToast(`Submitted to simulated payer inbox! Status: ${res.case.status}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed');
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <AppLayout>
        <p className="text-sm text-slate-500">{error || `Loading packet builder for ${caseId}…`}</p>
      </AppLayout>
    );
  }

  const activePacket: PacketRecord | null = data.packets.find((p) => p.id === activePacketId) || data.packets[0] || null;
  const isApproved = Boolean(activePacket?.approved_at);
  const isSubmitted = Boolean(activePacket?.submitted_at);

  return (
    <CaseShell caseData={data} activeTab="packet">
      {/* Toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleDraft('request')}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold"
          >
            {busy ? 'Working…' : t.draftPacket}
          </button>
          {data.status === 'Denied' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDraft('appeal')}
              className="px-4 py-2 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-900 text-sm font-semibold"
            >
              Draft appeal (existing evidence only)
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!activePacket}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-medium text-slate-800"
          >
            <Printer className="w-4 h-4" />
            Print / PDF
          </button>
        </div>

        {data.packets.length > 0 && (
          <select
            aria-label="Packet version"
            value={activePacket?.id || ''}
            onChange={(e) => syncPacket(data, e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
          >
            {data.packets.map((p) => (
              <option key={p.id} value={p.id}>
                v{p.version} ({p.kind}) {p.submitted_at ? '· Submitted' : p.approved_at ? '· Approved' : '· Draft'}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900 no-print">
          {error}
        </div>
      )}

      {!activePacket ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">
            No packet drafted yet. Click <strong>{t.draftPacket}</strong> to generate an editable English request letter and Bangla patient summary strictly from validated findings.
          </p>
        </div>
      ) : (
        <div className="space-y-6 print-container">
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  English {activePacket.kind === 'appeal' ? 'Appeal' : 'Request'} Letter (v{activePacket.version})
                </h2>
                <span className="text-xs font-mono text-slate-500">{activePacket.generation_source}</span>
              </div>
              <textarea
                rows={16}
                value={bodyEn}
                onChange={(e) => setBodyEn(e.target.value)}
                aria-label="English request letter"
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-xs font-mono leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  বাংলা রোগীর সারসংক্ষেপ (Bangla Summary)
                </h2>
                <span className="text-xs text-slate-500">Cited: {(activePacket.cited_rule_ids || []).join(', ') || 'none'}</span>
              </div>
              <textarea
                rows={16}
                value={summaryBn}
                onChange={(e) => setSummaryBn(e.target.value)}
                aria-label="Bangla patient summary"
                className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {/* F7: Human Approval Gate & Submit */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 no-print">
            <h2 className="font-display text-base font-semibold text-slate-900">
              F7. Human Attestation, Approval &amp; Submission
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Submit remains disabled until a human reviewer ticks the attestation and clicks Approve. No AI agent can approve or submit.
            </p>

            <label className="mt-4 flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={attested}
                disabled={isApproved}
                onChange={(e) => setAttested(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>
                I confirm the clinical facts and evidence quotes cited in this {activePacket.kind} packet have been reviewed against the patient&rsquo;s records (fictional demo attestation).
              </span>
            </label>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveEdits}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800"
              >
                Save edits
              </button>
              <button
                type="button"
                disabled={busy || !attested || isApproved}
                onClick={handleApprove}
                className="px-5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-sm font-semibold"
              >
                {isApproved ? 'Approved' : t.approve}
              </button>
              <button
                type="button"
                disabled={busy || !isApproved || isSubmitted}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-sm font-semibold"
              >
                <Send className="w-4 h-4" />
                {isSubmitted ? 'Submitted' : t.submit}
              </button>
              {isSubmitted && (
                <Link to="/app/inbox" className="text-sm font-semibold text-teal-800 hover:underline ml-2">
                  View in simulated payer inbox →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </CaseShell>
  );
}
