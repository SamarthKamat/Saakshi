// The session reducer. State changes only through events, so a whole site visit can be
// replayed byte for byte from its event log, and every event lands in the audit chain.
import type {
  Bi, Claim, ClaimValue, ConflictRecord, Evidence, EvidenceReq, FieldDef, Message, SessionEvent, SessionState, SourceKind, TaskPack, Turn, VisionResult,
} from './types';
import { agree, analyze, family, isResolved, needsWorker, type Analysis } from './analysis';
import { parseUtterance, plausible } from './parse';
import { detectConclusions, observationsOnly, type GuardHit } from './guard';
import { T, bi, fmtValue, roleLabel } from './i18n';
import { hamming } from './quality';

/** below this ASR confidence the copilot asks the worker to repeat */
export const NOISE_FLOOR = 0.45;
/** below this ASR confidence every value is read back, not only critical ones */
export const READBACK_BELOW = 0.75;
/** 256-bit dHash Hamming distance at or below which two photos count as the same picture */
export const DUP_DISTANCE = 20;
/** Web Speech often reports confidence 0 (unknown); treat it as ordinary speech */
export const UNKNOWN_ASR = 0.8;

type Start = Extract<SessionEvent, { t: 'start' }>;

interface Ctx {
  pack: TaskPack;
  s: SessionState;
  at: number;
  touched: Set<string>;
  advance: boolean;
  stepWasComplete: boolean;
}

const nid = (s: SessionState, p: string) => `${p}${++s.seq}`;
const fieldDef = (pack: TaskPack, id: string) => pack.fields.find((f) => f.id === id)!;
const reqDef = (pack: TaskPack, id: string) => pack.evidence.find((e) => e.id === id);

function say(c: Ctx, kind: Message['kind'], text: Bi | { raw: string }, refs?: string[], meta?: Record<string, unknown>) {
  if (!('raw' in text) && !text.en) return;
  c.s.messages.push({ id: nid(c.s, 'm'), role: 'copilot', kind, text, at: c.at, refs, meta });
}

function announceStep(c: Ctx, back = false) {
  const st = c.pack.steps[c.s.stepIndex];
  if (!c.s.visited.includes(st.id)) c.s.visited.push(st.id);
  say(c, 'prompt', back ? T.backToStep(st, c.s.stepIndex + 1) : T.step(st, c.s.stepIndex + 1, c.pack.steps.length), [st.id], { step: st.id });
}

export function createSession(pack: TaskPack, ev: Start): SessionState {
  const s: SessionState = {
    id: ev.sessionId, packId: pack.id, packVersion: pack.version, startedAt: ev.at, worker: ev.worker, lang: ev.lang,
    stepIndex: 0, visited: [], claims: [], evidence: [], conflicts: [], escalations: [], opinions: [], turns: [], messages: [],
    failures: {}, exitAttempts: 0, finished: false, conflictNudges: {}, seq: 0, ruleMemo: {}, flags: {},
  };
  const c: Ctx = { pack, s, at: ev.at, touched: new Set(), advance: false, stepWasComplete: false };
  say(c, 'info', T.welcome(pack, ev.worker.name));
  announceStep(c);
  return s;
}

export function applyEvent(pack: TaskPack, prev: SessionState | null, ev: SessionEvent): SessionState {
  if (ev.t === 'start') return createSession(pack, ev);
  if (!prev) throw new Error('Session has not started');
  const s = structuredClone(prev);
  const before = analyze(pack, s);
  const c: Ctx = { pack, s, at: ev.at, touched: new Set(), advance: false, stepWasComplete: before.steps[s.stepIndex]?.complete ?? false };
  if (s.finished && ev.t !== 'review' && ev.t !== 'lang') {
    if (ev.t === 'utterance') recordTurn(c, ev);
    say(c, 'info', T.closed());
    return s;
  }
  switch (ev.t) {
    case 'utterance': c.advance = true; onUtterance(c, ev, before); break;
    case 'evidence': c.advance = true; onEvidence(c, ev.evidence); break;
    case 'vision': c.advance = true; onVision(c, ev.evidenceId, ev.result); break;
    case 'interpret': c.advance = true; onInterpret(c, ev); break;
    case 'goto': {
      const i = pack.steps.findIndex((x) => x.id === ev.stepId);
      if (i >= 0) { s.stepIndex = i; announceStep(c); }
      break;
    }
    case 'escalate_conflict': escalateConflict(c, ev.field, ev.note); break;
    case 'escalate': workerEscalation(c, ev.reason, []); break;
    case 'exit': runExit(c); break;
    case 'lang': if (s.lang !== ev.lang) { s.lang = ev.lang; say(c, 'info', T.langSwitched(ev.lang)); } break;
    case 'keypad': s.keypadFor = ev.field ?? focusFields(pack, s, before)[0]; break;
    case 'review': onReview(c, ev); break;
  }
  reconcile(c);
  return s;
}

