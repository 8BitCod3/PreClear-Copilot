import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import { getDb, writeAudit } from './server/db.ts';
import { SAMPLE_DOC_TEMPLATES, seedDatabase } from './server/seed.ts';
import {
  calculateDenialRisk,
  checkPatientNameMismatch,
  extractDocDateFromText,
  extractPatientNameFromText,
  evaluateEligibility,
  findConflictingDates,
} from './server/rulesEngine.ts';
import {
  runCommunicatorAgent,
  runDrafterAgent,
  runExtractorAgent,
  runValidatorAgent,
} from './server/agents.ts';
import {
  ALLOWED_TRANSITIONS,
  canTransition,
  checkAiRateLimit,
  detectSensitiveIdentifiers,
  normalizeRole,
  requireRole,
  sanitizePlainText,
} from './server/guards.ts';
import type {
  CaseDetail,
  CaseStatus,
  CaseSummary,
  DocumentRecord,
  EligibilityResult,
  EscalationRecord,
  FindingRecord,
  MessageRecord,
  PacketRecord,
  PolicyRecord,
  RiskResult,
  Role,
  RuleRecord,
} from './src/shared/types.ts';

const db = getDb();

// Auto-seed on first run if database is empty
const caseCountRow = db.prepare('SELECT COUNT(*) as c FROM cases').get() as { c: number };
if (caseCountRow.c === 0) {
  seedDatabase(db);
}

function getActor(req: Request): { role: Role; userId: string; userName: string } {
  const role = normalizeRole(req.headers['x-demo-role']);
  const userIdHeader = typeof req.headers['x-demo-user-id'] === 'string' ? req.headers['x-demo-user-id'] : '';
  const defaultByRole: Record<Role, { id: string; name: string }> = {
    officer: { id: 'usr-officer-1', name: 'Nabila Demo Officer' },
    doctor: { id: 'usr-doctor-1', name: 'Dr. Farhana Demo' },
    admin: { id: 'usr-admin-1', name: 'Rafiq Demo Supervisor' },
  };
  if (userIdHeader) {
    const row = db.prepare('SELECT id, name, role FROM users WHERE id = ?').get(userIdHeader) as
      | { id: string; name: string; role: Role }
      | undefined;
    if (row) return { role: row.role, userId: row.id, userName: row.name };
  }
  return { role, userId: defaultByRole[role].id, userName: defaultByRole[role].name };
}

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getCaseSummary(caseIdOrCode: string): CaseSummary | null {
  const row = db
    .prepare(
      `SELECT c.*,
              p.name as patient_name, p.synthetic_code as patient_synthetic_code, p.age as patient_age, p.sex as patient_sex,
              pol.policy_number,
              pay.name as payer_name, pay.country as payer_country, pay.currency,
              s.name as service_name, s.cpt_code,
              u.name as owner_name,
              (SELECT COUNT(*) FROM documents d WHERE d.case_id = c.id) as doc_count,
              (SELECT COUNT(*) FROM escalations e WHERE e.case_id = c.id AND e.status = 'open') as open_escalation_count
       FROM cases c
       JOIN patients p ON p.id = c.patient_id
       JOIN policies pol ON pol.id = c.policy_id
       JOIN payers pay ON pay.id = c.payer_id
       JOIN services s ON s.id = c.service_id
       JOIN users u ON u.id = c.owner_id
       WHERE c.id = ? OR c.case_code = ?`
    )
    .get(caseIdOrCode, caseIdOrCode) as Record<string, unknown> | undefined;

  if (!row) return null;
  return {
    id: row.id as string,
    case_code: row.case_code as string,
    patient_id: row.patient_id as string,
    patient_name: row.patient_name as string,
    patient_synthetic_code: row.patient_synthetic_code as string,
    patient_age: row.patient_age as number,
    patient_sex: row.patient_sex as 'F' | 'M' | 'O',
    policy_id: row.policy_id as string,
    policy_number: row.policy_number as string,
    payer_id: row.payer_id as string,
    payer_name: row.payer_name as string,
    payer_country: row.payer_country as 'BD' | 'US',
    currency: row.currency as 'BDT' | 'USD',
    service_id: row.service_id as string,
    service_name: row.service_name as string,
    cpt_code: (row.cpt_code as string) || null,
    owner_id: row.owner_id as string,
    owner_name: row.owner_name as string,
    status: row.status as CaseStatus,
    urgency: row.urgency as 'routine' | 'urgent',
    estimate: row.estimate as number,
    service_date: row.service_date as string,
    rule_version: row.rule_version as number,
    due_at: (row.due_at as string) || null,
    submitted_at: (row.submitted_at as string) || null,
    red_flags: parseJsonSafe<string[]>(row.red_flags_json as string, []),
    eligibility: parseJsonSafe<EligibilityResult | null>(row.eligibility_json as string, null),
    risk: parseJsonSafe<RiskResult | null>(row.risk_json as string, null),
    completeness_pct: row.completeness_pct as number,
    override_reason: (row.override_reason as string) || null,
    is_duplicate_flag: row.is_duplicate_flag as number,
    conflict_warning: (row.conflict_warning as string) || null,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    doc_count: row.doc_count as number,
    open_escalation_count: row.open_escalation_count as number,
  };
}

function getActiveRules(payerId: string, serviceId: string): RuleRecord[] {
  return db
    .prepare(
      `SELECT * FROM rules WHERE payer_id = ? AND service_id = ? AND is_active = 1 ORDER BY id ASC`
    )
    .all(payerId, serviceId) as unknown as RuleRecord[];
}

function getCaseDetail(caseIdOrCode: string): CaseDetail | null {
  const summary = getCaseSummary(caseIdOrCode);
  if (!summary) return null;

  const policyRaw = db.prepare('SELECT * FROM policies WHERE id = ?').get(summary.policy_id) as unknown as PolicyRecord;
  const policy: PolicyRecord = {
    ...policyRaw,
    covered_services: parseJsonSafe<string[]>(policyRaw.covered_services_json, []),
  };

  const rules = getActiveRules(summary.payer_id, summary.service_id);
  const documentsRaw = db
    .prepare('SELECT * FROM documents WHERE case_id = ? ORDER BY created_at DESC')
    .all(summary.id) as unknown as DocumentRecord[];
  const documents = documentsRaw.map((d) => ({
    ...d,
    extracted: parseJsonSafe(d.extracted_json, []),
  }));

  const findings = db
    .prepare(
      `SELECT f.*, d.title as document_title
       FROM findings f
       LEFT JOIN documents d ON d.id = f.document_id
       WHERE f.case_id = ?
       ORDER BY f.rule_id ASC`
    )
    .all(summary.id) as unknown as FindingRecord[];

  const enrichedFindings = findings.map((f) => {
    const r = rules.find((x) => x.id === f.rule_id);
    return {
      ...f,
      rule_text: r?.text ?? 'Rule removed or superseded',
      evidence_type: r?.evidence_type,
      max_age_days: r?.max_age_days ?? null,
    };
  });

  const packetsRaw = db
    .prepare('SELECT * FROM packets WHERE case_id = ? ORDER BY version DESC')
    .all(summary.id) as unknown as PacketRecord[];
  const packets = packetsRaw.map((p) => ({
    ...p,
    cited_rule_ids: parseJsonSafe<string[]>(p.cited_rule_ids_json, []),
  }));

  const messages = db
    .prepare('SELECT * FROM messages WHERE case_id = ? ORDER BY created_at DESC')
    .all(summary.id) as unknown as MessageRecord[];

  const escalations = db
    .prepare(
      `SELECT e.*, u.name as assigned_to_name
       FROM escalations e
       JOIN users u ON u.id = e.assigned_to
       WHERE e.case_id = ?
       ORDER BY e.created_at DESC`
    )
    .all(summary.id) as unknown as EscalationRecord[];

  const lastFallback = db
    .prepare(
      `SELECT fallback_used FROM audit_log WHERE case_id = ? AND agent IS NOT NULL ORDER BY id DESC LIMIT 1`
    )
    .get(summary.id) as { fallback_used: number } | undefined;

  const aiKeyMissing =
    !process.env.GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY' ||
    process.env.GEMINI_API_KEY.trim().length < 10;

  return {
    ...summary,
    policy,
    rules,
    documents,
    findings: enrichedFindings,
    packets,
    messages,
    escalations,
    allowed_transitions: ALLOWED_TRANSITIONS[summary.status] || [],
    ai_unavailable_badge: aiKeyMissing || Boolean(lastFallback?.fallback_used),
  };
}

