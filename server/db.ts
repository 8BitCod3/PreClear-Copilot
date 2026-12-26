import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'preclear.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');
  initSchema(db);
  dbInstance = db;
  return db;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('officer', 'doctor', 'admin')),
      region TEXT NOT NULL CHECK (region IN ('BD', 'US')) DEFAULT 'BD'
    );

    CREATE TABLE IF NOT EXISTS patients (
      id TEXT PRIMARY KEY,
      synthetic_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      age INTEGER NOT NULL CHECK (age >= 0 AND age <= 120),
      sex TEXT NOT NULL CHECK (sex IN ('F', 'M', 'O')),
      region TEXT NOT NULL CHECK (region IN ('BD', 'US')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      country TEXT NOT NULL CHECK (country IN ('BD', 'US')),
      currency TEXT NOT NULL CHECK (currency IN ('BDT', 'USD')),
      is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1))
    );

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      country TEXT NOT NULL CHECK (country IN ('BD', 'US')),
      cpt_code TEXT,
      default_estimate REAL NOT NULL CHECK (default_estimate >= 0)
    );

    CREATE TABLE IF NOT EXISTS policies (
      id TEXT PRIMARY KEY,
      patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
      payer_id TEXT NOT NULL REFERENCES payers(id),
      policy_number TEXT NOT NULL UNIQUE,
      start_date TEXT NOT NULL,
      waiting_end_date TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      covered_services_json TEXT NOT NULL,
      annual_limit REAL NOT NULL CHECK (annual_limit >= 0),
      used_amount REAL NOT NULL DEFAULT 0 CHECK (used_amount >= 0)
    );

    CREATE TABLE IF NOT EXISTS rules (
      id TEXT NOT NULL,
      version INTEGER NOT NULL CHECK (version >= 1),
      payer_id TEXT NOT NULL REFERENCES payers(id),
      service_id TEXT NOT NULL REFERENCES services(id),
      text TEXT NOT NULL,
      evidence_type TEXT NOT NULL,
      max_age_days INTEGER,
      required INTEGER NOT NULL DEFAULT 1 CHECK (required IN (0, 1)),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      PRIMARY KEY (id, version)
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      case_code TEXT NOT NULL UNIQUE,
      patient_id TEXT NOT NULL REFERENCES patients(id),
      policy_id TEXT NOT NULL REFERENCES policies(id),
      payer_id TEXT NOT NULL REFERENCES payers(id),
      service_id TEXT NOT NULL REFERENCES services(id),
      owner_id TEXT NOT NULL REFERENCES users(id),
      status TEXT NOT NULL CHECK (status IN ('Draft', 'Needs documents', 'Ready for review', 'Submitted', 'Needs info', 'Approved', 'Denied', 'Appeal')),
      urgency TEXT NOT NULL DEFAULT 'routine' CHECK (urgency IN ('routine', 'urgent')),
      estimate REAL NOT NULL CHECK (estimate >= 0),
      service_date TEXT NOT NULL,
      rule_version INTEGER NOT NULL DEFAULT 1,
      due_at TEXT,
      submitted_at TEXT,
      red_flags_json TEXT NOT NULL DEFAULT '[]',
      eligibility_json TEXT,
      risk_json TEXT,
      completeness_pct INTEGER NOT NULL DEFAULT 0 CHECK (completeness_pct >= 0 AND completeness_pct <= 100),
      override_reason TEXT,
      is_duplicate_flag INTEGER NOT NULL DEFAULT 0,
      conflict_warning TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      doc_date TEXT,
      title TEXT NOT NULL,
      patient_name_in_doc TEXT,
      text TEXT NOT NULL,
      extracted_json TEXT,
      extraction_source TEXT,
      name_mismatch INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS findings (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      rule_id TEXT NOT NULL,
      rule_version INTEGER NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('met', 'missing', 'outdated', 'unclear')),
      quote TEXT,
      document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
      reason TEXT,
      validated_at TEXT NOT NULL,
      validated_by TEXT NOT NULL,
      override_reason TEXT,
      UNIQUE (case_id, rule_id)
    );

    CREATE TABLE IF NOT EXISTS packets (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      body_en TEXT NOT NULL,
      summary_bn TEXT NOT NULL,
      cited_rule_ids_json TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('request', 'appeal')),
      generation_source TEXT NOT NULL,
      doctor_attested_by TEXT REFERENCES users(id),
      officer_approved_by TEXT REFERENCES users(id),
      approved_at TEXT,
      submitted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      direction TEXT NOT NULL CHECK (direction IN ('inbound_payer', 'outbound_provider')),
      kind TEXT NOT NULL,
      linked_rule_id TEXT,
      body TEXT NOT NULL,
      draft_reply TEXT,
      generation_source TEXT,
      approved_by TEXT REFERENCES users(id),
      sent_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS escalations (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      urgency TEXT NOT NULL CHECK (urgency IN ('routine', 'urgent')),
      assigned_to TEXT NOT NULL REFERENCES users(id),
      hours_overdue REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      actor TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      agent TEXT,
      model TEXT,
      case_id TEXT,
      rule_version INTEGER,
      input_hash TEXT,
      output_json TEXT,
      validation_result TEXT,
      fallback_used INTEGER NOT NULL DEFAULT 0,
      reason TEXT
    );

    CREATE TRIGGER IF NOT EXISTS trg_audit_no_update
    BEFORE UPDATE ON audit_log
    BEGIN
      SELECT RAISE(ABORT, 'audit_log is append-only');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_audit_no_delete
    BEFORE DELETE ON audit_log
    BEGIN
      SELECT RAISE(ABORT, 'audit_log is append-only');
    END;

    CREATE TABLE IF NOT EXISTS eval_cases (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
      expected_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS eval_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL,
      eval_code TEXT NOT NULL,
      expected_json TEXT NOT NULL,
      actual_json TEXT NOT NULL,
      passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
      source TEXT NOT NULL,
      notes TEXT NOT NULL,
      ran_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
    CREATE INDEX IF NOT EXISTS idx_cases_code ON cases(case_code);
    CREATE INDEX IF NOT EXISTS idx_docs_case ON documents(case_id);
    CREATE INDEX IF NOT EXISTS idx_findings_case ON findings(case_id);
    CREATE INDEX IF NOT EXISTS idx_messages_case ON messages(case_id);
    CREATE INDEX IF NOT EXISTS idx_escalations_status ON escalations(status);
    CREATE INDEX IF NOT EXISTS idx_audit_case ON audit_log(case_id);
  `);
}

export function resetAllTables(db: DatabaseSync): void {
  // We preserve audit_log append-only guarantee on normal operations; for explicit demo reset
  // we temporarily drop triggers, wipe tables, recreate triggers, then log the reset event.
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(`
    DROP TRIGGER IF EXISTS trg_audit_no_update;
    DROP TRIGGER IF EXISTS trg_audit_no_delete;
    DELETE FROM eval_results;
    DELETE FROM eval_cases;
    DELETE FROM audit_log;
    DELETE FROM escalations;
    DELETE FROM messages;
    DELETE FROM packets;
    DELETE FROM findings;
    DELETE FROM documents;
    DELETE FROM cases;
    DELETE FROM rules;
    DELETE FROM policies;
    DELETE FROM services;
    DELETE FROM payers;
    DELETE FROM patients;
    DELETE FROM users;
    CREATE TRIGGER trg_audit_no_update
    BEFORE UPDATE ON audit_log
    BEGIN
      SELECT RAISE(ABORT, 'audit_log is append-only');
    END;
    CREATE TRIGGER trg_audit_no_delete
    BEFORE DELETE ON audit_log
    BEGIN
      SELECT RAISE(ABORT, 'audit_log is append-only');
    END;
  `);
  db.exec('PRAGMA foreign_keys = ON;');
}

export interface AuditEntryInput {
  actor: string;
  actor_role: string;
  action: string;
  agent?: string | null;
  model?: string | null;
  case_id?: string | null;
  rule_version?: number | null;
  input_hash?: string | null;
  output_json?: unknown;
  validation_result?: string | null;
  fallback_used?: boolean;
  reason?: string | null;
}

export function writeAudit(db: DatabaseSync, entry: AuditEntryInput): void {
  const stmt = db.prepare(`
    INSERT INTO audit_log (
      timestamp, actor, actor_role, action, agent, model, case_id,
      rule_version, input_hash, output_json, validation_result, fallback_used, reason
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    new Date().toISOString(),
    entry.actor,
    entry.actor_role,
    entry.action,
    entry.agent ?? null,
    entry.model ?? null,
    entry.case_id ?? null,
    entry.rule_version ?? null,
    entry.input_hash ?? null,
    entry.output_json !== undefined ? JSON.stringify(entry.output_json) : null,
    entry.validation_result ?? null,
    entry.fallback_used ? 1 : 0,
    entry.reason ?? null
  );
}