export function replay(pack: TaskPack, events: SessionEvent[]): SessionState {
  let s: SessionState | null = null;
  for (const e of events) s = applyEvent(pack, s, e);
  if (!s) throw new Error('No events');
  return s;
}

// ---------------------------------------------------------------------------
// Utterances
// ---------------------------------------------------------------------------

function focusFields(pack: TaskPack, s: SessionState, a: Analysis): string[] {
  const step = pack.steps[s.stepIndex];
  return step ? step.fields.filter((fid) => !isResolved(a.fields[fid]) || needsWorker(fieldDef(pack, fid), a.fields[fid])) : [];
}

/** How close each field's step is to the current one: shared cues ("reading") go to the nearer field. */
function proximity(pack: TaskPack, s: SessionState): Record<string, number> {
  const out: Record<string, number> = {};
  pack.steps.forEach((st, i) => {
    const d = Math.abs(i - s.stepIndex);
    const w = d === 0 ? 0.75 : d === 1 ? 0.25 : 0;
    for (const fid of st.fields) out[fid] = Math.max(out[fid] ?? 0, w);
  });
  return out;
}

function recordTurn(c: Ctx, ev: Extract<SessionEvent, { t: 'utterance' }>): Turn {
  const conf = ev.source === 'voice' ? (ev.asrConfidence && ev.asrConfidence > 0 ? ev.asrConfidence : UNKNOWN_ASR) : 1;
  const turn: Turn = { id: nid(c.s, 't'), text: ev.text, source: ev.source, asrConfidence: conf, asrProvider: ev.asrProvider, at: c.at };
  c.s.turns.push(turn);
  c.s.messages.push({ id: nid(c.s, 'm'), role: 'worker', kind: 'speech', text: { raw: ev.text }, at: c.at, refs: [turn.id], meta: { source: ev.source, asrConfidence: conf } });
  return turn;
}

function bumpFailure(c: Ctx, key: string) {
  const s = c.s;
  s.failures[key] = (s.failures[key] || 0) + 1;
  if (s.failures[key] >= 2 && s.keypadFor !== key) {
    const f = c.pack.fields.find((x) => x.id === key);
    if (f) { s.keypadFor = key; say(c, 'info', T.keypadOffer(f.label), [key], { keypad: key }); }
  }
}

