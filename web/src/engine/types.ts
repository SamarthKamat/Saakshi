// Core types. Everything the copilot knows about a task comes from a TaskPack (data, not code),
// and everything the worker does is an event, so a session can be replayed and audited.

export type Lang = 'hi' | 'en';
export interface Bi { en: string; hi: string }

export type FieldType = 'number' | 'enum' | 'boolean' | 'text' | 'id';
export type SourceKind = 'voice' | 'keypad' | 'photo' | 'document' | 'taskpack';

export interface EnumOption { value: string; label: Bi; synonyms: string[] }

export interface FieldDef {
  id: string;
  label: Bi;
  type: FieldType;
  unit?: string;
  required: boolean;
  /** read the value back to the worker before accepting it */
  critical?: boolean;
  /** spoken cues that point to this field (any script) */
  cues?: string[];
  options?: EnumOption[];
  /** boolean: words meaning the observation is TRUE (e.g. damage words for "cable_damage") */
  truthy?: string[];
  /** boolean: words meaning FALSE without a negation (rare) */
  falsy?: string[];
  min?: number;
  max?: number;
  decimals?: number;
  /** id fields: accepted format */
  pattern?: string;
  /** id fields: the worker only speaks the last N characters; photos give the full value */
  spoken_suffix?: number;
  /** numbers: values within this tolerance agree across sources */
  tolerance?: number;
  /** which sources are expected to report this field */
  sources: SourceKind[];
  /** phrases that contain a cue but are not about this field ("shadow free area" is not shade seen) */
  ignore?: string[];
  /** numbers: one side of an area, so "7 by 5" fills length then width */
  dimension?: 'length' | 'width';
  help?: Bi;
}

export interface EvidenceReq {
  id: string;
  label: Bi;
  kind: 'photo' | 'document';
  required: boolean;
  instructions: Bi;
  /** fields a vision model should read from this evidence */
  reads?: string[];
  /** yes/no visual checks a vision model should answer */
  checks?: { id: string; question: string; field?: string; expect?: 'yes' | 'no' }[];
  quality?: QualityThresholds;
  /** where the display sits in the camera guide box (fractions), for the on-device LCD reader */
  display_roi?: { x0: number; y0: number; x1: number; y1: number };
  /** QR payload keys that carry field values, e.g. { "LOAD_KW": "sanctioned_load_bill" } */
  qr_keys?: Record<string, string>;
}

export interface QualityThresholds {
  min_sharpness?: number;
  max_glare?: number;
  min_brightness?: number;
  max_brightness?: number;
  min_width?: number;
}

export interface StepDef {
  id: string;
  title: Bi;
  prompt: Bi;
  fields: string[];
  evidence: string[];
  help?: Bi;
}

export interface RuleDef {
  id: string;
  description: Bi;
  /** optional pre-condition (DSL) */
  when?: string;
  /** must be true (DSL) */
  assert: string;
  /** block = cannot leave site; warn = shown to reviewer; escalate = routed to a qualified person */
  severity: 'block' | 'warn' | 'escalate';
  message: Bi;
  escalate_to?: string;
}

export interface CalcDef { id: string; label: Bi; expr: string; unit?: string; decimals?: number }

export interface ProtectedConclusion {
  id: string;
  label: Bi;
  /** phrases that state this conclusion (any script) */
  patterns: string[];
  /** subjects that make generic judgement words ("theek", "ok", "pass") count as this conclusion */
  subjects?: string[];
  /** judgement words for these subjects only; when given they replace the generic ones
   *  ("bill aadha ho jayega" is a savings promise, "bill theek hai" is not) */
  judgements?: string[];
  escalate_to: string;
  observe_instead: Bi;
}

export interface TaskPack {
  schema: 'saakshi.taskpack/v1';
  id: string;
  version: string;
  title: Bi;
  domain: string;
  organization: string;
  summary: Bi;
  roles: { id: string; label: Bi }[];
  /** the digital task pack: work order data the copilot can cross-check against */
  context: Record<string, unknown>;
  context_label?: Bi;
  fields: FieldDef[];
  evidence: EvidenceReq[];
  steps: StepDef[];
  rules: RuleDef[];
  calculations: CalcDef[];
  authority: { protected_conclusions: ProtectedConclusion[]; generic_judgements?: string[] };
  geofence_m?: number;
  /** role that decides evidence conflicts (default: first non-worker role) */
  review_role?: string;
  /** role for worker-requested help */
  supervisor_role?: string;
  disclaimer: Bi;
}

// ---------------------------------------------------------------------------
// Evidence + claims
// ---------------------------------------------------------------------------

export interface QualityReport {
  sharpness: number;
  brightness: number;
  glare: number;
  width: number;
  height: number;
  verdict: 'ok' | 'blurred' | 'too_dark' | 'too_bright' | 'glare' | 'low_res';
}

/** `by` names the reader when one result merges several (the on-device reader and Claude). */
export interface VisionReading { field: string; value: string | null; confidence: number; seen_text?: string; by?: string }
export interface VisionCheck { id: string; result: 'yes' | 'no' | 'unclear'; note?: string; by?: string }
export interface VisionResult {
  provider: string;
  model?: string;
  legible: boolean;
  subject_matches: boolean;
  readings: VisionReading[];
  checks: VisionCheck[];
  issues?: string[];
  latency_ms?: number;
}

export interface Evidence {
  id: string;
  reqId: string;
  stepId: string;
  kind: 'photo' | 'document';
  name: string;
  capturedAt: number;
  sha256: string;
  dhash?: string;
  geo?: { lat: number; lon: number; accuracy?: number } | null;
  quality?: QualityReport;
  status: 'accepted' | 'rejected' | 'awaiting_vision';
  rejectReasons: string[];
  /** soft warnings that do not reject the photo (e.g. outside_geofence, no_location, not_machine_read) */
  flags?: string[];
  /** set by the capture adapter when the photo hash matches a photo from another job */
  priorMatch?: { job: string; distance: number } | null;
  vision?: VisionResult;
  /** small data-URL preview; kept out of the audit hash */
  thumb?: string;
  fixture?: string;
}

