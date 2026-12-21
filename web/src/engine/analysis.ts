// Derived state: field resolution across sources, calculations, rules and the Site Exit Gate.
// Pure functions of (session, pack), recomputed after every event.
import type {
  CalcResult, Claim, ClaimValue, Confidence, FieldDef, FieldState, GateItem, GateResult, RuleResult, SessionState, SourceKind, TaskPack,
} from './types';
import { UNKNOWN, compile, evaluate, identifiers, type Val } from './expr';
import { bi } from './i18n';

export const family = (s: SourceKind): string => (s === 'voice' || s === 'keypad' ? 'worker' : s);

export function normId(v: ClaimValue): string { return String(v).toUpperCase().replace(/[\s-]/g, ''); }

export function agree(f: FieldDef, a: ClaimValue, b: ClaimValue): boolean {
  if (f.type === 'number') return Math.abs(Number(a) - Number(b)) <= (f.tolerance ?? 0) + 1e-9;
  if (f.type === 'id') {
    const A = normId(a), B = normId(b);
    if (A.startsWith('*') && B.startsWith('*')) return A.endsWith(B.slice(1)) || B.endsWith(A.slice(1));
    if (A.startsWith('*')) return B.endsWith(A.slice(1));
    if (B.startsWith('*')) return A.endsWith(B.slice(1));
    return A === B;
  }
  return String(a).toLowerCase() === String(b).toLowerCase();
}

const PRECEDENCE: Record<string, number> = { document: 4, photo: 3, keypad: 2, voice: 1, taskpack: 0 };

export function resolveField(f: FieldDef, s: SessionState): FieldState {
  const mine = s.claims.filter((c) => c.field === f.id);
  const active = mine.filter((c) => c.status === 'active');
  const pending = mine.filter((c) => c.status === 'pending_confirmation');
  const history = mine.filter((c) => c.status === 'superseded' || c.status === 'rejected');
  const escalated = s.conflicts.some((c) => c.field === f.id && c.resolution === 'escalated' && !c.resolvedAt);
  if (!active.length) {
    if (pending.length) return { id: f.id, status: 'pending_confirmation', confidence: 'none', claims: pending, history, why: 'Waiting for the worker to confirm the read-back.' };
    return { id: f.id, status: 'missing', confidence: 'none', claims: [], history, why: 'No evidence yet.' };
  }
  // cluster agreeing claims
  const clusters: Claim[][] = [];
  for (const c of active) {
    const cl = clusters.find((g) => g.every((x) => agree(f, x.value, c.value)));
    if (cl) cl.push(c); else clusters.push([c]);
  }
  if (clusters.length > 1) {
    const st: FieldState = { id: f.id, status: escalated ? 'escalated' : 'conflict', confidence: 'none', claims: active, history, why: 'Sources disagree.' };
    return st;
  }
  const cl = clusters[0];
  const fams = new Set(cl.map((c) => family(c.source)));
  // value: most precise source wins (document > photo > keypad > voice); full ids beat spoken suffixes
  const sorted = [...cl].sort((a, b) => {
    if (f.type === 'id') {
      const af = String(a.value).startsWith('*') ? 0 : 1, bf = String(b.value).startsWith('*') ? 0 : 1;
      if (af !== bf) return bf - af;
    }
    return PRECEDENCE[b.source] - PRECEDENCE[a.source] || b.at - a.at;
  });
  const value = sorted[0].value;
  let confidence: Confidence;
  let why: string;
  if (fams.size >= 2) {
    confidence = 'high';
    why = `Independent sources agree (${[...fams].join(' + ')}).`;
  } else {
    const c = sorted[0];
    const conf = Math.max(...cl.map((x) => x.confidence));
    if (c.source === 'keypad') { confidence = 'medium'; why = 'Entered manually by the worker; no second source yet.'; }
    else if (c.source === 'voice') { confidence = conf >= 0.75 ? 'medium' : 'low'; why = conf >= 0.75 ? 'Spoken and confirmed; no second source yet.' : 'Spoken in noisy conditions; no second source.'; }
    else { confidence = conf >= 0.85 ? 'medium' : 'low'; why = conf >= 0.85 ? `Read from ${c.source}; not yet confirmed by the worker.` : `Read from ${c.source} with low certainty.`; }
  }
  return { id: f.id, value, status: fams.size >= 2 ? 'corroborated' : 'single_source', confidence, claims: cl, history, why };
}

export function resolveAll(pack: TaskPack, s: SessionState): Record<string, FieldState> {
  const out: Record<string, FieldState> = {};
  for (const f of pack.fields) out[f.id] = resolveField(f, s);
  return out;
}

