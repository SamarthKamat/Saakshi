// Text layer for Hindi / English / code-mixed (Hinglish) speech transcripts.
// Deterministic: no model calls. Handles Devanagari and Latin scripts, Devanagari
// digits, nukta/chandrabindu spelling variants and Indian ways of saying numbers
// ("chaar hazaar paanch sau sattais", "पैंतालीस सौ सत्ताईस", "forty five twenty seven").

const DEV_DIGITS = '०१२३४५६७८९';

/** Canonical form used for all matching. */
export function normalize(input: string): string {
  let t = (input || '').normalize('NFD').normalize('NFC').toLowerCase();
  t = t.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)));
  t = t.replace(/\u093C/g, ''); // nukta: ज़ -> ज, ड़ -> ड
  t = t.replace(/\u0901/g, '\u0902'); // chandrabindu -> anusvara: पाँच -> पांच
  t = t.replace(/\u0911/g, '\u0913').replace(/\u0949/g, '\u094B'); // ऑ -> ओ, ॉ -> ो
  t = t.replace(/(\d),(?=\d{2,3}\b)/g, '$1'); // 4,527 -> 4527 ; 1,00,000 -> 100000
  t = t.replace(/[।॥|,;:!?"“”'‘’()[\]{}<>*#=+~`]/g, ' ');
  t = t.replace(/(?<!\d)\.|\.(?!\d)/g, ' ');
  t = t.replace(/[-_/\\]/g, ' ');
  // split glued numbers and units: 4527kwh -> 4527 kwh, 231v -> 231 v
  t = t.replace(/(\d)([a-z\u0900-\u097F]{2,})/g, '$1 $2');
  return t.replace(/\s+/g, ' ').trim();
}

export function tokenize(input: string): string[] {
  const n = normalize(input);
  return n ? n.split(' ') : [];
}

/** Find a (multi-word) phrase inside a token list. Returns start indices. */
export function findPhrase(tokens: string[], phrase: string): number[] {
  const p = tokenize(phrase);
  if (!p.length) return [];
  const hits: number[] = [];
  for (let i = 0; i + p.length <= tokens.length; i++) {
    let ok = true;
    for (let j = 0; j < p.length; j++) {
      const a = tokens[i + j], b = p[j];
      // allow light inflection on the last token of latin phrases: "seal" ~ "seals"
      if (a !== b && !(j === p.length - 1 && /^[a-z]{4,}$/.test(b) && (a === b + 's' || a === b + 'es'))) { ok = false; break; }
    }
    if (ok) hits.push(i);
  }
  return hits;
}

export function hasAny(tokens: string[], phrases: string[]): boolean {
  return phrases.some((p) => findPhrase(tokens, p).length > 0);
}

export function firstIndexOfAny(tokens: string[], phrases: string[]): number {
  let best = -1;
  for (const p of phrases) {
    for (const i of findPhrase(tokens, p)) if (best < 0 || i < best) best = i;
  }
  return best;
}

export function allIndicesOfAny(tokens: string[], phrases: string[]): { index: number; length: number }[] {
  const out: { index: number; length: number }[] = [];
  for (const p of phrases) {
    const len = tokenize(p).length;
    for (const i of findPhrase(tokens, p)) out.push({ index: i, length: len });
  }
  return out.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------------------
// Number words
// ---------------------------------------------------------------------------

type Grp = 'unit' | 'teen' | 'tens' | 'two';
interface WordNum { v: number; grp: Grp; ambiguous?: boolean }

const WORDS = new Map<string, WordNum>();
function add(v: number, grp: Grp, forms: string, ambiguous = false) {
  for (const f of forms.split(/\s+/).filter(Boolean)) WORDS.set(normalize(f), { v, grp, ambiguous });
}

// English
add(0, 'unit', 'zero');
'one two three four five six seven eight nine'.split(' ').forEach((w, i) => add(i + 1, 'unit', w));
'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').forEach((w, i) => add(10 + i, 'teen', w));
'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => add(20 + 10 * i, 'tens', w));
add(40, 'tens', 'fourty');

// Hindi, Latin script (common romanisations). 'tin' deliberately excluded (= tin roof).
const HI_LATIN: Record<number, string> = {
  0: 'shunya shoonya sunya', 1: 'ek', 2: 'do', 3: 'teen', 4: 'char chaar', 5: 'paanch panch paach',
  6: 'chhah chhe che chah chhai chheh chhah', 7: 'saat', 8: 'aath ath', 9: 'nau', 10: 'das dus',
  11: 'gyarah gyara gyaarah igyarah', 12: 'barah bara baarah baara', 13: 'terah tera', 14: 'chaudah chauda chodah',
  15: 'pandrah pandra pundrah', 16: 'solah sola', 17: 'satrah satra satarah', 18: 'atharah athara attharah atthara',
  19: 'unnis unees unnees unis', 20: 'bees bis', 21: 'ikkis ikkees ikees', 22: 'bais baais baees', 23: 'teis teyis teees',
  24: 'chaubis chaubees chobis', 25: 'pachis pachees pachchis pacchis', 26: 'chhabbis chabbis chhabbees',
  27: 'sattais sattaees sataees sattaais', 28: 'athais atthais athaees atthaees', 29: 'untis untees unatis',
  30: 'tees tis', 31: 'iktis iktees ikattis ikatis', 32: 'battis battees', 33: 'taintis tetis taitees tentis',
  34: 'chautis chontis chautees', 35: 'paintis pentis paitees', 36: 'chhattis chattis chhattees', 37: 'saintis sentis saitees',
  38: 'adtis artis adtees', 39: 'untalis untaalis unchalis', 40: 'chalis chaalis chalees', 41: 'iktalis iktaalis ikatalis',
  42: 'bayalis beyalis byalis', 43: 'taintalis tetalis', 44: 'chavalis chauvalis chawalis', 45: 'paintalis pentalis',
  46: 'chhiyalis chiyalis', 47: 'saintalis sentalis', 48: 'adtalis artalis adtaalis', 49: 'unchas unchaas', 50: 'pachas pachaas',
  51: 'ikyavan ikyaavan ekyavan', 52: 'bavan baavan', 53: 'tirpan trepan tirepan tirapan', 54: 'chauvan chauwan', 55: 'pachpan',
  56: 'chhappan chappan', 57: 'sattavan sataavan', 58: 'atthavan athavan', 59: 'unsath unsaath', 61: 'iksath iksaath',
  62: 'basath baasath', 63: 'tirsath tirsaath', 64: 'chausath chausaath chonsath', 65: 'painsath pensath',
  66: 'chhiyasath chiyasath', 67: 'sadsath sarsath', 68: 'adsath arsath', 69: 'unhattar unhatar', 70: 'sattar',
  71: 'ikhattar ikahattar', 72: 'bahattar bahatar', 73: 'tihattar tihatar', 74: 'chauhattar', 75: 'pachhattar pachattar',
  76: 'chhihattar chihattar', 77: 'sathattar satattar sathatar', 78: 'athattar athhattar', 79: 'unnasi unasi unyasi',
  80: 'assi asi', 81: 'ikyasi ikkyasi', 82: 'bayasi byasi', 83: 'tirasi', 84: 'chaurasi', 85: 'pachasi pachaasi',
  86: 'chhiyasi chiyasi', 87: 'sattasi satasi', 88: 'atthasi athasi', 89: 'navasi nawasi', 90: 'nabbe nabe',
  91: 'ikyanve ikyanbe', 92: 'banve baanve banbe', 93: 'tiranve tiranbe', 94: 'chauranve chauranbe', 95: 'pachanve pachanbe',
  96: 'chhiyanve chiyanve', 97: 'sattanve sattanbe', 98: 'atthanve athanve', 99: 'ninyanve ninyanbe ninanve',
};
// Hindi, Devanagari
const HI_DEV: Record<number, string> = {
  0: 'शून्य ज़ीरो जीरो', 1: 'एक', 2: 'दो', 3: 'तीन', 4: 'चार', 5: 'पांच पाँच', 6: 'छह छः छे छै', 7: 'सात', 8: 'आठ', 9: 'नौ',
  10: 'दस', 11: 'ग्यारह', 12: 'बारह', 13: 'तेरह', 14: 'चौदह', 15: 'पंद्रह पन्द्रह', 16: 'सोलह', 17: 'सत्रह', 18: 'अठारह',
  19: 'उन्नीस', 20: 'बीस', 21: 'इक्कीस इक्किस', 22: 'बाईस बाइस', 23: 'तेईस तेइस', 24: 'चौबीस', 25: 'पच्चीस', 26: 'छब्बीस', 27: 'सत्ताईस सत्ताइस सताईस सताइस',
  28: 'अट्ठाईस अठाईस अट्ठाइस अठाइस', 29: 'उनतीस उन्तीस', 30: 'तीस', 31: 'इकतीस इकत्तीस', 32: 'बत्तीस', 33: 'तैंतीस तेतीस', 34: 'चौंतीस चौतीस',
  35: 'पैंतीस', 36: 'छत्तीस', 37: 'सैंतीस', 38: 'अड़तीस', 39: 'उनतालीस उन्तालीस', 40: 'चालीस', 41: 'इकतालीस', 42: 'बयालीस',
  43: 'तैंतालीस तेंतालीस', 44: 'चवालीस चौवालीस', 45: 'पैंतालीस', 46: 'छियालीस', 47: 'सैंतालीस', 48: 'अड़तालीस', 49: 'उनचास',
  50: 'पचास', 51: 'इक्यावन', 52: 'बावन', 53: 'तिरपन तिरेपन', 54: 'चौवन चव्वन', 55: 'पचपन', 56: 'छप्पन', 57: 'सत्तावन',
  58: 'अट्ठावन', 59: 'उनसठ', 60: 'साठ', 61: 'इकसठ', 62: 'बासठ', 63: 'तिरसठ तिरेसठ', 64: 'चौंसठ', 65: 'पैंसठ', 66: 'छियासठ',
  67: 'सड़सठ सरसठ', 68: 'अड़सठ', 69: 'उनहत्तर', 70: 'सत्तर', 71: 'इकहत्तर', 72: 'बहत्तर', 73: 'तिहत्तर', 74: 'चौहत्तर',
  75: 'पचहत्तर', 76: 'छिहत्तर', 77: 'सतहत्तर', 78: 'अठहत्तर', 79: 'उन्यासी उनासी उनयासी', 80: 'अस्सी', 81: 'इक्यासी',
  82: 'बयासी', 83: 'तिरासी', 84: 'चौरासी', 85: 'पचासी', 86: 'छियासी', 87: 'सत्तासी', 88: 'अट्ठासी', 89: 'नवासी', 90: 'नब्बे',
  91: 'इक्यानबे इक्यानवे', 92: 'बानबे बानवे', 93: 'तिरानबे तिरानवे', 94: 'चौरानबे चौरानवे', 95: 'पचानबे पचानवे',
  96: 'छियानबे छियानवे', 97: 'सत्तानबे सत्तानवे', 98: 'अट्ठानबे अट्ठानवे', 99: 'निन्यानबे निन्यानवे',
};
for (const [k, forms] of Object.entries(HI_LATIN)) add(+k, +k < 10 ? 'unit' : 'two', forms);
for (const [k, forms] of Object.entries(HI_DEV)) add(+k, +k < 10 ? 'unit' : 'two', forms);
// Ambiguous everyday words: 'do' (= give), 'ek' (= a/an), 'saath'/'sath' (= with)
add(2, 'unit', 'do दो', true);
add(1, 'unit', 'ek एक', true);
add(60, 'two', 'saath sath', true);

// Romanised Hindi has no fixed spelling ("baawan", "bavan", "bawan"): a loose key folds doubled
// vowels and w/v so any of them finds the number. Keys that would collide are dropped, and
// 'tin' (teen folded) stays out because a tin roof is not the number 3.
const roman = (t: string) => t.replace(/w/g, 'v').replace(/aa+/g, 'a').replace(/ee+|ii+/g, 'i').replace(/oo+|uu+/g, 'u').replace(/h(?=[aeiou]?$)/, '');
const FUZZY = new Map<string, WordNum | null>();
for (const [k, w] of WORDS) {
  if (!/^[a-z]+$/.test(k)) continue;
  const r = roman(k);
  const prev = FUZZY.get(r);
  if (prev === undefined) FUZZY.set(r, w);
  else if (prev && prev.v !== w.v) FUZZY.set(r, null);
}
FUZZY.delete('tin');
function lookupWord(tok: string): WordNum | undefined {
  const w = WORDS.get(tok);
  if (w) return w;
  if (!/^[a-z]{3,}$/.test(tok)) return undefined;
  return FUZZY.get(roman(tok)) ?? undefined;
}

const MULT = new Map<string, number>();
for (const f of 'sau सौ hundred'.split(' ')) MULT.set(normalize(f), 100);
for (const f of 'hazaar hazar hajar hajaar हज़ार हजार thousand'.split(' ')) MULT.set(normalize(f), 1000);
for (const f of 'lakh lac laakh lakhs लाख'.split(' ')) MULT.set(normalize(f), 100000);
for (const f of 'crore karod करोड़ करोड'.split(' ')) MULT.set(normalize(f), 10000000);

const POINT = new Set(['point', 'पोइंट', 'पॉइंट', 'दशमलव', 'dashamlav', 'decimal'].map(normalize));
const REP = new Map<string, number>([['double', 2], ['डबल', 2], ['triple', 3], ['ट्रिपल', 3]].map(([k, v]) => [normalize(k as string), v as number]));
const FRAC = new Map<string, string>([
  ['saade', 'half'], ['sade', 'half'], ['saadhe', 'half'], ['साढ़े', 'half'], ['साढे', 'half'],
  ['dedh', 'one_half'], ['dedh', 'one_half'], ['डेढ़', 'one_half'], ['डेढ', 'one_half'],
  ['dhai', 'two_half'], ['dhaai', 'two_half'], ['ढाई', 'two_half'],
  ['sava', 'quarter'], ['savaa', 'quarter'], ['सवा', 'quarter'],
  ['paune', 'minus_quarter'], ['pone', 'minus_quarter'], ['पौने', 'minus_quarter'],
].map(([k, v]) => [normalize(k), v]));
const JOIN = new Set(['and', 'aur', 'और', 'or']);

type NumTok =
  | { k: 'd'; v: number; s: string; i: number }
  | { k: 'n'; v: number; grp: Grp; amb: boolean; i: number }
  | { k: 'm'; v: number; i: number }
  | { k: 'pt'; i: number }
  | { k: 'rep'; v: number; i: number }
  | { k: 'fr'; v: string; i: number }
  | { k: 'and'; i: number };

function classify(tok: string, i: number): NumTok | null {
  if (/^\d+(\.\d+)?$/.test(tok)) return { k: 'd', v: parseFloat(tok), s: tok, i };
  const w = lookupWord(tok);
  if (w) return { k: 'n', v: w.v, grp: w.grp, amb: !!w.ambiguous, i };
  const m = MULT.get(tok);
  if (m) return { k: 'm', v: m, i };
  if (POINT.has(tok)) return { k: 'pt', i };
  const r = REP.get(tok);
  if (r) return { k: 'rep', v: r, i };
  const f = FRAC.get(tok);
  if (f) return { k: 'fr', v: f, i };
  if (JOIN.has(tok)) return { k: 'and', i };
  return null;
}

export interface NumberSpan {
  value: number;
  /** digit string as spoken (keeps leading zeros of digit-by-digit sequences) */
  digits: string;
  start: number; // token index (inclusive)
  end: number; // token index (exclusive)
  text: string;
  ambiguousOnly: boolean;
}

function digitStr(t: NumTok): string {
  if (t.k === 'd') return t.s;
  if (t.k === 'n') return String(t.v);
  return '';
}

function evalInt(toks: NumTok[]): { value: number; digits: string } | null {
  const vals = toks.filter((t) => t.k !== 'and');
  if (!vals.length) return null;
  let fracMode: string | null = null;
  const hasMult = vals.some((t) => t.k === 'm');
  if (hasMult || vals.some((t) => t.k === 'fr')) {
    let total = 0, cur = 0, lastTens = false, any = false;
    const applyFrac = (x: number) => {
      if (!fracMode) return x;
      const r = fracMode === 'half' ? x + 0.5 : fracMode === 'quarter' ? x + 0.25 : fracMode === 'minus_quarter' ? x - 0.25 : x;
      fracMode = null;
      return r;
    };
    for (const t of vals) {
      if (t.k === 'fr') {
        if (t.v === 'one_half') { cur = 1.5; any = true; lastTens = false; }
        else if (t.v === 'two_half') { cur = 2.5; any = true; lastTens = false; }
        else fracMode = t.v;
        continue;
      }
      if (t.k === 'n' || t.k === 'd') {
        const v = t.v;
        any = true;
        if (cur === 0) cur = applyFrac(v);
        else if (lastTens && v < 10) cur += v;
        else if (cur >= 100 && cur % 100 === 0 && v < 100) cur += v;
        else cur = parseFloat(String(cur) + digitStr(t)); // unexpected adjacency: concatenate
        lastTens = t.k === 'n' && t.grp === 'tens';
        continue;
      }
      if (t.k === 'm') {
        any = true;
        if (t.v === 100) cur = (cur || 1) * 100;
        else { total += (cur || 1) * t.v; cur = 0; }
        lastTens = false;
        continue;
      }
    }
    if (!any) return null;
    const value = total + cur;
    return { value, digits: String(value) };
  }
  // No multipliers: either a single number, tens+unit, or a digit / pair sequence to concatenate.
  const atoms: string[] = [];
  for (let i = 0; i < vals.length; i++) {
    const t = vals[i];
    if (t.k === 'rep') {
      const nx = vals[i + 1];
      if (nx && (nx.k === 'n' || nx.k === 'd')) { atoms.push(digitStr(nx).repeat(t.v)); i++; }
      continue;
    }
    if (t.k === 'n' && t.grp === 'tens') {
      const nx = vals[i + 1];
      if (nx && nx.k === 'n' && nx.grp === 'unit' && nx.v > 0) { atoms.push(String(t.v + nx.v)); i++; continue; }
      atoms.push(String(t.v));
      continue;
    }
    if (t.k === 'n' || t.k === 'd') atoms.push(digitStr(t));
  }
  if (!atoms.length) return null;
  const digits = atoms.join('');
  return { value: parseFloat(digits), digits };
}

/** Extract every number said in a transcript. */
export function extractNumbers(input: string | string[]): NumberSpan[] {
  const tokens = Array.isArray(input) ? input : tokenize(input);
  const spans: NumberSpan[] = [];
  let i = 0;
  while (i < tokens.length) {
    const c = classify(tokens[i], i);
    // "point two" with no whole part is 0.2, as people say it off a display
    const nextIsDigit = () => { const n = i + 1 < tokens.length ? classify(tokens[i + 1], i + 1) : null; return !!n && (n.k === 'n' || n.k === 'd'); };
    if (!c || c.k === 'and' || (c.k === 'pt' && !nextIsDigit())) { i++; continue; }
    const group: NumTok[] = [c];
    let j = i + 1;
    while (j < tokens.length) {
      const n = classify(tokens[j], j);
      if (!n) break;
      if (n.k === 'and') {
        const nn = j + 1 < tokens.length ? classify(tokens[j + 1], j + 1) : null;
        if (!nn || nn.k === 'and' || nn.k === 'pt') break;
        // "char sau aur bees" ok; but "231 volt aur 4527" never reaches here (volt breaks span)
        group.push(n);
        j++;
        continue;
      }
      // a digit token directly after a word-number usually starts a new number (e.g. "ek 4527")
      const prev = group[group.length - 1];
      if (n.k === 'd' && prev.k === 'n' && prev.amb) break;
      group.push(n);
      j++;
    }
    // split at the decimal point
    const pIdx = group.findIndex((t) => t.k === 'pt');
    let res: { value: number; digits: string } | null;
    if (pIdx >= 0) {
      const left = pIdx === 0 ? { value: 0, digits: '0' } : evalInt(group.slice(0, pIdx));
      const fracDigits = group.slice(pIdx + 1).map(digitStr).join('');
      res = left ? { value: parseFloat(`${left.value}.${fracDigits || '0'}`), digits: `${left.digits}.${fracDigits}` } : null;
    } else res = evalInt(group);
    if (res && Number.isFinite(res.value)) {
      const numericToks = group.filter((t) => t.k === 'n' || t.k === 'd' || t.k === 'm' || t.k === 'fr');
      const ambiguousOnly = numericToks.length === 1 && numericToks[0].k === 'n' && numericToks[0].amb;
      spans.push({ value: res.value, digits: res.digits, start: i, end: j, text: tokens.slice(i, j).join(' '), ambiguousOnly });
    }
    i = j;
  }
  return spans;
}

// ---------------------------------------------------------------------------
// Spelled-out identifiers: "S M 2 4 A zero one nine two three three"
// ---------------------------------------------------------------------------
const LETTERS: Record<string, string> = {};
const LETTER_NAMES: [string, string][] = [
  ['a', 'a ay ए'], ['b', 'b bee bi बी'], ['c', 'c see si सी'], ['d', 'd dee di डी'], ['e', 'e ee ई'], ['f', 'f ef eff एफ'],
  ['g', 'g gee ji जी'], ['h', 'h aitch edge एच'], ['i', 'i eye आई'], ['j', 'j jay जे'], ['k', 'k kay के'], ['l', 'l el एल'],
  ['m', 'm em एम'], ['n', 'n en एन'], ['o', 'o ओ'], ['p', 'p pee pi पी'], ['q', 'q queue क्यू'], ['r', 'r ar aar आर'],
  ['s', 's es ess एस'], ['t', 't tee ti टी'], ['u', 'u you यू'], ['v', 'v vee vi वी'], ['w', 'w डब्ल्यू'], ['x', 'x ex एक्स'],
  ['y', 'y why वाई'], ['z', 'z zed zee जेड'],
];
for (const [l, forms] of LETTER_NAMES) for (const f of forms.split(' ')) LETTERS[normalize(f)] = l;

/** Build an alphanumeric string from spelled tokens, e.g. for serials and seal numbers. */
export function spellAlnum(input: string): string {
  const tokens = tokenize(input);
  let out = '';
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (/^[a-z0-9]+$/.test(t) && /\d/.test(t)) { out += t; continue; } // glued chunk like sm24a019233
    // short letter groups next to digits are prefixes: "SM 24 A 019233", "SL 778201"
    if (/^[a-z]{2,3}$/.test(t) && !WORDS.get(t) && (/\d/.test(tokens[i + 1] || '') || /\d/.test(tokens[i - 1] || ''))) { out += t; continue; }
    const rep = REP.get(t);
    if (rep) {
      const nx = tokens[i + 1];
      const w = nx ? WORDS.get(nx) : undefined;
      if (nx && /^\d$/.test(nx)) { out += nx.repeat(rep); i++; continue; }
      if (w && w.v < 10) { out += String(w.v).repeat(rep); i++; continue; }
      if (nx && LETTERS[nx]) { out += LETTERS[nx].repeat(rep); i++; continue; }
      continue;
    }
    const w = WORDS.get(t);
    if (w && !(t.length <= 2 && LETTERS[t] && !/^\d$/.test(t))) { out += String(w.v); continue; }
    if (LETTERS[t]) { out += LETTERS[t]; continue; }
    if (/^\d+$/.test(t)) { out += t; continue; }
  }
  return out.toUpperCase();
}