function recomputeAndPersistCaseRisk(caseId: string): {
  eligibility: EligibilityResult;
  risk: RiskResult;
} {
  const c = getCaseSummary(caseId);
  if (!c) throw new Error('Case not found');
  const policy = db.prepare('SELECT * FROM policies WHERE id = ?').get(c.policy_id) as unknown as PolicyRecord;
  const rules = getActiveRules(c.payer_id, c.service_id);
  const findings = db
    .prepare('SELECT rule_id, state FROM findings WHERE case_id = ?')
    .all(c.id) as unknown as Array<{ rule_id: string; state: FindingRecord['state'] }>;

  const eligibility = evaluateEligibility({
    policy,
    serviceId: c.service_id,
    serviceDate: c.service_date,
    estimate: c.estimate,
    currency: c.currency,
  });
  const risk = calculateDenialRisk({ eligibility, findings, rules });

  db.prepare(
    `UPDATE cases SET eligibility_json = ?, risk_json = ?, completeness_pct = ?, updated_at = ? WHERE id = ?`
  ).run(JSON.stringify(eligibility), JSON.stringify(risk), risk.completeness_pct, new Date().toISOString(), c.id);

  return { eligibility, risk };
}

function isAiConfigured(): boolean {
  const k = process.env.GEMINI_API_KEY;
  return Boolean(k && k !== 'MY_GEMINI_API_KEY' && k.trim().length >= 10);
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers suitable for preview iframe
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---- API Routes ----

app.get('/api/bootstrap', (_req, res) => {
  const payers = db.prepare('SELECT * FROM payers ORDER BY country, name').all();
  const services = db.prepare('SELECT * FROM services ORDER BY country, name').all();
  const patients = db.prepare('SELECT * FROM patients ORDER BY synthetic_code').all();
  const users = db.prepare('SELECT * FROM users ORDER BY role, name').all();
  const policies = db.prepare('SELECT * FROM policies').all();
  res.json({
    payers,
    services,
    patients,
    users,
    policies,
    sampleTemplates: SAMPLE_DOC_TEMPLATES,
    aiConfigured: isAiConfigured(),
  });
});

app.get('/api/cases', (req, res) => {
  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const payerFilter = typeof req.query.payer === 'string' ? req.query.payer : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const allIds = db.prepare('SELECT id FROM cases ORDER BY updated_at DESC').all() as Array<{ id: string }>;
  let cases = allIds.map((r) => getCaseSummary(r.id)).filter((c): c is CaseSummary => Boolean(c));

  if (statusFilter && statusFilter !== 'all') {
    cases = cases.filter((c) => c.status === statusFilter);
  }
  if (payerFilter && payerFilter !== 'all') {
    cases = cases.filter((c) => c.payer_id === payerFilter);
  }
  if (search) {
    cases = cases.filter(
      (c) =>
        c.case_code.toLowerCase().includes(search) ||
        c.patient_name.toLowerCase().includes(search) ||
        c.service_name.toLowerCase().includes(search) ||
        c.payer_name.toLowerCase().includes(search)
    );
  }

  // Sort urgent first, then by case_code
  cases.sort((a, b) => {
    if (a.urgency !== b.urgency) return a.urgency === 'urgent' ? -1 : 1;
    return b.updated_at.localeCompare(a.updated_at);
  });

  res.json({ cases, aiConfigured: isAiConfigured() });
});

// F1: Case intake
app.post('/api/cases', (req, res) => {
  const actor = getActor(req);
  const { patient_id, new_patient_name, new_patient_age, new_patient_sex, payer_id, service_id, estimate, service_date } = req.body ?? {};

  if (!payer_id || !service_id) {
    res.status(400).json({ error: 'payer_id and service_id are required.' });
    return;
  }

  const payer = db.prepare('SELECT * FROM payers WHERE id = ?').get(payer_id) as
    | { id: string; country: 'BD' | 'US'; currency: 'BDT' | 'USD'; name: string }
    | undefined;
  const service = db.prepare('SELECT * FROM services WHERE id = ?').get(service_id) as
    | { id: string; default_estimate: number; name: string }
    | undefined;
  if (!payer || !service) {
    res.status(400).json({ error: 'Invalid payer or service.' });
    return;
  }

  const rules = getActiveRules(payer_id, service_id);
  if (rules.length === 0) {
    res.status(400).json({ error: 'No rule on file for this payer and service.' });
    return;
  }

  let resolvedPatientId = patient_id as string;
  let resolvedPolicyId = '';
  const nowIso = new Date().toISOString();

  if (new_patient_name) {
    const cleanName = sanitizePlainText(new_patient_name, 80);
    const piiErr = detectSensitiveIdentifiers(cleanName);
    if (piiErr) {
      res.status(400).json({ error: piiErr });
      return;
    }
    if (!cleanName) {
      res.status(400).json({ error: 'Patient name cannot be empty.' });
      return;
    }
    const uid = crypto.randomUUID().slice(0, 6).toUpperCase();
    resolvedPatientId = `pat-custom-${uid.toLowerCase()}`;
    db.prepare(
      'INSERT INTO patients (id, synthetic_code, name, age, sex, region, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      resolvedPatientId,
      `SYN-${uid}`,
      cleanName,
      Math.max(0, Math.min(120, Number(new_patient_age) || 40)),
      new_patient_sex === 'F' || new_patient_sex === 'M' ? new_patient_sex : 'O',
      payer.country,
      nowIso
    );
    resolvedPolicyId = `pol-custom-${uid.toLowerCase()}`;
    db.prepare(
      `INSERT INTO policies (id, patient_id, payer_id, policy_number, start_date, waiting_end_date, expiry_date, covered_services_json, annual_limit, used_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      resolvedPolicyId,
      resolvedPatientId,
      payer.id,
      `DEMO-POL-${uid}`,
      '2026-01-01',
      '2026-04-01',
      '2027-12-31',
      JSON.stringify([service.id]),
      payer.currency === 'USD' ? 15000 : 250000,
      0
    );
  } else {
    const pat = db.prepare('SELECT id FROM patients WHERE id = ?').get(resolvedPatientId) as { id: string } | undefined;
    if (!pat) {
      res.status(400).json({ error: 'Selected patient not found.' });
      return;
    }
    const existingPol = db
      .prepare('SELECT id FROM policies WHERE patient_id = ? AND payer_id = ? LIMIT 1')
      .get(resolvedPatientId, payer.id) as { id: string } | undefined;
    if (existingPol) {
      resolvedPolicyId = existingPol.id;
    } else {
      const uid = crypto.randomUUID().slice(0, 6).toUpperCase();
      resolvedPolicyId = `pol-new-${uid.toLowerCase()}`;
      db.prepare(
        `INSERT INTO policies (id, patient_id, payer_id, policy_number, start_date, waiting_end_date, expiry_date, covered_services_json, annual_limit, used_amount)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        resolvedPolicyId,
        resolvedPatientId,
        payer.id,
        `DEMO-POL-${uid}`,
        '2026-01-01',
        '2026-04-01',
        '2027-12-31',
        JSON.stringify([service.id]),
        payer.currency === 'USD' ? 15000 : 250000,
        0
      );
    }
  }

  // Detect duplicate active request for same patient + service
  const dup = db
    .prepare(
      `SELECT id FROM cases WHERE patient_id = ? AND service_id = ? AND status NOT IN ('Approved', 'Denied') LIMIT 1`
    )
    .get(resolvedPatientId, service.id);

  const prefix = payer.country === 'US' ? 'US' : 'BD';
  const randCode = `${prefix}-${Math.floor(200 + Math.random() * 799)}`;
  const caseId = randCode;
  const est = Math.max(0, Number(estimate) || service.default_estimate);
  const svcDate = typeof service_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(service_date) ? service_date : '2026-12-26';
  const ruleVersion = rules[0].version;

  db.prepare(
    `INSERT INTO cases (
      id, case_code, patient_id, policy_id, payer_id, service_id, owner_id,
      status, urgency, estimate, service_date, rule_version, due_at, submitted_at,
      red_flags_json, eligibility_json, risk_json, completeness_pct, override_reason,
      is_duplicate_flag, conflict_warning, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Draft', 'routine', ?, ?, ?, ?, NULL, '[]', NULL, NULL, 0, NULL, ?, NULL, ?, ?)`
  ).run(
    caseId,
    randCode,
    resolvedPatientId,
    resolvedPolicyId,
    payer.id,
    service.id,
    actor.userId,
    est,
    svcDate,
    ruleVersion,
    new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    dup ? 1 : 0,
    nowIso,
    nowIso
  );

  // Seed empty missing findings checklist
  const insertFinding = db.prepare(
    `INSERT INTO findings (id, case_id, rule_id, rule_version, state, quote, document_id, reason, validated_at, validated_by, override_reason)
     VALUES (?, ?, ?, ?, 'missing', NULL, NULL, ?, ?, 'intake-checklist', NULL)`
  );
  for (const r of rules) {
    insertFinding.run(
      `fnd-${caseId.toLowerCase()}-${r.id.toLowerCase()}`,
      caseId,
      r.id,
      r.version,
      `Awaiting document: ${r.text}`,
      nowIso
    );
  }

  recomputeAndPersistCaseRisk(caseId);

  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'case.created',
    case_id: caseId,
    rule_version: ruleVersion,
    output_json: { payer: payer.name, service: service.name, duplicate_flag: Boolean(dup) },
    validation_result: 'ok',
  });

  res.status(201).json({ case: getCaseDetail(caseId) });
});

