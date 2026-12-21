// Claude inside the witness rule: what Claude finds in a worker's words is only read back for a yes,
// photo readings keep the name of the reader that made them, and the citations in a review answer
// are checked against the record before they are shown. No network: Claude's answers are fixed here.
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analysis';
import { auditFor } from '../src/engine/dossier';
import { tr } from '../src/engine/i18n';
import { applyEvent, replay } from '../src/engine/session';
import type { EvidenceReq, SessionEvent, SessionState, TaskPack, VisionResult } from '../src/engine/types';
import type { DemoScript, DemoStep } from '../src/demo/scripts';
import { playScript, type PhotoFn } from '../src/demo/runner';
import { readOnDevice } from '../src/vision/ondevice';
import { mergeVision, needsClaude, type ClaudePhotoAnswer } from '../src/vision/merge';
import { answerBlocks, citeLookup, dossierForClaude, segments, withoutOpenCite } from '../src/ui/ask';
import { fixture, pack } from './helpers';

const sm = pack('smart-meter-install');
const BY = 'claude-test-model';
const req = (p: TaskPack, id: string) => p.evidence.find((e) => e.id === id)!;

function visit(p: TaskPack) {
  let at = Date.UTC(2026, 11, 20, 5, 30);
  const events: SessionEvent[] = [{ t: 'start', at, sessionId: 'S-claude', worker: { id: 'T-1', name: 'Test' }, lang: 'en' }];
  let s: SessionState = applyEvent(p, null, events[0]);
  const apply = (e: SessionEvent) => { events.push(e); s = applyEvent(p, s, e); };
  return {
    events,
    get s() { return s; },
    goto: (stepId: string) => apply({ t: 'goto', at: (at += 1000), stepId }),
    say: (text: string, asrConfidence = 0.9) => { apply({ t: 'utterance', at: (at += 1000), text, source: 'voice', asrConfidence }); return s.turns[s.turns.length - 1].id; },
    interpret: (turn: string, values: { field: string; value: string; quote?: string }[]) =>
      apply({ t: 'interpret', at: (at += 1000), turn, by: BY, values: values.map((v) => ({ quote: '', ...v })) }),
    last: () => { const m = [...s.messages].reverse().find((x) => x.role === 'copilot')!; return { ...m, en: tr(m.text, 'en') }; },
    claims: (field: string) => s.claims.filter((c) => c.field === field),
  };
}

/** a worker on the final-reading step says something the rule-based parser cannot read */
function unclearReading() {
  const v = visit(sm);
  v.goto('final_reading');
  const turn = v.say('display pe jo likha hai wahi samjho');
  return { v, turn };
}

