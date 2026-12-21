// Turns one worker utterance into (a) intents and (b) candidate field values.
// Deterministic and explainable: every value carries the exact words it came from.
import type { ClaimValue, FieldDef, TaskPack } from './types';
import { LEX, extractNumbers, findPhrase, hasAny, normalize, spellAlnum, tokenize, type NumberSpan } from './text';

export type Intent =
  | 'yes' | 'no' | 'repeat' | 'help' | 'skip' | 'back' | 'next' | 'finish' | 'keypad' | 'photo'
  | 'escalate' | 'lang_en' | 'lang_hi' | 'correction' | 'question';

export interface Extracted { field: string; value: ClaimValue; quote: string; cueIndex?: number; valueWord?: string; span?: [number, number] }
export interface Rejected { field: string; reason: 'implausible' | 'ambiguous'; quote: string; value?: number; expected?: string; span?: [number, number] }
export interface ParseResult {
  tokens: string[];
  intents: Set<Intent>;
  values: Extracted[];
  rejected: Rejected[];
  numbers: NumberSpan[];
}

const SWITCH_WORDS = ['mein', 'me', 'main', 'please', 'bolo', 'boliye', 'में', 'बोलो', 'बोलिए', 'switch', 'language'];

export function detectIntents(tokens: string[], raw: string): Set<Intent> {
  const s = new Set<Intent>();
  const short = tokens.length <= 4;
  if (hasAny(tokens, LEX.english) && (hasAny(tokens, SWITCH_WORDS) || short)) s.add('lang_en');
  if (hasAny(tokens, LEX.hindi) && (hasAny(tokens, SWITCH_WORDS) || short)) s.add('lang_hi');
  if (hasAny(tokens, LEX.repeat)) s.add('repeat');
  if (hasAny(tokens, LEX.help)) s.add('help');
  if (hasAny(tokens, LEX.skip)) s.add('skip');
  if (short && hasAny(tokens, LEX.back)) s.add('back');
  if (short && hasAny(tokens, LEX.next)) s.add('next');
  if (hasAny(tokens, LEX.finish)) s.add('finish');
  if (hasAny(tokens, LEX.keypad)) s.add('keypad');
  if (short && hasAny(tokens, LEX.photo)) s.add('photo');
  if (hasAny(tokens, LEX.escalate)) s.add('escalate');
  if (hasAny(tokens, LEX.correction)) s.add('correction');
  if (/\?\s*$/.test(raw) || hasAny(tokens, LEX.question)) s.add('question');
  // yes / no only as short answers ("haan", "ji sahi hai", "nahi galat")
  if (tokens.length <= 5) {
    const yes = hasAny(tokens, LEX.yes), no = hasAny(tokens, LEX.no);
    if (yes && !no) s.add('yes');
    else if (no && !yes) s.add('no');
    else if (no && yes) s.add(tokens.findIndex((t) => LEX.no.includes(t)) < tokens.findIndex((t) => LEX.yes.includes(t)) ? 'no' : 'yes');
  }
  return s;
}

type Hit = { index: number; length: number };
const cuePhrases = (f: FieldDef) => [...(f.cues || []), f.label.en, f.label.hi];

function rawCueHits(tokens: string[], f: FieldDef, exclude?: Set<string>): Hit[] {
  const out: Hit[] = [];
  // phrases that contain a cue but are about something else ("shadow free area")
  const ignored: [number, number][] = [];
  for (const ph of f.ignore || []) for (const i of findPhrase(tokens, ph)) ignored.push([i, i + tokenize(ph).length]);
  for (const c of cuePhrases(f)) {
    const key = normalize(c);
    if (exclude?.has(key)) continue;
    const len = tokenize(c).length;
    for (const i of findPhrase(tokens, c)) if (!ignored.some(([a, b]) => i >= a && i < b)) out.push({ index: i, length: len });
  }
  return out.sort((a, b) => a.index - b.index || b.length - a.length);
}

