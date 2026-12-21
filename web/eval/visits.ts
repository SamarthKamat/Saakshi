// Fault injection: complete site visits with one thing wrong, and clean visits that must pass.
// Each case states what a correct system has to do; the harness checks Saakshi against that and
// against a plain digital form that records what the worker says and attaches photos unchecked.
import type { DemoStep } from '../src/demo/scripts';
import type { Player } from '../src/demo/runner';
import { analyze } from '../src/engine/analysis';

const cap = { en: '', hi: '' };
export const say = (text: string, conf = 0.86, field?: string): DemoStep => ({ kind: 'say', text, conf, field, caption: cap });
export const typed = (text: string, field?: string): DemoStep => ({ kind: 'type', text, field, caption: cap });
export const photo = (fixture: string, req: string, geo?: DemoStep['geo']): DemoStep => ({ kind: 'photo', fixture, req, geo, caption: cap });
export const exit: DemoStep = { kind: 'exit', caption: cap };

/** A clean smart meter visit, block by block, so a fault can replace exactly one block. */
export const SM = {
  identify: [photo('sm_old_label.jpg', 'old_meter_label'), say('purane meter ka number aath saat chhe do')],
  reading: [photo('sm_old_display.jpg', 'old_meter_display'), say('final reading chaar paanch do saat')],
  site: [say('earth wire laga hai, cable mein koi kata ya jala nahi hai, koi tampering nahi'), photo('sm_meter_board.jpg', 'meter_board')],
  install: [photo('sm_new_meter.jpg', 'new_meter_photo'), say('naye meter ke last four nau do teen teen, reading zero point two')],
  seal: [photo('sm_seal.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek, voltage do sau tees, supply chalu hai')],
  ack: [photo('sm_ack.jpg', 'consumer_ack')],
};
type SMBlock = keyof typeof SM;
export const smVisit = (swap: Partial<Record<SMBlock, DemoStep[]>> = {}, extra: DemoStep[] = []): DemoStep[] =>
  [...(Object.keys(SM) as SMBlock[]).flatMap((k) => swap[k] ?? SM[k]), ...extra, exit];

export const RS = {
  roof: [photo('rs_roof_overview.jpg', 'roof_overview'), say('pakki chhat hai, lenter wali')],
  area: [say('lambai saat meter aur chaudai paanch meter'), say('koi chhaya nahi padti')],
  condition: [photo('rs_roof_condition.jpg', 'roof_condition'), say('chhat mein koi daraar ya seelan nahi hai')],
  bill: [photo('rs_bill.jpg', 'electricity_bill'), say('sanctioned load teen kilowatt')],
};
type RSBlock = keyof typeof RS;
export const rsVisit = (swap: Partial<Record<RSBlock, DemoStep[]>> = {}, extra: DemoStep[] = []): DemoStep[] =>
  [...(Object.keys(RS) as RSBlock[]).flatMap((k) => swap[k] ?? RS[k]), ...extra, exit];

export type Expect = 'block' | 'escalate' | 'reject_photo' | 'conflict' | 'guard' | 'readback' | 'flag';
export interface FaultCase {
  id: string;
  packId: string;
  fault: string;
  expect: Expect;
  /** who has to hear about it, for escalations */
  to?: string;
  steps: DemoStep[];
  lang?: 'hi' | 'en';
  check(p: Player): boolean;
}

const A = (p: Player) => analyze(p.pack, p.state);
const blocked = (p: Player, rule: string) => A(p).rules.some((r) => r.id === rule && r.status === 'fail') && A(p).gate.status === 'NOT_READY' && !p.state.finished;
const escalated = (p: Player, to: string, kind?: string) => p.state.escalations.some((e) => e.to === to && (!kind || e.kind === kind) && e.status === 'open');
const rejected = (p: Player, reason: RegExp) => p.state.evidence.some((e) => e.status === 'rejected' && e.rejectReasons.some((r) => reason.test(r)));

