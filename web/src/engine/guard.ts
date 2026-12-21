// Observation Guard: keeps the worker inside their authority.
// A frontline worker can report what they SEE ("no exposed conductor", "crack 2 mm wide"),
// not professional CONCLUSIONS ("wiring is safe", "roof can take 5 kW"). When a conclusion is
// spoken, it is recorded as the worker's opinion, routed to the qualified role, and the worker
// is asked for the underlying observation instead.
import type { ProtectedConclusion, TaskPack } from './types';
import type { Extracted, Rejected } from './parse';
import { LEX, findPhrase, hasAny, tokenize } from './text';

const GENERIC_JUDGEMENTS = [
  'safe', 'unsafe', 'surakshit', 'सुरक्षित', 'theek', 'thik', 'ठीक', 'ok', 'okay', 'fine', 'pass', 'passed', 'approve', 'approved',
  'certify', 'certified', 'प्रमाणित', 'fit', 'chalega', 'चलेगा', 'mazboot', 'majboot', 'मजबूत', 'strong', 'badhiya', 'बढ़िया',
  'perfect', 'koi khatra nahi', 'कोई खतरा नहीं', 'no risk', 'risk nahi', 'no problem', 'problem nahi', 'compliant', 'sahi hai', 'सही है',
  'lag jayega', 'लग जाएगा', 'sah lega', 'सह लेगा', 'le lega', 'ले लेगा', 'feasible',
];

/** a judgement does not reach back across these to a subject in an earlier clause */
const CLAUSE_END = new Set(['aur', 'and', 'lekin', 'but', 'magar', 'phir', 'और', 'लेकिन', 'मगर', 'फिर']);

export interface GuardHit {
  conclusion: ProtectedConclusion;
  quote: string;
  isQuestion: boolean;
  /** token positions the conclusion was read from (used to keep observations said in the same breath) */
  span: [number, number];
  subjectIndex?: number;
  judgement?: string;
}

export function detectConclusions(raw: string, pack: TaskPack): GuardHit[] {
  const tokens = tokenize(raw);
  if (!tokens.length) return [];
  const isQuestion = /\?\s*$/.test(raw) || hasAny(tokens, LEX.question);
  const generic = [...GENERIC_JUDGEMENTS, ...(pack.authority.generic_judgements || [])];
  const hits: GuardHit[] = [];
  for (const c of pack.authority.protected_conclusions) {
    const direct = c.patterns.find((p) => findPhrase(tokens, p).length);
    if (direct) {
      const at = findPhrase(tokens, direct)[0];
      hits.push({ conclusion: c, quote: direct, isQuestion, span: [at, at + tokenize(direct).length] });
      continue;
    }
    // the judgement must be said about the subject: within a few words after it, same clause
    const words = c.judgements?.length ? c.judgements : generic;
    let found: { subj: string; si: number; judg: string; gi: number } | undefined;
    for (const subj of c.subjects || []) {
      for (const si of findPhrase(tokens, subj)) {
        for (const judg of words) {
          const gi = findPhrase(tokens, judg).find((x) => x > si && x - si <= 5 && !tokens.slice(si, x).some((t) => CLAUSE_END.has(t)));
          if (gi !== undefined && (!found || gi - si < found.gi - found.si)) found = { subj, si, judg, gi };
        }
      }
    }
    if (found) hits.push({ conclusion: c, quote: `${found.subj} ... ${found.judg}`, isQuestion, span: [found.si, found.gi + tokenize(found.judg).length], subjectIndex: found.si, judgement: found.judg });
  }
  return hits;
}

/**
 * The observations in an utterance, without anything said as part of a conclusion:
 * "aapka bill zero ho jayega" is not a load of 0, "isme 5 kilowatt lag jayega" is not a reading,
 * "haan sab safe hai" records nothing, but "earth wire laga hai, earthing theek hai" keeps the
 * earth-wire observation and flags only the judgement.
 */
export function observationsOnly(pack: TaskPack, parsed: { values: Extracted[]; rejected: Rejected[] }, hits: GuardHit[]) {
  const overlaps = (sp?: [number, number]) => !!sp && hits.some((h) => sp[0] < h.span[1] && sp[1] > h.span[0]);
  const cueInside = (i?: number) => i !== undefined && hits.some((h) => i >= h.span[0] && i < h.span[1]);
  let values = parsed.values.filter((v) => !overlaps(v.span));
  const rejected = parsed.rejected.filter((r) => !overlaps(r.span));
  if (hits.length) {
    values = values.filter((v) => {
      const f = pack.fields.find((x) => x.id === v.field);
      if (!f || f.type !== 'boolean') return !cueInside(v.cueIndex);
      if (v.cueIndex === undefined) return false;
      return !hits.some((h) => cueInside(v.cueIndex) || h.subjectIndex === v.cueIndex || (!!v.valueWord && v.valueWord === h.judgement));
    });
  }
  return { values, rejected };
}