/** A number followed by one of these counts people, time or money, not a field ("ghar pe 3 log hain"). */
const COUNT_NOUNS = new Set(['log', 'logon', 'logo', 'admi', 'aadmi', 'bande', 'people', 'persons', 'minute', 'minutes', 'min', 'mint', 'second', 'seconds', 'sec', 'ghanta', 'ghante', 'baje', 'din', 'saal', 'mahina', 'mahine', 'rupaye', 'rupees', 'rs', 'baar', 'times', 'floor', 'manzil', 'bachche', 'baccha',
  // "aakhiri chaar ank", "last four digits": how many digits, not a value (the copilot's own prompt says it)
  'ank', 'ankon', 'anko', 'digit', 'digits',
  'लोग', 'आदमी', 'मिनट', 'सेकंड', 'घंटा', 'घंटे', 'बजे', 'दिन', 'साल', 'महीने', 'रुपये', 'बार', 'मंज़िल', 'अंक', 'अंकों'].map(normalize));
/** "7 by 5", "saat into paanch": the two sides of an area. */
const BY = new Set(['by', 'x', 'into', 'cross', 'guna', 'बाय', 'गुणा', 'इनटू'].map(normalize));

/** Words that end a clause: negation does not reach across them ("earth wire hai aur koi khatra nahi"). */
const CLAUSE_BREAK = ['aur', 'and', 'lekin', 'but', 'par', 'magar', 'phir', 'also', 'bhi', 'और', 'लेकिन', 'पर', 'मगर', 'फिर'];

export function plausible(f: FieldDef, v: number): { ok: boolean; expected?: string } {
  if (f.min !== undefined && v < f.min) return { ok: false, expected: `${f.min} to ${f.max ?? 'any'}` };
  if (f.max !== undefined && v > f.max) return { ok: false, expected: `${f.min ?? 'any'} to ${f.max}` };
  return { ok: true };
}

export interface ParseOptions {
  /** fields the copilot is currently asking about (current step, unresolved) */
  focus: string[];
  /** field whose value is being read back for confirmation */
  confirming?: string;
  /** 0..1 closeness of each field's step to the current step; breaks ties between shared cues */
  proximity?: Record<string, number>;
}

/** Negation that belongs to a word: a few tokens around it, not across a clause or another field's cue. */
function negatedAround(tokens: string[], from: number, to: number, stops: Set<number>): boolean {
  let lo = Math.max(0, from - 2), hi = Math.min(tokens.length, to + 3);
  for (let i = from - 1; i >= lo; i--) if (CLAUSE_BREAK.includes(tokens[i]) || stops.has(i)) { lo = i + 1; break; }
  for (let i = to; i < hi; i++) if (CLAUSE_BREAK.includes(tokens[i]) || stops.has(i)) { hi = i; break; }
  return hasAny(tokens.slice(lo, hi), LEX.negation);
}