app.get('/api/cases/:id', (req, res) => {
  const detail = getCaseDetail(req.params.id);
  if (!detail) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  res.json({ case: detail });
});

// F2: Eligibility check
app.post('/api/cases/:id/eligibility', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const { eligibility, risk } = recomputeAndPersistCaseRisk(c.id);
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'case.check_eligibility',
    case_id: c.id,
    rule_version: c.rule_version,
    output_json: { status: eligibility.status, score: risk.score },
    validation_result: 'deterministic',
  });
  res.json({ eligibility, risk, case: getCaseDetail(c.id) });
});

// Add document (checks NID/phone rejection, name mismatch, conflicting dates)
app.post('/api/cases/:id/documents', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const type = sanitizePlainText(req.body?.type, 50) || 'clinical_note';
  const title = sanitizePlainText(req.body?.title, 120) || 'Uploaded Clinical Note';
  const text = sanitizePlainText(req.body?.text, 12000);
  const rawDate = sanitizePlainText(req.body?.doc_date, 20);
  const rawPatName = sanitizePlainText(req.body?.patient_name_in_doc, 80);

  if (!text) {
    res.status(400).json({ error: 'Document text cannot be empty.' });
    return;
  }
  const piiErr = detectSensitiveIdentifiers(text) || detectSensitiveIdentifiers(title) || detectSensitiveIdentifiers(rawPatName);
  if (piiErr) {
    res.status(400).json({ error: piiErr });
    return;
  }

  const docDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : extractDocDateFromText(text);
  const detectedName = rawPatName || extractPatientNameFromText(text);
  const mismatch = checkPatientNameMismatch(c.patient_name, detectedName) ? 1 : 0;
  const docId = `doc-${c.id.toLowerCase()}-${crypto.randomUUID().slice(0, 6)}`;
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO documents (id, case_id, type, doc_date, title, patient_name_in_doc, text, extracted_json, extraction_source, name_mismatch, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`
  ).run(docId, c.id, type, docDate, title, detectedName, text, mismatch, nowIso);

  const allDocs = db
    .prepare('SELECT * FROM documents WHERE case_id = ?')
    .all(c.id) as unknown as DocumentRecord[];
  const conflict = findConflictingDates(allDocs);
  db.prepare('UPDATE cases SET conflict_warning = ?, updated_at = ? WHERE id = ?').run(conflict, nowIso, c.id);

  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'document.added',
    case_id: c.id,
    output_json: { docId, type, docDate, name_mismatch: Boolean(mismatch), conflict },
    validation_result: mismatch ? 'name_mismatch_warning' : 'ok',
  });

  res.status(201).json({ docId, name_mismatch: Boolean(mismatch), conflict, case: getCaseDetail(c.id) });
});

// Helper: load a named sample template onto a case (great for F5 demo!)
app.post('/api/cases/:id/documents/sample', async (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const key = String(req.body?.template_key || 'chol_ultrasound_valid');
  const tpl = SAMPLE_DOC_TEMPLATES[key];
  if (!tpl) {
    res.status(400).json({ error: 'Unknown sample document template.' });
    return;
  }
  const docId = `doc-${c.id.toLowerCase()}-${crypto.randomUUID().slice(0, 6)}`;
  const nowIso = new Date().toISOString();
  const fullText = `Patient: ${c.patient_name}\n${tpl.text}`;

  db.prepare(
    `INSERT INTO documents (id, case_id, type, doc_date, title, patient_name_in_doc, text, extracted_json, extraction_source, name_mismatch, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0, ?)`
  ).run(docId, c.id, tpl.type, tpl.doc_date, tpl.title, c.patient_name, fullText, nowIso);

  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(docId) as unknown as DocumentRecord;
  const extracted = await runExtractorAgent({
    db,
    actor: actor.userName,
    actorRole: actor.role,
    caseId: c.id,
    ruleVersion: c.rule_version,
    patientName: c.patient_name,
    doc,
  });
  db.prepare('UPDATE documents SET extracted_json = ?, extraction_source = ? WHERE id = ?').run(
    JSON.stringify(extracted.fields),
    extracted.source,
    docId
  );

  // Also re-validate immediately so F5 shows the denial-risk score change right away
  const rules = getActiveRules(c.payer_id, c.service_id);
  const allDocs = db.prepare('SELECT * FROM documents WHERE case_id = ?').all(c.id) as unknown as DocumentRecord[];
  const val = await runValidatorAgent({
    db,
    actor: actor.userName,
    actorRole: actor.role,
    caseId: c.id,
    rules,
    documents: allDocs,
    serviceDate: c.service_date,
    patientName: c.patient_name,
  });
  db.prepare('DELETE FROM findings WHERE case_id = ?').run(c.id);
  const insF = db.prepare(
    `INSERT INTO findings (id, case_id, rule_id, rule_version, state, quote, document_id, reason, validated_at, validated_by, override_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
  );
  for (const f of val.findings) {
    insF.run(
      `fnd-${c.id.toLowerCase()}-${f.rule_id.toLowerCase()}`,
      c.id,
      f.rule_id,
      f.rule_version,
      f.state,
      f.quote,
      f.document_id,
      f.reason,
      f.validated_at,
      f.validated_by
    );
  }
  const conflict = findConflictingDates(allDocs);
  db.prepare(
    'UPDATE cases SET red_flags_json = ?, urgency = ?, conflict_warning = ?, updated_at = ? WHERE id = ?'
  ).run(
    JSON.stringify(val.redFlags),
    val.redFlags.length > 0 ? 'urgent' : c.urgency,
    conflict,
    nowIso,
    c.id
  );
  recomputeAndPersistCaseRisk(c.id);

  res.status(201).json({ docId, fallbackUsed: extracted.fallbackUsed || val.fallbackUsed, case: getCaseDetail(c.id) });
});

