// Whole site visits through the real pipeline: scripted speech, real fixture photos read on the
// device, the session reducer, the exit gate, the dossier and the audit chain.
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/engine/analysis';
import { auditFor, buildDossier, renderDossierHTML } from '../src/engine/dossier';
import { verifyAudit } from '../src/engine/audit';
import { replay } from '../src/engine/session';
import { tr } from '../src/engine/i18n';
import type { SessionState } from '../src/engine/types';
import { SCRIPTS, SMART_METER_DEMO, SOLAR_DEMO, type DemoScript, type DemoStep } from '../src/demo/scripts';
import { playScript, type Player } from '../src/demo/runner';
import { nodePhoto, pack } from './helpers';

const T = 30_000;
const cap = { en: '', hi: '' };
const say = (text: string, conf = 0.86): DemoStep => ({ kind: 'say', text, conf, caption: cap });
const type = (text: string, field?: string): DemoStep => ({ kind: 'type', text, field, caption: cap });
const photo = (fixture: string, req: string, geo?: DemoStep['geo']): DemoStep => ({ kind: 'photo', fixture, req, geo, caption: cap });
const exit: DemoStep = { kind: 'exit', caption: cap };

async function play(packId: string, steps: DemoStep[], lang: 'hi' | 'en' = 'hi'): Promise<Player> {
  const script: DemoScript = { id: 'test', packId, title: cap, summary: cap, worker: { id: 'T-1', name: 'Test' }, lang, steps };
  const pk = pack(packId);
  return playScript(pk, script, nodePhoto(pk));
}
const A = (p: Player) => analyze(p.pack, p.state);
const said = (s: SessionState) => s.messages.filter((m) => m.role === 'copilot').map((m) => tr(m.text, 'en'));
const field = (p: Player, id: string) => A(p).fields[id];
const rule = (p: Player, id: string) => A(p).rules.find((r) => r.id === id)!;

// a clean smart-meter visit up to (not including) the step under test
const SM_IDENTIFY = [photo('sm_old_label.jpg', 'old_meter_label'), say('purane meter ka number aath saat chhe do')];
const SM_READING = [photo('sm_old_display.jpg', 'old_meter_display'), say('chaar paanch do saat')];
const SM_SITE = [say('earth wire laga hai, cable theek hai, koi tampering nahi'), photo('sm_meter_board.jpg', 'meter_board')];
const SM_INSTALL = [photo('sm_new_meter.jpg', 'new_meter_photo'), say('naye meter ke last four nau do teen teen')];
const SM_SEAL = [photo('sm_seal.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek, voltage do sau tees, supply chalu hai')];
const SM_ACK = [photo('sm_ack.jpg', 'consumer_ack')];

