export type Role = 'officer' | 'doctor' | 'admin';

export type CaseStatus =
  | 'Draft'
  | 'Needs documents'
  | 'Ready for review'
  | 'Submitted'
  | 'Needs info'
  | 'Approved'
  | 'Denied'
  | 'Appeal';

export type Urgency = 'routine' | 'urgent';

export type RuleFindingState = 'met' | 'missing' | 'outdated' | 'unclear';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: Role;
  region: 'BD' | 'US';
}

export interface PatientRecord {
  id: string;
  synthetic_code: string;
  name: string;
  age: number;
  sex: 'F' | 'M' | 'O';
  region: 'BD' | 'US';
}

export interface PayerRecord {
  id: string;
  name: string;
  country: 'BD' | 'US';
  currency: 'BDT' | 'USD';
  is_demo: number;
}

export interface ServiceRecord {
  id: string;
  code: string;
  name: string;
  country: 'BD' | 'US';
  cpt_code: string | null;
  default_estimate: number;
}

export interface PolicyRecord {
  id: string;
  patient_id: string;
  payer_id: string;
  policy_number: string;
  start_date: string;
  waiting_end_date: string;
  expiry_date: string;
  covered_services_json: string;
  covered_services?: string[];
  annual_limit: number;
  used_amount: number;
}

export interface RuleRecord {
  id: string;
  version: number;
  payer_id: string;
  service_id: string;
  text: string;
  evidence_type: string;
  max_age_days: number | null;
  required: number;
  is_active: number;
  created_by: string;
  created_at: string;
}

export interface EligibilityCheckItem {
  key: 'active' | 'waiting' | 'covered' | 'limit';
  label: string;
  passed: boolean;
  detail: string;
}

export interface EligibilityResult {
  status: 'Eligible' | 'Not eligible' | 'Cannot verify';
  reason: string;
  remaining_limit: number;
  estimate: number;
  currency: 'BDT' | 'USD';
  checks: EligibilityCheckItem[];
  evaluated_at: string;
}

export interface RiskBreakdownItem {
  code: string;
  points: number;
  reason: string;
  rule_id?: string;
}

export interface RiskResult {
  score: number;
  band: 'Low' | 'Medium' | 'High';
  label: string;
  disclaimer: string;
  breakdown: RiskBreakdownItem[];
  completeness_pct: number;
  met_count: number;
  required_count: number;
  evaluated_at: string;
}

export interface ExtractedField {
  field: string;
  value: string;
  quote: string;
  confidence: number;
  verified_verbatim: boolean;
}

export interface DocumentRecord {
  id: string;
  case_id: string;
  type: string;
  doc_date: string | null;
  title: string;
  patient_name_in_doc: string | null;
  text: string;
  extracted_json: string | null;
  extracted?: ExtractedField[];
  extraction_source: string | null;
  name_mismatch: number;
  created_at: string;
}

export interface FindingRecord {
  id: string;
  case_id: string;
  rule_id: string;
  rule_version: number;
  rule_text?: string;
  evidence_type?: string;
  max_age_days?: number | null;
  state: RuleFindingState;
  quote: string | null;
  document_id: string | null;
  document_title?: string | null;
  reason: string | null;
  validated_at: string;
  validated_by: string;
  override_reason: string | null;
}

export interface PacketRecord {
  id: string;
  case_id: string;
  version: number;
  body_en: string;
  summary_bn: string;
  cited_rule_ids_json: string;
  cited_rule_ids?: string[];
  kind: 'request' | 'appeal';
  generation_source: string;
  doctor_attested_by: string | null;
  officer_approved_by: string | null;
  approved_at: string | null;
  submitted_at: string | null;
  created_at: string;
}

export interface MessageRecord {
  id: string;
  case_id: string;
  case_code?: string;
  payer_name?: string;
  direction: 'inbound_payer' | 'outbound_provider';
  kind: string;
  linked_rule_id: string | null;
  body: string;
  draft_reply: string | null;
  generation_source?: string | null;
  approved_by: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface EscalationRecord {
  id: string;
  case_id: string;
  case_code?: string;
  patient_name?: string;
  payer_name?: string;
  service_name?: string;
  case_status?: CaseStatus;
  reason: string;
  urgency: Urgency;
  assigned_to: string;
  assigned_to_name?: string;
  hours_overdue: number;
  status: 'open' | 'resolved';
  created_at: string;
  resolved_at: string | null;
}

export interface AuditLogRecord {
  id: number;
  timestamp: string;
  actor: string;
  actor_role: string;
  action: string;
  agent: string | null;
  model: string | null;
  case_id: string | null;
  rule_version: number | null;
  input_hash: string | null;
  output_json: string | null;
  validation_result: string | null;
  fallback_used: number;
  reason: string | null;
}

export interface CaseSummary {
  id: string;
  case_code: string;
  patient_id: string;
  patient_name: string;
  patient_synthetic_code: string;
  patient_age: number;
  patient_sex: 'F' | 'M' | 'O';
  policy_id: string;
  policy_number: string;
  payer_id: string;
  payer_name: string;
  payer_country: 'BD' | 'US';
  currency: 'BDT' | 'USD';
  service_id: string;
  service_name: string;
  cpt_code: string | null;
  owner_id: string;
  owner_name: string;
  status: CaseStatus;
  urgency: Urgency;
  estimate: number;
  service_date: string;
  rule_version: number;
  due_at: string | null;
  submitted_at: string | null;
  red_flags: string[];
  eligibility: EligibilityResult | null;
  risk: RiskResult | null;
  completeness_pct: number;
  override_reason: string | null;
  is_duplicate_flag: number;
  conflict_warning: string | null;
  created_at: string;
  updated_at: string;
  doc_count?: number;
  open_escalation_count?: number;
}

export interface CaseDetail extends CaseSummary {
  policy: PolicyRecord;
  rules: RuleRecord[];
  documents: DocumentRecord[];
  findings: FindingRecord[];
  packets: PacketRecord[];
  messages: MessageRecord[];
  escalations: EscalationRecord[];
  allowed_transitions: CaseStatus[];
  ai_unavailable_badge?: boolean;
}

export interface EvalResultRecord {
  id: number;
  run_id: string;
  eval_code: string;
  description?: string;
  expected_json: string;
  actual_json: string;
  passed: number;
  source: string;
  notes: string;
  ran_at: string;
}

export interface FairnessCheckResult {
  case_code: string;
  original_sex: string;
  original_score: number;
  original_band: string;
  flipped_sex: string;
  flipped_score: number;
  flipped_band: string;
  unchanged: boolean;
  explanation: string;
}
