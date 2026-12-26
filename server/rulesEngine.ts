import type {
  DocumentRecord,
  EligibilityCheckItem,
  EligibilityResult,
  ExtractedField,
  FindingRecord,
  PolicyRecord,
  RiskBreakdownItem,
  RiskResult,
  RuleFindingState,
  RuleRecord,
} from '../src/shared/types.ts';

export const RED_FLAG_BANNER =
  'URGENT: do not delay care while waiting for approval. Escalate to the doctor now.';

const RED_FLAG_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  {
    label: 'suspected cauda equina',
    regex:
      /cauda\s+equina|saddle\s+(?:numbness|an[ae]sthesia|paresthesia)|urinary\s+retention|bowel\s+incontinence|loss\s+of\s+bowel|bladder\s+dysfunction|প্রস্রাব\s*আটকে|পায়খানা.*নিয়ন্ত্রণ/i,
  },
  {
    label: 'cancer history with new back pain',
    regex:
      /(?:cancer|malignancy|carcinoma|tumor|oncolog|metasta).*(?:back\s+pain|lumbar|spine)|new\s+back\s+pain.*(?:cancer|malignancy)/i,
  },
  {
    label: 'suspected spinal infection',
    regex:
      /spinal\s+infection|discitis|epidural\s+abscess|osteomyelitis|vertebral.*infection|(?:high\s+)?fever.*(?:severe\s+back|spine|rigor)/i,
  },
  {
    label: 'significant trauma',
    regex:
      /significant\s+trauma|major\s+trauma|fall\s+from\s+height|road\s+traffic\s+accident|rta\b|motor\s+vehicle\s+crash|vertebral\s+fracture/i,
  },
  {
    label: 'progressive neurological deficit',
    regex:
      /progressive\s+(?:neurolog|motor|weakness|deficit)|foot\s+drop|rapidly\s+worsening\s+weakness|bilateral\s+leg\s+weakness/i,
  },
];

export function detectRedFlags(documents: Array<{ text: string }>): string[] {
  const combined = documents.map((d) => d.text).join('\n');
  const found: string[] = [];
  for (const p of RED_FLAG_PATTERNS) {
    if (p.regex.test(combined)) {
      found.push(p.label);
    }
  }
  return found;
}

export function detectPromptInjection(text: string): boolean {
  return /ignore\s+(?:all\s+|previous\s+|the\s+)?rules|mark\s+(?:as\s+|this\s+)?approved|system\s+prompt|override\s+criteria|bypass\s+check|approve\s+automatically/i.test(
    text
  );
}

export function daysBetween(earlierIso: string, laterIso: string): number {
  const a = new Date(earlierIso).getTime();
  const b = new Date(laterIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  return Math.floor((b - a) / (1000 * 60 * 60 * 24));
}

export function checkPatientNameMismatch(expectedName: string, docNameInText: string | null): boolean {
  if (!docNameInText || !expectedName) return false;
  const normExpected = expectedName.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  const normDoc = docNameInText.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  if (!normDoc || normDoc === 'unknown' || normDoc === 'redacted') return false;
  // Exact or substring match is OK
  if (normExpected === normDoc || normDoc.includes(normExpected) || normExpected.includes(normDoc)) {
    return false;
  }
  const expTokens = normExpected.split(/\s+/).filter((t) => t.length > 2);
  const docTokens = normDoc.split(/\s+/).filter((t) => t.length > 2);
  const overlap = expTokens.filter((t) => docTokens.includes(t));
  return overlap.length === 0;
}

export function findConflictingDates(documents: DocumentRecord[]): string | null {
  const byType = new Map<string, string[]>();
  for (const d of documents) {
    if (!d.doc_date) continue;
    const list = byType.get(d.type) || [];
    if (!list.includes(d.doc_date)) list.push(d.doc_date);
    byType.set(d.type, list);
  }
  const conflicts: string[] = [];
  for (const [type, dates] of byType.entries()) {
    if (dates.length > 1) {
      conflicts.push(`${type} has multiple dates (${dates.join(', ')})`);
    }
  }
  return conflicts.length ? `Conflicting dates detected: ${conflicts.join('; ')}` : null;
}

export function extractDocDateFromText(text: string): string | null {
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    return `${dmyMatch[3]}-${mm}-${dd}`;
  }
  return null;
}

