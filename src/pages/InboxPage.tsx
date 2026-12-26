import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useApp } from '../lib/context.tsx';
import { Link } from '../lib/router.tsx';
import type { CaseSummary, MessageRecord } from '../shared/types.ts';

export function InboxPage() {
  const { showToast } = useApp();
  const [messages, setMessages] = useState<(MessageRecord & { case_status?: string })[]>([]);
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [simCase, setSimCase] = useState('BD-103');
  const [simRule, setSimRule] = useState('CH-01');
  const [simText, setSimText] = useState('');
  const [replyEdits, setReplyEdits] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = () => {
    apiFetch<{ messages: (MessageRecord & { case_status?: string })[] }>('/api/inbox')
      .then((res) => {
        setMessages(res.messages);
        const init: Record<string, string> = {};
        res.messages.forEach((m) => {
          if (m.draft_reply) init[m.id] = m.draft_reply;
        });
        setReplyEdits(init);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
    apiFetch<{ cases: CaseSummary[] }>('/api/cases')
      .then((res) => setCases(res.cases))
      .catch(() => {});
  }, []);

  const handleSimulateReply = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ linked_rule_id: string; fallbackUsed: boolean }>('/api/inbox/simulate-reply', {
        method: 'POST',
        body: JSON.stringify({
          case_id: simCase,
          rule_id: simRule,
          query_text: simText || undefined,
        }),
      });
      setSimText('');
      showToast(`Simulated payer query linked to ${res.linked_rule_id}. Draft reply created.`);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Simulation failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveSend = async (msg: MessageRecord) => {
    setBusy(true);
    try {
      await apiFetch(`/api/inbox/${msg.id}/approve-send`, {
        method: 'POST',
        body: JSON.stringify({ reply_text: replyEdits[msg.id] ?? msg.draft_reply }),
      });
      showToast(`Approved & sent reply for ${msg.case_code}.`);
      load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Send failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout>
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          F8. Simulated Payer Inbox
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Incoming payer requests are linked to their rule ID with a drafted response. A human must approve before any reply is sent.
        </p>
      </div>

      {/* Simulate inbound payer query */}
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Trigger Simulated Payer &ldquo;More Information&rdquo; Reply
        </h2>
        <div className="mt-3 grid sm:grid-cols-12 gap-3">
          <select
            aria-label="Case"
            value={simCase}
            onChange={(e) => setSimCase(e.target.value)}
            className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
          >
            {cases.slice(0, 20).map((c) => (
              <option key={c.id} value={c.case_code}>
                {c.case_code} ({c.status})
              </option>
            ))}
          </select>
          <select
            aria-label="Rule ID"
            value={simRule}
            onChange={(e) => setSimRule(e.target.value)}
            className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
          >
            {['CH-01', 'CH-02', 'CH-03', 'CH-04', 'MR-01', 'MR-02', 'MR-03', 'MR-04', 'US-MR-01', 'US-MR-04'].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            value={simText}
            onChange={(e) => setSimText(e.target.value)}
            placeholder="Optional custom payer query text…"
            className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={busy}
            onClick={handleSimulateReply}
            className="sm:col-span-3 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap"
          >
            {busy ? 'Simulating…' : 'Simulate reply'}
          </button>
        </div>
      </section>

      {/* Message threads */}
      <div className="space-y-4">
        {messages.map((m) => (
          <div key={m.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/app/cases/${m.case_code}`} className="font-mono font-bold text-teal-800 hover:underline">
                  {m.case_code}
                </Link>
                <span className="text-slate-400">·</span>
                <span className="font-medium text-slate-700">
                  {m.direction === 'inbound_payer' ? `From ${m.payer_name}` : 'Sent by Hospital Desk'}
                </span>
                {m.linked_rule_id && (
                  <>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono font-semibold text-amber-800">Rule {m.linked_rule_id}</span>
                  </>
                )}
              </div>
              <span className="font-mono text-slate-500">{m.created_at.slice(0, 16).replace('T', ' ')} UTC</span>
            </div>

            <p className="mt-3 text-sm text-slate-900 whitespace-pre-wrap">{m.body}</p>

            {m.direction === 'inbound_payer' && m.draft_reply && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Drafted response ({m.generation_source || 'template-fallback'}) — human approval required
                </label>
                <textarea
                  rows={5}
                  disabled={Boolean(m.sent_at)}
                  value={replyEdits[m.id] ?? m.draft_reply}
                  onChange={(e) => setReplyEdits((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800"
                />
                <div className="mt-2.5 flex items-center gap-3">
                  {m.sent_at ? (
                    <span className="text-xs font-semibold text-emerald-800">
                      Approved &amp; sent {m.sent_at.slice(0, 16).replace('T', ' ')} UTC
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApproveSend(m)}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Approve &amp; send reply
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </AppLayout>
  );
}