// ---------------------------------------------------------------------------
// Small generic lexicons (domain-independent). Task packs add domain terms.
// ---------------------------------------------------------------------------
export const LEX = {
  yes: ['haan', 'han', 'ha', 'haa', 'yes', 'yeah', 'yep', 'ji', 'jee', 'ji haan', 'sahi', 'sahi hai', 'correct', 'right', 'bilkul', 'theek hai', 'thik hai', 'ok', 'okay', 'confirm', 'हां', 'हाँ', 'जी', 'जी हां', 'सही', 'सही है', 'बिल्कुल', 'ठीक है', 'हा'],
  no: ['nahi', 'nahin', 'nai', 'no', 'nope', 'galat', 'wrong', 'incorrect', 'नहीं', 'नही', 'ना', 'गलत', 'न'],
  negation: ['nahi', 'nahin', 'nai', 'na', 'no', 'not', 'nahi hai', 'missing', 'absent', 'gayab', 'nil', 'without', 'bina', 'none', 'nahi mila', 'nahi laga', 'नहीं', 'नही', 'ना', 'न', 'गायब', 'बिना', 'नदारद', 'never', 'koi nahi', 'कोई नहीं'],
  correction: ['sorry', 'galti', 'galti se', 'maaf', 'correction', 'nahi nahi', 'i mean', 'matlab', 'actually', 'sudhar', 'गलती', 'माफ', 'माफ़', 'सॉरी', 'सोरी', 'मतलब', 'नहीं नहीं'],
  repeat: ['repeat', 'dobara', 'phir se', 'fir se', 'kya bola', 'samjha nahi', 'again', 'दोबारा', 'फिर से', 'क्या बोला', 'समझ नहीं'],
  help: ['help', 'madad', 'kya karna hai', 'मदद', 'क्या करना है'],
  skip: ['skip', 'baad mein', 'baad me', 'later', 'chhodo', 'बाद में', 'छोड़ो', 'छोडो'],
  back: ['back', 'peeche', 'pichhe', 'previous', 'पीछे'],
  next: ['next', 'aage', 'aage badho', 'agla', 'ho gaya', 'done', 'आगे', 'अगला', 'हो गया'],
  finish: ['finish', 'khatam', 'complete karo', 'submit', 'jama karo', 'site chhod', 'nikal raha', 'nikal rahe', 'leaving site', 'ख़त्म', 'खत्म', 'सबमिट', 'जमा करो', 'निकल रहा', 'निकल रहे'],
  keypad: ['keypad', 'number pad', 'type karunga', 'type karna', 'टाइप'],
  photo: ['photo', 'camera', 'tasveer', 'pic', 'फोटो', 'फ़ोटो', 'कैमरा', 'तस्वीर'],
  escalate: ['supervisor', 'engineer ko', 'escalate', 'expert', 'senior', 'सुपरवाइजर', 'इंजीनियर'],
  english: ['english', 'angrezi', 'अंग्रेजी', 'इंग्लिश'],
  hindi: ['hindi', 'हिंदी', 'हिन्दी'],
  question: ['kya', 'kyaa', 'kaise', 'kyun', 'should', 'can i', 'is it', 'will it', 'क्या', 'कैसे', 'चलेगा क्या', 'हो जाएगा क्या'],
};