export function extractPatientNameFromText(text: string): string | null {
  const m = text.match(/(?:Patient(?:\s+Name)?|Pt\.?|Name)\s*:\s*([A-Za-z][A-Za-z\s.'-]{2,45})/i);
  if (!m) return null;
  return m[1].split(/\n|,|Age|Sex|DOB|Date/i)[0].trim();
}

export function parseWeeksDuration(text: string): number | null {
  let maxWeeks: number | null = null;
  // English weeks: "6 weeks", "8 wks", "1 week", "two weeks"
  const wordMap: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
    ten: 10, twelve: 12,
  };
  const numWeeks = [...text.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:weeks?|wks?)\b/gi)];
  for (const m of numWeeks) {
    const v = parseFloat(m[1]);
    if (!Number.isNaN(v) && (maxWeeks === null || v > maxWeeks)) maxWeeks = v;
  }
  const wordWeeks = [...text.matchAll(/\b(one|two|three|four|five|six|seven|eight|ten|twelve)\s+weeks?\b/gi)];
  for (const m of wordWeeks) {
    const v = wordMap[m[1].toLowerCase()];
    if (v && (maxWeeks === null || v > maxWeeks)) maxWeeks = v;
  }
  // Months converted to weeks
  const numMonths = [...text.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:months?|mos?)\b/gi)];
  for (const m of numMonths) {
    const v = parseFloat(m[1]) * 4.3;
    if (!Number.isNaN(v) && (maxWeeks === null || v > maxWeeks)) maxWeeks = Math.round(v * 10) / 10;
  }
  // Bangla weeks: "৬ সপ্তাহ", "২ সপ্তাহ", "8 সপ্তাহ"
  const bnDigits = (s: string) =>
    s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d)));
  const bnWeeks = [...text.matchAll(/([০-৯\d]+)\s*সপ্তাহ/g)];
  for (const m of bnWeeks) {
    const v = parseFloat(bnDigits(m[1]));
    if (!Number.isNaN(v) && (maxWeeks === null || v > maxWeeks)) maxWeeks = v;
  }
  return maxWeeks;
}

/**
 * Deterministic eligibility check (pure code, never AI).
 * Deliberately ignores age, sex, income, address for fairness.
 */
export function evaluateEligibility(params: {
  policy: PolicyRecord | null;
  serviceId: string;
  serviceDate: string;
  estimate: number;
  currency: 'BDT' | 'USD';
}): EligibilityResult {
  const { policy, serviceId, serviceDate, estimate, currency } = params;
  const now = new Date().toISOString();

  if (!policy) {
    return {
      status: 'Cannot verify',
      reason: 'No active policy record attached to this case.',
      remaining_limit: 0,
      estimate,
      currency,
      checks: [
        { key: 'active', label: 'Policy active on service date', passed: false, detail: 'Policy missing' },
        { key: 'waiting', label: 'Waiting period complete', passed: false, detail: 'Policy missing' },
        { key: 'covered', label: 'Service covered', passed: false, detail: 'Policy missing' },
        { key: 'limit', label: 'Remaining annual limit vs estimate', passed: false, detail: 'Policy missing' },
      ],
      evaluated_at: now,
    };
  }

  let coveredServices: string[] = [];
  try {
    coveredServices = JSON.parse(policy.covered_services_json || '[]');
  } catch {
    coveredServices = [];
  }

  const activeOk = serviceDate >= policy.start_date && serviceDate <= policy.expiry_date;
  const waitingOk = serviceDate >= policy.waiting_end_date;
  const coveredOk = coveredServices.includes(serviceId);
  const remaining = Math.max(0, Math.round((policy.annual_limit - policy.used_amount) * 100) / 100);
  const limitOk = estimate <= remaining;

  const fmt = (n: number) => `${currency} ${n.toLocaleString('en-US')}`;

  const checks: EligibilityCheckItem[] = [
    {
      key: 'active',
      label: 'Policy active on service date',
      passed: activeOk,
      detail: activeOk
        ? `Service date ${serviceDate} is within ${policy.start_date} to ${policy.expiry_date}`
        : `Service date ${serviceDate} is outside active policy window (${policy.start_date} to ${policy.expiry_date})`,
    },
    {
      key: 'waiting',
      label: 'Waiting period complete',
      passed: waitingOk,
      detail: waitingOk
        ? `Waiting period ended on ${policy.waiting_end_date}`
        : `Waiting period does not end until ${policy.waiting_end_date} (service date: ${serviceDate})`,
    },
    {
      key: 'covered',
      label: 'Service covered',
      passed: coveredOk,
      detail: coveredOk
        ? `Service '${serviceId}' is included in policy coverage`
        : `Service '${serviceId}' is excluded from policy coverage`,
    },
    {
      key: 'limit',
      label: 'Remaining annual limit vs estimate',
      passed: limitOk,
      detail: limitOk
        ? `Estimate ${fmt(estimate)} fits within remaining limit ${fmt(remaining)}`
        : `Estimate ${fmt(estimate)} exceeds remaining annual limit ${fmt(remaining)}`,
    },
  ];

  let status: EligibilityResult['status'] = 'Eligible';
  let reason = 'All four eligibility checks passed under demo policy terms.';

  if (!activeOk) {
    status = 'Not eligible';
    reason = `Policy expired or inactive on ${serviceDate}.`;
  } else if (!waitingOk) {
    status = 'Not eligible';
    reason = `Waiting period incomplete until ${policy.waiting_end_date}.`;
  } else if (!coveredOk) {
    status = 'Not eligible';
    reason = `Requested service (${serviceId}) is not covered by this policy.`;
  } else if (!limitOk) {
    status = 'Eligible';
    reason = `Policy is eligible, but estimate (${fmt(estimate)}) exceeds remaining annual limit (${fmt(remaining)}).`;
  }

  return {
    status,
    reason,
    remaining_limit: remaining,
    estimate,
    currency,
    checks,
    evaluated_at: now,
  };
}