function onUtterance(c: Ctx, ev: Extract<SessionEvent, { t: 'utterance' }>, before: Analysis) {
  const { pack, s } = c;
  const turn = recordTurn(c, ev);
  if (!ev.text.trim()) return;
  const step = pack.steps[s.stepIndex];
  const pendingConfirm = s.pending?.kind === 'confirm' ? s.pending : undefined;
  const pendingConflict = s.pending?.kind === 'conflict' ? s.pending : undefined;
  // Conversational focus: a bare answer belongs to the question the copilot just asked.
  const focus = ev.fieldHint ? [ev.fieldHint] : pendingConfirm ? [pendingConfirm.field] : pendingConflict ? [pendingConflict.field] : focusFields(pack, s, before);
  const failKey = focus[0] ?? `step:${step.id}`;

  if (ev.source === 'voice' && turn.asrConfidence < NOISE_FLOOR) {
    bumpFailure(c, failKey);
    say(c, 'error', T.notHeard(), [turn.id], { asrConfidence: turn.asrConfidence });
    return;
  }

  const parsed = parseUtterance(ev.text, pack, { focus, confirming: pendingConfirm?.field, proximity: proximity(pack, s) });
  const I = parsed.intents;
  let acted = false;

  if (I.has('lang_en') && s.lang !== 'en') { s.lang = 'en'; say(c, 'info', T.langSwitched('en')); acted = true; }
  else if (I.has('lang_hi') && s.lang !== 'hi') { s.lang = 'hi'; say(c, 'info', T.langSwitched('hi')); acted = true; }

  // Observation Guard runs before anything is recorded as a finding.
  const hits = detectConclusions(ev.text, pack);
  for (const h of hits) { onGuard(c, h, turn); acted = true; }

  // words that are part of a conclusion are not observations
  const kept = observationsOnly(pack, parsed, hits);
  let values = kept.values;
  const rejectedVals = kept.rejected;

  // Read-back answer
  if (pendingConfirm) {
    const claim = s.claims.find((x) => x.id === pendingConfirm.claimId);
    const f = fieldDef(pack, pendingConfirm.field);
    const newVal = values.find((v) => v.field === f.id);
    if (!claim || claim.status !== 'pending_confirmation') s.pending = undefined;
    else if (newVal && !agree(f, newVal.value, claim.value)) {
      claim.status = 'rejected';
      claim.note = 'worker gave a different value at read-back';
      s.pending = undefined;
    } else if (I.has('yes') || newVal) {
      claim.status = 'active';
      s.pending = undefined;
      s.failures[f.id] = 0;
      c.touched.add(f.id);
      say(c, 'ack', T.confirmed(f, claim.value), [claim.id]);
      values = values.filter((v) => v !== newVal);
      acted = true;
    } else if (I.has('no')) {
      claim.status = 'rejected';
      claim.note = 'worker said the read-back was wrong';
      s.pending = undefined;
      say(c, 'confirm', T.sayAgain(f), [claim.id]);
      bumpFailure(c, f.id);
      acted = true;
    }
  }

  // New observations become claims
  const noted: { f: FieldDef; v: ClaimValue }[] = [];
  const matched: { f: FieldDef; v: ClaimValue }[] = [];
  const source: SourceKind = ev.source === 'voice' ? 'voice' : 'keypad';
  for (const v of values) {
    const f = fieldDef(pack, v.field);
    const mineActive = s.claims.filter((x) => x.field === f.id && x.status === 'active' && family(x.source) === 'worker');
    const answeringConflict = pendingConflict?.field === f.id;
    const replacing = answeringConflict || I.has('correction');
    if (replacing) {
      // the new statement replaces whatever the worker said before that disagrees with it
      for (const x of mineActive) if (!agree(f, x.value, v.value)) { x.status = 'superseded'; x.note = answeringConflict ? 'replaced while resolving a conflict' : 'corrected by the worker'; }
    }
    if (mineActive.some((x) => x.status === 'active' && agree(f, x.value, v.value))) {
      c.touched.add(f.id);
      if (!replacing) say(c, 'ack', T.alreadyNoted(f, v.value), [turn.id]);
      acted = true;
      continue;
    }
    // Read back only what has no independent support yet: if a photo already says the same, no need to ask.
    // If a photo already disagrees, skip the read-back: the conflict prompt shows both values instead.
    const others = s.claims.filter((x) => x.field === f.id && x.status === 'active' && family(x.source) !== 'worker');
    const corroborated = others.some((x) => agree(f, x.value, v.value));
    // disagreeing with a photo, or with something the worker said earlier, opens a conflict instead of "Noted"
    const contradicted = others.some((x) => !agree(f, x.value, v.value)) || (!replacing && mineActive.some((x) => x.status === 'active' && !agree(f, x.value, v.value)));
    const readback = source === 'voice' && !answeringConflict && !corroborated && !contradicted && (f.critical || turn.asrConfidence < READBACK_BELOW);
    const claim: Claim = {
      id: nid(s, 'c'), field: f.id, value: v.value, source, ref: turn.id, quote: v.quote,
      confidence: turn.asrConfidence, at: c.at, status: readback ? 'pending_confirmation' : 'active',
    };
    s.claims.push(claim);
    s.failures[f.id] = 0;
    c.touched.add(f.id);
    if (!readback && !answeringConflict && !contradicted) (corroborated ? matched : noted).push({ f, v: v.value });
    acted = true;
  }
  if (noted.length) say(c, 'ack', T.noted(noted), [turn.id]);
  if (matched.length) say(c, 'ack', T.matched(matched), [turn.id], { matched: matched.map((m) => m.f.id) });

  for (const r of rejectedVals) {
    if (values.some((v) => v.field === r.field)) continue;
    const f = fieldDef(pack, r.field);
    say(c, 'error', r.reason === 'implausible' ? T.implausible(f, r.quote, r.expected) : T.ambiguous(f, r.quote), [turn.id], { rejected: r.field });
    bumpFailure(c, r.field);
    acted = true;
  }

  // Commands
  if (I.has('escalate')) {
    if (pendingConflict) escalateConflict(c, pendingConflict.field, `Worker asked to escalate: "${ev.text}"`);
    else workerEscalation(c, ev.text, [turn.id]);
    acted = true;
  }
  if (I.has('keypad')) {
    const target = focus[0];
    if (target) { s.keypadFor = target; say(c, 'info', T.keypadOpen(fieldDef(pack, target).label), [target], { keypad: target }); }
    acted = true;
  }
  if (I.has('repeat')) {
    const last = [...s.messages].reverse().find((m) => m.role === 'copilot' && (m.kind === 'prompt' || m.kind === 'confirm' || m.kind === 'conflict'));
    if (last) say(c, last.kind, last.text, last.refs, last.meta);
    acted = true;
  }
  if (I.has('help') || (I.has('question') && !hits.length && !values.length && !acted)) {
    say(c, 'info', step.help ?? step.prompt, [step.id]);
    acted = true;
  }
  if (I.has('back') && s.stepIndex > 0 && !values.length) { s.stepIndex--; announceStep(c); acted = true; c.advance = false; }
  if ((I.has('skip') || I.has('next')) && !values.length && !s.pending) {
    const a = analyze(pack, s);
    const missing = missingInStep(pack, s, a, s.stepIndex);
    if (s.stepIndex < pack.steps.length - 1) {
      if (missing.length) say(c, 'info', T.moveOn(missing));
      s.stepIndex++;
      announceStep(c);
      c.advance = false;
    } else say(c, 'info', T.allDone());
    acted = true;
  }
  if (I.has('photo') && !values.length) {
    const req = step.evidence.map((id) => reqDef(pack, id)!).find((r) => !s.evidence.some((e) => e.reqId === r.id && e.status === 'accepted'));
    if (req) say(c, 'info', req.instructions, [req.id], { capture: req.id });
    acted = true;
  }
  if (I.has('finish')) { runExit(c); acted = true; }

  // the read-back question is still open and this utterance did not answer it: ask again
  if (pendingConfirm && s.pending?.kind === 'confirm' && s.pending.claimId === pendingConfirm.claimId && !c.touched.has(pendingConfirm.field)) {
    const pc = s.claims.find((x) => x.id === pendingConfirm.claimId);
    if (pc) { askReadback(c, pc); acted = true; }
  }

  if (!acted) {
    if (!(I.has('yes') || I.has('no'))) bumpFailure(c, failKey);
    say(c, 'error', T.notUnderstood(step), [turn.id], { notUnderstood: true });
  }
}