export type ClaimValue = string | number | boolean;

export interface Claim {
  id: string;
  field: string;
  value: ClaimValue;
  source: SourceKind;
  ref: string; // turn id or evidence id
  quote?: string; // exact words or text seen
  confidence: number; // 0..1, from the source (ASR / vision / keypad=1)
  at: number;
  status: 'pending_confirmation' | 'active' | 'superseded' | 'rejected';
  note?: string;
}

export type Confidence = 'high' | 'medium' | 'low' | 'none';
export type FieldStatus = 'missing' | 'pending_confirmation' | 'single_source' | 'corroborated' | 'conflict' | 'escalated';

export interface FieldState {
  id: string;
  value?: ClaimValue;
  status: FieldStatus;
  confidence: Confidence;
  claims: Claim[]; // active + pending claims
  history: Claim[]; // superseded / rejected (kept for the dossier)
  why: string; // plain-language reason for the confidence
}

export interface ConflictRecord {
  id: string;
  field: string;
  kind: 'cross_modal' | 'contradictory_notes';
  values: { value: ClaimValue; source: SourceKind; ref: string; quote?: string }[];
  detectedAt: number;
  resolvedAt?: number;
  resolution?: 'corrected_by_worker' | 'recaptured' | 'escalated' | 'confirmed_latest';
  note?: string;
}

export interface Escalation {
  id: string;
  kind: 'authority' | 'rule' | 'conflict' | 'worker_request' | 'evidence';
  title: Bi;
  detail: Bi;
  to: string;
  refs: string[];
  at: number;
  status: 'open' | 'withdrawn' | 'accepted' | 'rejected' | 'revisit';
  quote?: string;
  ruleId?: string;
  conclusionId?: string;
  reviewerNote?: string;
}

export interface Opinion { id: string; text: string; conclusion: string; at: number; turn: string }

export interface Message {
  id: string;
  role: 'copilot' | 'worker';
  kind: 'prompt' | 'ack' | 'confirm' | 'conflict' | 'guard' | 'quality' | 'info' | 'gate' | 'error' | 'speech' | 'escalation';
  text: Bi | { raw: string };
  at: number;
  refs?: string[];
  meta?: Record<string, unknown>;
}

export interface Turn {
  id: string;
  text: string;
  source: 'voice' | 'typed' | 'keypad';
  asrConfidence: number;
  asrProvider?: string;
  lang?: string;
  at: number;
}

export interface SessionState {
  id: string;
  packId: string;
  packVersion: string;
  startedAt: number;
  worker: { id: string; name: string };
  lang: Lang;
  stepIndex: number;
  visited: string[];
  claims: Claim[];
  evidence: Evidence[];
  conflicts: ConflictRecord[];
  escalations: Escalation[];
  opinions: Opinion[];
  turns: Turn[];
  messages: Message[];
  pending?: { kind: 'confirm'; claimId: string; field: string } | { kind: 'conflict'; conflictId: string; field: string };
  failures: Record<string, number>; // consecutive failed attempts per field (drives keypad fallback)
  keypadFor?: string; // field id the keypad is open for
  exitAttempts: number;
  finished: boolean;
  conflictNudges: Record<string, number>;
  seq: number; // deterministic id counter
  ruleMemo: Record<string, string>; // last reported status per rule (so each change is announced once)
  flags: Record<string, boolean>;
}

// ---------------------------------------------------------------------------
// Events (the only way state changes). Hash-chained into the audit trail.
// ---------------------------------------------------------------------------
export type SessionEvent =
  | { t: 'start'; at: number; sessionId: string; worker: { id: string; name: string }; lang: Lang }
  | { t: 'utterance'; at: number; text: string; source: 'voice' | 'typed' | 'keypad'; asrConfidence?: number; asrProvider?: string; fieldHint?: string }
  | { t: 'evidence'; at: number; evidence: Omit<Evidence, 'status' | 'rejectReasons'> & { status?: Evidence['status']; rejectReasons?: string[] } }
  | { t: 'vision'; at: number; evidenceId: string; result: VisionResult }
  /** Claude's reading of a turn the rule-based parser could not read. Values become claims only
   *  after the worker confirms them, so an interpretation is never a witness on its own. */
  | { t: 'interpret'; at: number; turn: string; by: string; values: { field: string; value: string; quote: string }[] }
  | { t: 'goto'; at: number; stepId: string }
  | { t: 'escalate_conflict'; at: number; field: string; note?: string }
  | { t: 'escalate'; at: number; reason: string }
  | { t: 'exit'; at: number }
  | { t: 'lang'; at: number; lang: Lang }
  | { t: 'keypad'; at: number; field?: string }
  | { t: 'review'; at: number; escalationId: string; decision: 'accepted' | 'rejected' | 'revisit'; note?: string; reviewer: string; chooseValue?: ClaimValue };

export interface RuleResult { id: string; status: 'pass' | 'fail' | 'pending' | 'skipped'; severity: RuleDef['severity']; message: Bi; description: Bi; missing: string[] }
export interface CalcResult { id: string; label: Bi; value: number | null; unit?: string; missing: string[] }

export interface GateItem { code: string; text: Bi; refs: string[] }
export interface GateResult {
  ready: boolean;
  status: 'READY' | 'READY_WITH_ESCALATIONS' | 'NOT_READY';
  score: number;
  blockers: GateItem[];
  warnings: GateItem[];
  escalations: GateItem[];
}
