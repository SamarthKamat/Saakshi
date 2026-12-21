// Shared speech scoring: a real copilot session per utterance, the generic voice form it is
// compared with, and the scorer. Used by run_eval.ts and by the noisy-speech scorer.
import { performance } from 'node:perf_hooks';
import type { ClaimValue, FieldDef, TaskPack } from '../src/engine/types';
import { normId } from '../src/engine/analysis';
import { dispatch, startPlayer } from '../src/demo/runner';
import { pack } from '../test/helpers';
import type { Utterance } from './speech_set';

const T0 = Date.UTC(2026, 11, 20, 5, 30);
const WORKER = { id: 'E-1', name: 'Eval' };
const fieldDef = (pk: TaskPack, id: string): FieldDef => pk.fields.find((f) => f.id === id)!;

export interface Heard { field: string; value: ClaimValue; readBack?: boolean }
export interface Scored { correct: number; wrong: number; missed: number; spurious: number; silentErrors: number; exact: boolean; details: string[] }

/** Spoken suffixes are the design for long serials: "*8762" is a correct record of "EM418762". */
export function sameValue(f: FieldDef, got: ClaimValue, want: ClaimValue): boolean {
  if (f.type === 'number') return typeof got === 'number' && typeof want === 'number' && Math.abs(got - want) < 1e-9;
  if (f.type === 'id') {
    const g = normId(got), w = normId(want);
    if (g === w) return true;
    return !w.startsWith('*') && g.startsWith('*') && !!f.spoken_suffix && g === '*' + w.slice(-f.spoken_suffix);
  }
  return got === want;
}

export function scoreHeard(pk: TaskPack, u: Utterance, heard: Heard[]): Scored {
  const s: Scored = { correct: 0, wrong: 0, missed: 0, spurious: 0, silentErrors: 0, exact: true, details: [] };
  for (const [field, want] of Object.entries(u.expect)) {
    const got = heard.filter((h) => h.field === field);
    if (!got.length) { s.missed++; s.details.push(`missed ${field}`); continue; }
    const h = got[got.length - 1];
    if (sameValue(fieldDef(pk, field), h.value, want)) s.correct++;
    else { s.wrong++; if (!h.readBack) s.silentErrors++; s.details.push(`${field}: got ${h.value}, said ${want}${h.readBack ? ' (read back)' : ''}`); }
  }
  for (const h of heard) {
    if (h.field in u.expect) continue;
    s.spurious++;
    if (!h.readBack) s.silentErrors++;
    s.details.push(`spurious ${h.field}=${h.value}${h.readBack ? ' (read back)' : ''}`);
  }
  s.exact = !s.missed && !s.wrong && !s.spurious;
  return s;
}

/** A real session: open it, go to the step the worker is on, hear one utterance. */
export function saakshiHears(u: Utterance, conf = 0.9) {
  const pk = pack(u.pack);
  const p = startPlayer(pk, { id: u.id, worker: WORKER, lang: 'hi' }, T0);
  dispatch(p, { t: 'goto', at: T0 + 1000, stepId: u.step });
  const t = performance.now();
  dispatch(p, { t: 'utterance', at: T0 + 9000, text: u.text, source: 'voice', asrConfidence: conf, asrProvider: 'eval' });
  const ms = performance.now() - t;
  const turn = p.state.turns[p.state.turns.length - 1];
  const heard: Heard[] = p.state.claims
    .filter((c) => c.ref === turn.id && (c.status === 'active' || c.status === 'pending_confirmation'))
    .map((c) => ({ field: c.field, value: c.value, readBack: c.status === 'pending_confirmation' }));
  const guards = p.state.opinions.filter((o) => o.turn === turn.id).map((o) => o.conclusion);
  return { heard, guards, ms };
}