/** marks a claim whose value came from Claude's reading of the worker's words */
const INTERPRETED = 'interpreted by ';

/** Read a value back for a yes or no. One that Claude found in the worker's words says so. */
function askReadback(c: Ctx, pc: Claim) {
  const f = fieldDef(c.pack, pc.field);
  if (pc.note?.startsWith(INTERPRETED)) say(c, 'confirm', T.interpretReadback(f, pc.value), [pc.id], { field: pc.field, by: pc.note.slice(INTERPRETED.length) });
  else say(c, 'confirm', T.readback(f, pc.value), [pc.id], { field: pc.field });
}

function onInterpret(c: Ctx, ev: Extract<SessionEvent, { t: 'interpret' }>) {
  const { pack, s } = c;
  const turn = s.turns.find((x) => x.id === ev.turn);
  if (!turn) return;
  const source: SourceKind = turn.source === 'voice' ? 'voice' : 'keypad';
  const heard: Claim[] = [];
  for (const v of ev.values) {
    const f = pack.fields.find((x) => x.id === v.field);
    if (!f || heard.some((h) => h.field === f.id)) continue;
    const value = coerce(f, String(v.value));
    if (value === undefined) continue;
    // the worker already said this value in a way the parser understood
    if (s.claims.some((x) => x.field === f.id && x.status !== 'superseded' && x.status !== 'rejected' && family(x.source) === 'worker' && agree(f, x.value, value))) continue;
    const claim: Claim = {
      id: nid(s, 'c'), field: f.id, value, source, ref: turn.id, quote: v.quote || turn.text,
      // never more certain than a clear rule-based parse, and always read back
      confidence: Math.min(turn.asrConfidence, 0.7), at: c.at, status: 'pending_confirmation', note: INTERPRETED + ev.by,
    };
    s.claims.push(claim);
    s.failures[f.id] = 0;
    c.touched.add(f.id);
    heard.push(claim);
  }
  if (!heard.length) { say(c, 'info', T.interpretNothing(), [turn.id], { by: ev.by }); return; }
  if (!s.pending) {
    const first = heard[0];
    s.pending = { kind: 'confirm', claimId: first.id, field: first.field };
    askReadback(c, first);
  }
}

function missingInStep(pack: TaskPack, s: SessionState, a: Analysis, idx: number): Bi[] {
  const step = pack.steps[idx];
  const out: Bi[] = [];
  for (const fid of step.fields) {
    const f = fieldDef(pack, fid);
    if (f.required && !isResolved(a.fields[fid])) out.push(f.label);
  }
  for (const eid of step.evidence) {
    const r = reqDef(pack, eid)!;
    if (r.required && !s.evidence.some((e) => e.reqId === eid && e.status === 'accepted')) out.push(r.label);
  }
  return out;
}

/** A photo for another step means the worker has moved there: follow them, and say what was left behind. */
function followWorker(c: Ctx, stepId: string) {
  const { pack, s } = c;
  const i = pack.steps.findIndex((x) => x.id === stepId);
  if (i < 0 || i === s.stepIndex) return;
  const missing = missingInStep(pack, s, analyze(pack, s), s.stepIndex);
  if (missing.length) say(c, 'info', T.moveOn(missing), [pack.steps[s.stepIndex].id]);
  s.stepIndex = i;
  if (!s.visited.includes(stepId)) s.visited.push(stepId);
}