export function parseUtterance(raw: string, pack: TaskPack, opts: ParseOptions): ParseResult {
  const tokens = tokenize(raw);
  const intents = detectIntents(tokens, raw);
  const numbers = extractNumbers(tokens);
  const values: Extracted[] = [];
  const rejected: Rejected[] = [];
  const usedSpans = new Set<number>();
  const byId = new Map(pack.fields.map((f) => [f.id, f]));
  const focus = opts.focus.map((id) => byId.get(id)).filter(Boolean) as FieldDef[];
  const focusIds = new Set(focus.map((f) => f.id));
  if (opts.confirming) focusIds.add(opts.confirming);

  // A cue shared by several fields ("reading", "serial") belongs to the field being asked about.
  const focusCues = new Set<string>();
  for (const f of pack.fields) if (focusIds.has(f.id)) for (const c of cuePhrases(f)) focusCues.add(normalize(c));
  const hitCache = new Map<string, Hit[]>();
  const cueHits = (f: FieldDef): Hit[] => {
    let h = hitCache.get(f.id);
    if (!h) { h = rawCueHits(tokens, f, focusIds.has(f.id) ? undefined : focusCues); hitCache.set(f.id, h); }
    return h;
  };
  const enumHit = (f: FieldDef) => f.type === 'enum' && (f.options || []).some((o) => [o.value, o.label.en, o.label.hi, ...o.synonyms].some((syn) => findPhrase(tokens, syn).length));
  // Phase 1: fields the worker named. Longer (more specific) cues first, then the field being
  // asked about, then fields from nearby steps.
  const labelled = pack.fields.filter((f) => cueHits(f).length > 0 || enumHit(f));
  const score = (f: FieldDef) => Math.max(0, ...cueHits(f).map((h) => h.length)) * 2 + (focusIds.has(f.id) ? 1 : 0) + (opts.proximity?.[f.id] ?? 0);
  labelled.sort((a, b) => score(b) - score(a));
  const labelledIds = new Set(labelled.map((f) => f.id));
  // Phase 2: bare answers to the question being asked.
  const unlabelled = [...focusIds].map((id) => byId.get(id)!).filter((f) => f && !labelledIds.has(f.id));

  // "do" (give) and "ek" (a) are numbers only when nothing else explains them: in a very short
  // answer, or right next to a field's cue ("load do kilowatt").
  const meaningful = (n: NumberSpan) => (!n.ambiguousOnly || tokens.length <= 2) && !COUNT_NOUNS.has(tokens[n.end] ?? '');
  const deferred: { idx: number; rej: Rejected }[] = [];
  const has = (fid: string) => values.some((v) => v.field === fid);

  const cueStartsOf = (f: FieldDef) => {
    const st = new Set<number>();
    for (const o of labelled) if (o.id !== f.id) for (const h of cueHits(o)) st.add(h.index);
    return st;
  };

  const doNumber = (f: FieldDef, isLabelled: boolean) => {
    let chosen: NumberSpan | undefined;
    if (isLabelled) {
      let best = Infinity;
      for (const h of cueHits(f)) {
        numbers.forEach((n, idx) => {
          if (usedSpans.has(idx)) return;
          const after = n.start - (h.index + h.length); // number after the cue
          const before = h.index - n.end; // number before the cue ("231 volt")
          let d = Infinity;
          if (after >= 0 && after <= 6) d = after;
          else if (before >= 0 && before <= 2) d = before + 0.5;
          if (!meaningful(n) && !(after === 0 || before === 0)) return;
          if (d < best) { best = d; chosen = n; }
        });
      }
    } else {
      const numFocus = unlabelled.filter((x) => x.type === 'number' && !has(x.id));
      const free = numbers.filter((n, idx) => meaningful(n) && !usedSpans.has(idx));
      // An unlabelled number is used only when exactly one number is being asked for.
      if ((numFocus.length === 1 || opts.confirming === f.id) && free.length >= 1) chosen = free[free.length - 1];
    }
    if (!chosen) return;
    const idx = numbers.indexOf(chosen);
    const v = f.decimals === 0 ? Math.round(chosen.value) : chosen.value;
    const p = plausible(f, v);
    if (!p.ok) {
      const rej: Rejected = { field: f.id, reason: 'implausible', quote: chosen.text, value: v, expected: p.expected, span: [chosen.start, chosen.end] };
      // A labelled number that is out of range is a mishearing; an unlabelled one may belong to another field.
      if (isLabelled) { usedSpans.add(idx); rejected.push(rej); } else deferred.push({ idx, rej });
      return;
    }
    usedSpans.add(idx);
    values.push({ field: f.id, value: v, quote: chosen.text, cueIndex: isLabelled ? cueHits(f)[0]?.index : undefined, span: [chosen.start, chosen.end] });
  };

  const doId = (f: FieldDef, isLabelled: boolean) => {
    const re = f.pattern ? new RegExp(f.pattern, 'i') : null;
    const glued = spellAlnum(raw);
    const full = re ? glued.match(new RegExp(f.pattern!.replace(/^\^|\$$/g, ''), 'i')) : null;
    if (full && re && re.test(full[0])) { values.push({ field: f.id, value: full[0].toUpperCase(), quote: full[0] }); return; }
    if (!f.spoken_suffix) return;
    const n = f.spoken_suffix;
    // the digits nearest after the field's own cue ("seal number 778201"), else the first long enough
    const free = numbers.map((sp, idx) => ({ sp, idx })).filter(({ sp, idx }) => meaningful(sp) && !usedSpans.has(idx) && sp.digits.replace('.', '').length >= n);
    const hits = isLabelled ? cueHits(f) : [];
    const dist = (sp: NumberSpan) => Math.min(...hits.map((h) => { const d = sp.start - (h.index + h.length); return d >= 0 ? d : 100 - d; }), 1000);
    if (hits.length) free.sort((a, b) => dist(a.sp) - dist(b.sp) || a.sp.start - b.sp.start);
    const spanIdx = free.length ? free[0].idx : -1;
    if (spanIdx >= 0) {
      const sp = numbers[spanIdx];
      usedSpans.add(spanIdx);
      values.push({ field: f.id, value: '*' + sp.digits.replace('.', '').slice(-n), quote: sp.text, span: [sp.start, sp.end] });
    } else if (isLabelled || focusIds.has(f.id)) {
      const shortSpan = numbers.find((sp, idx) => meaningful(sp) && !usedSpans.has(idx));
      if (shortSpan) rejected.push({ field: f.id, reason: 'implausible', quote: shortSpan.text, expected: `${n} digits`, span: [shortSpan.start, shortSpan.end] });
    }
  };

  const doEnum = (f: FieldDef) => {
    const matched = (f.options || []).filter((o) => [o.value, o.label.en, o.label.hi, ...o.synonyms].some((syn) => findPhrase(tokens, syn).length));
    if (matched.length === 1) {
      const o = matched[0];
      const syn = [o.value, o.label.en, o.label.hi, ...o.synonyms].find((x) => findPhrase(tokens, x).length)!;
      values.push({ field: f.id, value: o.value, quote: normalize(syn) });
    } else if (matched.length > 1 && focusIds.has(f.id)) {
      rejected.push({ field: f.id, reason: 'ambiguous', quote: matched.map((m) => m.value).join(' / ') });
    }
  };

  // Booleans come in two kinds: presence ("earth wire hai" / "nahi hai"), where the cue decides,
  // and conditions that list truthy words ("cable kata hai"), which need such a word.
  const boolLabelled = labelled.filter((x) => x.type === 'boolean').map((f) => ({ f, hits: cueHits(f) }));
  const nested = (f: FieldDef, h: Hit) =>
    boolLabelled.some((o) => o.f !== f && o.hits.some((x) => x.length > h.length && x.index <= h.index && x.index + x.length >= h.index + h.length));
  // a word inside another field's cue belongs to that field ("seal tooti" is tampering, not a broken cable)
  const otherCueTokens = (f: FieldDef) => {
    const st = new Set<number>();
    for (const o of labelled) if (o.id !== f.id) for (const h of cueHits(o)) for (let k = h.index; k < h.index + h.length; k++) st.add(k);
    return st;
  };
  const wordNear = (words: string[] | undefined, from: number, to: number, avoid?: Set<number>) => {
    const lo = Math.max(0, from - 4), hi = Math.min(tokens.length, to + 6);
    for (let i = lo; i < hi; i++) {
      if (avoid?.has(i)) continue;
      for (const w of words || []) if (findPhrase(tokens.slice(i, i + tokenize(w).length), w).length) return { w, i };
    }
    return undefined;
  };
  /** The words of one clause around a cue: stops at "aur"/"and", another field's cue or a number said for another field. */
  const inNumber = (i: number) => numbers.some((n) => i >= n.start && i < n.end);
  const clauseQuote = (from: number, to: number, stops: Set<number>) => {
    let lo = Math.max(0, from - 2), hi = Math.min(tokens.length, to + 4);
    for (let i = from - 1; i >= lo; i--) if (CLAUSE_BREAK.includes(tokens[i]) || stops.has(i) || inNumber(i)) { lo = i + 1; break; }
    for (let i = to; i < hi; i++) if (CLAUSE_BREAK.includes(tokens[i]) || stops.has(i) || inNumber(i)) { hi = i; break; }
    return tokens.slice(lo, Math.max(hi, to)).join(' ');
  };
  const doBool = (f: FieldDef, isLabelled: boolean) => {
    const condition = !!(f.truthy && f.truthy.length);
    const stops = cueStartsOf(f);
    let value: boolean | undefined;
    let quote = '';
    let cueIndex: number | undefined;
    let valueWord: string | undefined;
    const hits = isLabelled ? cueHits(f).filter((h) => !nested(f, h)) : [];
    const avoid = otherCueTokens(f);
    if (hits.length) {
      const h = hits[0];
      cueIndex = h.index;
      const t = wordNear(f.truthy, h.index, h.index + h.length, avoid);
      const fl = wordNear(f.falsy, h.index, h.index + h.length, avoid);
      if (t) { value = !(negatedAround(tokens, t.i, t.i + tokenize(t.w).length, stops) || negatedAround(tokens, h.index, h.index + h.length, stops)); valueWord = t.w; }
      else if (fl) { value = false; valueWord = fl.w; }
      else if (!condition) value = !negatedAround(tokens, h.index, h.index + h.length, stops);
      quote = clauseQuote(h.index, Math.max(h.index + h.length, t ? t.i + tokenize(t.w).length : 0, fl ? fl.i + tokenize(fl.w).length : 0), stops);
    } else if (!isLabelled && condition) {
      const t = wordNear(f.truthy, 0, tokens.length, avoid);
      if (t) {
        value = !negatedAround(tokens, t.i, t.i + tokenize(t.w).length, stops);
        quote = t.w;
        valueWord = t.w;
        cueIndex = t.i;
      }
    }
    // A bare "haan" / "nahi" answers the question only when nothing else was named. While a value is
    // being read back it answers the read-back ("is that correct?"), never the field itself: read as
    // the value, "haan" to "cable damage: no" would record damage.
    const boolFocus = unlabelled.filter((x) => x.type === 'boolean');
    if (value === undefined && !isLabelled && labelled.length === 0 && !opts.confirming && boolFocus.length === 1 && (intents.has('yes') || intents.has('no'))) {
      value = intents.has('yes');
      quote = tokens.join(' ');
    }
    if (value !== undefined) values.push({ field: f.id, value, quote, cueIndex, valueWord });
  };

  const run = (f: FieldDef, isLabelled: boolean) => {
    if (has(f.id)) return;
    if (f.type === 'number') doNumber(f, isLabelled);
    else if (f.type === 'id') doId(f, isLabelled);
    else if (f.type === 'enum') doEnum(f);
    else if (f.type === 'boolean') doBool(f, isLabelled);
  };
  // "saat by paanch meter": the sides of an area, in the order people say them (length first)
  const lenF = pack.fields.find((f) => f.dimension === 'length'), widF = pack.fields.find((f) => f.dimension === 'width');
  if (lenF && widF && (focusIds.has(lenF.id) || focusIds.has(widF.id) || labelledIds.has(lenF.id) || labelledIds.has(widF.id))) {
    for (let k = 0; k + 1 < numbers.length; k++) {
      const a = numbers[k], b = numbers[k + 1];
      if (b.start - a.end !== 1 || !BY.has(tokens[a.end]) || usedSpans.has(k) || usedSpans.has(k + 1) || has(lenF.id) || has(widF.id)) continue;
      if (!plausible(lenF, a.value).ok || !plausible(widF, b.value).ok) continue;
      usedSpans.add(k); usedSpans.add(k + 1);
      const quote = tokens.slice(a.start, b.end).join(' ');
      values.push({ field: lenF.id, value: a.value, quote, span: [a.start, a.end] }, { field: widF.id, value: b.value, quote, span: [b.start, b.end] });
    }
  }
  for (const f of labelled) run(f, true);
  for (const f of unlabelled) run(f, false);
  for (const d of deferred) if (!usedSpans.has(d.idx)) rejected.push(d.rej);
  return { tokens, intents, values, rejected, numbers };
}