describe('Claude reading a worker\'s words', () => {
  it('starts only where the rule-based parser gave up', () => {
    const { v } = unclearReading();
    expect(v.last().kind).toBe('error');
    expect(v.last().meta).toMatchObject({ notUnderstood: true });
    expect(v.claims('old_reading')).toEqual([]);
  });

  it('reads a found value back and counts it only after the worker says yes', () => {
    const { v, turn } = unclearReading();
    v.interpret(turn, [{ field: 'old_reading', value: '4527', quote: 'chaar hazaar paanch sau sattaais' }]);
    const [c] = v.claims('old_reading');
    expect(c).toMatchObject({ value: 4527, source: 'voice', status: 'pending_confirmation', note: `interpreted by ${BY}`, quote: 'chaar hazaar paanch sau sattaais' });
    expect(c.confidence).toBeLessThanOrEqual(0.7);
    expect(v.s.pending).toMatchObject({ kind: 'confirm', field: 'old_reading', claimId: c.id });
    expect(v.last()).toMatchObject({ kind: 'confirm', meta: { field: 'old_reading', by: BY } });
    expect(v.last().en).toMatch(/^Claude understood/);
    expect(analyze(sm, v.s).fields.old_reading.status).toBe('pending_confirmation');

    v.say('haan');
    expect(v.claims('old_reading')[0].status).toBe('active');
    expect(v.s.pending).toBeUndefined();
    const st = analyze(sm, v.s).fields.old_reading;
    expect(st.value).toBe(4527);
    expect(st.status).toBe('single_source'); // the worker's word alone: the display photo is still owed
  });

  it('throws the value away when the worker says no, and asks again', () => {
    const { v, turn } = unclearReading();
    v.interpret(turn, [{ field: 'old_reading', value: '4527' }]);
    v.say('nahi');
    expect(v.claims('old_reading')[0].status).toBe('rejected');
    expect(v.last().kind).toBe('confirm');
    expect(analyze(sm, v.s).fields.old_reading.value).toBeUndefined();
  });

  it('takes "haan" to a yes/no read-back as "that is right", whatever the value', () => {
    const v = visit(sm);
    v.goto('site_observations');
    const turn = v.say('sab kuch saaf suthra hai, taar pe koi nishaan nahi, hara peela taar bolt se kasa hua hai, seal bhi salamat hai');
    expect(v.last().meta).toMatchObject({ notUnderstood: true });
    v.interpret(turn, [
      { field: 'cable_damage', value: 'false', quote: 'taar pe koi nishaan nahi' },
      { field: 'earth_wire_present', value: 'true', quote: 'hara peela taar bolt se kasa hua hai' },
      { field: 'tamper_signs', value: 'false', quote: 'seal bhi salamat hai' },
    ]);
    for (let i = 0; i < 3; i++) {
      expect(v.last().en).toMatch(/^Claude understood .+: (yes|no)\. Is that correct\?/);
      v.say('haan');
    }
    const a = analyze(sm, v.s).fields;
    expect([a.cable_damage.value, a.earth_wire_present.value, a.tamper_signs.value]).toEqual([false, true, false]);
    expect(v.s.claims.map((c) => c.status)).toEqual(['active', 'active', 'active']);
    // "haan" read as the value would have reported a damaged cable and tampering
    expect(v.s.escalations.filter((e) => e.status === 'open')).toEqual([]);
  });

  it('takes "nahi" to a yes/no read-back as "that is wrong", and records nothing', () => {
    const v = visit(sm);
    v.goto('site_observations');
    const turn = v.say('hara peela taar bolt se kasa hua hai');
    v.interpret(turn, [{ field: 'earth_wire_present', value: 'true' }]);
    v.say('nahi');
    expect(v.claims('earth_wire_present').map((c) => c.status)).toEqual(['rejected']);
    expect(analyze(sm, v.s).fields.earth_wire_present.value).toBeUndefined();
    expect(v.last().en).toBe('OK. Please say the earth wire connected again.');
  });

  it('asks again in Claude\'s words when the read-back goes unanswered', () => {
    const { v, turn } = unclearReading();
    v.interpret(turn, [{ field: 'old_reading', value: '4527' }]);
    v.say('ek minute ruko');
    expect(v.last()).toMatchObject({ kind: 'confirm', meta: { by: BY } });
    expect(v.last().en).toMatch(/^Claude understood/);
  });

  it('drops values outside the field\'s limits and fields the pack does not have, and says when nothing is left', () => {
    const { v, turn } = unclearReading();
    v.interpret(turn, [{ field: 'old_reading', value: '4500000' }, { field: 'not_a_field', value: '12' }, { field: 'old_reading', value: 'about four thousand' }]);
    expect(v.s.claims).toEqual([]);
    expect(v.s.pending).toBeUndefined();
    expect(v.last()).toMatchObject({ kind: 'info', meta: { by: BY } });
    expect(v.last().en).toMatch(/^Claude could not find a value/);
  });

  it('does not ask twice about a value the worker already gave', () => {
    const v = visit(sm);
    v.goto('final_reading');
    v.say('chaar paanch do saat');
    const before = v.claims('old_reading').length;
    expect(before).toBe(1);
    const turn = v.say('display pe jo likha hai wahi samjho');
    v.interpret(turn, [{ field: 'old_reading', value: '4527' }]);
    expect(v.claims('old_reading')).toHaveLength(before);
  });

  it('ignores an interpretation of a turn that does not exist', () => {
    const { v } = unclearReading();
    const before = JSON.stringify(v.s);
    v.interpret('t-404', [{ field: 'old_reading', value: '4527' }]);
    expect(JSON.stringify(v.s)).toBe(before);
  });

  it('keeps the interpretation in the audit chain and replays to the same state', () => {
    const { v, turn } = unclearReading();
    v.interpret(turn, [{ field: 'old_reading', value: '4527' }]);
    v.say('haan');
    expect(auditFor(v.events)).toHaveLength(v.events.length);
    expect(v.events.some((e) => e.t === 'interpret')).toBe(true);
    expect(replay(sm, v.events)).toEqual(v.s);
  });
});