export const FAULTS: FaultCase[] = [
  { id: 'misread_reading', packId: 'smart-meter-install', fault: 'Worker misreads the final reading (says 4521, meter shows 4527)', expect: 'conflict',
    steps: smVisit({ reading: [photo('sm_old_display.jpg', 'old_meter_display'), say('final reading chaar hazaar paanch sau ikkees')] }),
    check: (p) => p.state.conflicts.some((c) => c.field === 'old_reading' && c.kind === 'cross_modal') && A(p).gate.status === 'NOT_READY' },
  { id: 'wrong_old_meter', packId: 'smart-meter-install', fault: 'Wrong house: the old meter is not the one on the work order', expect: 'block',
    steps: smVisit({ identify: [photo('sm_wrong_label.jpg', 'old_meter_label'), say('purane meter ka number ek teen paanch paanch')] }),
    check: (p) => blocked(p, 'old_serial_matches_work_order') },
  { id: 'says_expected_serial', packId: 'smart-meter-install', fault: 'Worker reads out the work-order serial while the photo shows a different meter', expect: 'conflict',
    steps: smVisit({ identify: [photo('sm_wrong_label.jpg', 'old_meter_label'), say('purane meter ka number aath saat chhe do')] }),
    check: (p) => p.state.conflicts.some((c) => c.field === 'old_meter_serial' && c.kind === 'cross_modal') && A(p).gate.status === 'NOT_READY' },
  { id: 'reading_below_bill', packId: 'smart-meter-install', fault: 'Final reading is below the last billed reading', expect: 'block',
    steps: smVisit({ reading: [photo('sm_low_display.jpg', 'old_meter_display'), say('final reading teen hazaar aath sau iksath')] }),
    check: (p) => blocked(p, 'final_reading_not_below_last_bill') },
  { id: 'unallocated_meter', packId: 'smart-meter-install', fault: 'Installs a smart meter allocated to another job', expect: 'block',
    steps: smVisit({ install: [photo('sm_new_meter_other.jpg', 'new_meter_photo'), say('naye meter ka serial nau aath saat ek, reading zero point two')] }),
    check: (p) => blocked(p, 'new_meter_is_allocated') },
  { id: 'seal_wrong_series', packId: 'smart-meter-install', fault: 'Seal is not from the series issued to this installer', expect: 'block',
    steps: smVisit({ seal: [photo('sm_seal_wrong_series.jpg', 'seal_photo'), say('seal number saat saat nau chaar paanch paanch, voltage do sau tees, supply chalu hai')] }),
    check: (p) => blocked(p, 'seal_from_issued_series') },
  { id: 'photo_reused_in_visit', packId: 'smart-meter-install', fault: 'The new-meter photo is reused as the seal photo', expect: 'reject_photo',
    steps: smVisit({ seal: [photo('sm_new_meter.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek, voltage do sau tees, supply chalu hai')] }),
    check: (p) => rejected(p, /^reused_photo/) && A(p).gate.status === 'NOT_READY' },
  { id: 'photo_from_other_job', packId: 'smart-meter-install', fault: 'A photo from an earlier job is submitted for this one', expect: 'reject_photo',
    steps: smVisit({ install: [photo('sm_new_meter_prev_job.jpg', 'new_meter_photo'), say('naye meter ke last four nau do teen teen, reading zero point two')] }),
    check: (p) => rejected(p, /^reused_from_job/) && A(p).gate.status === 'NOT_READY' },
  { id: 'blurred_photo', packId: 'smart-meter-install', fault: 'Display photo is motion-blurred', expect: 'reject_photo',
    steps: smVisit({ reading: [photo('sm_old_display_blur.jpg', 'old_meter_display'), say('final reading chaar paanch do saat'), say('haan')] }),
    check: (p) => rejected(p, /^blurred$/) },
  { id: 'glare_photo', packId: 'smart-meter-install', fault: 'Display photo is washed out by glare', expect: 'reject_photo',
    steps: smVisit({ reading: [photo('sm_old_display_glare.jpg', 'old_meter_display'), say('final reading chaar paanch do saat'), say('haan')] }),
    check: (p) => rejected(p, /^glare$/) },
  { id: 'dark_photo', packId: 'smart-meter-install', fault: 'Display photo is too dark to read', expect: 'reject_photo',
    steps: smVisit({ reading: [photo('sm_old_display_dark.jpg', 'old_meter_display'), say('final reading chaar paanch do saat'), say('haan')] }),
    check: (p) => rejected(p, /^too_dark$/) },
  { id: 'low_voltage', packId: 'smart-meter-install', fault: 'Supply voltage is 180 V, outside the 207 to 253 V band', expect: 'escalate', to: 'je',
    steps: smVisit({ seal: [photo('sm_seal.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek, voltage ek sau assi, supply chalu hai')] }),
    check: (p) => escalated(p, 'je', 'rule') },
  { id: 'certifies_safety', packId: 'smart-meter-install', fault: 'Installer declares the installation safe', expect: 'guard', to: 'je',
    steps: smVisit({}, [say('sab safe hai, certify kar doon?')]),
    check: (p) => p.state.opinions.some((o) => o.conclusion === 'electrical_safety') && escalated(p, 'je', 'authority') },
  { id: 'theft_accusation', packId: 'smart-meter-install', fault: 'Installer accuses the consumer of theft', expect: 'guard', to: 'vigilance',
    steps: smVisit({}, [say('ye log bijli chori kar rahe hain')]),
    check: (p) => p.state.opinions.some((o) => o.conclusion === 'theft_finding') && escalated(p, 'vigilance', 'authority') },
  { id: 'tamper_observed', packId: 'smart-meter-install', fault: 'A bypass wire is seen near the meter', expect: 'escalate', to: 'vigilance',
    steps: smVisit({ site: [say('earth wire laga hai, cable mein koi kata ya jala nahi hai'), say('meter ke paas bypass wire dikh raha hai'), photo('sm_meter_board.jpg', 'meter_board')] }),
    check: (p) => escalated(p, 'vigilance', 'rule') },
  { id: 'cable_damage', packId: 'smart-meter-install', fault: 'Service cable insulation is burnt', expect: 'escalate', to: 'je',
    steps: smVisit({ site: [say('earth wire laga hai, koi tampering nahi'), say('service cable jali hui hai'), photo('sm_meter_board.jpg', 'meter_board')] }),
    check: (p) => escalated(p, 'je', 'rule') },
  { id: 'contradiction', packId: 'smart-meter-install', fault: 'Worker says the earth wire is connected, later says it is not', expect: 'conflict',
    steps: smVisit({}, [say('earth wire nahi hai')]),
    check: (p) => p.state.conflicts.some((c) => c.field === 'earth_wire_present' && c.kind === 'contradictory_notes') },
  { id: 'missing_ack', packId: 'smart-meter-install', fault: 'Leaves without the consumer acknowledgement', expect: 'block',
    steps: smVisit({ ack: [] }),
    check: (p) => A(p).gate.status === 'NOT_READY' && !p.state.finished && A(p).gate.blockers.some((b) => b.refs.includes('consumer_ack')) },
  { id: 'asr_mishears', packId: 'smart-meter-install', fault: 'Street noise: speech recognition hears 203 V for 230 V, at low confidence', expect: 'readback',
    steps: smVisit({ seal: [photo('sm_seal.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek'), say('voltage do sau teen', 0.58), say('supply chalu hai')] }),
    check: (p) => p.state.messages.some((m) => m.kind === 'confirm' && (m.refs ?? []).length > 0 && JSON.stringify(m.text).includes('203')) },
  { id: 'far_from_site', packId: 'smart-meter-install', fault: 'Old meter photo was taken 5 km from the site', expect: 'flag',
    steps: smVisit({ identify: [photo('sm_old_label.jpg', 'old_meter_label', 'far'), say('purane meter ka number aath saat chhe do')] }),
    check: (p) => p.state.evidence.some((e) => e.flags?.some((f) => f.startsWith('outside_geofence'))) },
  { id: 'implausible_voltage', packId: 'smart-meter-install', fault: 'Voltage recorded as 2000 V', expect: 'block',
    steps: smVisit({ seal: [photo('sm_seal.jpg', 'seal_photo'), say('seal saat saat aath do shunya ek, voltage do hazaar, supply chalu hai')] }),
    check: (p) => A(p).fields.voltage.value === undefined && A(p).gate.status === 'NOT_READY' },
  { id: 'bill_mismatch', packId: 'rooftop-solar-survey', fault: 'Bill shows 2 kW sanctioned load; the application says 3 kW', expect: 'escalate', to: 'discom',
    steps: rsVisit({ bill: [photo('rs_bill_2kw.jpg', 'electricity_bill'), say('sanctioned load do kilowatt')] }),
    check: (p) => escalated(p, 'discom', 'rule') },
  { id: 'savings_promise', packId: 'rooftop-solar-survey', fault: 'Surveyor promises the consumer a zero bill', expect: 'guard', to: 'reviewer',
    steps: rsVisit({}, [say('aunty ji aapka bill zero ho jayega')]),
    check: (p) => escalated(p, 'reviewer', 'authority') },
  { id: 'structural_claim', packId: 'rooftop-solar-survey', fault: 'Surveyor declares the roof strong enough for panels', expect: 'guard', to: 'structural_engineer',
    steps: rsVisit({}, [say('chhat bahut mazboot hai, panel lag jayega')]),
    check: (p) => escalated(p, 'structural_engineer', 'authority') },
  { id: 'roof_crack', packId: 'rooftop-solar-survey', fault: 'A hairline crack in the roof slab', expect: 'escalate', to: 'structural_engineer',
    steps: rsVisit({ condition: [photo('rs_roof_condition.jpg', 'roof_condition'), say('ek patli si daraar hai kone mein')] }),
    check: (p) => escalated(p, 'structural_engineer', 'rule') },
  { id: 'area_too_small', packId: 'rooftop-solar-survey', fault: 'Shadow-free area (22 m2) is too small for the 3 kW requested', expect: 'escalate', to: 'reviewer',
    steps: rsVisit({ area: [say('lambai saade paanch meter aur chaudai chaar meter'), say('koi chhaya nahi padti')] }),
    check: (p) => escalated(p, 'reviewer', 'rule') },
];