// The comparison: dictation into the focused field of a generic form. It understands numerals
// (Latin or Devanagari), English number words, yes/no words, and the option names of a choice
// field (including the Hindi synonyms of the task pack, which is generous). One field per answer.
const DEV_DIGITS = '०१२३४५६७८९';
const EN_SMALL: Record<string, number> = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const EN_SCALE: Record<string, number> = { thousand: 1000, lakh: 100000 };
const YES = ['haan', 'han', 'haa', 'yes', 'हाँ', 'हां', 'ok', 'okay'];
const NO = ['nahi', 'nahin', 'nahii', 'no', 'not', 'नहीं', 'नही', 'na'];

function wordsToNumber(words: string[]): string {
  const pi = words.indexOf('point');
  const intW = (pi >= 0 ? words.slice(0, pi) : words).filter((w) => w !== 'point');
  const dec = (pi >= 0 ? words.slice(pi + 1) : []).filter((w) => w in EN_SMALL && EN_SMALL[w] < 10).map((w) => EN_SMALL[w]).join('');
  let int: string;
  if (intW.length > 1 && intW.every((w) => w in EN_SMALL && EN_SMALL[w] < 10)) int = intW.map((w) => EN_SMALL[w]).join('');
  else {
    let total = 0, cur = 0;
    for (const w of intW) {
      if (w in EN_SMALL) cur += EN_SMALL[w];
      else if (w === 'hundred') cur = (cur || 1) * 100;
      else if (w in EN_SCALE) { total += (cur || 1) * EN_SCALE[w]; cur = 0; }
    }
    int = String(total + cur);
  }
  return dec ? `${int}.${dec}` : int;
}

export function formNumbers(text: string): string[] {
  const t = text.toLowerCase().replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  const toks = t.split(/[^a-z0-9.]+/).filter(Boolean);
  const out: string[] = [];
  let words: string[] = [], digits = '';
  const flushWords = () => { if (words.some((w) => w !== 'point')) out.push(wordsToNumber(words)); words = []; };
  const flushDigits = () => { if (digits) out.push(digits); digits = ''; };
  for (const w of toks) {
    if (/^\d+(\.\d+)?$/.test(w)) {
      flushWords();
      if (/^\d$/.test(w)) digits += w;
      else { flushDigits(); out.push(w); }
    } else if (w in EN_SMALL || w in EN_SCALE || w === 'hundred' || w === 'point') { flushDigits(); words.push(w); }
    else { flushWords(); flushDigits(); }
  }
  flushWords(); flushDigits();
  return out;
}

export function voiceForm(pk: TaskPack, step: string, text: string): Heard[] {
  const f = fieldDef(pk, pk.steps.find((s) => s.id === step)!.fields[0]);
  const lower = text.toLowerCase();
  const toks = lower.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  if (f.type === 'boolean') {
    if (toks.some((w) => NO.includes(w))) return [{ field: f.id, value: false }];
    if (toks.some((w) => YES.includes(w))) return [{ field: f.id, value: true }];
    return [];
  }
  if (f.type === 'enum') {
    for (const o of f.options ?? []) {
      const names = [o.value, o.label.en, o.label.hi, ...o.synonyms].map((x) => x.toLowerCase()).filter(Boolean);
      if (names.some((n) => lower.includes(n))) return [{ field: f.id, value: o.value }];
    }
    return [];
  }
  if (f.type === 'id') {
    const alnum = text.toUpperCase().match(/\b[A-Z]{1,4}\d[A-Z0-9]{3,}\b/);
    if (alnum) return [{ field: f.id, value: alnum[0] }];
    const n = formNumbers(text).find((x) => /^\d+$/.test(x));
    if (!n) return [];
    return [{ field: f.id, value: f.spoken_suffix && n.length >= f.spoken_suffix ? '*' + n.slice(-f.spoken_suffix) : n }];
  }
  if (f.type === 'number') {
    const n = formNumbers(text)[0];
    if (n === undefined) return [];
    const v = parseFloat(n);
    if ((f.min !== undefined && v < f.min) || (f.max !== undefined && v > f.max)) return [];
    return [{ field: f.id, value: v }];
  }
  return [];
}