function onGuard(c: Ctx, h: GuardHit, turn: Turn) {
  const { pack, s } = c;
  const role = roleLabel(pack, h.conclusion.escalate_to);
  s.opinions.push({ id: nid(s, 'o'), text: turn.text, conclusion: h.conclusion.id, at: c.at, turn: turn.id });
  const open = s.escalations.find((e) => e.kind === 'authority' && e.conclusionId === h.conclusion.id && e.status === 'open');
  if (open) open.refs.push(turn.id);
  else {
    s.escalations.push({
      id: nid(s, 'e'), kind: 'authority', to: h.conclusion.escalate_to, refs: [turn.id], at: c.at, status: 'open', quote: turn.text, conclusionId: h.conclusion.id,
      title: bi(`${h.conclusion.label.en}: needs ${role.en}`, `${h.conclusion.label.hi}: ${role.hi} तय करेंगे`),
      detail: bi(`Worker said "${turn.text}". Recorded as the worker's opinion, not as a finding. Only the ${role.en} can make this call.`, `कर्मचारी ने कहा "${turn.text}"। इसे राय के रूप में दर्ज किया गया है, निष्कर्ष के रूप में नहीं। यह फैसला केवल ${role.hi} कर सकते हैं।`),
    });
  }
  say(c, 'guard', h.isQuestion ? T.guardQuestion(h.conclusion, role) : T.guard(h.conclusion, role), [turn.id], { conclusion: h.conclusion.id, quote: h.quote });
}

function supervisorRole(pack: TaskPack) {
  return pack.supervisor_role ?? pack.roles.find((r) => r.id !== 'worker')?.id ?? 'supervisor';
}
function reviewRole(pack: TaskPack) {
  return pack.review_role ?? supervisorRole(pack);
}

function workerEscalation(c: Ctx, reason: string, refs: string[]) {
  const { pack, s } = c;
  const to = supervisorRole(pack);
  const role = roleLabel(pack, to);
  s.escalations.push({
    id: nid(s, 'e'), kind: 'worker_request', to, refs, at: c.at, status: 'open', quote: reason,
    title: bi(`Worker asked for help: ${role.en}`, `कर्मचारी ने मदद मांगी: ${role.hi}`),
    detail: bi(`Worker said: "${reason}"`, `कर्मचारी ने कहा: "${reason}"`),
  });
  say(c, 'escalation', T.escalatedByWorker(role));
}

function escalateConflict(c: Ctx, field: string, note?: string) {
  const { pack, s } = c;
  const rec = s.conflicts.find((x) => x.field === field && !x.resolvedAt);
  if (!rec || rec.resolution === 'escalated') return;
  const f = fieldDef(pack, field);
  const to = reviewRole(pack);
  const role = roleLabel(pack, to);
  rec.resolution = 'escalated';
  rec.note = note;
  const vals = rec.values.map((v) => `${fmtValue(f, v.value, 'en')} (${v.source})`).join(' vs ');
  s.escalations.push({
    id: nid(s, 'e'), kind: 'conflict', to, refs: [rec.id, ...rec.values.map((v) => v.ref)], at: c.at, status: 'open',
    title: bi(`Conflict on ${f.label.en}: ${vals}`, `${f.label.hi} पर विरोधाभास: ${vals}`),
    detail: bi(`The sources disagree and the worker could not settle it on site. Compare the photo with the spoken value.${note ? ' ' + note : ''}`, `स्रोत मेल नहीं खाते और साइट पर यह तय नहीं हो सका। फोटो और बोली गई वैल्यू की तुलना करें।`),
  });
  if (s.pending?.kind === 'conflict' && s.pending.field === field) s.pending = undefined;
  say(c, 'escalation', T.conflictEscalated(f, role), [rec.id]);
}

