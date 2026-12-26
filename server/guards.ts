import crypto from 'node:crypto';
import type { CaseStatus, Role } from '../src/shared/types.ts';

export const ALLOWED_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  Draft: ['Needs documents', 'Ready for review'],
  'Needs documents': ['Ready for review', 'Draft'],
  'Ready for review': ['Submitted', 'Needs documents'],
  Submitted: ['Needs info', 'Approved', 'Denied'],
  'Needs info': ['Submitted', 'Ready for review'],
  Approved: [],
  Denied: ['Appeal'],
  Appeal: ['Approved', 'Denied', 'Needs info'],
};

export function canTransition(from: CaseStatus, to: CaseStatus): boolean {
  if (from === to) return true;
  return (ALLOWED_TRANSITIONS[from] || []).includes(to);
}

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex').slice(0, 16);
}

/**
 * Rejects inputs containing patterns resembling national IDs (BD 10/13/17-digit NID or US SSN)
 * or phone numbers (+880, 01[3-9]xxxxxxxx, US phone numbers).
 */
export function detectSensitiveIdentifiers(text: string): string | null {
  if (!text) return null;
  // Bangladesh NID: 10, 13, or 17 consecutive digits (allowing optional spaces/hyphens)
  const nidPattern = /\b(?:\d{10}|\d{13}|\d{17})\b/;
  if (nidPattern.test(text)) {
    return 'Input rejected: contains a 10, 13, or 17-digit number resembling a National ID. Do not enter real patient identifiers.';
  }
  // US SSN pattern: XXX-XX-XXXX
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(text)) {
    return 'Input rejected: contains a pattern resembling a Social Security Number. Do not enter real patient identifiers.';
  }
  // Bangladesh mobile phone: +8801..., 8801..., or 01[3-9]XXXXXXXX (11 digits)
  if (/(?:\+?880[-\s]?1[3-9]\d{8}|\b01[3-9]\d{2}[-\s]?\d{6}\b|\b01[3-9]\d{8}\b)/.test(text)) {
    return 'Input rejected: contains a Bangladesh phone number pattern. Do not enter real patient contact numbers.';
  }
  // US phone: (XXX) XXX-XXXX or XXX-XXX-XXXX
  if (/(?:\(\d{3}\)\s?\d{3}[-\s]\d{4}|\b\d{3}-\d{3}-\d{4}\b)/.test(text)) {
    return 'Input rejected: contains a phone number pattern. Do not enter real patient contact numbers.';
  }
  return null;
}

/**
 * Strips patient name and any identifier-like tokens before sending text to an external LLM.
 */
export function stripPiiForModel(text: string, patientName?: string | null): string {
  let clean = text || '';
  if (patientName && patientName.trim().length >= 3) {
    const escaped = patientName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(escaped, 'gi'), '[PATIENT_REDACTED]');
    // Also redact individual name parts >= 4 chars
    for (const part of patientName.trim().split(/\s+/)) {
      if (part.length >= 4 && !/^(demo|synthetic|test|patient|mr|mrs|ms|md|begum|rahman|ahmed|khan)$/i.test(part)) {
        const ep = part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        clean = clean.replace(new RegExp(`\\b${ep}\\b`, 'gi'), '[NAME]');
      }
    }
  }
  // Redact email addresses
  clean = clean.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]');
  // Redact long digit sequences just in case
  clean = clean.replace(/\b\d{9,17}\b/g, '[ID_REDACTED]');
  return clean;
}

export function sanitizePlainText(input: unknown, maxLen = 12000): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, maxLen);
}

export function normalizeRole(raw: unknown): Role {
  if (raw === 'admin' || raw === 'doctor' || raw === 'officer') return raw;
  return 'officer';
}

export function requireRole(current: Role, allowed: Role[]): { ok: boolean; error?: string } {
  if (!allowed.includes(current)) {
    return {
      ok: false,
      error: `Role '${current}' is not permitted for this action. Required: ${allowed.join(' or ')}.`,
    };
  }
  return { ok: true };
}

/**
 * In-memory per-IP rate limiter for AI endpoints to protect public demo quotas.
 */
const aiBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkAiRateLimit(key: string, maxPerMinute = 30): boolean {
  const now = Date.now();
  const bucket = aiBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    aiBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= maxPerMinute) return false;
  bucket.count += 1;
  return true;
}