// ---------------------------------------------------------------------------

const device = (readings: VisionResult['readings'] = []): VisionResult => ({ provider: 'on-device', model: 'zxing + seven-segment', legible: readings.length > 0, subject_matches: true, readings, checks: [], latency_ms: 40 });
const claude = (over: Partial<ClaudePhotoAnswer> = {}): ClaudePhotoAnswer => ({
  subject_matches: true, subject_note: '', legible: true, readings: [], checks: [], issues: [], model: BY, ms: 2100, ...over,
});

describe('two photo readers, one result', () => {
  const display = req(sm, 'old_meter_display');
  const board = req(sm, 'meter_board');

  it('calls Claude only when the device could not read every field, or the photo has yes/no checks', () => {
    expect(needsClaude(device([{ field: 'old_reading', value: '4527', confidence: 0.93 }]), display)).toBe(false);
    expect(needsClaude(device([{ field: 'old_reading', value: '4527', confidence: 0.3 }]), display)).toBe(true);
    expect(needsClaude(device([{ field: 'old_reading', value: null, confidence: 0 }]), display)).toBe(true);
    expect(needsClaude(device(), display)).toBe(true);
    expect(needsClaude(device(), board)).toBe(true);
    expect(needsClaude(device(), req(sm, 'consumer_ack'))).toBe(false);
  });

  it('keeps the device reading when it has one, and writes down a disagreement', () => {
    const r = mergeVision(
      device([{ field: 'old_reading', value: '4527', confidence: 0.93, seen_text: '04527' }]),
      claude({ readings: [{ field: 'old_reading', value: '4521', confidence: 0.8, seen_text: '04521' }] }),
      display,
    );
    expect(r.readings).toEqual([{ field: 'old_reading', value: '4527', confidence: 0.93, seen_text: '04527', by: 'on-device' }]);
    expect(r.issues).toContain('old_reading: Claude read "4521", the on-device reader read "4527"');
    expect(r.provider).toBe('on-device + claude');
    expect(r.latency_ms).toBe(2140);
  });

  it('does not call it a disagreement when only leading zeros, spaces or commas differ', () => {
    const r = mergeVision(device([{ field: 'old_reading', value: '4527', confidence: 0.93 }]), claude({ readings: [{ field: 'old_reading', value: '0 4,527', confidence: 0.8, seen_text: '' }] }), display);
    expect(r.issues).toEqual([]);
  });

  it('uses Claude\'s reading where the device had none, and names Claude as the reader', () => {
    const r = mergeVision(device(), claude({ readings: [{ field: 'old_reading', value: '4527', confidence: 0.82, seen_text: '04527 kWh' }] }), display);
    expect(r.readings).toEqual([{ field: 'old_reading', value: '4527', confidence: 0.82, seen_text: 'Claude saw "04527 kWh"', by: BY }]);
    expect(r.legible).toBe(true);
  });

  it('reports a photo as unreadable when neither reader could read it', () => {
    const r = mergeVision(device(), claude({ legible: false, readings: [{ field: 'old_reading', value: null, confidence: 0, seen_text: '' }] }), display);
    expect(r.readings).toEqual([]);
    expect(r.legible).toBe(false);
  });

  it('takes only the checks the pack asked for', () => {
    const r = mergeVision(device(), claude({ checks: [
      { id: 'cable_damage_visible', result: 'no', note: 'insulation intact' },
      { id: 'earth_wire_visible', result: 'unclear', note: '' },
      { id: 'invented_check', result: 'yes', note: '' },
    ] }), board);
    expect(r.checks).toEqual([
      { id: 'cable_damage_visible', result: 'no', note: 'insulation intact', by: BY },
      { id: 'earth_wire_visible', result: 'unclear', note: undefined, by: BY },
    ]);
  });

  it('trusts a decoded code over Claude on whether the photo shows the right thing', () => {
    const label = req(sm, 'old_meter_label');
    const off = mergeVision(device(), claude({ subject_matches: false, subject_note: 'This is a photo of a ceiling fan.' }), label);
    expect(off.subject_matches).toBe(false);
    expect(off.issues).toContain('Claude: This is a photo of a ceiling fan.');
    const coded = mergeVision(device([{ field: 'old_meter_serial', value: 'EM418762', confidence: 0.99, seen_text: 'CODE128 EM418762' }]), claude({ subject_matches: false }), label);
    expect(coded.subject_matches).toBe(true);
  });
});