// ---------------------------------------------------------------------------
// Evidence
// ---------------------------------------------------------------------------

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function onEvidence(c: Ctx, raw: Extract<SessionEvent, { t: 'evidence' }>['evidence']) {
  const { pack, s } = c;
  const e: Evidence = { ...raw, status: 'accepted', rejectReasons: [], flags: [...(raw.flags ?? [])] };
  const req = reqDef(pack, e.reqId);
  if (!req) { e.status = 'rejected'; e.rejectReasons = ['unknown_requirement']; s.evidence.push(e); return; }
  const reasons: string[] = [];
  if (e.quality && e.quality.verdict !== 'ok') reasons.push(e.quality.verdict);
  const dup = s.evidence.find((x) => x.reqId !== e.reqId && x.status !== 'rejected' && (x.sha256 === e.sha256 || (!!x.dhash && !!e.dhash && hamming(x.dhash, e.dhash) <= DUP_DISTANCE)));
  if (dup) reasons.push(`reused_photo:${dup.reqId}`);
  if (e.priorMatch) reasons.push(`reused_from_job:${e.priorMatch.job}`);
  const site = (pack.context as { site?: { lat?: number; lon?: number } }).site;
  if (!e.geo) e.flags!.push('no_location');
  else if (pack.geofence_m && site?.lat !== undefined && site?.lon !== undefined) {
    const d = haversine(e.geo, { lat: site.lat, lon: site.lon });
    if (d > pack.geofence_m) e.flags!.push(`outside_geofence:${Math.round(d)}m`);
  }
  if (reasons.length) {
    e.status = 'rejected';
    e.rejectReasons = reasons;
    s.evidence.push(e);
    if (e.quality && e.quality.verdict !== 'ok') say(c, 'quality', T.quality(req, e.quality), [e.id], { quality: e.quality, capture: req.id });
    if (dup) say(c, 'quality', T.reused(req, reqDef(pack, dup.reqId)), [e.id, dup.id], { capture: req.id });
    if (e.priorMatch) say(c, 'quality', T.reusedJob(req, e.priorMatch.job), [e.id], { capture: req.id });
    return;
  }
  if ((req.reads?.length || req.checks?.length) && !e.vision) e.status = 'awaiting_vision';
  followWorker(c, e.stepId || (pack.steps.find((st) => st.evidence.includes(e.reqId))?.id ?? ''));
  s.evidence.push(e);
  say(c, 'quality', e.status === 'awaiting_vision' ? T.photoReading(req) : T.photoOk(req), [e.id], { quality: e.quality });
  if (e.vision) onVision(c, e.id, e.vision);
}

function coerce(f: FieldDef, raw: string): ClaimValue | undefined {
  const t = String(raw).trim();
  if (!t) return undefined;
  if (f.type === 'number') {
    const n = parseFloat(t.replace(/,/g, '').replace(/[^\d.]/g, ''));
    if (!Number.isFinite(n) || !plausible(f, n).ok) return undefined;
    return f.decimals === 0 ? Math.round(n) : n;
  }
  if (f.type === 'id') {
    const v = t.toUpperCase().replace(/\s+/g, '');
    return v;
  }
  if (f.type === 'boolean') return /^(yes|true|1|haan|present)$/i.test(t);
  if (f.type === 'enum') {
    const low = t.toLowerCase();
    return f.options?.find((o) => o.value === low || o.label.en.toLowerCase() === low || o.synonyms.includes(low))?.value;
  }
  return t;
}

function onVision(c: Ctx, evidenceId: string, r: VisionResult) {
  const { pack, s } = c;
  const e = s.evidence.find((x) => x.id === evidenceId);
  if (!e || e.status === 'rejected') return;
  const req = reqDef(pack, e.reqId)!;
  e.vision = r;
  if (!r.subject_matches) {
    e.status = 'rejected';
    e.rejectReasons = ['wrong_subject'];
    say(c, 'quality', T.wrongSubject(req), [e.id], { capture: req.id });
    return;
  }
  if (req.reads?.length && !r.legible) {
    const k = `read:${req.id}`;
    s.failures[k] = (s.failures[k] || 0) + 1;
    if (s.failures[k] < 2) {
      e.status = 'rejected';
      e.rejectReasons = ['unreadable'];
      say(c, 'quality', T.unreadable(req), [e.id], { capture: req.id });
      return;
    }
    e.status = 'accepted';
    e.flags = [...(e.flags ?? []), 'not_machine_read'];
    say(c, 'info', T.unreadableKept(req), [e.id]);
    return;
  }
  e.status = 'accepted';
  // a retake replaces what older photos of the same requirement said
  const older = new Set(s.evidence.filter((x) => x.reqId === req.id && x.id !== e.id).map((x) => x.id));
  for (const cl of s.claims) if (older.has(cl.ref) && cl.status === 'active') { cl.status = 'superseded'; cl.note = 'replaced by a newer photo'; }
  const read: { f: FieldDef; v: ClaimValue }[] = [];
  const blind: FieldDef[] = [];
  const push = (f: FieldDef, v: ClaimValue, quote: string, confidence: number) => {
    s.claims.push({ id: nid(s, 'c'), field: f.id, value: v, source: e.kind, ref: e.id, quote, confidence, at: c.at, status: 'active' });
    c.touched.add(f.id);
    // Blind double entry: a critical value the worker can read is not told to them first,
    // so their own reading is an independent witness and not an echo of the machine.
    const workerSaid = s.claims.some((x) => x.field === f.id && x.status !== 'superseded' && x.status !== 'rejected' && family(x.source) === 'worker');
    if (f.critical && f.sources.some((x) => x === 'voice' || x === 'keypad') && !workerSaid) blind.push(f);
    else read.push({ f, v });
  };
  for (const rd of r.readings) {
    if (!req.reads?.includes(rd.field) || rd.value === null || rd.confidence < 0.5) continue;
    const f = fieldDef(pack, rd.field);
    const v = coerce(f, rd.value);
    if (v !== undefined) push(f, v, rd.seen_text ?? String(rd.value), rd.confidence);
  }
  for (const ch of r.checks) {
    const def = req.checks?.find((x) => x.id === ch.id);
    if (!def?.field || ch.result === 'unclear') continue;
    const f = fieldDef(pack, def.field);
    push(f, ch.result === 'yes', `${def.question} ${ch.result}`, 0.8);
  }
  const meta = { provider: r.provider, latency_ms: r.latency_ms };
  if (read.length) say(c, 'info', T.visionRead(req, read), [e.id], meta);
  if (blind.length) say(c, 'prompt', T.blindRead(req, blind), [e.id], { ...meta, blind: blind.map((f) => f.id) });
  if (!read.length && !blind.length) say(c, 'info', T.photoOk(req), [e.id], meta);
}