export const isResolved = (st: FieldState) => st.status === 'single_source' || st.status === 'corroborated' || st.status === 'escalated';

/**
 * Critical fields that the worker can state need the worker as a witness, even when a photo
 * already gave the value: a machine reading alone is one witness, not two.
 */
export function needsWorker(f: FieldDef, st: FieldState | undefined): boolean {
  if (!st || !f.critical || st.status !== 'single_source') return false;
  if (!f.sources.some((x) => x === 'voice' || x === 'keypad')) return false;
  return !st.claims.some((c) => family(c.source) === 'worker');
}

function getPath(obj: unknown, path: string[]): Val {
  let cur: any = obj;
  // own properties only: "ctx.__proto__" or "ctx.constructor" resolve to nothing
  for (const p of path) { if (cur == null || typeof cur !== 'object' || !Object.prototype.hasOwnProperty.call(cur, p)) return UNKNOWN; cur = cur[p]; }
  if (cur === undefined) return UNKNOWN;
  if (cur === null || typeof cur === 'number' || typeof cur === 'string' || typeof cur === 'boolean') return cur;
  return UNKNOWN;
}

export function makeResolver(pack: TaskPack, s: SessionState, fields: Record<string, FieldState>, calcs: Record<string, number | null>) {
  return (path: string): Val => {
    const parts = path.split('.');
    if (parts[0] === 'ctx') return getPath(pack.context, parts.slice(1));
    if (parts[0] === 'calc') { const v = calcs[parts[1]]; return v === null || v === undefined ? UNKNOWN : v; }
    if (parts[0] === 'evidence') return s.evidence.some((e) => e.reqId === parts[1] && e.status === 'accepted');
    if (parts[0] === 'check') {
      const ev = [...s.evidence].reverse().find((e) => e.reqId === parts[1] && e.status === 'accepted' && e.vision);
      const ch = ev?.vision?.checks.find((c) => c.id === parts[2]);
      return ch ? ch.result : UNKNOWN;
    }
    const st = fields[path];
    if (!st || !(st.status === 'single_source' || st.status === 'corroborated')) return UNKNOWN;
    const v = st.value as ClaimValue;
    return v;
  };
}

export function computeCalcs(pack: TaskPack, s: SessionState, fields: Record<string, FieldState>): CalcResult[] {
  const values: Record<string, number | null> = {};
  const out: CalcResult[] = [];
  for (const c of pack.calculations) {
    const node = compile(c.expr);
    const r = makeResolver(pack, s, fields, values);
    const v = evaluate(node, r);
    const missing = [...identifiers(node)].filter((id) => r(id) === UNKNOWN);
    let num: number | null = typeof v === 'number' && Number.isFinite(v) ? v : null;
    if (num !== null && c.decimals !== undefined) num = Math.round(num * 10 ** c.decimals) / 10 ** c.decimals;
    values[c.id] = num;
    out.push({ id: c.id, label: c.label, value: num, unit: c.unit, missing });
  }
  return out;
}

export function evaluateRules(pack: TaskPack, s: SessionState, fields: Record<string, FieldState>, calcs: CalcResult[]): RuleResult[] {
  const cv: Record<string, number | null> = Object.fromEntries(calcs.map((c) => [c.id, c.value]));
  const r = makeResolver(pack, s, fields, cv);
  return pack.rules.map((rule) => {
    const base = { id: rule.id, severity: rule.severity, message: rule.message, description: rule.description };
    if (rule.when) {
      const w = evaluate(compile(rule.when), r);
      if (w === UNKNOWN) return { ...base, status: 'pending' as const, missing: [...identifiers(compile(rule.when))].filter((i) => r(i) === UNKNOWN) };
      if (!w) return { ...base, status: 'skipped' as const, missing: [] };
    }
    const node = compile(rule.assert);
    const v = evaluate(node, r);
    if (v === UNKNOWN) return { ...base, status: 'pending' as const, missing: [...identifiers(node)].filter((i) => r(i) === UNKNOWN) };
    return { ...base, status: v ? ('pass' as const) : ('fail' as const), missing: [] };
  });
}

export function stepComplete(pack: TaskPack, s: SessionState, fields: Record<string, FieldState>, stepIdx: number): boolean {
  const step = pack.steps[stepIdx];
  if (!step) return false;
  const byId = new Map(pack.fields.map((f) => [f.id, f]));
  for (const fid of step.fields) {
    const f = byId.get(fid)!;
    if (f.required && !isResolved(fields[fid])) return false;
    if (needsWorker(f, fields[fid])) return false;
  }
  for (const eid of step.evidence) {
    const req = pack.evidence.find((e) => e.id === eid)!;
    if (req.required && !s.evidence.some((e) => e.reqId === eid && e.status === 'accepted')) return false;
  }
  return true;
}

