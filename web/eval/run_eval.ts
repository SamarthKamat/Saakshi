// One command for every number we quote: `npm run eval`.
//   1. Speech: hand-labelled worker utterances (dev + held-out) through real copilot sessions,
//      against a generic voice form that is given the same transcripts.
//   2. Field faults: complete visits with one thing wrong, against a well-configured digital form
//      that has every validation rule of the task pack but no second witness.
//   3. Vision: on-device reading of every fixture, then a sweep of degraded copies.
//   4. Latency on this machine, and a cost-per-job model with its assumptions written out.
// Outputs: eval/results.json (everything), eval/REPORT.md (tables), src/demo/eval-summary.json (UI).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';
import jpeg from 'jpeg-js';
import type { Claim, ClaimValue, Evidence, FieldDef, SessionState, TaskPack } from '../src/engine/types';
import { analyze, normId } from '../src/engine/analysis';
import { parseUtterance } from '../src/engine/parse';
import { detectConclusions } from '../src/engine/guard';
import { replay } from '../src/engine/session';
import { dispatch, playStep, startPlayer, type PhotoFn, type Player } from '../src/demo/runner';
import { SCRIPTS, type DemoStep } from '../src/demo/scripts';
import { SEEDED_PRIOR_PHOTOS } from '../src/ui/prior-photos';
import { preparePixels } from '../src/vision/prepare';
import { readOnDevice } from '../src/vision/ondevice';
import { loadImage } from '../src/vision/node';
import { FIXTURES, fixture, manifest, nodePhoto, pack } from '../test/helpers';
import { CLEAN, FAULTS, type Expect } from './visits';
import { SPEECH as SPEECH_1, type Utterance } from './speech_set';
import { SPEECH_2 } from './speech_set_2';
import { saakshiHears, scoreHeard, voiceForm, type Heard, type Scored } from './speech_lib';

// EVAL_QUICK=1: dev and first held-out speech only, print misses, write nothing (used while fixing).
const QUICK = !!process.env.EVAL_QUICK;
const SPEECH: Utterance[] = QUICK ? SPEECH_1 : [...SPEECH_1, ...SPEECH_2];

const here = (f: string) => new URL(f, import.meta.url);
const T0 = Date.UTC(2026, 11, 20, 5, 30);
const WORKER = { id: 'E-1', name: 'Eval' };
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const r2 = (x: number) => Math.round(x * 100) / 100;
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
const median = (xs: number[]) => { const s = sorted(xs); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const p95 = (xs: number[]) => { const s = sorted(xs); return s.length ? s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)] : 0; };
const fieldDef = (pk: TaskPack, id: string): FieldDef => pk.fields.find((f) => f.id === id)!;
const packFor = (fixtureName: string) => pack(fixtureName.startsWith('rs_') ? 'rooftop-solar-survey' : 'smart-meter-install');

// ---------------------------------------------------------------------------
// 1. Speech
// ---------------------------------------------------------------------------
interface SpeechRow { id: string; set: Utterance['set']; pack: string; step: string; text: string; tags: string[]; expect: Utterance['expect']; guard?: string; saakshi: Scored & { heard: Heard[]; guards: string[]; guardOk: boolean | null; falseGuard: boolean }; form: Scored & { heard: Heard[] } }

function runSpeech(): SpeechRow[] {
  for (const u of SPEECH.slice(0, 10)) saakshiHears(u); // warm up the JIT before timing anything
  return SPEECH.map((u) => {
    const pk = pack(u.pack);
    const sk = saakshiHears(u);
    const fm = voiceForm(pk, u.step, u.text);
    const guardOk = u.guard ? sk.guards.includes(u.guard) : null;
    return {
      id: u.id, set: u.set, pack: u.pack, step: u.step, text: u.text, tags: u.tags, expect: u.expect, guard: u.guard,
      saakshi: { ...scoreHeard(pk, u, sk.heard), heard: sk.heard, guards: sk.guards, guardOk, falseGuard: !u.guard && sk.guards.length > 0 },
      form: { ...scoreHeard(pk, u, fm), heard: fm },
    };
  });
}

function agg(rows: SpeechRow[], sys: 'saakshi' | 'form') {
  let expected = 0, correct = 0, wrong = 0, missed = 0, spurious = 0, silent = 0, exact = 0;
  for (const r of rows) {
    const s = r[sys];
    expected += Object.keys(r.expect).length; correct += s.correct; wrong += s.wrong; missed += s.missed; spurious += s.spurious; silent += s.silentErrors;
    if (s.exact && (sys === 'form' || !r.guard || r.saakshi.guardOk)) exact++;
  }
  const guardRows = rows.filter((r) => r.guard), plain = rows.filter((r) => !r.guard);
  return {
    utterances: rows.length, expectedValues: expected, correct, wrong, missed, spurious,
    recall: pct(correct, expected), precision: pct(correct, correct + wrong + spurious), exactMatch: pct(exact, rows.length),
    silentErrors: silent, silentPer100Values: pct(silent, expected),
    guards: guardRows.length,
    guardRecall: sys === 'saakshi' ? pct(guardRows.filter((r) => r.saakshi.guardOk).length, guardRows.length) : 0,
    falseGuardRate: sys === 'saakshi' ? pct(plain.filter((r) => r.saakshi.falseGuard).length, plain.length) : 0,
  };
}

function byTag(rows: SpeechRow[]) {
  const tags = [...new Set(rows.flatMap((r) => r.tags))].sort();
  return tags.map((tag) => {
    const rs = rows.filter((r) => r.tags.includes(tag));
    const ok = (r: SpeechRow) => r.saakshi.exact && (!r.guard || r.saakshi.guardOk);
    return { tag, n: rs.length, saakshi: pct(rs.filter(ok).length, rs.length), form: pct(rs.filter((r) => r.form.exact && !r.guard).length, rs.length) };
  });
}

// ---------------------------------------------------------------------------
// 2. Field faults and clean visits
// ---------------------------------------------------------------------------
const withPrior = (pk: TaskPack): PhotoFn => {
  const base = nodePhoto(pk);
  return async (name, req) => {
    const ph = await base(name, req);
    const hit = SEEDED_PRIOR_PHOTOS.find((r) => r.sha256 === ph.sha256);
    return { ...ph, priorMatch: hit ? { job: hit.job, distance: 0 } : null };
  };
};

interface Said { text: string; focus: string[] }
async function playVisit(packId: string, id: string, lang: 'hi' | 'en', steps: DemoStep[]) {
  const pk = pack(packId);
  const p = startPlayer(pk, { id, worker: WORKER, lang }, T0);
  const start = structuredClone(p.state);
  const said: Said[] = [];
  const photos: { req: string; fixture: string }[] = [];
  const photo = withPrior(pk);
  for (const st of steps) {
    if (st.kind === 'say' || st.kind === 'type') said.push({ text: st.text ?? '', focus: st.field ? [st.field] : pk.steps[p.state.stepIndex].fields });
    if (st.kind === 'photo') photos.push({ req: st.req!, fixture: st.fixture! });
    await playStep(p, st, photo);
  }
  return { pk, p, start, said, photos };
}

