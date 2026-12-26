import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CaseShell } from '../components/CaseShell.tsx';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import type { CaseDetail, DocumentRecord } from '../shared/types.ts';

interface TemplateMap {
  [key: string]: { type: string; title: string; doc_date: string; text: string };
}

function renderHighlightedText(text: string, quotes: string[]) {
  const valid = quotes.filter((q) => q && q.trim().length >= 3);
  if (valid.length === 0) return text;
  // Highlight first matching quote spans safely via React text nodes (no dangerouslySetInnerHTML!)
  let parts: Array<{ text: string; hit: boolean }> = [{ text, hit: false }];
  for (const q of valid) {
    const next: Array<{ text: string; hit: boolean }> = [];
    for (const seg of parts) {
      if (seg.hit) {
        next.push(seg);
        continue;
      }
      const idx = seg.text.indexOf(q);
      if (idx === -1) {
        next.push(seg);
      } else {
        if (idx > 0) next.push({ text: seg.text.slice(0, idx), hit: false });
        next.push({ text: q, hit: true });
        if (idx + q.length < seg.text.length) next.push({ text: seg.text.slice(idx + q.length), hit: false });
      }
    }
    parts = next;
  }
  return parts.map((p, i) =>
    p.hit ? (
      <mark key={i} className="bg-teal-100 text-teal-950 rounded px-0.5 font-medium">
        {p.text}
      </mark>
    ) : (
      <span key={i}>{p.text}</span>
    )
  );
}