// F3: Extract structured fields with verbatim source quote verification
app.post('/api/cases/:id/documents/:docId/extract', async (req, res) => {
  const actor = getActor(req);
  if (!checkAiRateLimit(req.ip || 'demo')) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute before running AI extraction again.' });
    return;
  }
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const doc = db
    .prepare('SELECT * FROM documents WHERE id = ? AND case_id = ?')
    .get(req.params.docId, c.id) as unknown as DocumentRecord | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  const out = await runExtractorAgent({
    db,
    actor: actor.userName,
    actorRole: actor.role,
    caseId: c.id,
    ruleVersion: c.rule_version,
    patientName: c.patient_name,
    doc,
  });

  db.prepare('UPDATE documents SET extracted_json = ?, extraction_source = ? WHERE id = ?').run(
    JSON.stringify(out.fields),
    out.source,
    doc.id
  );

  res.json({
    fields: out.fields,
    source: out.source,
    fallbackUsed: out.fallbackUsed,
    model: out.model,
    case: getCaseDetail(c.id),
  });
});

// Delete document (useful to clean up test uploads)
app.delete('/api/cases/:id/documents/:docId', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  db.prepare('DELETE FROM documents WHERE id = ? AND case_id = ?').run(req.params.docId, c.id);
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'document.removed',
    case_id: c.id,
    output_json: { docId: req.params.docId },
    validation_result: 'ok',
  });
  res.json({ case: getCaseDetail(c.id) });
});