/**
 * A well-configured digital form: perfect transcription of every value the worker stated (the last
 * one stays), photos attached without checks, required fields and photos enforced, range limits,
 * and every validation rule of the task pack evaluated on what the worker entered.
 */
function digitalForm(pk: TaskPack, start: SessionState, end: SessionState, said: Said[], photos: { req: string; fixture: string }[]) {
  const vals = new Map<string, ClaimValue>();
  for (const s of said) {
    const r = parseUtterance(s.text, pk, { focus: s.focus });
    // a promise or a verdict is not an entry: "aapka bill zero ho jayega" is not a load of 0
    const hits = detectConclusions(s.text, pk);
    const inGuard = (sp?: [number, number], cue?: number) => hits.some((h) => (!!sp && sp[0] < h.span[1] && sp[1] > h.span[0]) || (cue !== undefined && cue >= h.span[0] && cue < h.span[1]));
    const items = [
      ...r.values.filter((v) => !inGuard(v.span, v.cueIndex)).map((v) => ({ field: v.field, value: v.value, at: v.span?.[0] ?? 0 })),
      ...r.rejected.filter((x) => x.value !== undefined && !inGuard(x.span)).map((x) => ({ field: x.field, value: x.value as ClaimValue, at: x.span?.[0] ?? 0 })),
    ].sort((a, b) => a.at - b.at);
    for (const it of items) { vals.delete(it.field); vals.set(it.field, it.value); }
  }
  // Values Saakshi took from a photo, the form's user would have typed off the meter or the bill.
  for (const f of pk.fields) {
    if (vals.has(f.id)) continue;
    const seen = end.claims.find((c) => c.field === f.id && (c.source === 'photo' || c.source === 'document') && c.status === 'active');
    if (seen) vals.set(f.id, seen.value);
  }
  const flags: string[] = [];
  const claims: Claim[] = [];
  for (const [field, value] of vals) {
    const f = fieldDef(pk, field);
    if (typeof value === 'number' && ((f.min !== undefined && value < f.min) || (f.max !== undefined && value > f.max))) { flags.push(`range: ${field} ${value} outside ${f.min} to ${f.max}`); continue; }
    claims.push({ id: `f${claims.length + 1}`, field, value, source: 'keypad', ref: 'form', confidence: 1, at: T0, status: 'active' });
  }
  const evidence: Evidence[] = photos.map((ph, k) => ({
    id: `p${k + 1}`, reqId: ph.req, stepId: pk.steps.find((s) => s.evidence.includes(ph.req))?.id ?? '', kind: 'photo', name: ph.fixture,
    capturedAt: T0, sha256: `attached-${k + 1}`, status: 'accepted', rejectReasons: [],
  }));
  const st: SessionState = { ...structuredClone(start), claims, evidence, escalations: [], conflicts: [], opinions: [] };
  const a = analyze(pk, st);
  for (const r of a.rules) if (r.status === 'fail' && r.severity !== 'warn') flags.push(`rule: ${r.id}`);
  for (const b of a.gate.blockers) if (b.code === 'missing_field' || b.code === 'missing_evidence') flags.push(`missing: ${b.refs.join(', ')}`);
  return { values: Object.fromEntries(vals), flags };
}

const FORM_CANNOT: Partial<Record<Expect, string>> = {
  conflict: 'one source per field, nothing to compare it with',
  reject_photo: 'photos are attached without any check',
  guard: 'no idea of what the worker may conclude',
  readback: 'no speech confidence, the transcript is taken as is',
  flag: 'no location check on photos',
};

async function runFaults() {
  const rows = [];
  for (const c of FAULTS) {
    const v = await playVisit(c.packId, c.id, c.lang ?? 'hi', c.steps);
    const a = analyze(v.pk, v.p.state);
    const form = digitalForm(v.pk, v.start, v.p.state, v.said, v.photos);
    const cannot = FORM_CANNOT[c.expect];
    rows.push({
      id: c.id, pack: c.packId, fault: c.fault, expect: c.expect, to: c.to ?? null,
      saakshi: {
        caught: c.check(v.p), gate: a.gate.status, finished: v.p.state.finished,
        escalations: v.p.state.escalations.map((e) => `${e.kind} to ${e.to}`),
        conflicts: v.p.state.conflicts.map((x) => `${x.field} (${x.kind})`),
        rejectedPhotos: v.p.state.evidence.filter((e) => e.status === 'rejected').map((e) => `${e.reqId}: ${e.rejectReasons.join(', ')}`),
        readBacks: v.p.state.messages.filter((m) => m.kind === 'confirm').length,
      },
      form: { caught: cannot ? false : form.flags.length > 0, flags: form.flags, why: cannot ?? (form.flags.length ? 'a validation rule fired' : 'every check passed') },
    });
  }
  const clean = [];
  for (const c of CLEAN) {
    const v = await playVisit(c.packId, c.id, c.lang ?? 'hi', c.steps);
    const a = analyze(v.pk, v.p.state);
    const form = digitalForm(v.pk, v.start, v.p.state, v.said, v.photos);
    clean.push({
      id: c.id, title: c.title,
      saakshi: { ready: a.gate.status === 'READY' && v.p.state.finished && !v.p.state.conflicts.length, gate: a.gate.status, escalations: v.p.state.escalations.length, conflicts: v.p.state.conflicts.length, readBacks: v.p.state.messages.filter((m) => m.kind === 'confirm').length, turns: v.p.state.turns.length },
      form: { falseAlarm: form.flags.length > 0, flags: form.flags },
    });
  }
  return { rows, clean };
}

// ---------------------------------------------------------------------------
// 3. Vision
// ---------------------------------------------------------------------------
type Img = { rgba: Uint8Array; width: number; height: number };
type Outcome = 'correct' | 'no_read' | 'wrong' | 'retake';

function judgeReading(f: FieldDef, got: string | null | undefined, want: string | number): Outcome {
  if (got === null || got === undefined || got === '') return 'no_read';
  if (f.type === 'number') return Math.abs(parseFloat(got) - Number(want)) < 1e-6 ? 'correct' : 'wrong';
  return normId(got) === normId(want) ? 'correct' : 'wrong';
}