export function gate(pack: TaskPack, s: SessionState, fields: Record<string, FieldState>, rules: RuleResult[]): GateResult {
  const blockers: GateItem[] = [], warnings: GateItem[] = [], escalations: GateItem[] = [];
  let total = 0, ok = 0;
  for (const step of pack.steps) {
    for (const fid of step.fields) {
      const f = pack.fields.find((x) => x.id === fid)!;
      const st = fields[fid];
      if (!f.required) continue;
      total++;
      if (st.status === 'missing') blockers.push({ code: 'missing_field', text: bi(`Missing: ${f.label.en}`, `बाकी है: ${f.label.hi}`), refs: [fid] });
      else if (st.status === 'pending_confirmation') blockers.push({ code: 'unconfirmed', text: bi(`Not confirmed: ${f.label.en}`, `कन्फर्म नहीं हुआ: ${f.label.hi}`), refs: [fid] });
      else if (st.status === 'conflict') blockers.push({ code: 'conflict', text: bi(`Unresolved conflict: ${f.label.en}`, `विरोधाभास सुलझा नहीं: ${f.label.hi}`), refs: [fid] });
      else {
        ok++;
        if (st.confidence === 'low') warnings.push({ code: 'low_confidence', text: bi(`Low confidence: ${f.label.en}`, `कम भरोसा: ${f.label.hi}`), refs: [fid] });
        if (needsWorker(f, st)) warnings.push({ code: 'photo_only', text: bi(`Photo only, worker did not read it: ${f.label.en}`, `सिर्फ फोटो, कर्मचारी ने नहीं पढ़ा: ${f.label.hi}`), refs: [fid] });
      }
    }
    for (const eid of step.evidence) {
      const req = pack.evidence.find((e) => e.id === eid)!;
      if (!req.required) continue;
      total++;
      const caps = s.evidence.filter((e) => e.reqId === eid);
      if (caps.some((e) => e.status === 'accepted')) { ok++; continue; }
      if (caps.some((e) => e.status === 'awaiting_vision')) blockers.push({ code: 'reading', text: bi(`Still reading photo: ${req.label.en}`, `फोटो पढ़ी जा रही है: ${req.label.hi}`), refs: [eid] });
      else if (caps.length) blockers.push({ code: 'evidence_rejected', text: bi(`Photo rejected, retake: ${req.label.en} (${caps[caps.length - 1].rejectReasons.join(', ')})`, `फोटो रिजेक्ट, दोबारा लें: ${req.label.hi}`), refs: [eid] });
      else blockers.push({ code: 'missing_evidence', text: bi(`Photo missing: ${req.label.en}`, `फोटो बाकी है: ${req.label.hi}`), refs: [eid] });
    }
  }
  let blockFails = 0;
  for (const r of rules) {
    if (r.status !== 'fail') continue;
    if (r.severity === 'block') { blockFails++; blockers.push({ code: 'rule:' + r.id, text: r.message, refs: [r.id] }); }
    else if (r.severity === 'warn') warnings.push({ code: 'rule:' + r.id, text: r.message, refs: [r.id] });
  }
  for (const e of s.escalations.filter((x) => x.status === 'open')) escalations.push({ code: 'esc:' + e.kind, text: e.title, refs: [e.id] });
  const score = total ? Math.max(0, Math.round((100 * ok) / total) - 10 * blockFails) : 0;
  const ready = blockers.length === 0;
  return { ready, status: !ready ? 'NOT_READY' : escalations.length ? 'READY_WITH_ESCALATIONS' : 'READY', score, blockers, warnings, escalations };
}

export interface Analysis {
  fields: Record<string, FieldState>;
  calcs: CalcResult[];
  rules: RuleResult[];
  gate: GateResult;
  steps: { id: string; complete: boolean; current: boolean }[];
}

export function analyze(pack: TaskPack, s: SessionState): Analysis {
  const fields = resolveAll(pack, s);
  const calcs = computeCalcs(pack, s, fields);
  const rules = evaluateRules(pack, s, fields, calcs);
  return {
    fields, calcs, rules,
    gate: gate(pack, s, fields, rules),
    steps: pack.steps.map((st, i) => ({ id: st.id, complete: stepComplete(pack, s, fields, i), current: i === s.stepIndex })),
  };
}