// ---------------------------------------------------------------------------
// Review (after the visit, by the qualified role)
// ---------------------------------------------------------------------------

function onReview(c: Ctx, ev: Extract<SessionEvent, { t: 'review' }>) {
  const { pack, s } = c;
  const esc = s.escalations.find((e) => e.id === ev.escalationId);
  if (!esc) return;
  esc.status = ev.decision;
  esc.reviewerNote = ev.note;
  if (ev.decision === 'revisit') s.flags.revisit = true;
  if (esc.kind === 'conflict' && ev.chooseValue !== undefined) {
    const rec = s.conflicts.find((x) => esc.refs.includes(x.id));
    if (rec) {
      const f = fieldDef(pack, rec.field);
      for (const cl of s.claims) {
        if (cl.field === f.id && cl.status === 'active' && !agree(f, cl.value, ev.chooseValue)) { cl.status = 'rejected'; cl.note = `rejected by ${ev.reviewer}`; }
      }
      rec.resolvedAt = c.at;
      rec.note = `${ev.reviewer} chose ${fmtValue(f, ev.chooseValue, 'en')}${ev.note ? ': ' + ev.note : ''}`;
    }
  }
  say(c, 'info', T.review(ev.decision, esc.title, ev.reviewer), [esc.id], { review: ev.decision });
}

// ---------------------------------------------------------------------------
// Exit gate
// ---------------------------------------------------------------------------

function runExit(c: Ctx) {
  const { pack, s } = c;
  const a = analyze(pack, s);
  s.exitAttempts++;
  if (a.gate.ready) {
    s.finished = true;
    s.pending = undefined;
    say(c, 'gate', T.gateReady(a.gate), [], { gate: a.gate.status, score: a.gate.score });
    return;
  }
  say(c, 'gate', T.gateBlocked(a.gate), [], { gate: a.gate.status, score: a.gate.score, blockers: a.gate.blockers.map((b) => b.code) });
  // take the worker to the first thing that blocks
  const ref = a.gate.blockers[0]?.refs[0];
  const idx = pack.steps.findIndex((st) => st.fields.includes(ref) || st.evidence.includes(ref));
  if (idx >= 0 && idx !== s.stepIndex) { s.stepIndex = idx; announceStep(c, true); }
  c.advance = false;
}

// ---------------------------------------------------------------------------
// After every event: conflicts, rule changes, read-backs, step progress
// ---------------------------------------------------------------------------

function where(src: SourceKind): Bi {
  return src === 'document' ? bi('document', 'दस्तावेज़') : bi('photo', 'फोटो');
}