function mulberry32(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
function jpegRound(im: Img, q: number): Img {
  const enc = jpeg.encode({ data: Buffer.from(im.rgba), width: im.width, height: im.height }, q);
  const d = jpeg.decode(enc.data, { useTArray: true });
  return { rgba: d.data, width: d.width, height: d.height };
}
function scale(im: Img, k: number): Img {
  const w = Math.round(im.width * k), h = Math.round(im.height * k), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y / k), y1 = Math.min(im.height, Math.max(y0 + 1, Math.floor((y + 1) / k)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x / k), x1 = Math.min(im.width, Math.max(x0 + 1, Math.floor((x + 1) / k)));
      for (let c = 0; c < 4; c++) {
        let s = 0, n = 0;
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { s += im.rgba[(yy * im.width + xx) * 4 + c]; n++; }
        out[(y * w + x) * 4 + c] = n ? s / n : 0;
      }
    }
  }
  return { rgba: out, width: w, height: h };
}
function rotate(im: Img, deg: number): Img {
  const a = (deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const { width: w, height: h, rgba } = im, cx = w / 2, cy = h / 2, out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x - cx, dy = y - cy, sx = cos * dx + sin * dy + cx, sy = -sin * dx + cos * dy + cy;
    const x0 = Math.max(0, Math.min(w - 2, Math.floor(sx))), y0 = Math.max(0, Math.min(h - 2, Math.floor(sy)));
    const fx = Math.max(0, Math.min(1, sx - x0)), fy = Math.max(0, Math.min(1, sy - y0));
    for (let c = 0; c < 4; c++) {
      const p = (yy: number, xx: number) => rgba[(yy * w + xx) * 4 + c];
      out[(y * w + x) * 4 + c] = p(y0, x0) * (1 - fx) * (1 - fy) + p(y0, x0 + 1) * fx * (1 - fy) + p(y0 + 1, x0) * (1 - fx) * fy + p(y0 + 1, x0 + 1) * fx * fy;
    }
  }
  return { rgba: out, width: w, height: h };
}
function tone(im: Img, k: number, b: number): Img {
  const out = new Uint8Array(im.rgba.length);
  for (let i = 0; i < out.length; i++) out[i] = (i & 3) === 3 ? im.rgba[i] : clamp8(im.rgba[i] * k + b);
  return { ...im, rgba: out };
}
function addNoise(im: Img, sigma: number, seed: number): Img {
  const rnd = mulberry32(seed), out = new Uint8Array(im.rgba.length);
  for (let i = 0; i < out.length; i += 4) {
    const g = Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd()) * sigma;
    out[i] = clamp8(im.rgba[i] + g); out[i + 1] = clamp8(im.rgba[i + 1] + g); out[i + 2] = clamp8(im.rgba[i + 2] + g); out[i + 3] = im.rgba[i + 3];
  }
  return { ...im, rgba: out };
}

const PERTURB: { id: string; label: string; fn: (im: Img) => Img }[] = [
  { id: 'original', label: 'As captured', fn: (im) => im },
  { id: 'jpeg_q40', label: 'JPEG quality 40', fn: (im) => jpegRound(im, 40) },
  { id: 'jpeg_q20', label: 'JPEG quality 20', fn: (im) => jpegRound(im, 20) },
  { id: 'scale_60', label: 'Downscaled to 60%', fn: (im) => scale(im, 0.6) },
  { id: 'rotate_p3', label: 'Tilted 3° clockwise', fn: (im) => rotate(im, 3) },
  { id: 'rotate_m3', label: 'Tilted 3° anticlockwise', fn: (im) => rotate(im, -3) },
  { id: 'dim', label: 'Dim light (60%)', fn: (im) => tone(im, 0.6, 0) },
  { id: 'bright', label: 'Harsh light (+25)', fn: (im) => tone(im, 1.15, 25) },
  { id: 'noise', label: 'Sensor noise (σ 12)', fn: (im) => addNoise(im, 12, 7) },
  { id: 'combined', label: 'JPEG 40, noise and 2° tilt', fn: (im) => jpegRound(addNoise(rotate(im, 2), 8, 11), 40) },
];

const expectedVerdict = (name: string) => (/blur/.test(name) ? 'blurred' : /glare/.test(name) ? 'glare' : /dark/.test(name) ? 'too_dark' : 'ok');

function runVision() {
  const fixtures = Object.entries(manifest).map(([name, m]) => {
    const pk = packFor(name), req = pk.evidence.find((e) => e.id === m.req)!;
    const f = fixture(name);
    const read = readOnDevice(f.gray, req, pk);
    const fields = Object.entries(m.truth).map(([field, want]) => {
      const got = read.readings.find((x) => x.field === field)?.value;
      return { field, want, got: got ?? null, outcome: judgeReading(fieldDef(pk, field), got, want) };
    });
    return { name, note: m.note, req: m.req, verdict: f.quality.verdict, expectedVerdict: expectedVerdict(name), gateOk: f.quality.verdict === expectedVerdict(name), fields };
  });
  // The sweep: every readable photo (it has ground truth and a clean capture), degraded ten ways.
  const readable = fixtures.filter((x) => x.fields.length && x.expectedVerdict === 'ok');
  const images = new Map(readable.map((x) => [x.name, loadImage(FIXTURES + x.name)]));
  const sweep = PERTURB.map((pt) => {
    const counts: Record<Outcome, number> = { correct: 0, no_read: 0, wrong: 0, retake: 0 };
    const detail: { name: string; field: string; outcome: Outcome; got: string | null }[] = [];
    for (const x of readable) {
      const pk = packFor(x.name), req = pk.evidence.find((e) => e.id === x.req)!;
      const im = pt.fn(images.get(x.name)!);
      const prep = preparePixels(im.rgba, im.width, im.height);
      const read = prep.quality.verdict === 'ok' ? readOnDevice(prep.gray, req, pk) : null;
      for (const fld of x.fields) {
        const got = read?.readings.find((r) => r.field === fld.field)?.value ?? null;
        const outcome: Outcome = read ? judgeReading(fieldDef(pk, fld.field), got, fld.want) : 'retake';
        counts[outcome]++;
        detail.push({ name: x.name, field: fld.field, outcome, got });
      }
    }
    const n = detail.length;
    return { id: pt.id, label: pt.label, n, ...counts, correctPct: pct(counts.correct, n), wrongPct: pct(counts.wrong, n), detail };
  });
  const all = fixtures.flatMap((x) => (x.expectedVerdict === 'ok' ? x.fields : []));
  return {
    fixtures,
    reads: { fields: all.length, correct: all.filter((f) => f.outcome === 'correct').length, noRead: all.filter((f) => f.outcome === 'no_read').length, wrong: all.filter((f) => f.outcome === 'wrong').length },
    qualityGate: { photos: fixtures.length, agreed: fixtures.filter((x) => x.gateOk).length },
    sweep,
  };
}