describe('a site visit with Claude reading the photos', () => {
  const cap = { en: '', hi: '' };
  const say = (text: string): DemoStep => ({ kind: 'say', text, conf: 0.86, caption: cap });
  const photo = (name: string, reqId: string): DemoStep => ({ kind: 'photo', fixture: name, req: reqId, caption: cap });
  const answers: Record<string, ClaudePhotoAnswer> = {
    meter_board: claude({ checks: [{ id: 'cable_damage_visible', result: 'no', note: '' }, { id: 'earth_wire_visible', result: 'yes', note: 'green lead at the board' }] }),
  };
  // the device reads what it can, as in the field; Claude answers only for photos that still need it
  const withClaude: PhotoFn = async (name, r: EvidenceReq) => {
    const f = fixture(name);
    return {
      sha256: f.sha256, dhash: f.dhash, quality: f.quality,
      read: () => {
        const d = readOnDevice(f.gray, r, sm);
        return needsClaude(d, r) && answers[r.id] ? mergeVision(d, answers[r.id], r) : d;
      },
    };
  };

  it('turns Claude\'s yes/no checks into photo witnesses that corroborate the worker', async () => {
    const script: DemoScript = {
      id: 'claude-board', packId: sm.id, title: cap, summary: cap, worker: { id: 'T-1', name: 'Test' }, lang: 'hi',
      steps: [
        photo('sm_old_label.jpg', 'old_meter_label'), say('purane meter ka number aath saat chhe do'),
        photo('sm_old_display.jpg', 'old_meter_display'), say('chaar paanch do saat'),
        say('earth wire laga hai, cable theek hai, koi tampering nahi'), photo('sm_meter_board.jpg', 'meter_board'),
      ],
    };
    const p = await playScript(sm, script, withClaude);
    const a = analyze(sm, p.state);
    expect(a.fields.cable_damage).toMatchObject({ value: false, status: 'corroborated' });
    expect(a.fields.earth_wire_present).toMatchObject({ value: true, status: 'corroborated' });
    const board = p.state.evidence.find((e) => e.reqId === 'meter_board')!;
    expect(board.vision?.provider).toBe('on-device + claude');
    expect(board.vision?.checks.every((c) => c.by === BY)).toBe(true);
    // the barcode and the display were read on the device: Claude was never asked about them
    const label = p.state.evidence.find((e) => e.reqId === 'old_meter_label')!;
    expect(label.vision?.provider).toBe('on-device');
  }, 30_000);
});

// ---------------------------------------------------------------------------