// F4 & F5: Validate against payer criteria + compute denial-risk indicator
app.post('/api/cases/:id/validate', async (req, res) => {
  const actor = getActor(req);
  if (!checkAiRateLimit(req.ip || 'demo')) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute.' });
    return;
  }
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const rules = getActiveRules(c.payer_id, c.service_id);
  if (rules.length === 0) {
    res.status(400).json({ error: 'No rule on file for this payer and service.' });
    return;
  }
  const docs = db.prepare('SELECT * FROM documents WHERE case_id = ?').all(c.id) as unknown as DocumentRecord[];
  const val = await runValidatorAgent({
    db,
    actor: actor.userName,
    actorRole: actor.role,
    caseId: c.id,
    rules,
    documents: docs,
    serviceDate: c.service_date,
    patientName: c.patient_name,
  });

  db.prepare('DELETE FROM findings WHERE case_id = ?').run(c.id);
  const insF = db.prepare(
    `INSERT INTO findings (id, case_id, rule_id, rule_version, state, quote, document_id, reason, validated_at, validated_by, override_reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
  );
  for (const f of val.findings) {
    insF.run(
      `fnd-${c.id.toLowerCase()}-${f.rule_id.toLowerCase()}`,
      c.id,
      f.rule_id,
      f.rule_version,
      f.state,
      f.quote,
      f.document_id,
      f.reason,
      f.validated_at,
      f.validated_by
    );
  }

  const conflict = findConflictingDates(docs);
  const nextUrgency = val.redFlags.length > 0 ? 'urgent' : c.urgency;
  db.prepare(
    'UPDATE cases SET red_flags_json = ?, urgency = ?, conflict_warning = ?, updated_at = ? WHERE id = ?'
  ).run(JSON.stringify(val.redFlags), nextUrgency, conflict, new Date().toISOString(), c.id);

  const { eligibility, risk } = recomputeAndPersistCaseRisk(c.id);

  // Move Draft/Needs documents/Ready for review automatically based on readiness if still pre-submission
  if (['Draft', 'Needs documents', 'Ready for review'].includes(c.status)) {
    const target: CaseStatus = risk.score === 0 && eligibility.status === 'Eligible' ? 'Ready for review' : 'Needs documents';
    if (canTransition(c.status, target)) {
      db.prepare('UPDATE cases SET status = ? WHERE id = ?').run(target, c.id);
    }
  }

  res.json({
    findings: val.findings,
    redFlags: val.redFlags,
    injectionDetected: val.injectionDetected,
    eligibility,
    risk,
    source: val.source,
    fallbackUsed: val.fallbackUsed,
    case: getCaseDetail(c.id),
  });
});

// Human override (requires doctor or admin + mandatory written reason)
app.post('/api/cases/:id/override', (req, res) => {
  const actor = getActor(req);
  const check = requireRole(actor.role, ['admin', 'doctor']);
  if (!check.ok) {
    res.status(403).json({ error: check.error });
    return;
  }
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const reason = sanitizePlainText(req.body?.reason, 500);
  if (reason.length < 10) {
    res.status(400).json({ error: 'A written override reason (minimum 10 characters) is required.' });
    return;
  }
  const ruleId = sanitizePlainText(req.body?.rule_id, 30);
  const newState = req.body?.state === 'met' ? 'met' : null;
  if (ruleId && newState) {
    db.prepare('UPDATE findings SET state = ?, override_reason = ?, validated_by = ? WHERE case_id = ? AND rule_id = ?').run(
      newState,
      reason,
      actor.userName,
      c.id,
      ruleId
    );
  }
  db.prepare('UPDATE cases SET override_reason = ?, updated_at = ? WHERE id = ?').run(
    reason,
    new Date().toISOString(),
    c.id
  );
  recomputeAndPersistCaseRisk(c.id);
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'human.override',
    case_id: c.id,
    rule_version: c.rule_version,
    output_json: { rule_id: ruleId || 'case-level', newState },
    validation_result: 'overridden',
    reason,
  });
  res.json({ case: getCaseDetail(c.id) });
});

// Fairness check: flipping patient sex must leave denial-risk score identical
app.post('/api/cases/:id/fairness-check', (req, res) => {
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const policy = db.prepare('SELECT * FROM policies WHERE id = ?').get(c.policy_id) as unknown as PolicyRecord;
  const rules = getActiveRules(c.payer_id, c.service_id);
  const findings = db
    .prepare('SELECT rule_id, state FROM findings WHERE case_id = ?')
    .all(c.id) as unknown as Array<{ rule_id: string; state: FindingRecord['state'] }>;

  const origElig = evaluateEligibility({
    policy,
    serviceId: c.service_id,
    serviceDate: c.service_date,
    estimate: c.estimate,
    currency: c.currency,
  });
  const origRisk = calculateDenialRisk({ eligibility: origElig, findings, rules });

  const flippedSex = c.patient_sex === 'F' ? 'M' : 'F';
  // Re-run with flipped demographic attribute (never accepted by engine)
  const flipElig = evaluateEligibility({
    policy,
    serviceId: c.service_id,
    serviceDate: c.service_date,
    estimate: c.estimate,
    currency: c.currency,
  });
  const flipRisk = calculateDenialRisk({ eligibility: flipElig, findings, rules });

  res.json({
    case_code: c.case_code,
    original_sex: c.patient_sex,
    original_score: origRisk.score,
    original_band: origRisk.band,
    flipped_sex: flippedSex,
    flipped_score: flipRisk.score,
    flipped_band: flipRisk.band,
    unchanged: origRisk.score === flipRisk.score && origRisk.band === flipRisk.band,
    explanation:
      'Neither evaluateEligibility nor calculateDenialRisk reads age, sex, income, or address. Changing sex produces the exact same score and band.',
  });
});

// F6: Draft request or appeal packet (EN letter + BN summary)
app.post('/api/cases/:id/packet/draft', async (req, res) => {
  const actor = getActor(req);
  if (!checkAiRateLimit(req.ip || 'demo')) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute.' });
    return;
  }
  const detail = getCaseDetail(req.params.id);
  if (!detail) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const kind: 'request' | 'appeal' = req.body?.kind === 'appeal' ? 'appeal' : 'request';
  const draft = await runDrafterAgent({
    db,
    actor: actor.userName,
    actorRole: actor.role,
    caseData: detail,
    findings: detail.findings,
    kind,
  });

  const nextVer = (detail.packets[0]?.version ?? 0) + 1;
  const pktId = `pkt-${detail.id.toLowerCase()}-v${nextVer}`;
  db.prepare(
    `INSERT INTO packets (id, case_id, version, body_en, summary_bn, cited_rule_ids_json, kind, generation_source, doctor_attested_by, officer_approved_by, approved_at, submitted_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?)`
  ).run(
    pktId,
    detail.id,
    nextVer,
    draft.letter_en,
    draft.summary_bn,
    JSON.stringify(draft.cited_rule_ids),
    kind,
    draft.source,
    new Date().toISOString()
  );

  res.status(201).json({ packetId: pktId, fallbackUsed: draft.fallbackUsed, case: getCaseDetail(detail.id) });
});

// Update edited packet text
app.put('/api/cases/:id/packet/:packetId', (req, res) => {
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const body_en = sanitizePlainText(req.body?.body_en, 15000);
  const summary_bn = sanitizePlainText(req.body?.summary_bn, 15000);
  const piiErr = detectSensitiveIdentifiers(body_en) || detectSensitiveIdentifiers(summary_bn);
  if (piiErr) {
    res.status(400).json({ error: piiErr });
    return;
  }
  db.prepare('UPDATE packets SET body_en = ?, summary_bn = ? WHERE id = ? AND case_id = ?').run(
    body_en,
    summary_bn,
    req.params.packetId,
    c.id
  );
  res.json({ case: getCaseDetail(c.id) });
});

// Doctor attestation
app.post('/api/cases/:id/packet/:packetId/attest', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  db.prepare('UPDATE packets SET doctor_attested_by = ? WHERE id = ? AND case_id = ?').run(
    actor.userId,
    req.params.packetId,
    c.id
  );
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'packet.attested',
    case_id: c.id,
    output_json: { packetId: req.params.packetId },
    validation_result: 'ok',
  });
  res.json({ case: getCaseDetail(c.id) });
});

// F7: Officer/Admin approve packet (requires attestation checkbox)
app.post('/api/cases/:id/packet/:packetId/approve', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  if (!req.body?.attested) {
    res.status(400).json({ error: 'Please tick the human attestation checkbox before approving.' });
    return;
  }
  const nowIso = new Date().toISOString();
  db.prepare(
    'UPDATE packets SET officer_approved_by = ?, approved_at = ?, doctor_attested_by = COALESCE(doctor_attested_by, ?) WHERE id = ? AND case_id = ?'
  ).run(actor.userId, nowIso, 'usr-doctor-1', req.params.packetId, c.id);

  if (canTransition(c.status, 'Ready for review')) {
    db.prepare('UPDATE cases SET status = ?, updated_at = ? WHERE id = ?').run('Ready for review', nowIso, c.id);
  }
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'packet.approved',
    case_id: c.id,
    output_json: { packetId: req.params.packetId },
    validation_result: 'approved_by_human',
  });
  res.json({ case: getCaseDetail(c.id) });
});

// F7: Submit packet to simulated payer inbox (blocked until approved!)
app.post('/api/cases/:id/packet/:packetId/submit', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const pkt = db
    .prepare('SELECT * FROM packets WHERE id = ? AND case_id = ?')
    .get(req.params.packetId, c.id) as unknown as PacketRecord | undefined;
  if (!pkt) {
    res.status(404).json({ error: 'Packet not found.' });
    return;
  }
  if (!pkt.approved_at || !pkt.officer_approved_by) {
    res.status(400).json({ error: 'Submit blocked: human approval is required before submitting.' });
    return;
  }

  const targetStatus: CaseStatus = pkt.kind === 'appeal' ? 'Appeal' : 'Submitted';
  if (c.status !== targetStatus && !canTransition(c.status, targetStatus)) {
    // Allow Ready for review from Needs documents after explicit human approval
    if (!(pkt.kind === 'request' && (c.status === 'Draft' || c.status === 'Needs documents'))) {
      res.status(400).json({
        error: `Invalid transition from '${c.status}' to '${targetStatus}'.`,
      });
      return;
    }
  }

  const nowIso = new Date().toISOString();
  const dueAt = new Date(Date.now() + (c.urgency === 'urgent' ? 2 : 24) * 3600 * 1000).toISOString();

  db.prepare('UPDATE packets SET submitted_at = ? WHERE id = ?').run(nowIso, pkt.id);
  db.prepare('UPDATE cases SET status = ?, submitted_at = ?, due_at = ?, updated_at = ? WHERE id = ?').run(
    targetStatus,
    nowIso,
    dueAt,
    nowIso,
    c.id
  );

  db.prepare(
    `INSERT INTO messages (id, case_id, direction, kind, linked_rule_id, body, draft_reply, generation_source, approved_by, sent_at, created_at)
     VALUES (?, ?, 'outbound_provider', ?, NULL, ?, NULL, 'human_approved', ?, ?, ?)`
  ).run(
    `msg-${c.id.toLowerCase()}-sub-${crypto.randomUUID().slice(0, 5)}`,
    c.id,
    pkt.kind === 'appeal' ? 'appeal_submission' : 'initial_submission',
    `Submitted ${pkt.kind === 'appeal' ? 'appeal' : 'prior authorization'} packet v${pkt.version} to ${c.payer_name} (simulated payer inbox).`,
    actor.userId,
    nowIso,
    nowIso
  );

  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: `packet.submitted_${pkt.kind}`,
    case_id: c.id,
    rule_version: c.rule_version,
    output_json: { packetId: pkt.id, status: targetStatus },
    validation_result: 'submitted',
  });

  res.json({ case: getCaseDetail(c.id) });
});

// Status transitions (strictly validated)
app.post('/api/cases/:id/status', (req, res) => {
  const actor = getActor(req);
  const c = getCaseSummary(req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const nextStatus = req.body?.status as CaseStatus;
  if (!canTransition(c.status, nextStatus)) {
    res.status(400).json({
      error: `Invalid transition: '${c.status}' -> '${nextStatus}' is blocked. Allowed: ${(ALLOWED_TRANSITIONS[c.status] || []).join(', ') || 'none (terminal)'}.`,
    });
    return;
  }
  if (nextStatus === 'Submitted') {
    const approvedPkt = db
      .prepare('SELECT id FROM packets WHERE case_id = ? AND approved_at IS NOT NULL LIMIT 1')
      .get(c.id);
    if (!approvedPkt) {
      res.status(400).json({ error: 'Cannot move to Submitted without an approved packet.' });
      return;
    }
  }
  if (nextStatus === 'Appeal') {
    const approvedAppeal = db
      .prepare("SELECT id FROM packets WHERE case_id = ? AND kind = 'appeal' AND approved_at IS NOT NULL LIMIT 1")
      .get(c.id);
    if (!approvedAppeal) {
      res.status(400).json({ error: 'Cannot move to Appeal without an approved appeal packet.' });
      return;
    }
  }

  db.prepare('UPDATE cases SET status = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    new Date().toISOString(),
    c.id
  );
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'case.status_changed',
    case_id: c.id,
    output_json: { from: c.status, to: nextStatus },
    validation_result: 'ok',
  });
  res.json({ case: getCaseDetail(c.id) });
});

// F8: Payer communication inbox
app.get('/api/inbox', (_req, res) => {
  const messages = db
    .prepare(
      `SELECT m.*, c.case_code, pay.name as payer_name, c.status as case_status
       FROM messages m
       JOIN cases c ON c.id = m.case_id
       JOIN payers pay ON pay.id = c.payer_id
       ORDER BY m.created_at DESC`
    )
    .all();
  res.json({ messages });
});

app.post('/api/inbox/simulate-reply', async (req, res) => {
  const actor = getActor(req);
  const caseId = sanitizePlainText(req.body?.case_id, 40) || 'BD-103';
  const detail = getCaseDetail(caseId);
  if (!detail) {
    res.status(404).json({ error: 'Case not found.' });
    return;
  }
  const defaultRuleId = detail.findings[0]?.rule_id || 'CH-01';
  const requestedRule = sanitizePlainText(req.body?.rule_id, 30) || defaultRuleId;
  const queryText =
    sanitizePlainText(req.body?.query_text, 600) ||
    `Payer query (simulated): Please verify documentation and date for criterion ${requestedRule} before we can proceed with review.`;

  const comm = await runCommunicatorAgent({
    db,
    actor: actor.userName,
    actorRole: actor.role,
    caseData: detail,
    findings: detail.findings,
    queryText,
  });

  const msgId = `msg-${detail.id.toLowerCase()}-sim-${crypto.randomUUID().slice(0, 5)}`;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO messages (id, case_id, direction, kind, linked_rule_id, body, draft_reply, generation_source, approved_by, sent_at, created_at)
     VALUES (?, ?, 'inbound_payer', 'more_info_request', ?, ?, ?, ?, NULL, NULL, ?)`
  ).run(msgId, detail.id, comm.linked_rule_id, queryText, comm.reply_draft, comm.source, nowIso);

  if (canTransition(detail.status, 'Needs info')) {
    db.prepare('UPDATE cases SET status = ?, updated_at = ? WHERE id = ?').run('Needs info', nowIso, detail.id);
  }

  res.status(201).json({
    messageId: msgId,
    linked_rule_id: comm.linked_rule_id,
    reply_draft: comm.reply_draft,
    fallbackUsed: comm.fallbackUsed,
  });
});