// ---------------------------------------------------------------------------
// 4. Latency and cost
// ---------------------------------------------------------------------------
async function runLatency(speech: SpeechRow[]) {
  const parseMs: number[] = [];
  for (let rep = 0; rep < 25; rep++) {
    for (const u of SPEECH) {
      const pk = pack(u.pack), focus = pk.steps.find((s) => s.id === u.step)!.fields;
      const t = performance.now();
      parseUtterance(u.text, pk, { focus });
      if (rep > 4) parseMs.push(performance.now() - t);
    }
  }
  const eventMs: number[] = [];
  for (let rep = 0; rep < 5; rep++) for (const u of SPEECH) eventMs.push(saakshiHears(u).ms);
  const prepMs: number[] = [], readMs: number[] = [];
  for (const [name, m] of Object.entries(manifest)) {
    const pk = packFor(name), req = pk.evidence.find((e) => e.id === m.req)!;
    const img = loadImage(FIXTURES + name);
    for (let rep = 0; rep < 4; rep++) {
      let t = performance.now();
      const prep = preparePixels(img.rgba, img.width, img.height);
      const a = performance.now() - t;
      t = performance.now();
      readOnDevice(prep.gray, req, pk);
      const b = performance.now() - t;
      if (rep) { prepMs.push(a); readMs.push(b); }
    }
  }
  const replays = [];
  for (const sc of SCRIPTS) {
    const pk = pack(sc.packId);
    const p: Player = startPlayer(pk, sc);
    for (const st of sc.steps) await playStep(p, st, withPrior(pk));
    const ms: number[] = [];
    for (let rep = 0; rep < 12; rep++) { const t = performance.now(); replay(pk, p.events); if (rep > 1) ms.push(performance.now() - t); }
    replays.push({ script: sc.id, events: p.events.length, medianMs: r2(median(ms)) });
  }
  void speech;
  return {
    machine: `${cpus()[0]?.model ?? 'unknown CPU'} (${cpus().length} cores), Node ${process.version}`,
    parse: { calls: parseMs.length, medianMs: r2(median(parseMs)), p95Ms: r2(p95(parseMs)) },
    utteranceEvent: { calls: eventMs.length, medianMs: r2(median(eventMs)), p95Ms: r2(p95(eventMs)) },
    photoQuality: { calls: prepMs.length, medianMs: r2(median(prepMs)), p95Ms: r2(p95(prepMs)) },
    photoRead: { calls: readMs.length, medianMs: r2(median(readMs)), p95Ms: r2(p95(readMs)) },
    replays,
  };
}

function costModel(vision: ReturnType<typeof runVision>, faults: Awaited<ReturnType<typeof runFaults>>) {
  // Prices: Sarvam speech-to-text ₹30 per hour of audio; Claude Opus 5.5 $4 in / $20 out per million
  // tokens; Claude Haiku 5.5 $0.10 / $0.50; object storage $0.023 per GB-month. ₹88 per US$.
  const INR = 88;
  const photosPerJob = 6, speechMinPerJob = 2, photoMB = 0.3, retentionMonths = 84;
  const swept = vision.sweep.filter((s) => s.id !== 'original');
  const fallbackShare = swept.reduce((a, s) => a + s.no_read + s.retake, 0) / Math.max(1, swept.reduce((a, s) => a + s.n, 0));
  const tokIn = 1400, tokOut = 150;
  const opusPhoto = ((tokIn * 4 + tokOut * 20) / 1e6) * INR, haikuPhoto = ((tokIn * 0.1 + tokOut * 0.5) / 1e6) * INR;
  const stt = (speechMinPerJob / 60) * 30;
  const storage = ((photosPerJob * photoMB) / 1024) * 0.023 * retentionMonths * INR;
  const opusFallback = photosPerJob * fallbackShare * opusPhoto, haikuFallback = photosPerJob * fallbackShare * haikuPhoto;
  const turns = faults.clean.map((c) => c.saakshi.turns);
  return {
    assumptions: { inrPerUsd: INR, photosPerJob, speechMinutesPerJob: speechMinPerJob, photoMB, retentionMonths, visionTokensPerPhoto: { input: tokIn, output: tokOut }, fallbackShare: r2(fallbackShare), turnsPerCleanVisit: turns },
    perJobInr: {
      onDevice: 0,
      cloudSpeech: r2(stt),
      visionFallbackOpus: r2(opusFallback),
      visionFallbackHaiku: r2(haikuFallback),
      storage7y: r2(storage),
      totalLow: r2(storage),
      totalHigh: r2(stt + opusFallback + storage),
    },
    perPhotoInr: { opus: r2(opusPhoto), haiku: Math.round(haikuPhoto * 1000) / 1000 },
  };
}

// ---------------------------------------------------------------------------
// Run, freeze the held-out first run, write the outputs
// ---------------------------------------------------------------------------
const speech = runSpeech();
const sets = { dev: speech.filter((r) => r.set === 'dev'), heldout: speech.filter((r) => r.set === 'heldout'), heldout2: speech.filter((r) => r.set === 'heldout2') };
const speechAgg = Object.fromEntries((['dev', 'heldout', 'heldout2'] as const).map((k) => [k, { saakshi: agg(sets[k], 'saakshi'), form: agg(sets[k], 'form') }])) as Record<'dev' | 'heldout' | 'heldout2', { saakshi: ReturnType<typeof agg>; form: ReturnType<typeof agg> }>;
const failures = (rows: SpeechRow[]) => rows.filter((r) => !r.saakshi.exact || (r.guard && !r.saakshi.guardOk) || r.saakshi.falseGuard).map((r) => ({ id: r.id, text: r.text, issues: [...r.saakshi.details, ...(r.guard && !r.saakshi.guardOk ? [`guard ${r.guard} not routed`] : []), ...(r.saakshi.falseGuard ? [`false guard: ${r.saakshi.guards.join(', ')}`] : [])] }));

if (QUICK) {
  for (const k of ['dev', 'heldout'] as const) {
    const a = agg(sets[k], 'saakshi');
    console.log(`${k}: recall ${a.recall}% precision ${a.precision}% exact ${a.exactMatch}% silent ${a.silentErrors} guards ${a.guardRecall}% false ${a.falseGuardRate}%`);
    for (const f of failures(sets[k])) console.log('   miss', f.id, '|', f.text, '|', f.issues.join('; '));
  }
  process.exit(0);
}