export function CaseDocumentsPage({ caseId }: { caseId: string }) {
  const { showToast, t } = useApp();
  const [data, setData] = useState<CaseDetail | null>(null);
  const [templates, setTemplates] = useState<TemplateMap>({});
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [type, setType] = useState('ultrasound');
  const [docDate, setDocDate] = useState('2026-12-01');
  const [text, setText] = useState('');
  const [patientInDoc, setPatientInDoc] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    apiFetch<{ case: CaseDetail }>(`/api/cases/${encodeURIComponent(caseId)}`)
      .then((res) => {
        setData(res.case);
        setPatientInDoc((prev) => prev || res.case.patient_name);
        if (res.case.documents.length > 0 && !selectedDocId) {
          setSelectedDocId(res.case.documents[0].id);
        }
      })
      .catch((e: Error) => setError(e.message));
  };

  useEffect(() => {
    load();
    apiFetch<{ sampleTemplates: TemplateMap }>('/api/bootstrap')
      .then((b) => setTemplates(b.sampleTemplates))
      .catch(() => {});
  }, [caseId]);

  const loadTemplate = (key: string) => {
    const tpl = templates[key];
    if (!tpl || !data) return;
    setType(tpl.type);
    setTitle(tpl.title);
    setDocDate(tpl.doc_date);
    setPatientInDoc(data.patient_name);
    setText(`Patient: ${data.patient_name}\n${tpl.text}`);
    setError(null);
  };

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setError(null);
    setSaving(true);
    try {
      const res = await apiFetch<{ docId: string; case: CaseDetail; name_mismatch: boolean; conflict: string | null }>(
        `/api/cases/${data.case_code}/documents`,
        {
          method: 'POST',
          body: JSON.stringify({
            type,
            title: title || 'Clinical Note',
            doc_date: docDate,
            patient_name_in_doc: patientInDoc,
            text,
          }),
        }
      );
      setData(res.case);
      setSelectedDocId(res.docId);
      setTitle('');
      setText('');
      if (res.name_mismatch) {
        showToast('Warning: patient name mismatch detected on this document.', 'error');
      } else {
        showToast('Document saved. Click Extract to inspect structured fields.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save document.');
    } finally {
      setSaving(false);
    }
  };

  const handleExtract = async (doc: DocumentRecord) => {
    if (!data) return;
    setBusyDocId(doc.id);
    try {
      const res = await apiFetch<{ case: CaseDetail; source: string; fallbackUsed: boolean; fields: unknown[] }>(
        `/api/cases/${data.case_code}/documents/${doc.id}/extract`,
        { method: 'POST' }
      );
      setData(res.case);
      setSelectedDocId(doc.id);
      showToast(
        res.fallbackUsed
          ? `Extracted ${res.fields.length} field(s) using deterministic fallback.`
          : `Extracted ${res.fields.length} field(s) with verbatim quotes.`
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Extraction failed', 'error');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!data) return;
    try {
      const res = await apiFetch<{ case: CaseDetail }>(`/api/cases/${data.case_code}/documents/${docId}`, {
        method: 'DELETE',
      });
      setData(res.case);
      if (selectedDocId === docId) setSelectedDocId(res.case.documents[0]?.id ?? null);
      showToast('Document removed.');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to remove document', 'error');
    }
  };

  if (!data) {
    return (
      <AppLayout>
        <p className="text-sm text-slate-500">{error || `Loading documents for ${caseId}…`}</p>
      </AppLayout>
    );
  }

  const activeDoc = data.documents.find((d) => d.id === selectedDocId) || data.documents[0] || null;
  const activeQuotes = (activeDoc?.extracted || []).map((f) => f.quote);

  return (
    <CaseShell caseData={data} activeTab="documents">
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Add / Load Sample Form */}
        <section className="lg:col-span-5 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display text-base font-semibold text-slate-900">
              F3. Add or Paste Clinical Document
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Inputs resembling National IDs or phone numbers are rejected automatically. Pasted text only (no scan OCR).
            </p>

            {/* Quick sample loader */}
            <div className="mt-3">
              <label htmlFor="sample-select" className="block text-xs font-medium text-slate-700 mb-1">
                Load sample clinical note
              </label>
              <select
                id="sample-select"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) loadTemplate(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="">Choose a sample template…</option>
                <option value="chol_ultrasound_valid">Ultrasound report (fresh, gallstones)</option>
                <option value="chol_ultrasound_old">Ultrasound report (120 days old)</option>
                <option value="chol_surgeon_note">Surgeon note (RUQ symptoms)</option>
                <option value="chol_mixed_bn_en">Mixed Bangla-English clinical note</option>
                <option value="chol_labs">CBC &amp; blood glucose labs</option>
                <option value="chol_estimate">Itemised cost estimate</option>
                <option value="mri_note_complete_bd">BD MRI spine note (8 wks + neuro exam)</option>
                <option value="mri_referral_bd">BD MRI referring doctor request (BMDC)</option>
                <option value="mri_us_complete">US MRI spine note (CPT 72148, M54.16)</option>
                <option value="prompt_injection_note">Prompt-injection test note</option>
              </select>
            </div>

            <form onSubmit={handleAddDoc} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="ultrasound">Ultrasound</option>
                    <option value="surgeon_note">Surgeon note</option>
                    <option value="clinical_note">Clinical note</option>
                    <option value="lab_report">Lab report (CBC/glucose)</option>
                    <option value="cost_estimate">Itemised cost estimate</option>
                    <option value="referral">Referring doctor request</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Document date</label>
                  <input
                    type="date"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Document title (e.g. Abdominal Ultrasound)"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <input
                value={patientInDoc}
                onChange={(e) => setPatientInDoc(e.target.value)}
                placeholder="Patient name on document (for mismatch check)"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <textarea
                rows={5}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste clinical report text (English or mixed Bangla-English)…"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed"
              />
              {error && <p className="text-xs font-medium text-red-800">{error}</p>}
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {saving ? 'Saving…' : 'Save document'}
              </button>
            </form>
          </div>

          {/* Document list */}
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-700">
              Case Documents ({data.documents.length})
            </div>
            {data.documents.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">No documents attached yet. Paste a note or pick a sample template above.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.documents.map((d) => (
                  <li
                    key={d.id}
                    className={`p-3 flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                      activeDoc?.id === d.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                    onClick={() => setSelectedDocId(d.id)}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{d.title}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {d.type} · {d.doc_date || 'no date'}
                      </p>
                      {d.name_mismatch === 1 && (
                        <p className="text-[11px] font-semibold text-red-800 mt-0.5">
                          Wrong patient name: {d.patient_name_in_doc}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busyDocId === d.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleExtract(d);
                        }}
                        className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        {busyDocId === d.id ? '…' : t.extract}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${d.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(d.id);
                        }}
                        className="p-1 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Right: Highlighted Source & Extracted Fields */}
        <section className="lg:col-span-7 space-y-5">
          {activeDoc ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">{activeDoc.title}</h3>
                    <p className="text-xs text-slate-500 font-mono">
                      {activeDoc.type} · Date: {activeDoc.doc_date || 'missing'} · Extraction source: {activeDoc.extraction_source || 'not run'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyDocId === activeDoc.id}
                    onClick={() => handleExtract(activeDoc)}
                    className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    {busyDocId === activeDoc.id ? 'Extracting…' : t.extract}
                  </button>
                </div>
                <pre className="mt-4 whitespace-pre-wrap font-sans text-sm text-slate-800 leading-relaxed bg-slate-50 rounded-lg border border-slate-200 p-4">
                  {renderHighlightedText(activeDoc.text, activeQuotes)}
                </pre>
                <p className="mt-2 text-xs text-slate-500">
                  Highlighted spans match extracted quotes verbatim. Non-verbatim quotes returned by any model are automatically rejected.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Extracted Structured Fields ({activeDoc.extracted?.length || 0})
                  </h3>
                  <Link
                    to={`/app/cases/${data.case_code}/validate`}
                    className="text-xs font-semibold text-teal-800 hover:underline"
                  >
                    Next: Validate criteria →
                  </Link>
                </div>
                {!activeDoc.extracted || activeDoc.extracted.length === 0 ? (
                  <p className="p-5 text-xs text-slate-500">Click Extract to pull structured clinical fields and quotes.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {activeDoc.extracted.map((f, idx) => (
                      <li key={idx} className="p-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-teal-800">{f.field}</span>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            conf {(f.confidence * 100).toFixed(0)}% · verbatim verified
                          </span>
                        </div>
                        <p className="font-medium text-slate-900 mt-0.5">{f.value}</p>
                        <p className="mt-1 text-xs text-slate-600 bg-teal-50/70 rounded px-2 py-1">
                          &ldquo;{f.quote}&rdquo;
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Select or add a document on the left to inspect highlighted extraction quotes.
            </div>
          )}
        </section>
      </div>
    </CaseShell>
  );
}