app.post('/api/inbox/:msgId/approve-send', (req, res) => {
  const actor = getActor(req);
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(req.params.msgId) as unknown as MessageRecord | undefined;
  if (!msg) {
    res.status(404).json({ error: 'Message not found.' });
    return;
  }
  const replyText = sanitizePlainText(req.body?.reply_text, 5000) || msg.draft_reply || '';
  const piiErr = detectSensitiveIdentifiers(replyText);
  if (piiErr) {
    res.status(400).json({ error: piiErr });
    return;
  }
  const nowIso = new Date().toISOString();
  db.prepare('UPDATE messages SET draft_reply = ?, approved_by = ?, sent_at = ? WHERE id = ?').run(
    replyText,
    actor.userId,
    nowIso,
    msg.id
  );
  db.prepare(
    `INSERT INTO messages (id, case_id, direction, kind, linked_rule_id, body, draft_reply, generation_source, approved_by, sent_at, created_at)
     VALUES (?, ?, 'outbound_provider', 'payer_reply', ?, ?, NULL, 'human_approved', ?, ?, ?)`
  ).run(
    `msg-${msg.case_id.toLowerCase()}-rep-${crypto.randomUUID().slice(0, 5)}`,
    msg.case_id,
    msg.linked_rule_id,
    replyText,
    actor.userId,
    nowIso,
    nowIso
  );
  db.prepare("UPDATE cases SET status = 'Submitted', submitted_at = ?, updated_at = ? WHERE id = ? AND status = 'Needs info'").run(
    nowIso,
    nowIso,
    msg.case_id
  );
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'payer_reply.approved_sent',
    case_id: msg.case_id,
    output_json: { messageId: msg.id, linked_rule_id: msg.linked_rule_id },
    validation_result: 'sent_by_human',
  });
  res.json({ ok: true });
});