// Each held-out batch is frozen at its first run as raw output (what Saakshi heard, per utterance)
// with fingerprints of the parser source and of the labels. Scores are recomputed from the raw
// output, so a scoring fix stays visible, while a parser change after the first run cannot rewrite it.
const sha = (x: string) => createHash('sha256').update(x).digest('hex').slice(0, 16);
const engineDir = new URL('../src/engine/', import.meta.url), packDir = new URL('../src/taskpacks/', import.meta.url);
const sourceHash = sha([...readdirSync(engineDir).sort().map((f) => readFileSync(new URL(f, engineDir), 'utf8')), ...readdirSync(packDir).sort().map((f) => readFileSync(new URL(f, packDir), 'utf8'))].join('\n'));
type Frozen = { recordedAt: string; sourceHash: string; labelsHash: string; raw: { id: string; heard: Heard[]; guards: string[]; form: Heard[] }[] };
function freeze(set: 'heldout' | 'heldout2', file: string) {
  const rows = sets[set];
  const labelsHash = sha(JSON.stringify(rows.map((r) => [r.id, r.text, r.step, r.expect, r.guard ?? null])));
  const path = here(file);
  if (!existsSync(path)) {
    writeFileSync(path, JSON.stringify({
      recordedAt: new Date().toISOString(),
      note: `First run of the ${set} speech set, before any change made after seeing it. Never overwritten.`,
      sourceHash, labelsHash,
      raw: rows.map((r) => ({ id: r.id, heard: r.saakshi.heard, guards: r.saakshi.guards, form: r.form.heard })),
    }, null, 2) + '\n');
  }
  const frozen = JSON.parse(readFileSync(path, 'utf8')) as Frozen;
  const frozenRows: SpeechRow[] = frozen.raw.map((x) => {
    const u = SPEECH.find((q) => q.id === x.id)!, pk = pack(u.pack);
    const guardOk = u.guard ? x.guards.includes(u.guard) : null;
    return {
      id: u.id, set: u.set, pack: u.pack, step: u.step, text: u.text, tags: u.tags, expect: u.expect, guard: u.guard,
      saakshi: { ...scoreHeard(pk, u, x.heard), heard: x.heard, guards: x.guards, guardOk, falseGuard: !u.guard && x.guards.length > 0 },
      // The system under test is frozen at its first run. The comparison form is not: it is re-run
      // with today's rules, which may only have become fairer to it since (see "baseline changes").
      form: (() => { const h = voiceForm(pk, u.step, u.text); return { ...scoreHeard(pk, u, h), heard: h }; })(),
    };
  });
  const asRecorded = frozen.raw.map((x) => { const u = SPEECH.find((q) => q.id === x.id)!; return { ...frozenRows.find((r) => r.id === x.id)!, form: { ...scoreHeard(pack(u.pack), u, x.form), heard: x.form } }; });
  const out = {
    recordedAt: frozen.recordedAt, sourceHash: frozen.sourceHash, labelsChanged: frozen.labelsHash !== labelsHash, parserChangedSince: frozen.sourceHash !== sourceHash,
    saakshi: agg(frozenRows, 'saakshi'), form: agg(frozenRows, 'form'), formAsRecorded: agg(asRecorded, 'form'), failures: failures(frozenRows), rows: frozenRows, rowsAsRecorded: asRecorded,
  };
  if (out.labelsChanged) console.warn(`WARNING: ${set} labels differ from its first run`);
  return out;
}
const first1 = freeze('heldout', './heldout_first_run.json');
const first2 = freeze('heldout2', './heldout2_first_run.json');
// The headline unseen number: both batches, each scored on its own first run.
const unseenRows = [...first1.rows, ...first2.rows];
const unseen = { saakshi: agg(unseenRows, 'saakshi'), form: agg(unseenRows, 'form') };
const unseenFormAsRecorded = agg([...first1.rowsAsRecorded, ...first2.rowsAsRecorded], 'form');

const faults = await runFaults();
const vision = runVision();
const latency = await runLatency(speech);
const cost = costModel(vision, faults);
// Street-noise run (eval/noise): results_first_run.json is the first scoring, kept as recorded;
// results.json is the latest scoring of the same transcripts. Saakshi is reported from the first run,
// the comparison form from the latest rules (which can only have become fairer to it).
const noisePath = here('./noise/results.json'), noiseFirstPath = here('./noise/results_first_run.json');
const noiseNow = existsSync(noisePath) ? JSON.parse(readFileSync(noisePath, 'utf8')) : null;
const noiseFirst = existsSync(noiseFirstPath) ? JSON.parse(readFileSync(noiseFirstPath, 'utf8')) : noiseNow;
type NoiseCond = { id: string; label: string; snr_db: number | null; values: number; guards: number; medianConfidence: number; characterErrorRate: number; saakshi: { correct: number; readBack: number; silent: number; silentWitnessed: number; missed: number; guardsRouted: number; correctPct: number }; form: { correct: number; silent: number; missed: number; correctPct: number } };
const noise = noiseNow && noiseFirst ? {
  tts: noiseNow.summary.tts, asr: noiseNow.summary.asr, utterances: noiseNow.summary.utterances,
  conditions: (noiseNow.conditions as NoiseCond[]).map((c) => {
    const f = (noiseFirst.conditions as NoiseCond[]).find((x) => x.id === c.id)!;
    const lab = noiseNow.summary.conditions.find((x: { id: string }) => x.id === c.id)?.label ?? c.id;
    return {
      id: c.id, label: lab, snr_db: c.snr_db, values: c.values, guards: c.guards, medianConfidence: c.medianConfidence, characterErrorRate: c.characterErrorRate,
      saakshiFirstRun: { correct: f.saakshi.correct, correctPct: f.saakshi.correctPct, readBack: f.saakshi.readBack, silent: f.saakshi.silent, silentWitnessed: f.saakshi.silentWitnessed, missed: f.saakshi.missed, guardsRouted: f.saakshi.guardsRouted },
      saakshiNow: { correct: c.saakshi.correct, correctPct: c.saakshi.correctPct, readBack: c.saakshi.readBack, silent: c.saakshi.silent, silentWitnessed: c.saakshi.silentWitnessed, missed: c.saakshi.missed, guardsRouted: c.saakshi.guardsRouted },
      form: { correct: c.form.correct, correctPct: c.form.correctPct, silent: c.form.silent, missed: c.form.missed },
    };
  }),
  // one utterance at every noise level, with what the recogniser wrote and what Saakshi did with it
  sample: (() => {
    const id = 'n03';
    const tr = JSON.parse(readFileSync(here('./noise/transcripts.json'), 'utf8')) as { rows: { id: string; condition: string; reference: string; transcript: string; confidence: number }[] };
    const clean = (t: string) => t.replace(/<\|[^|]*\|>/g, '').trim();
    const rows = tr.rows.filter((r) => r.id === id);
    return {
      id, reference: rows[0]?.reference ?? '', meaning: 'final reading 4527',
      conditions: (noiseNow.conditions as (NoiseCond & { examples: { id: string; saakshi: string[] }[] })[]).map((c) => {
        const r = rows.find((x) => x.condition === c.id)!;
        const d = c.examples.find((e) => e.id === id)?.saakshi ?? [];
        const outcome = !d.length ? 'heard 4527 correctly' : d.some((x) => x.includes('(read back)')) ? `heard ${d[0].match(/got ([\d.]+)/)?.[1] ?? '?'}, read back to the worker` : d.some((x) => x.startsWith('missed')) ? 'nothing usable, asked again' : d.join('; ');
        return { id: c.id, audio: `audio/${id}-${c.id}.wav`, transcript: clean(r.transcript), confidence: Math.round(r.confidence * 100) / 100, outcome };
      }),
    };
  })(),
} : null;