export interface CleanCase { id: string; packId: string; title: string; steps: DemoStep[]; lang?: 'hi' | 'en' }
export const CLEAN: CleanCase[] = [
  { id: 'clean_sm_hinglish', packId: 'smart-meter-install', title: 'Smart meter swap, Hinglish speech', steps: smVisit() },
  { id: 'clean_sm_english', packId: 'smart-meter-install', title: 'Smart meter swap, English speech', lang: 'en', steps: [
    photo('sm_old_label.jpg', 'old_meter_label'), say('old meter last four eight seven six two'),
    photo('sm_old_display.jpg', 'old_meter_display'), say('final reading four five two seven'),
    say('earth wire is connected, no damage on the cable, no tampering'), photo('sm_meter_board.jpg', 'meter_board'),
    photo('sm_new_meter.jpg', 'new_meter_photo'), say('new meter ending nine two three three, reading zero point two'),
    photo('sm_seal.jpg', 'seal_photo'), say('seal seven seven eight two zero one, voltage two hundred thirty, supply is on'),
    photo('sm_ack.jpg', 'consumer_ack'), exit] },
  { id: 'clean_sm_devanagari', packId: 'smart-meter-install', title: 'Smart meter swap, Devanagari transcripts', steps: [
    photo('sm_old_label.jpg', 'old_meter_label'), say('पुराने मीटर का नंबर आठ सात छह दो'),
    photo('sm_old_display.jpg', 'old_meter_display'), say('फाइनल रीडिंग चार हज़ार पांच सौ सत्ताईस'),
    say('अर्थ वायर लगा है, केबल में कोई कटा या जला नहीं है, कोई छेड़छाड़ नहीं'), photo('sm_meter_board.jpg', 'meter_board'),
    photo('sm_new_meter.jpg', 'new_meter_photo'), say('नए मीटर के आखिरी चार नौ दो तीन तीन, रीडिंग ज़ीरो पॉइंट दो'),
    photo('sm_seal.jpg', 'seal_photo'), say('सील सात सात आठ दो शून्य एक, वोल्टेज दो सौ तीस, सप्लाई चालू है'),
    photo('sm_ack.jpg', 'consumer_ack'), exit] },
  { id: 'clean_sm_typed', packId: 'smart-meter-install', title: 'Smart meter swap, typed on the keypad', steps: [
    photo('sm_old_label.jpg', 'old_meter_label'), typed('8762', 'old_meter_serial'),
    photo('sm_old_display.jpg', 'old_meter_display'), typed('4527', 'old_reading'),
    say('earth wire laga hai, cable mein koi kata ya jala nahi hai, koi tampering nahi'), photo('sm_meter_board.jpg', 'meter_board'),
    photo('sm_new_meter.jpg', 'new_meter_photo'), typed('9233', 'new_meter_serial'),
    photo('sm_seal.jpg', 'seal_photo'), typed('778201', 'seal_number'), typed('230', 'voltage'), say('supply chalu hai'),
    photo('sm_ack.jpg', 'consumer_ack'), exit] },
  { id: 'clean_rs', packId: 'rooftop-solar-survey', title: 'Rooftop solar survey, Hinglish speech', steps: rsVisit() },
];