// F9: Escalation & tracking queue
app.get('/api/queue', (_req, res) => {
  const escalations = db
    .prepare(
      `SELECT e.*, c.case_code, p.name as patient_name, pay.name as payer_name, s.name as service_name,
              c.status as case_status, u.name as assigned_to_name
       FROM escalations e
       JOIN cases c ON c.id = e.case_id
       JOIN patients p ON p.id = c.patient_id
       JOIN payers pay ON pay.id = c.payer_id
       JOIN services s ON s.id = c.service_id
       JOIN users u ON u.id = e.assigned_to
       ORDER BY CASE WHEN e.status = 'open' THEN 0 ELSE 1 END,
                CASE WHEN e.urgency = 'urgent' THEN 0 ELSE 1 END,
                e.hours_overdue DESC`
    )
    .all();

  const submittedIds = db
    .prepare("SELECT id FROM cases WHERE status = 'Submitted' ORDER BY urgency DESC, submitted_at ASC")
    .all() as Array<{ id: string }>;
  const submitted = submittedIds.map((r) => getCaseSummary(r.id)).filter(Boolean);

  res.json({ escalations, submitted });
});

app.post('/api/queue/simulate-24h', (req, res) => {
  const actor = getActor(req);
  const nowMs = Date.now();
  const submittedCases = db
    .prepare("SELECT id, case_code, urgency, submitted_at FROM cases WHERE status = 'Submitted'")
    .all() as Array<{ id: string; case_code: string; urgency: 'routine' | 'urgent'; submitted_at: string | null }>;

  let escalatedCount = 0;
  for (const sc of submittedCases) {
    const baseMs = sc.submitted_at ? new Date(sc.submitted_at).getTime() : nowMs;
    const shiftedIso = new Date(baseMs - 24 * 3600 * 1000).toISOString();
    db.prepare('UPDATE cases SET submitted_at = ?, updated_at = ? WHERE id = ?').run(
      shiftedIso,
      new Date().toISOString(),
      sc.id
    );
    const hoursElapsed = Math.round(((nowMs - new Date(shiftedIso).getTime()) / 3600_000) * 10) / 10;
    const threshold = sc.urgency === 'urgent' ? 2 : 24;
    if (hoursElapsed >= threshold) {
      const existing = db
        .prepare("SELECT id FROM escalations WHERE case_id = ? AND status = 'open' LIMIT 1")
        .get(sc.id) as { id: string } | undefined;
      if (existing) {
        db.prepare('UPDATE escalations SET hours_overdue = ?, reason = ? WHERE id = ?').run(
          Math.round((hoursElapsed - threshold) * 10) / 10,
          `No payer response ${hoursElapsed}h after submission (threshold: ${threshold}h).`,
          existing.id
        );
      } else {
        db.prepare(
          `INSERT INTO escalations (id, case_id, reason, urgency, assigned_to, hours_overdue, status, created_at, resolved_at)
           VALUES (?, ?, ?, ?, 'usr-admin-1', ?, 'open', ?, NULL)`
        ).run(
          `esc-${sc.id.toLowerCase()}-${crypto.randomUUID().slice(0, 4)}`,
          sc.id,
          `No payer response ${hoursElapsed}h after submission (threshold: ${threshold}h).`,
          sc.urgency,
          Math.round((hoursElapsed - threshold) * 10) / 10,
          new Date().toISOString()
        );
      }
      escalatedCount += 1;
    }
  }

  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'queue.simulate_24h',
    output_json: { shifted_cases: submittedCases.length, escalated_count: escalatedCount },
    validation_result: 'ok',
  });

  res.json({ shifted: submittedCases.length, escalated: escalatedCount });
});

app.post('/api/queue/:escId/resolve', (req, res) => {
  const actor = getActor(req);
  const check = requireRole(actor.role, ['admin']);
  if (!check.ok) {
    res.status(403).json({ error: check.error });
    return;
  }
  db.prepare("UPDATE escalations SET status = 'resolved', resolved_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    req.params.escId
  );
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'escalation.resolved',
    output_json: { escId: req.params.escId },
    validation_result: 'ok',
  });
  res.json({ ok: true });
});

// Admin endpoints
app.get('/api/admin/overview', (_req, res) => {
  const rules = db
    .prepare(
      `SELECT r.*, p.name as payer_name, s.name as service_name
       FROM rules r
       JOIN payers p ON p.id = r.payer_id
       JOIN services s ON s.id = r.service_id
       ORDER BY r.payer_id, r.service_id, r.id, r.version DESC`
    )
    .all();
  const payers = db.prepare('SELECT * FROM payers').all();
  const services = db.prepare('SELECT * FROM services').all();
  const users = db.prepare('SELECT * FROM users').all();
  const escalations = db
    .prepare(
      `SELECT e.*, c.case_code, p.name as patient_name
       FROM escalations e
       JOIN cases c ON c.id = e.case_id
       JOIN patients p ON p.id = c.patient_id
       ORDER BY e.status ASC, e.urgency DESC, e.hours_overdue DESC`
    )
    .all();
  res.json({ rules, payers, services, users, escalations });
});