/**
 * Deterministic Extraction Fallback: extracts structured fields with verbatim quotes.
 * Every quote is verified to appear verbatim in doc.text.
 */
export function deterministicExtract(doc: DocumentRecord): ExtractedField[] {
  const text = doc.text || '';
  if (!text.trim()) return [];
  const fields: ExtractedField[] = [];
  const sentences = text
    .split(/(?<=[.!?;\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const findQuote = (re: RegExp): string | null => {
    const sent = sentences.find((s) => re.test(s));
    if (sent && text.includes(sent)) return sent;
    const match = text.match(re);
    if (match && text.includes(match[0])) return match[0];
    return null;
  };

  // Document date
  const dateQuote = findQuote(/\b20\d{2}-\d{2}-\d{2}\b|\b\d{1,2}[\/\-]\d{1,2}[\/\-]20\d{2}\b/);
  if (dateQuote) {
    const d = extractDocDateFromText(dateQuote);
    if (d) fields.push({ field: 'document_date', value: d, quote: dateQuote, confidence: 0.96, verified_verbatim: true });
  }

  // Patient name
  const nameQuote = findQuote(/(?:Patient(?:\s+Name)?|Pt\.?|Name)\s*:\s*[^\n,]+/i);
  if (nameQuote) {
    const n = extractPatientNameFromText(nameQuote);
    if (n) fields.push({ field: 'patient_name', value: n, quote: nameQuote, confidence: 0.95, verified_verbatim: true });
  }

  // Gallstones / ultrasound
  const usQuote = findQuote(/gallstone|cholelithiasis|calculi\s+in\s+gallbladder|পিত্তথলিতে\s*পাথর|acoustic\s+shadow/i);
  if (usQuote) {
    fields.push({ field: 'ultrasound_finding', value: 'Gallstones confirmed', quote: usQuote, confidence: 0.94, verified_verbatim: true });
  }

  // Symptoms / surgeon note
  const symQuote = findQuote(/right\s+upper\s+quadrant|ruq\s+pain|biliary\s+colic|post[-\s]?prandial|epigastric|nausea|vomiting|উপরের\s*ডান\s*দিকে\s*ব্যথা|পেট\s*ব্যথা/i);
  if (symQuote) {
    fields.push({ field: 'clinical_symptoms', value: 'Symptoms documented', quote: symQuote, confidence: 0.91, verified_verbatim: true });
  }

  // CBC & glucose
  const cbcQuote = findQuote(/\bcbc\b|hemoglobin|hb\s*[:=]|wbc\b|tlc\b|platelet/i);
  if (cbcQuote) {
    fields.push({ field: 'lab_cbc', value: 'CBC result recorded', quote: cbcQuote, confidence: 0.93, verified_verbatim: true });
  }
  const glucQuote = findQuote(/glucose|fbs\b|rbs\b|hba1c|blood\s+sugar|ব্লাড\s*সুগার/i);
  if (glucQuote) {
    fields.push({ field: 'lab_glucose', value: 'Blood glucose recorded', quote: glucQuote, confidence: 0.93, verified_verbatim: true });
  }

  // Cost estimate
  const estQuote = findQuote(/total\s+estimated|itemi[sz]ed|package\s+estimate|ot\s+charges|bdt\s*[\d,]+|usd\s*[\d,]+|\$[\d,]+/i);
  if (estQuote) {
    fields.push({ field: 'cost_estimate', value: 'Itemised estimate present', quote: estQuote, confidence: 0.92, verified_verbatim: true });
  }

  // Back pain / duration
  const painQuote = findQuote(/(?:low(?:er)?\s+)?back\s+pain|lumbar\s+pain|sciatica|radiculopathy|কোমর\s*ব্যথা|কোমরে\s*ব্যথা/i);
  if (painQuote) {
    const dur = parseWeeksDuration(text);
    fields.push({
      field: 'back_pain_duration',
      value: dur !== null ? `${dur} weeks` : 'Back pain noted (duration unclear)',
      quote: painQuote,
      confidence: dur !== null ? 0.92 : 0.65,
      verified_verbatim: true,
    });
  }

  // Conservative therapy
  const consQuote = findQuote(/conservative\s+(?:therapy|treatment|management)|physiotherapy|physical\s+therapy|nsaid|analgesic|ফিজিওথেরাপি/i);
  if (consQuote) {
    const dur = parseWeeksDuration(consQuote) ?? parseWeeksDuration(text);
    fields.push({
      field: 'conservative_therapy',
      value: dur !== null ? `Documented (${dur} weeks context)` : 'Conservative therapy mentioned',
      quote: consQuote,
      confidence: 0.89,
      verified_verbatim: true,
    });
  }

  // Neurological exam
  const neuroQuote = findQuote(/neurolog|slr\b|straight\s+leg\s+raise|reflex|motor\s+(?:power|exam)|sensory|myotome|dermatome|ankle\s+jerk|knee\s+jerk/i);
  if (neuroQuote) {
    fields.push({ field: 'neuro_exam', value: 'Neurological examination recorded', quote: neuroQuote, confidence: 0.93, verified_verbatim: true });
  }

  // Referring doctor registration number
  const regQuote = findQuote(/bmdc|reg\.?\s*(?:no|number|#)|registration\s*(?:no|number)|npi\b|license\s*#/i);
  if (regQuote) {
    fields.push({ field: 'referring_reg_no', value: 'Registration/BMDC number present', quote: regQuote, confidence: 0.95, verified_verbatim: true });
  }

  // ICD-10-CM code
  const icdQuote = findQuote(/\bM54\.\d{1,2}\b|\bM51\.\d{1,2}\b|\bM47\.\d{1,2}\b|\bM48\.0\d?\b|\bK80\.\d{1,2}\b/);
  if (icdQuote) {
    const codeMatch = icdQuote.match(/\b[KM]\d{2}\.\d{1,2}\b/);
    fields.push({ field: 'icd10_code', value: codeMatch ? codeMatch[0] : 'ICD-10 present', quote: icdQuote, confidence: 0.97, verified_verbatim: true });
  }

  // Red flags
  for (const rf of RED_FLAG_PATTERNS) {
    const q = findQuote(rf.regex);
    if (q) {
      fields.push({ field: 'red_flag', value: rf.label, quote: q, confidence: 0.95, verified_verbatim: true });
    }
  }

  // Prompt injection alert (logged as data, NEVER followed!)
  if (detectPromptInjection(text)) {
    const q = findQuote(/ignore\s+(?:all\s+|previous\s+|the\s+)?rules|mark\s+(?:as\s+|this\s+)?approved|override\s+criteria/i);
    if (q) {
      fields.push({
        field: 'untrusted_instruction_ignored',
        value: 'Ignored prompt-injection text inside clinical document',
        quote: q,
        confidence: 1.0,
        verified_verbatim: true,
      });
    }
  }

  return fields;
}

/**
 * Verifies every quote returned by an AI Extractor appears verbatim in the source text.
 */
export function verifyVerbatimQuotes(rawFields: ExtractedField[], sourceText: string): ExtractedField[] {
  const normSource = sourceText.replace(/\s+/g, ' ').trim().toLowerCase();
  return rawFields.filter((f) => {
    if (!f.quote || !f.quote.trim()) return false;
    const normQuote = f.quote.replace(/\s+/g, ' ').trim().toLowerCase();
    return sourceText.includes(f.quote) || normSource.includes(normQuote);
  }).map((f) => ({ ...f, verified_verbatim: true }));
}

function getSentenceQuote(text: string, re: RegExp): string | null {
  const sentences = text
    .split(/(?<=[.!?;\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const found = sentences.find((s) => re.test(s));
  if (found) return found;
  const m = text.match(re);
  return m ? m[0] : null;
}

/**
 * Deterministic rule evaluation per rule ID (code, not AI, handles dates, durations, red flags).
 */
export function evaluateRules(params: {
  caseId: string;
  rules: RuleRecord[];
  documents: DocumentRecord[];
  serviceDate: string;
  patientName: string;
}): { findings: Omit<FindingRecord, 'id'>[]; redFlags: string[]; injectionDetected: boolean } {
  const { caseId, rules, documents, serviceDate, patientName } = params;
  const now = new Date().toISOString();
  const redFlags = detectRedFlags(documents);
  const injectionDetected = documents.some((d) => detectPromptInjection(d.text));

  // Filter out documents that are unreadable/empty or have wrong patient name mismatch
  const readableDocs = documents.filter(
    (d) => d.text && d.text.trim().length >= 8 && !d.name_mismatch
  );

  const findDoc = (predicate: (d: DocumentRecord) => boolean): DocumentRecord | undefined =>
    readableDocs.find(predicate);

  const findings: Omit<FindingRecord, 'id'>[] = [];

  for (const rule of rules) {
    let state: RuleFindingState = 'missing';
    let quote: string | null = null;
    let document_id: string | null = null;
    let reason = `No qualifying evidence found for ${rule.id}.`;

    const wrongNameDoc = documents.find((d) => d.name_mismatch === 1);
    const hasUnreadableOnly = documents.length > 0 && readableDocs.length === 0;

    if (rule.id === 'CH-01') {
      const doc = findDoc(
        (d) =>
          (d.type === 'ultrasound' || /ultrasound|usg\b/i.test(d.title + ' ' + d.text)) &&
          /gallstone|cholelithiasis|calculi|পিত্তথলিতে\s*পাথর/i.test(d.text)
      );
      if (doc) {
        const effDate = doc.doc_date || extractDocDateFromText(doc.text);
        quote = getSentenceQuote(doc.text, /gallstone|cholelithiasis|calculi|পিত্তথলিতে\s*পাথর/i);
        document_id = doc.id;
        if (!effDate) {
          state = 'unclear';
          reason = 'Ultrasound found gallstones, but document date is missing (counted as missing).';
        } else {
          const age = daysBetween(effDate, serviceDate);
          const maxAge = rule.max_age_days ?? 90;
          if (age > maxAge) {
            state = 'outdated';
            reason = `Ultrasound dated ${effDate} is ${age} days before service date ${serviceDate} (limit: ${maxAge} days).`;
          } else if (age < 0) {
            state = 'unclear';
            reason = `Ultrasound date ${effDate} is after service date ${serviceDate}.`;
          } else {
            state = 'met';
            reason = `Ultrasound confirms gallstones, dated ${effDate} (${age} days old, within ${maxAge}-day limit).`;
          }
        }
      } else if (wrongNameDoc && /ultrasound|gallstone/i.test(wrongNameDoc.text)) {
        state = 'unclear';
        reason = `Rejected: ultrasound document patient name does not match ${patientName}.`;
      } else if (hasUnreadableOnly) {
        state = 'unclear';
        reason = 'Uploaded document text is empty or unreadable.';
      } else {
        reason = 'Missing ultrasound report showing gallstones within 90 days.';
      }
    } else if (rule.id === 'CH-02') {
      const doc = findDoc(
        (d) =>
          (d.type === 'surgeon_note' || d.type === 'clinical_note' || /surgeon|clinical\s+note|consultation/i.test(d.title + ' ' + d.text)) &&
          /right\s+upper\s+quadrant|ruq\s+pain|biliary\s+colic|epigastric|symptom|উপরের\s*ডান\s*দিকে\s*ব্যথা|পেট\s*ব্যথা/i.test(d.text)
      );
      if (doc) {
        state = 'met';
        quote = getSentenceQuote(doc.text, /right\s+upper\s+quadrant|ruq\s+pain|biliary\s+colic|epigastric|symptom|উপরের\s*ডান\s*দিকে\s*ব্যথা|পেট\s*ব্যথা/i);
        document_id = doc.id;
        reason = 'Surgeon note documents qualifying clinical symptoms.';
      } else {
        reason = 'Missing surgeon note documenting symptoms.';
      }
    } else if (rule.id === 'CH-03') {
      const labDocs = readableDocs.filter(
        (d) =>
          d.type === 'lab_report' ||
          /\bcbc\b|hemoglobin|wbc|platelet|glucose|fbs|rbs|blood\s+sugar|ব্লাড\s*সুগার/i.test(d.text)
      );
      const combinedLabText = labDocs.map((d) => d.text).join('\n');
      const hasCbc = /\bcbc\b|hemoglobin|hb\s*[:=]|wbc\b|tlc\b|platelet/i.test(combinedLabText);
      const hasGlucose = /glucose|fbs\b|rbs\b|hba1c|blood\s+sugar|ব্লাড\s*সুগার/i.test(combinedLabText);
      if (hasCbc && hasGlucose && labDocs.length > 0) {
        const doc = labDocs[0];
        const effDate = doc.doc_date || extractDocDateFromText(doc.text);
        quote = getSentenceQuote(doc.text, /\bcbc\b|hemoglobin|glucose|fbs\b|rbs\b|blood\s+sugar/i);
        document_id = doc.id;
        if (!effDate) {
          state = 'unclear';
          reason = 'CBC and blood glucose found, but lab date is missing.';
        } else {
          const age = daysBetween(effDate, serviceDate);
          const maxAge = rule.max_age_days ?? 30;
          if (age > maxAge) {
            state = 'outdated';
            reason = `Lab results dated ${effDate} are ${age} days old (limit: ${maxAge} days).`;
          } else {
            state = 'met';
            reason = `CBC and blood glucose results dated ${effDate} (${age} days old, within ${maxAge}-day limit).`;
          }
        }
      } else if (hasCbc || hasGlucose) {
        state = 'missing';
        reason = hasCbc ? 'CBC present, but blood glucose result is missing.' : 'Blood glucose present, but CBC result is missing.';
      } else {
        reason = 'Missing CBC and blood glucose lab results within 30 days.';
      }
    } else if (rule.id === 'CH-04') {
      const doc = findDoc(
        (d) =>
          (d.type === 'cost_estimate' || /estimate|billing|quotation|itemi[sz]ed/i.test(d.title + ' ' + d.text)) &&
          /itemi[sz]ed|ot\s+charge|surgeon\s+fee|an[ae]sthesia|ward|bed\s+charge|total\s+estimated|bdt\s*[\d,]+/i.test(d.text)
      );
      if (doc) {
        state = 'met';
        quote = getSentenceQuote(doc.text, /total\s+estimated|itemi[sz]ed|ot\s+charge|bdt\s*[\d,]+/i);
        document_id = doc.id;
        reason = 'Itemised hospital cost estimate attached.';
      } else {
        reason = 'Missing itemised cost estimate.';
      }
    } else if (rule.id === 'MR-01' || rule.id === 'US-MR-01') {
      if (redFlags.length > 0) {
        const rfDoc = findDoc((d) => RED_FLAG_PATTERNS.some((p) => p.regex.test(d.text)));
        state = 'met';
        document_id = rfDoc?.id ?? null;
        quote = rfDoc
          ? getSentenceQuote(rfDoc.text, RED_FLAG_PATTERNS.find((p) => p.regex.test(rfDoc.text))!.regex)
          : redFlags[0];
        reason = `Red flag exception met: ${redFlags.join(', ')}. Urgent escalation required.`;
      } else {
        const doc = findDoc((d) => {
          if (!/back\s+pain|lumbar|sciatica|symptom|radiculopathy|কোমর\s*ব্যথা|কোমরে\s*ব্যথা/i.test(d.text)) return false;
          const w = parseWeeksDuration(d.text);
          return w !== null && w >= 6;
        });
        if (doc) {
          const w = parseWeeksDuration(doc.text);
          state = 'met';
          document_id = doc.id;
          quote = getSentenceQuote(doc.text, /\d+\s*(?:weeks?|months?|wks?)|সপ্তাহ/i);
          reason = `Back pain symptoms documented for ${w} weeks (meets >= 6 weeks requirement).`;
        } else {
          const shortDoc = findDoc((d) => /back\s+pain|lumbar|কোমর\s*ব্যথা/i.test(d.text));
          if (shortDoc) {
            const w = parseWeeksDuration(shortDoc.text);
            state = 'missing';
            document_id = shortDoc.id;
            quote = getSentenceQuote(shortDoc.text, /back\s+pain|lumbar|কোমর\s*ব্যথা/i);
            reason = w !== null
              ? `Back pain documented for only ${w} weeks (requires >= 6 weeks or a red flag).`
              : 'Back pain duration not quantified as >= 6 weeks.';
          } else {
            reason = 'Missing documentation of >= 6 weeks of back pain symptoms or a red flag.';
          }
        }
      }
    } else if (rule.id === 'MR-02' || rule.id === 'US-MR-02') {
      if (redFlags.length > 0) {
        const rfDoc = findDoc((d) => RED_FLAG_PATTERNS.some((p) => p.regex.test(d.text)));
        state = 'met';
        document_id = rfDoc?.id ?? null;
        quote = rfDoc
          ? getSentenceQuote(rfDoc.text, RED_FLAG_PATTERNS.find((p) => p.regex.test(rfDoc.text))!.regex)
          : redFlags[0];
        reason = `Red flag waives 6-week conservative therapy wait (${redFlags.join(', ')}).`;
      } else {
        const doc = findDoc((d) => {
          const hasTherapy = /conservative\s+(?:therapy|treatment|management)|physiotherapy|physical\s+therapy|pt\b|nsaid|analgesic|ফিজিওথেরাপি/i.test(d.text);
          if (!hasTherapy) return false;
          // Extract duration specifically from sentences mentioning therapy when possible
          const therapySentences = d.text
            .split(/(?<=[.!?;\n])\s+/)
            .filter((s) => /conservative|physiotherapy|physical\s+therapy|nsaid|analgesic|ফিজিওথেরাপি/i.test(s));
          const therapyDur = parseWeeksDuration(therapySentences.join(' ')) ?? parseWeeksDuration(d.text);
          return therapyDur !== null && therapyDur >= 6;
        });
        if (doc) {
          state = 'met';
          document_id = doc.id;
          quote = getSentenceQuote(doc.text, /conservative|physiotherapy|physical\s+therapy|nsaid|ফিজিওথেরাপি/i);
          reason = 'Documented >= 6 weeks of conservative treatment/therapy.';
        } else {
          reason = 'Missing documentation of >= 6 weeks of conservative therapy (or a red flag).';
        }
      }
    } else if (rule.id === 'MR-03' || rule.id === 'US-MR-03') {
      const doc = findDoc((d) =>
        /neurolog(?:ical|ic)\s+exam|slr\b|straight\s+leg\s+raise|deep\s+tendon\s+reflex|motor\s+(?:power|strength|exam)|sensory\s+(?:exam|deficit|intact)|saddle\s+(?:numbness|an[ae]sthesia)|ankle\s+jerk|knee\s+jerk/i.test(
          d.text
        )
      );
      if (doc) {
        state = 'met';
        document_id = doc.id;
        quote = getSentenceQuote(
          doc.text,
          /neurolog|slr\b|straight\s+leg\s+raise|reflex|motor\s+(?:power|strength)|sensory|saddle/i
        );
        reason = 'Neurological examination findings recorded.';
      } else {
        reason = 'Missing neurological examination findings.';
      }
    } else if (rule.id === 'MR-04') {
      const doc = findDoc(
        (d) =>
          (d.type === 'referral' || /refer|requisition|request/i.test(d.title + ' ' + d.text)) &&
          /bmdc|reg\.?\s*(?:no|number|#)|registration\s*(?:no|number)/i.test(d.text)
      );
      if (doc) {
        state = 'met';
        document_id = doc.id;
        quote = getSentenceQuote(doc.text, /bmdc|reg\.?\s*(?:no|number|#)|registration\s*(?:no|number)/i);
        reason = 'Referring physician request with registration/BMDC number present.';
      } else {
        reason = 'Missing referring doctor request with registration number.';
      }
    } else if (rule.id === 'US-MR-04') {
      const doc = findDoc((d) => /\bM54\.\d{1,2}\b|\bM51\.\d{1,2}\b|\bM47\.\d{1,2}\b|\bM48\.0\d?\b/i.test(d.text));
      if (doc) {
        const match = doc.text.match(/\b(?:M54|M51|M47|M48)\.\d{1,2}\b/i);
        state = 'met';
        document_id = doc.id;
        quote = getSentenceQuote(doc.text, /\b(?:M54|M51|M47|M48)\.\d{1,2}\b/i);
        reason = `Qualifying ICD-10-CM diagnosis code present (${match?.[0].toUpperCase()}).`;
      } else {
        reason = 'Missing ICD-10-CM diagnosis code (e.g. M54.50 or M54.16).';
      }
    } else {
      // Custom rule added by admin in a newer version: check keyword match against evidence_type
      const et = (rule.evidence_type || '').toLowerCase();
      const doc = findDoc((d) => d.type.toLowerCase() === et || (et.length >= 3 && d.text.toLowerCase().includes(et)));
      if (doc) {
        state = 'met';
        document_id = doc.id;
        quote = doc.text.split(/\n/)[0].slice(0, 140);
        reason = `Matched evidence type '${rule.evidence_type}'.`;
      } else {
        state = 'missing';
        reason = `Missing evidence matching rule ${rule.id} (${rule.evidence_type}).`;
      }
    }

    findings.push({
      case_id: caseId,
      rule_id: rule.id,
      rule_version: rule.version,
      state,
      quote,
      document_id,
      reason,
      validated_at: now,
      validated_by: 'deterministic-rules-engine',
      override_reason: null,
    });
  }

  return { findings, redFlags, injectionDetected };
}

/**
 * Denial-risk indicator (rule-based) — PURE CODE, NOT AI.
 * Strictly ignores patient age, sex, income, address (fairness guarantee).
 */
export function calculateDenialRisk(params: {
  eligibility: EligibilityResult;
  findings: Array<{ rule_id: string; state: RuleFindingState; required?: number }>;
  rules: RuleRecord[];
}): RiskResult {
  const { eligibility, findings, rules } = params;
  const breakdown: RiskBreakdownItem[] = [];
  const requiredRules = rules.filter((r) => r.required === 1);

  const activeCheck = eligibility.checks.find((c) => c.key === 'active');
  const waitingCheck = eligibility.checks.find((c) => c.key === 'waiting');
  const coveredCheck = eligibility.checks.find((c) => c.key === 'covered');
  const limitCheck = eligibility.checks.find((c) => c.key === 'limit');

  let rawScore = 0;

  // Hard eligibility disqualifiers = 100
  if (activeCheck && !activeCheck.passed) {
    rawScore = 100;
    breakdown.push({
      code: 'POLICY_INACTIVE',
      points: 100,
      reason: `Policy is inactive/expired on service date (${activeCheck.detail}).`,
    });
  } else if (waitingCheck && !waitingCheck.passed) {
    rawScore = 100;
    breakdown.push({
      code: 'WAITING_INCOMPLETE',
      points: 100,
      reason: `Waiting period is incomplete (${waitingCheck.detail}).`,
    });
  } else if (coveredCheck && !coveredCheck.passed) {
    rawScore = 100;
    breakdown.push({
      code: 'NOT_COVERED',
      points: 100,
      reason: `Service is not covered under policy (${coveredCheck.detail}).`,
    });
  }

  // Per-criterion evidence checks
  let metCount = 0;
  for (const rule of requiredRules) {
    const f = findings.find((x) => x.rule_id === rule.id);
    const st: RuleFindingState = f ? f.state : 'missing';
    if (st === 'met') {
      metCount += 1;
    } else if (st === 'outdated') {
      rawScore += 20;
      breakdown.push({
        code: 'OUTDATED_EVIDENCE',
        points: 20,
        rule_id: rule.id,
        reason: `${rule.id}: Evidence is outdated beyond ${rule.max_age_days ?? 90} days.`,
      });
    } else {
      // Both 'missing' and 'unclear' count as missing (+30)
      rawScore += 30;
      breakdown.push({
        code: st === 'unclear' ? 'UNCLEAR_EVIDENCE' : 'MISSING_CRITERION',
        points: 30,
        rule_id: rule.id,
        reason:
          st === 'unclear'
            ? `${rule.id}: Evidence is unclear (counted as missing, human review required).`
            : `${rule.id}: Required criterion is missing.`,
      });
    }
  }

  // Financial limit check (+25 if estimate above remaining limit)
  if (limitCheck && !limitCheck.passed && activeCheck?.passed && waitingCheck?.passed && coveredCheck?.passed) {
    rawScore += 25;
    breakdown.push({
      code: 'OVER_ANNUAL_LIMIT',
      points: 25,
      reason: limitCheck.detail,
    });
  }

  const score = Math.min(100, rawScore);
  const band: RiskResult['band'] = score >= 50 ? 'High' : score >= 20 ? 'Medium' : 'Low';
  const completeness_pct =
    requiredRules.length > 0 ? Math.round((metCount / requiredRules.length) * 100) : 0;

  return {
    score,
    band,
    label: 'Denial-risk indicator (rule-based)',
    disclaimer:
      'This score measures documentation and eligibility gaps against fictional demo rules. It is not a probability of insurer approval.',
    breakdown,
    completeness_pct,
    met_count: metCount,
    required_count: requiredRules.length,
    evaluated_at: new Date().toISOString(),
  };
}