function reconcile(c: Ctx) {
  const { pack, s } = c;
  if (s.finished && !c.touched.size) return;
  const a = analyze(pack, s);

  for (const f of pack.fields) {
    const st = a.fields[f.id];
    const open = s.conflicts.find((x) => x.field === f.id && !x.resolvedAt);
    if (st.status === 'conflict' || st.status === 'escalated') {
      const values = st.claims.map((cl) => ({ value: cl.value, source: cl.source, ref: cl.ref, quote: cl.quote }));
      if (!open) {
        const fams = new Set(st.claims.map((cl) => family(cl.source)));
        const rec: ConflictRecord = { id: nid(s, 'x'), field: f.id, kind: fams.size === 1 ? 'contradictory_notes' : 'cross_modal', values, detectedAt: c.at };
        s.conflicts.push(rec);
        s.conflictNudges[f.id] = 0;
        const byTime = [...st.claims].sort((x, y) => x.at - y.at);
        if (rec.kind === 'contradictory_notes') say(c, 'conflict', T.conflictNotes(f, byTime[0].value, byTime[byTime.length - 1].value), [rec.id], { conflict: rec.id, field: f.id });
        else {
          const w = st.claims.filter((cl) => family(cl.source) === 'worker').sort((x, y) => y.at - x.at)[0];
          const o = st.claims.filter((cl) => family(cl.source) !== 'worker').sort((x, y) => y.at - x.at)[0];
          const blind = f.critical && f.sources.some((x) => x === 'voice' || x === 'keypad');
          if (w && o) say(c, 'conflict', T.conflictCross(f, w.value, o.value, where(o.source), blind), [rec.id], { conflict: rec.id, field: f.id, blind });
          else say(c, 'conflict', T.conflictSources(f, byTime[0].value, byTime[byTime.length - 1].value), [rec.id], { conflict: rec.id, field: f.id });
        }
        if (!s.pending || s.pending.kind !== 'confirm') s.pending = { kind: 'conflict', conflictId: rec.id, field: f.id };
      } else {
        open.values = values;
        if (c.touched.has(f.id) && open.resolution !== 'escalated') {
          s.conflictNudges[f.id] = (s.conflictNudges[f.id] || 0) + 1;
          say(c, 'conflict', T.conflictStill(f), [open.id], { conflict: open.id, field: f.id, escalate: true });
          if (!s.pending) s.pending = { kind: 'conflict', conflictId: open.id, field: f.id };
        }
      }
    } else if (open && st.status !== 'missing' && st.status !== 'pending_confirmation') {
      open.resolvedAt = c.at;
      const last = [...st.claims].sort((x, y) => y.at - x.at)[0];
      const wasEscalated = open.resolution === 'escalated';
      open.resolution = last && family(last.source) !== 'worker' ? 'recaptured' : 'corrected_by_worker';
      if (wasEscalated) for (const e of s.escalations) if (e.kind === 'conflict' && e.status === 'open' && e.refs.includes(open.id)) e.status = 'withdrawn';
      if (s.pending?.kind === 'conflict' && s.pending.conflictId === open.id) s.pending = undefined;
      say(c, 'ack', T.conflictResolved(f, st.value), [open.id], { conflict: open.id, resolved: open.resolution });
    }
  }

  for (const r of a.rules) {
    const prev = s.ruleMemo[r.id];
    if (prev === r.status) continue;
    s.ruleMemo[r.id] = r.status;
    const def = pack.rules.find((x) => x.id === r.id)!;
    if (r.status === 'fail') {
      say(c, r.severity === 'block' ? 'error' : r.severity === 'escalate' ? 'escalation' : 'info', r.message, [r.id], { rule: r.id, severity: r.severity });
      if (r.severity === 'escalate' && !s.escalations.some((e) => e.ruleId === r.id && e.status === 'open')) {
        const to = def.escalate_to ?? reviewRole(pack);
        s.escalations.push({ id: nid(s, 'e'), kind: 'rule', to, refs: [r.id], at: c.at, status: 'open', ruleId: r.id, title: r.description, detail: r.message });
        // say who it went to, unless the pack's own message already does
        if (!/\b(sent to|informed|must inspect|for the)\b/i.test(r.message.en)) say(c, 'escalation', T.ruleEscalated(roleLabel(pack, to)), [r.id]);
      }
    } else if (prev === 'fail' && r.status === 'pass') {
      say(c, 'ack', T.ruleOk(r.description), [r.id], { rule: r.id });
      for (const e of s.escalations) if (e.ruleId === r.id && e.status === 'open') e.status = 'withdrawn';
    }
  }

  if (s.finished) return;

  if (!s.pending) {
    const pc = s.claims.find((x) => x.status === 'pending_confirmation');
    if (pc) {
      s.pending = { kind: 'confirm', claimId: pc.id, field: pc.field };
      askReadback(c, pc);
    }
  }

  if (!s.pending && c.advance) {
    const now = analyze(pack, s);
    const cur = s.stepIndex;
    if (now.steps[cur]?.complete && !c.stepWasComplete) {
      const next = now.steps.findIndex((st, i) => i > cur && !st.complete);
      const anyOpen = now.steps.findIndex((st) => !st.complete);
      if (next >= 0) { s.stepIndex = next; announceStep(c); }
      else if (anyOpen >= 0) { s.stepIndex = anyOpen; announceStep(c, true); }
      else if (!s.flags.allDone) { s.flags.allDone = true; say(c, 'info', T.allDone()); }
    }
  }
}

export function currentStep(pack: TaskPack, s: SessionState) {
  return pack.steps[s.stepIndex];
}

export function evidenceReq(pack: TaskPack, id: string): EvidenceReq | undefined {
  return reqDef(pack, id);
}