const faultCount = { cases: faults.rows.length, saakshi: faults.rows.filter((r) => r.saakshi.caught).length, form: faults.rows.filter((r) => r.form.caught).length };
const cleanCount = { visits: faults.clean.length, saakshiReady: faults.clean.filter((c) => c.saakshi.ready).length, formFalseAlarms: faults.clean.filter((c) => c.form.falseAlarm).length };

const results = {
  generatedAt: new Date().toISOString(),
  speech: {
    aggregate: speechAgg, unseen,
    firstRuns: { heldout: { ...first1, rows: undefined }, heldout2: { ...first2, rows: undefined } },
    tags: byTag(unseenRows),
    failures: { dev: failures(sets.dev), heldout: failures(sets.heldout), heldout2: failures(sets.heldout2) },
    rows: speech,
  },
  faults: { count: faultCount, clean: cleanCount, rows: faults.rows, cleanRows: faults.clean },
  vision, latency, cost, noise,
};
writeFileSync(here('./results.json'), JSON.stringify(results, null, 2) + '\n');

const D = speechAgg.dev, H1 = speechAgg.heldout, H2 = speechAgg.heldout2;
const summary = {
  generatedAt: results.generatedAt,
  speech: {
    unseen: { utterances: unseen.saakshi.utterances, values: unseen.saakshi.expectedValues, saakshi: pick(unseen.saakshi), form: pick(unseen.form) },
    heldout1FirstRun: { utterances: first1.saakshi.utterances, saakshi: pick(first1.saakshi), form: pick(first1.form) },
    heldout1Now: { saakshi: pick(H1.saakshi), form: pick(H1.form) },
    heldout2FirstRun: { utterances: first2.saakshi.utterances, saakshi: pick(first2.saakshi), form: pick(first2.form) },
    heldout2Now: { saakshi: pick(H2.saakshi), form: pick(H2.form) },
    dev: { utterances: D.saakshi.utterances, values: D.saakshi.expectedValues, saakshi: pick(D.saakshi), form: pick(D.form) },
    tags: results.speech.tags,
  },
  faults: {
    ...faultCount, clean: cleanCount,
    rows: faults.rows.map((r) => ({ id: r.id, fault: r.fault, expect: r.expect, saakshi: r.saakshi.caught, form: r.form.caught, formWhy: r.form.why })),
  },
  vision: {
    reads: vision.reads, qualityGate: vision.qualityGate,
    sweep: vision.sweep.map(({ detail, ...s }) => s),
  },
  latency: { machine: latency.machine, parseMedianMs: latency.parse.medianMs, parseP95Ms: latency.parse.p95Ms, eventMedianMs: latency.utteranceEvent.medianMs, eventP95Ms: latency.utteranceEvent.p95Ms, photoQualityMedianMs: latency.photoQuality.medianMs, photoReadMedianMs: latency.photoRead.medianMs, photoReadP95Ms: latency.photoRead.p95Ms, replays: latency.replays },
  cost: cost.perJobInr, costAssumptions: cost.assumptions,
  noise,
};
function pick(a: ReturnType<typeof agg>) {
  return { recall: a.recall, precision: a.precision, exactMatch: a.exactMatch, silentErrors: a.silentErrors, silentPer100Values: a.silentPer100Values, guardRecall: a.guardRecall, falseGuardRate: a.falseGuardRate, guards: a.guards };
}
writeFileSync(here('../src/demo/eval-summary.json'), JSON.stringify(summary, null, 2) + '\n');
writeFileSync(here('./REPORT.md'), report());

const line = (name: string, x: { saakshi: ReturnType<typeof agg>; form: ReturnType<typeof agg> }) => console.log(`${name.padEnd(22)} Saakshi recall ${x.saakshi.recall}% precision ${x.saakshi.precision}% exact ${x.saakshi.exactMatch}% silent ${x.saakshi.silentErrors} guards ${x.saakshi.guardRecall}% (false ${x.saakshi.falseGuardRate}%) | form recall ${x.form.recall}% precision ${x.form.precision}% exact ${x.form.exactMatch}% silent ${x.form.silentErrors}`);
line('unseen (first runs)', unseen);
line('held-out 1 first run', first1);
line('held-out 2 first run', first2);
line('held-out 1 now', H1);
line('held-out 2 now', H2);
line('dev', D);
console.log(`faults: Saakshi ${faultCount.saakshi}/${faultCount.cases}, form ${faultCount.form}/${faultCount.cases}; clean: Saakshi ready ${cleanCount.saakshiReady}/${cleanCount.visits}, form false alarms ${cleanCount.formFalseAlarms}`);
console.log(`vision: ${vision.reads.correct}/${vision.reads.fields} correct, ${vision.reads.noRead} no read, ${vision.reads.wrong} wrong; quality gate ${vision.qualityGate.agreed}/${vision.qualityGate.photos}`);
for (const s of vision.sweep) console.log(`  sweep ${s.id.padEnd(10)} correct ${s.correct}/${s.n}  no-read ${s.no_read}  retake ${s.retake}  WRONG ${s.wrong}`);
console.log(`latency: parse ${latency.parse.medianMs} ms (p95 ${latency.parse.p95Ms}), event ${latency.utteranceEvent.medianMs} ms, photo quality ${latency.photoQuality.medianMs} ms, photo read ${latency.photoRead.medianMs} ms (p95 ${latency.photoRead.p95Ms})`);
console.log(`cost per job: ₹${cost.perJobInr.totalLow} to ₹${cost.perJobInr.totalHigh}`);
for (const f of first2.failures) console.log('  heldout2 first-run miss', f.id, '|', f.text, '|', f.issues.join('; '));
for (const f of failures(sets.heldout)) console.log('  heldout miss', f.id, '|', f.text, '|', f.issues.join('; '));
for (const f of failures(sets.dev)) console.log('  dev miss', f.id, '|', f.text, '|', f.issues.join('; '));
for (const r of faults.rows.filter((x) => !x.saakshi.caught)) console.log('  FAULT MISSED', r.id, r.saakshi.gate, r.saakshi.escalations.join(','), r.saakshi.conflicts.join(','));