describe('citations in Claude\'s review answers', () => {
  const s = {
    evidence: [{ id: 'e1', reqId: 'old_meter_display', status: 'accepted' }],
    escalations: [{ id: 'x1', title: { en: 'Safety opinion from the worker', hi: 'कर्मचारी की सुरक्षा राय' } }],
    conflicts: [{ id: 'k1', field: 'old_reading' }],
  } as unknown as SessionState;
  const cite = citeLookup(sm, s, 'en');
  const rule = sm.rules[0];

  it('resolves each kind of citation to what the record calls it', () => {
    expect(cite('field', 'old_reading')).toMatchObject({ known: true, label: sm.fields.find((f) => f.id === 'old_reading')!.label.en });
    expect(cite('rule', rule.id)).toMatchObject({ known: true, label: rule.description.en });
    expect(cite('evidence', 'e1')).toMatchObject({ known: true, label: req(sm, 'old_meter_display').label.en });
    expect(cite('evidence', 'seal_photo')).toMatchObject({ known: true, label: req(sm, 'seal_photo').label.en });
    expect(cite('escalation', 'x1')).toMatchObject({ known: true, label: 'Safety opinion from the worker' });
    expect(cite('conflict', 'k1').known).toBe(true);
    expect(citeLookup(sm, s, 'hi')('escalation', 'x1').label).toBe('कर्मचारी की सुरक्षा राय');
  });

  it('marks a citation to something the record does not hold', () => {
    expect(cite('field', 'transformer_oil_level')).toEqual({ kind: 'field', id: 'transformer_oil_level', label: 'transformer_oil_level', known: false });
    expect(cite('escalation', 'x9').known).toBe(false);
  });

  it('splits a line into text, bold text and citations, several to a bracket', () => {
    const segs = segments('The reading is **4527 kWh** [field:old_reading, evidence:e1]; see [rule:' + rule.id + '].', cite);
    expect(segs.map((x) => x.t)).toEqual(['text', 'strong', 'text', 'cite', 'cite', 'text', 'cite', 'text']);
    expect(segs[3]).toMatchObject({ cite: { kind: 'field', id: 'old_reading', known: true } });
    expect(segs[4]).toMatchObject({ cite: { kind: 'evidence', id: 'e1', known: true } });
  });

  it('lets a bracket name its kind once for several ids', () => {
    const segs = segments('[field:old_reading, old_meter_serial]', cite);
    expect(segs.map((x) => (x.t === 'cite' ? x.cite.id : x.t))).toEqual(['old_reading', 'old_meter_serial']);
  });

  it('leaves brackets that are not citations as text', () => {
    expect(segments('Seal [SL778201] and [note: see photo]', cite)).toEqual([{ t: 'text', v: 'Seal [SL778201] and [note: see photo]' }]);
    expect(segments('[field:old reading]', cite)).toEqual([{ t: 'text', v: '[field:old reading]' }]);
  });

  it('reads paragraphs and "-" bullets into blocks', () => {
    const b = answerBlocks('One fact is open.\n\n- Reading [field:old_reading]\n- Seal photo [evidence:seal_photo]\nEnd.', cite);
    expect(b.map((x) => [x.list, x.items.length])).toEqual([[false, 1], [true, 2], [false, 1]]);
  });

  it('hides a citation that is still arriving', () => {
    expect(withoutOpenCite('The reading [field:old_rea')).toBe('The reading ');
    expect(withoutOpenCite('Done [field:old_reading].')).toBe('Done [field:old_reading].');
  });

  it('sends Claude the dossier without the per-event audit entries', () => {
    const { v, turn } = unclearReading();
    v.interpret(turn, [{ field: 'old_reading', value: '4527' }]);
    const d = dossierForClaude(sm, v.s, v.events, 'en');
    expect(d.audit).toEqual({ count: v.events.length, head: expect.any(String), valid: true });
    expect(d.fields.find((f) => f.id === 'old_reading')!.status).toBe('pending_confirmation');
    expect(d.evidence.every((e) => e.thumb === undefined)).toBe(true);
  });
});