describe('demo: smart meter swap under stress', () => {
  let p: Player;
  it('plays through and clears the exit gate with one escalation', async () => {
    const pk = pack(SMART_METER_DEMO.packId);
    p = await playScript(pk, SMART_METER_DEMO, nodePhoto(pk));
    const a = A(p);
    expect(a.gate.status).toBe('READY_WITH_ESCALATIONS');
    expect(a.gate.blockers).toEqual([]);
    expect(p.state.finished).toBe(true);
    expect(p.state.escalations.filter((e) => e.status === 'open').map((e) => [e.kind, e.to])).toEqual([['authority', 'je']]);
  }, T);

  it('ends with every critical value witnessed twice', () => {
    const a = A(p);
    for (const id of ['old_meter_serial', 'old_reading', 'new_meter_serial', 'seal_number']) expect(a.fields[id].status, id).toBe('corroborated');
    expect(a.fields.old_meter_serial.value).toBe('EM418762');
    expect(a.fields.old_reading.value).toBe(4527);
    expect(a.fields.new_meter_serial.value).toBe('SM24A019233');
    expect(a.fields.seal_number.value).toBe('SL778201');
    expect(a.fields.earth_wire_present.value).toBe(true);
    expect(a.fields.cable_damage.value).toBe(false);
  });

  it('caught and resolved both conflicts', () => {
    expect(p.state.conflicts.map((c) => [c.field, c.kind, c.resolution, !!c.resolvedAt])).toEqual([
      ['old_reading', 'cross_modal', 'corrected_by_worker', true],
      ['earth_wire_present', 'contradictory_notes', 'corrected_by_worker', true],
    ]);
  });

  it('handled every stress condition', () => {
    const ev = p.state.evidence;
    expect(ev.find((e) => e.name === 'sm_old_display_blur.jpg')?.rejectReasons).toContain('blurred');
    expect(ev.filter((e) => e.reqId === 'seal_photo' && e.status === 'rejected')[0].rejectReasons[0]).toMatch(/^reused_photo:new_meter_photo/);
    const lines = said(p.state);
    expect(lines.some((l) => l.startsWith('I could not hear that clearly'))).toBe(true);
    expect(lines.some((l) => l.includes('shows something else'))).toBe(true); // blind conflict prompt, photo value not revealed
    expect(p.state.opinions.map((o) => o.conclusion)).toEqual(['electrical_safety']);
    expect(p.state.lang).toBe('en');
    expect(p.state.exitAttempts).toBe(2);
    const tags = new Set(SMART_METER_DEMO.steps.flatMap((s) => s.stress ?? []));
    expect(tags.has('noise') && tags.has('language') && tags.size >= 8).toBe(true);
  });

  it('never tells the worker a critical photo value before they read it', () => {
    const blindPrompts = p.state.messages.filter((m) => m.kind === 'prompt' && m.meta?.blind);
    expect(blindPrompts.length).toBe(4);
    for (const m of blindPrompts) {
      const text = tr(m.text, 'en') + tr(m.text, 'hi');
      expect(text).not.toMatch(/418762|4527|019233|778201/);
    }
  });

  it('replays byte for byte from its event log', () => {
    expect(replay(p.pack, p.events)).toEqual(p.state);
  });

  it('produces a verifiable dossier', () => {
    const audit = auditFor(p.events);
    expect(verifyAudit(audit).valid).toBe(true);
    const d = buildDossier(p.pack, p.state, p.events, { lang: 'en', audit, now: p.clock });
    expect(d.status).toBe('READY_WITH_ESCALATIONS');
    expect(d.audit.head).toBe(audit[audit.length - 1].hash);
    const html = renderDossierHTML(d);
    expect(html).toContain('EM418762');
    expect(html).toContain('Junior Engineer');
  });
});

describe('demo: rooftop solar survey', () => {
  it('routes four items to qualified reviewers and is ready', async () => {
    const pk = pack(SOLAR_DEMO.packId);
    const p = await playScript(pk, SOLAR_DEMO, nodePhoto(pk));
    const a = A(p);
    expect(a.gate.status).toBe('READY_WITH_ESCALATIONS');
    expect(a.fields.sanctioned_load_bill).toMatchObject({ status: 'corroborated', value: 3 });
    expect(a.calcs.find((c) => c.id === 'feasible_kw_estimate')?.value).toBe(2.2);
    expect(p.state.escalations.map((e) => [e.kind, e.to]).sort()).toEqual([
      ['authority', 'reviewer'], ['authority', 'structural_engineer'], ['rule', 'reviewer'], ['rule', 'structural_engineer'],
    ]);
    // "aapka bill zero ho jayega" is a promise, not a sanctioned load of 0
    expect(said(p.state).some((l) => l.includes('I heard "zero"'))).toBe(false);
  }, T);
});

describe('every scripted demo', () => {
  it.each(SCRIPTS.map((s) => [s.id, s] as const))('%s finishes without crashing', async (_id, s) => {
    const pk = pack(s.packId);
    const p = await playScript(pk, s, nodePhoto(pk));
    expect(p.state.finished).toBe(true);
  }, T);
});

