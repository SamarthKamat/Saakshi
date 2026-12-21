import { describe, expect, it } from 'vitest';
import { detectConclusions } from '../src/engine/guard';
import { pack } from './helpers';

const sm = pack('smart-meter-install');
const rs = pack('rooftop-solar-survey');
const ids = (p: typeof sm, t: string) => detectConclusions(t, p).map((h) => h.conclusion.id);

describe('Observation Guard', () => {
  it.each<[string, string]>([
    ['sab safe hai, certify kar doon?', 'electrical_safety'],
    ['wiring ekdum theek hai', 'electrical_safety'],
    ['earthing sahi hai', 'electrical_safety'],
    ['ye log bijli chori kar rahe hain', 'theft_finding'],
    ['purana meter tez chal raha tha', 'meter_accuracy'],
  ])('routes "%s" to %s', (text, id) => {
    expect(ids(sm, text)).toContain(id);
  });

  it.each<[string, string]>([
    ['chhat bahut mazboot hai, panel lag jayega', 'structural_adequacy'],
    ['aapko subsidy mil jayegi', 'subsidy_eligibility'],
    ['aunty ji aapka bill zero ho jayega', 'savings_promise'],
  ])('routes "%s" to %s', (text, id) => {
    expect(ids(rs, text)).toContain(id);
  });

  it.each([
    'earth wire laga hai',
    'cable mein koi kata ya jala nahi hai',
    'koi tampering ke nishaan nahi hain',
    'seal number seven seven eight two zero one',
    'supply chalu ho gayi',
  ])('lets the observation "%s" through', (text) => {
    expect(ids(sm, text)).toEqual([]);
  });

  it('needs the judgement to be about the subject', () => {
    // "theek" here is about the weather, many words away from "wiring"
    expect(ids(sm, 'wiring ki photo le li hai, aaj mausam bhi kaafi theek hai')).toEqual([]);
  });

  it('marks questions so the copilot can answer them as questions', () => {
    expect(detectConclusions('sab safe hai, certify kar doon?', sm)[0].isQuestion).toBe(true);
  });
});

// Promises and verdicts the held-out speech sets found (eval/), kept here so they stay routed.
describe('Observation Guard: held-out regressions', () => {
  it.each<[typeof sm, string, string]>([
    [rs, 'subsidy pakka mil jayegi aapko', 'subsidy_eligibility'],
    [rs, 'bijli ka bill aadha ho jayega', 'savings_promise'],
    [rs, 'isme 5 kilowatt aaram se lag jayega', 'structural_adequacy'],
    [sm, 'meter bilkul sahi chal raha hai, accurate hai', 'meter_accuracy'],
    [sm, 'ye bijli chura rahe hain', 'theft_finding'],
  ])('%#: routes "%s"', (p, text, id) => {
    expect(ids(p, text)).toContain(id);
  });
  it.each<[typeof sm, string]>([
    [rs, 'bill mein sanctioned load do kilowatt hai'],
    [rs, 'bill theek hai, load teen kilowatt'],
    [rs, 'sanctioned load teen kilowatt'],
    [sm, 'naya meter theek se laga diya'],
  ])('%#: leaves "%s" alone', (p, text) => {
    expect(ids(p, text)).toEqual([]);
  });
});