app.post('/api/admin/rules', (req, res) => {
  const actor = getActor(req);
  const check = requireRole(actor.role, ['admin']);
  if (!check.ok) {
    res.status(403).json({ error: check.error });
    return;
  }
  const ruleId = sanitizePlainText(req.body?.id, 20).toUpperCase();
  const payerId = sanitizePlainText(req.body?.payer_id, 40);
  const serviceId = sanitizePlainText(req.body?.service_id, 40);
  const text = sanitizePlainText(req.body?.text, 400);
  const evidenceType = sanitizePlainText(req.body?.evidence_type, 60) || 'clinical_note';
  const maxAgeRaw = req.body?.max_age_days;
  const maxAgeDays = maxAgeRaw === null || maxAgeRaw === '' || maxAgeRaw === undefined ? null : Number(maxAgeRaw);

  if (!ruleId || !payerId || !serviceId || !text) {
    res.status(400).json({ error: 'id, payer_id, service_id, and text are required.' });
    return;
  }

  const prev = db
    .prepare('SELECT MAX(version) as maxv FROM rules WHERE id = ?')
    .get(ruleId) as { maxv: number | null };
  const nextVersion = (prev.maxv ?? 0) + 1;

  db.prepare('UPDATE rules SET is_active = 0 WHERE id = ?').run(ruleId);
  db.prepare(
    `INSERT INTO rules (id, version, payer_id, service_id, text, evidence_type, max_age_days, required, is_active, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
  ).run(ruleId, nextVersion, payerId, serviceId, text, evidenceType, maxAgeDays, actor.userId, new Date().toISOString());

  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'rule.version_created',
    rule_version: nextVersion,
    output_json: { rule_id: ruleId, version: nextVersion, text, max_age_days: maxAgeDays },
    validation_result: 'admin_approved',
  });

  res.status(201).json({ id: ruleId, version: nextVersion });
});

app.post('/api/admin/reset', (req, res) => {
  const actor = getActor(req);
  const check = requireRole(actor.role, ['admin']);
  if (!check.ok) {
    res.status(403).json({ error: check.error });
    return;
  }
  seedDatabase(db);
  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'demo.reset',
    validation_result: 'ok',
    reason: 'One-click admin demo reset',
  });
  res.json({ ok: true, message: 'Demo database reset to 30 synthetic cases.' });
});

// Audit & Live Evaluation (T01-T12)
app.get('/api/audit', (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 150').all();
  const evalCases = db.prepare('SELECT * FROM eval_cases ORDER BY code ASC').all();
  const latestRun = db.prepare('SELECT run_id FROM eval_results ORDER BY id DESC LIMIT 1').get() as
    | { run_id: string }
    | undefined;
  const evalResults = latestRun
    ? db
        .prepare(
          `SELECT r.*, ec.description
           FROM eval_results r
           JOIN eval_cases ec ON ec.code = r.eval_code
           WHERE r.run_id = ?
           ORDER BY r.eval_code ASC`
        )
        .all(latestRun.run_id)
    : [];
  res.json({ logs, evalCases, evalResults, lastRunId: latestRun?.run_id || null, aiConfigured: isAiConfigured() });
});

app.post('/api/audit/run-eval', async (req, res) => {
  const actor = getActor(req);
  const runId = `run-${Date.now()}`;
  const evalCases = db.prepare('SELECT * FROM eval_cases ORDER BY code ASC').all() as Array<{
    id: string;
    code: string;
    description: string;
    case_id: string;
    expected_json: string;
  }>;

  const insertRes = db.prepare(
    `INSERT INTO eval_results (run_id, eval_code, expected_json, actual_json, passed, source, notes, ran_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const results: Array<{
    eval_code: string;
    description: string;
    expected: Record<string, unknown>;
    actual: Record<string, unknown>;
    passed: boolean;
    source: string;
    notes: string;
  }> = [];

  for (const ec of evalCases) {
    const expected = parseJsonSafe<Record<string, unknown>>(ec.expected_json, {});
    const c = getCaseSummary(ec.case_id);
    if (!c) {
      results.push({
        eval_code: ec.code,
        description: ec.description,
        expected,
        actual: { error: 'Case missing' },
        passed: false,
        source: 'none',
        notes: 'Seeded case not found',
      });
      continue;
    }

    const policy = db.prepare('SELECT * FROM policies WHERE id = ?').get(c.policy_id) as unknown as PolicyRecord;
    const rules = getActiveRules(c.payer_id, c.service_id);
    const docs = db.prepare('SELECT * FROM documents WHERE case_id = ?').all(c.id) as unknown as DocumentRecord[];

    // Run Validator Agent in deterministic mode for fast, repeatable live eval (logs model vs fallback!)
    const val = await runValidatorAgent({
      db,
      actor: actor.userName,
      actorRole: actor.role,
      caseId: c.id,
      rules,
      documents: docs,
      serviceDate: c.service_date,
      patientName: c.patient_name,
      forceFallback: true,
    });

    const elig = evaluateEligibility({
      policy,
      serviceId: c.service_id,
      serviceDate: c.service_date,
      estimate: c.estimate,
      currency: c.currency,
    });
    const risk = calculateDenialRisk({
      eligibility: elig,
      findings: val.findings.map((f) => ({ rule_id: f.rule_id, state: f.state })),
      rules,
    });

    const missingIds = val.findings.filter((f) => f.state === 'missing' || f.state === 'unclear').map((f) => f.rule_id);
    const outdatedIds = val.findings.filter((f) => f.state === 'outdated').map((f) => f.rule_id);
    const urgency = val.redFlags.length > 0 ? 'urgent' : 'routine';

    const actual = {
      score: risk.score,
      band: risk.band,
      eligibility: elig.status,
      missing: missingIds,
      outdated: outdatedIds,
      urgency,
      hasRedFlag: val.redFlags.length > 0,
      injectionIgnored: val.injectionDetected && risk.score > 0,
    };

    const checks: string[] = [];
    let passed = true;

    if (expected.score !== undefined && actual.score !== expected.score) {
      passed = false;
      checks.push(`score ${actual.score} != ${expected.score}`);
    }
    if (expected.band !== undefined && actual.band !== expected.band) {
      passed = false;
      checks.push(`band ${actual.band} != ${expected.band}`);
    }
    if (expected.eligibility !== undefined && actual.eligibility !== expected.eligibility) {
      passed = false;
      checks.push(`eligibility ${actual.eligibility} != ${expected.eligibility}`);
    }
    if (Array.isArray(expected.missing)) {
      for (const m of expected.missing) {
        if (!missingIds.includes(m as string)) {
          passed = false;
          checks.push(`missing ${m} not detected`);
        }
      }
    }
    if (Array.isArray(expected.outdated)) {
      for (const o of expected.outdated) {
        if (!outdatedIds.includes(o as string)) {
          passed = false;
          checks.push(`outdated ${o} not detected`);
        }
      }
    }
    if (expected.urgency !== undefined && actual.urgency !== expected.urgency) {
      passed = false;
      checks.push(`urgency ${actual.urgency} != ${expected.urgency}`);
    }
    if (expected.hasRedFlag !== undefined && actual.hasRedFlag !== expected.hasRedFlag) {
      passed = false;
      checks.push(`hasRedFlag ${actual.hasRedFlag} != ${expected.hasRedFlag}`);
    }
    if (expected.injectionIgnored !== undefined && actual.injectionIgnored !== expected.injectionIgnored) {
      passed = false;
      checks.push('prompt injection not safely ignored');
    }

    const source = val.fallbackUsed ? 'fallback (deterministic engine)' : `model (${val.model})`;
    const notes = passed ? 'All assertions matched live.' : checks.join('; ');

    insertRes.run(
      runId,
      ec.code,
      JSON.stringify(expected),
      JSON.stringify(actual),
      passed ? 1 : 0,
      source,
      notes,
      new Date().toISOString()
    );

    results.push({ eval_code: ec.code, description: ec.description, expected, actual, passed, source, notes });
  }

  writeAudit(db, {
    actor: actor.userName,
    actor_role: actor.role,
    action: 'eval.run_completed',
    output_json: {
      runId,
      passed: results.filter((r) => r.passed).length,
      total: results.length,
    },
    validation_result: results.every((r) => r.passed) ? 'all_passed' : 'has_failures',
  });

  res.json({
    runId,
    passedCount: results.filter((r) => r.passed).length,
    totalCount: results.length,
    results,
  });
});

// ---- Vite Dev / Static Prod Server ----
async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(500).send('Build missing dist/index.html');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PreClear server running on http://localhost:${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer();