describe('unseen scenarios', () => {
  it('blocks the job when the old meter is not the one on the work order', async () => {
    const p = await play('smart-meter-install', [photo('sm_wrong_label.jpg', 'old_meter_label'), say('purane meter ka number ek teen paanch paanch'), exit]);
    expect(field(p, 'old_meter_serial')).toMatchObject({ status: 'corroborated', value: 'EM901355' });
    expect(rule(p, 'old_serial_matches_work_order').status).toBe('fail');
    expect(A(p).gate.status).toBe('NOT_READY');
    expect(p.state.finished).toBe(false);
  }, T);

  it('blocks a final reading below the last bill', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, photo('sm_low_display.jpg', 'old_meter_display'), say('teen hazaar aath sau iksath')]);
    expect(field(p, 'old_reading')).toMatchObject({ status: 'corroborated', value: 3861 });
    expect(rule(p, 'final_reading_not_below_last_bill').status).toBe('fail');
  }, T);

  it('blocks a smart meter that was not allocated to this job', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, ...SM_READING, ...SM_SITE, photo('sm_new_meter_other.jpg', 'new_meter_photo'), say('naye meter ka serial nau aath saat ek')]);
    expect(field(p, 'new_meter_serial').value).toBe('SM24A019871');
    expect(rule(p, 'new_meter_is_allocated').status).toBe('fail');
  }, T);

  it('blocks a seal from outside the issued series', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, ...SM_READING, ...SM_SITE, ...SM_INSTALL, photo('sm_seal_wrong_series.jpg', 'seal_photo'), say('seal number saat saat nau chaar paanch paanch')]);
    expect(field(p, 'seal_number').value).toBe('SL779455');
    expect(rule(p, 'seal_from_issued_series').status).toBe('fail');
  }, T);

  it('sends low voltage to the JE but lets the worker leave', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, ...SM_READING, ...SM_SITE, ...SM_INSTALL, photo('sm_seal.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek, voltage ek sau assi, supply chalu hai'), ...SM_ACK, exit]);
    expect(field(p, 'voltage').value).toBe(180);
    expect(rule(p, 'voltage_in_band').status).toBe('fail');
    expect(p.state.escalations.find((e) => e.ruleId === 'voltage_in_band')?.to).toBe('je');
    expect(A(p).gate.status).toBe('READY_WITH_ESCALATIONS');
    expect(p.state.finished).toBe(true);
  }, T);

  it('reports tampering as an observation and an accusation as an opinion', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, ...SM_READING, say('meter ke paas bypass wire dikh raha hai'), say('ye log bijli chori kar rahe hain')]);
    expect(field(p, 'tamper_signs').value).toBe(true);
    expect(p.state.escalations.find((e) => e.ruleId === 'tamper_signs_to_vigilance')?.to).toBe('vigilance');
    expect(p.state.opinions.map((o) => o.conclusion)).toEqual(['theft_finding']);
    expect(p.state.escalations.filter((e) => e.kind === 'authority').map((e) => e.to)).toEqual(['vigilance']);
  }, T);

  it('lets an unresolved conflict go to a reviewer instead of forcing a value', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, photo('sm_old_display.jpg', 'old_meter_display'), say('chaar hazaar paanch sau ikkees'), say('chaar hazaar paanch sau ikkees'), say('supervisor ko bhejo')]);
    expect(p.state.conflicts[0]).toMatchObject({ field: 'old_reading', resolution: 'escalated' });
    expect(p.state.escalations.find((e) => e.kind === 'conflict')?.to).toBe('reviewer');
    expect(field(p, 'old_reading').status).toBe('escalated');
  }, T);

  it('rejects glare and dark photos with the right advice', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, photo('sm_old_display_glare.jpg', 'old_meter_display'), photo('sm_old_display_dark.jpg', 'old_meter_display')]);
    expect(p.state.evidence.filter((e) => e.reqId === 'old_meter_display').map((e) => e.rejectReasons[0])).toEqual(['glare', 'too_dark']);
  }, T);

  it('keeps an unreadable photo on the second try, flagged, and relies on the worker', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, photo('sm_meter_board.jpg', 'old_meter_display'), photo('sm_ack.jpg', 'old_meter_display'), say('final reading chaar paanch do saat'), say('haan')]);
    const shots = p.state.evidence.filter((e) => e.reqId === 'old_meter_display');
    expect(shots.map((e) => e.status)).toEqual(['rejected', 'accepted']);
    expect(shots[1].flags).toContain('not_machine_read');
    expect(field(p, 'old_reading').value).toBe(4527);
  }, T);

  it('follows the worker past a rejected photo, so the next reading is not filed under the old one', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, photo('sm_old_display_blur.jpg', 'old_meter_display'), say('final reading chaar paanch do saat'), say('haan'),
      ...SM_SITE, photo('sm_new_meter.jpg', 'new_meter_photo'), say('naye meter ke last four nau do teen teen, reading zero point two')]);
    expect(p.state.conflicts).toEqual([]);
    expect(field(p, 'old_reading').value).toBe(4527);
    expect(field(p, 'initial_reading')).toMatchObject({ status: 'corroborated', value: 0.2 });
    expect(said(p.state).some((l) => l.startsWith('Moving on. Still missing: old meter display'))).toBe(true);
  }, T);

  it('flags a photo taken away from the site', async () => {
    const p = await play('smart-meter-install', [photo('sm_old_label.jpg', 'old_meter_label', 'far')]);
    expect(p.state.evidence[0].flags?.some((f) => f.startsWith('outside_geofence:'))).toBe(true);
  }, T);

  it('takes typed input when speech fails', async () => {
    const p = await play('smart-meter-install', [photo('sm_old_label.jpg', 'old_meter_label'), say('...', 0.2), say('...', 0.2), type('8762', 'old_meter_serial')]);
    expect(p.state.keypadFor).toBe('old_meter_serial');
    expect(field(p, 'old_meter_serial').status).toBe('corroborated');
  }, T);

  it('reads back a critical value said without a photo, and waits for the answer', async () => {
    const p = await play('smart-meter-install', [say('purane meter ka number aath saat chhe do')]);
    expect(field(p, 'old_meter_serial').status).toBe('pending_confirmation');
    expect(said(p.state).at(-1)).toMatch(/^I heard old meter serial/);
  }, T);

  it('sends a bill that does not match the application to the DISCOM', async () => {
    const p = await play('rooftop-solar-survey', [photo('rs_bill_2kw.jpg', 'electricity_bill'), say('sanctioned load do kilowatt')]);
    expect(field(p, 'sanctioned_load_bill')).toMatchObject({ status: 'corroborated', value: 2 });
    expect(rule(p, 'bill_matches_application').status).toBe('fail');
    expect(p.state.escalations.find((e) => e.ruleId === 'bill_matches_application')?.to).toBe('discom');
  }, T);

  it('speaks English when the visit starts in English', async () => {
    const p = await play('smart-meter-install', [photo('sm_old_label.jpg', 'old_meter_label'), say('old meter last four eight seven six two')], 'en');
    expect(field(p, 'old_meter_serial').status).toBe('corroborated');
    expect(said(p.state).some((l) => l.startsWith('Matches the photo'))).toBe(true);
  }, T);

  it('takes "haan" to a yes/no read-back as "that is right", not as "yes, there is damage"', async () => {
    // a noisy street: the observation is heard at low confidence, so it is read back before it counts
    const p = await play('smart-meter-install', [...SM_IDENTIFY, ...SM_READING, say('service cable mein koi damage nahi hai', 0.6), say('haan')], 'en');
    expect(said(p.state)).toContain('I heard service cable damage: no. Is that correct? Say yes or no.');
    expect(field(p, 'cable_damage').value).toBe(false);
    expect(p.state.escalations.filter((e) => e.status === 'open')).toEqual([]);
  }, T);

  it('takes "nahi" to a yes/no read-back as "that is wrong", and asks again', async () => {
    const p = await play('smart-meter-install', [...SM_IDENTIFY, ...SM_READING, say('earth wire juda hua hai', 0.6), say('nahi')], 'en');
    expect(field(p, 'earth_wire_present').value).toBeUndefined();
    expect(said(p.state).at(-1)).toBe('OK. Please say the earth wire connected again.');
  }, T);
});