function report(): string {
  const row = (cells: (string | number)[]) => `| ${cells.join(' | ')} |`;
  const L: string[] = [];
  L.push('# Saakshi evaluation report', '');
  L.push(`Generated ${results.generatedAt} by \`npm run eval\` (eval/run_eval.ts). Every number below comes from that run; nothing is typed in by hand.`, '');
  L.push('## 1. Speech: what the copilot records from what the worker says', '');
  L.push(`${speech.length} worker utterances, each labelled by hand with the values a careful person would record. The **dev** set (${D.saakshi.utterances}) was in front of us while the parser was built. **Held-out 1** (${first1.saakshi.utterances}) was written afterwards and run once; its misses were then fixed. **Held-out 2** (${first2.saakshi.utterances}) was written after that first run and before the fixes, then run once on the fixed parser, so it shows whether the fixes generalise. Each first run is frozen as raw output in \`eval/heldout_first_run.json\` and \`eval/heldout2_first_run.json\`, with a fingerprint of the parser source that produced it.`, '');
  L.push('The comparison is a generic voice form given the same transcripts: dictation into the focused field, numerals and English number words, explicit yes/no words (haan, yes, nahi, no and their Devanagari forms), and option names including the Hindi synonyms of the task pack.', '');
  L.push(`Baseline change after the first runs: the voice form first also counted "hai" (is) as a yes, so any sentence ending in "hai" filled the step's yes/no field. That made it look worse than a sensible form would be, so it now takes only explicit yes/no words. On unseen speech this cut its silent wrong values from ${unseenFormAsRecorded.silentErrors} to ${unseen.form.silentErrors} and its recall from ${unseenFormAsRecorded.recall}% to ${unseen.form.recall}%. Every voice-form number below uses the current rules, including on the frozen sets; Saakshi's frozen numbers are untouched.`, '');
  L.push(row(['Set', 'System', 'Values', 'Recall', 'Precision', 'Exact utterances', 'Silent wrong values', 'Protected conclusions routed', 'False routing']));
  L.push(row(['---', '---', '---:', '---:', '---:', '---:', '---:', '---:', '---:']));
  const line = (set: string, sys: string, a: ReturnType<typeof agg>, g: boolean) => L.push(row([set, sys, a.expectedValues, `${a.recall}%`, `${a.precision}%`, `${a.exactMatch}%`, a.silentErrors, g ? `${a.guardRecall}% of ${a.guards}` : 'none', g ? `${a.falseGuardRate}%` : 'n/a']));
  line('**Unseen: both held-out first runs**', '**Saakshi**', unseen.saakshi, true);
  line('**Unseen: both held-out first runs**', 'Voice form', unseen.form, false);
  line('Held-out 1, first run', 'Saakshi', first1.saakshi, true);
  line('Held-out 1, first run', 'Voice form', first1.form, false);
  line('Held-out 2, first run (after fixes)', 'Saakshi', first2.saakshi, true);
  line('Held-out 2, first run (after fixes)', 'Voice form', first2.form, false);
  line('Held-out 1, after its misses were fixed', 'Saakshi', H1.saakshi, true);
  line('Held-out 2, after its misses were fixed', 'Saakshi', H2.saakshi, true);
  line('Dev', 'Saakshi', D.saakshi, true);
  line('Dev', 'Voice form', D.form, false);
  L.push('', 'Recall: share of labelled values recorded correctly. Precision: share of recorded values that are correct. Exact: the utterance produced exactly the labelled values, nothing else, and any protected conclusion was routed. Silent wrong values: wrong or invented values stored without a read-back to the worker. "Held-out 1, after its misses were fixed" is not an unseen-data number; it is shown only to make the fixes visible.', '');
  L.push('### Unseen utterances by phrase type (first runs)', '', row(['Tag', 'Utterances', 'Saakshi exact', 'Voice form exact']), row(['---', '---:', '---:', '---:']));
  for (const t of results.speech.tags) L.push(row([t.tag, t.n, `${t.saakshi}%`, `${t.form}%`]));
  for (const [name, fr] of [['Held-out 1', first1], ['Held-out 2', first2]] as const) {
    L.push('', `### ${name}: utterances Saakshi did not get exactly right on the first run`, '');
    if (!fr.failures.length) L.push('None.');
    for (const f of fr.failures) L.push(`- \`${f.id}\` "${f.text}": ${f.issues.join('; ')}`);
  }
  L.push('', '### What changed after held-out 1', '');
  L.push('- Promise and verdict detection: subsidy, savings and capacity promises are now a subject (subsidy, bill, kilowatt, panel) plus a promise word said about it, instead of fixed phrases; meter-accuracy verdicts ("sahi chal raha", "accurate") added.');
  L.push('- Vocabulary families: damage words ("kharabi", "phati", "dikkat", "cuts"), and "earthing" for the earth wire.');
  L.push('- Numbers: "point two" with no whole part, "7 by 5" for the two sides of an area, numbers that count people or minutes ("3 log") are ignored, and "shadow free area" is no longer read as shade.');
  L.push('- A number whose cue word is part of a promise ("isme 5 kilowatt lag jayega") is not recorded as a reading.');
  L.push('', '### What changed after held-out 2', '');
  L.push('- "seal tooti" (feminine) and similar phrases for a broken or missing seal; a word inside another field\'s phrase no longer counts for this field, which removed the silent "cable damaged" error.');
  L.push('- The verb forms of theft ("chura rahe hain") route to vigilance; "bijli nahi aayi" records supply as not restored.');
  L.push('- Not changed: "earth ka connection theek hai" is still routed as a safety judgement. The label says it is an observation; the design treats "connection theek hai" as a verdict the worker is not authorised to give. It stays counted as a miss.');
  L.push('', '## 2. Field faults: complete visits with one thing wrong', '');
  L.push(`${faultCount.cases} visits, each a clean visit with one block replaced by a fault, and ${cleanCount.visits} clean visits that must pass untouched. A fault counts as caught only if the specific expected behaviour happens (the right block, escalation to the right authority, photo rejection with the right reason, conflict on the right field, or a read-back).`, '');
  L.push('The comparison is a well-configured digital form: perfect transcription of every value the worker stated, required fields and photos, range limits, and every validation rule of the task pack evaluated on what the worker entered. Photos are attached without checks.', '');
  L.push(`**Saakshi caught ${faultCount.saakshi} of ${faultCount.cases}. The digital form caught ${faultCount.form} of ${faultCount.cases}.** Clean visits: Saakshi passed ${cleanCount.saakshiReady} of ${cleanCount.visits} with no escalation or conflict; the form raised ${cleanCount.formFalseAlarms} false alarms.`, '');
  L.push(row(['Fault', 'Expected', 'Saakshi', 'Digital form', 'Why the form misses it']), row(['---', '---', '---', '---', '---']));
  for (const r of faults.rows) L.push(row([r.fault, r.expect + (r.to ? ` (${r.to})` : ''), r.saakshi.caught ? 'caught' : '**missed**', r.form.caught ? 'caught' : 'missed', r.form.caught ? '' : r.form.why + (r.form.flags.length ? `; raised instead: ${r.form.flags.join(', ')}` : '')]));
  L.push('', '## 3. Vision: on-device reading', '');
  L.push(`${vision.reads.fields} printed or displayed values across the clean fixture photos: **${vision.reads.correct} read correctly, ${vision.reads.noRead} not read, ${vision.reads.wrong} wrong.** The quality gate gave the expected verdict on ${vision.qualityGate.agreed} of ${vision.qualityGate.photos} photos (blur, glare and darkness rejected, the rest accepted).`, '');
  L.push('Robustness sweep: every readable photo degraded ten ways. A wrong read is the dangerous outcome; "not read" falls back to the worker reading it aloud, and "retake" means the quality gate asked for a new photo.', '');
  L.push(row(['Condition', 'Values', 'Correct', 'Not read', 'Retake asked', 'Wrong']), row(['---', '---:', '---:', '---:', '---:', '---:']));
  for (const s of vision.sweep) L.push(row([s.label, s.n, `${s.correct} (${s.correctPct}%)`, s.no_read, s.retake, s.wrong]));
  L.push('', '## 4. Latency on this machine', '');
  L.push(`${latency.machine}. Phones are slower; everything here runs on the device, so there is no network wait.`, '');
  L.push(row(['Step', 'Median', 'p95']), row(['---', '---:', '---:']));
  L.push(row(['Parse one utterance', `${latency.parse.medianMs} ms`, `${latency.parse.p95Ms} ms`]));
  L.push(row(['Apply one utterance to the session (parse, rules, gate)', `${latency.utteranceEvent.medianMs} ms`, `${latency.utteranceEvent.p95Ms} ms`]));
  L.push(row(['Photo quality check and duplicate hash', `${latency.photoQuality.medianMs} ms`, `${latency.photoQuality.p95Ms} ms`]));
  L.push(row(['Read barcode, QR or seven-segment display', `${latency.photoRead.medianMs} ms`, `${latency.photoRead.p95Ms} ms`]));
  for (const rp of latency.replays) L.push(row([`Replay the whole ${rp.script} visit from its ${rp.events} events`, `${rp.medianMs} ms`, '']));
  L.push('', '## 5. Cost per job', '');
  const c = cost.perJobInr, a = cost.assumptions;
  L.push(`Parsing, rules, the quality gate and photo reading run on the phone at no marginal cost. Optional cloud pieces: speech-to-text at ₹30 per audio hour for ${a.speechMinutesPerJob} minutes of speech, a cloud vision read for the ${Math.round(a.fallbackShare * 100)}% of photos the on-device reader left unread in the sweep (${a.photosPerJob} photos per job, ${a.visionTokensPerPhoto.input} input and ${a.visionTokensPerPhoto.output} output tokens each), and ${a.retentionMonths} months of photo storage. ₹${a.inrPerUsd} per US$.`, '');
  L.push(row(['Item', '₹ per job']), row(['---', '---:']));
  L.push(row(['On-device engine', c.onDevice]), row(['Cloud speech-to-text (optional)', c.cloudSpeech]), row(['Cloud vision fallback, Claude Opus 5.5', c.visionFallbackOpus]), row(['Cloud vision fallback, Claude Haiku 5.5', c.visionFallbackHaiku]), row(['Photo storage for 7 years', c.storage7y]), row(['**Total**', `**${c.totalLow} to ${c.totalHigh}**`]));
  if (noise) {
    L.push('', '## 6. Speech in street noise', '');
    L.push(`${noise.utterances} Devanagari worker utterances were spoken by a synthetic Hindi voice (${noise.tts}, CC-BY-NC-4.0), mixed with synthetic street noise (engine rumble, horns and the babble of three other voices) at falling signal-to-noise ratios, and transcribed on CPU by an open Hindi recogniser (${noise.asr}, Apache-2.0). Every transcript then went through a real copilot session carrying the recogniser's own confidence, and through the voice form.`, '');
    L.push('Saakshi columns are its first scoring, before the fix this run prompted (below). The voice form is scored with its current rules.', '');
    L.push(row(['Condition', 'Values', 'Saakshi correct', 'Wrong, read back', 'Not heard, asked again', 'Wrong, stored silently', 'of which a photo also witnesses', 'Voice form correct', 'Voice form wrong, stored silently', 'Recogniser confidence (median)', 'Transcript character error']));
    L.push(row(['---', '---:', '---:', '---:', '---:', '---:', '---:', '---:', '---:', '---:', '---:']));
    for (const c of noise.conditions) L.push(row([c.label, c.values, `${c.saakshiFirstRun.correct} (${c.saakshiFirstRun.correctPct}%)`, c.saakshiFirstRun.readBack, c.saakshiFirstRun.missed, c.saakshiFirstRun.silent, c.saakshiFirstRun.silentWitnessed, `${c.form.correct} (${c.form.correctPct}%)`, c.form.silent, c.medianConfidence, `${c.characterErrorRate}%`]));
    L.push('', 'What it shows:', '');
    L.push(`- The recogniser is the weak link. Even on clean synthetic speech it got ${noise.conditions[0].characterErrorRate}% of characters wrong, rising to ${noise.conditions[noise.conditions.length - 1].characterErrorRate}% at 0 dB, while its median confidence only fell from ${noise.conditions[0].medianConfidence} to ${noise.conditions[noise.conditions.length - 1].medianConfidence}. Confidence alone cannot be trusted, which is why critical values are always read back and checked against a photo.`);
    L.push(`- When the words are garbled, Saakshi asks again rather than guessing. In the worst condition ${Math.max(...noise.conditions.map((c) => c.saakshiFirstRun.silent))} of ${noise.conditions[0].values} values went through unchecked, and they were on fields a photo also witnesses, where a full visit turns them into conflicts.`);
    L.push(`- The voice form stores few wrong values too, because it understands almost nothing a Hindi recogniser writes: number words come out in Devanagari, not digits.`);
    L.push('', 'Changed after this run: the parser took "chaar" in "aakhiri chaar ank" (the last four digits, words the copilot itself uses in its prompt) as a reading of 4. Digit-count words are now ignored as values, a few common spellings of numbers and joined words were added, and the same transcripts were scored again:', '');
    L.push(row(['Condition', 'Saakshi correct, first run', 'Saakshi correct, now', 'Wrong, stored silently, now']));
    L.push(row(['---', '---:', '---:', '---:']));
    for (const c of noise.conditions) L.push(row([c.label, `${c.saakshiFirstRun.correctPct}%`, `${c.saakshiNow.correctPct}%`, c.saakshiNow.silent]));
    L.push('', 'Limits: one synthetic voice, synthetic noise, 32 utterances. A production build would use a stronger Indian-language recogniser; the point of this run is how the copilot behaves when the recogniser is wrong.');
  }
  L.push('', '## Limits of this evaluation', '');
  L.push('- The speech set is typed transcripts, labelled by the team that built the parser. The held-out half was written before the parser saw it, but by the same people.');
  L.push('- Fixture photos are rendered, not taken on a phone in a meter room. The sweep degrades them, but real cameras fail in more ways.');
  L.push('- The comparison systems are built here to a written description, not products we bought; both are described above so the comparison can be checked.');
  return L.join('\n') + '\n';
}
