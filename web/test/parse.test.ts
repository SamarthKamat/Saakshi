import { describe, expect, it } from 'vitest';
import { parseUtterance, type ParseOptions } from '../src/engine/parse';
import { pack } from './helpers';

const sm = pack('smart-meter-install');
const rs = pack('rooftop-solar-survey');
const stepFields = (p: typeof sm, id: string) => p.steps.find((s) => s.id === id)!.fields;
const prox = (p: typeof sm, id: string) => {
  const idx = p.steps.findIndex((s) => s.id === id);
  const out: Record<string, number> = {};
  p.steps.forEach((s, i) => s.fields.forEach((f) => (out[f] = i === idx ? 0.75 : Math.abs(i - idx) === 1 ? 0.25 : 0)));
  return out;
};
const parse = (p: typeof sm, text: string, step: string, extra: Partial<ParseOptions> = {}) => {
  const r = parseUtterance(text, p, { focus: stepFields(p, step), proximity: prox(p, step), ...extra });
  return { values: Object.fromEntries(r.values.map((v) => [v.field, v.value])), rejected: r.rejected, intents: r.intents };
};

describe('field extraction', () => {
  it('reads a spoken serial suffix', () => {
    expect(parse(sm, 'purane meter ka number aath saat chhe do', 'identify').values).toEqual({ old_meter_serial: '*8762' });
  });

  it('lets a field the worker names win over the field in focus', () => {
    // asked for the final reading, the worker gives the serial instead
    expect(parse(sm, 'purane meter ka number aath saat chhe do', 'final_reading').values).toEqual({ old_meter_serial: '*8762' });
  });

  it('takes a bare number as the answer to the question in focus', () => {
    expect(parse(sm, 'chaar hazaar paanch sau ikkees', 'final_reading').values).toEqual({ old_reading: 4521 });
  });

  it('gives a shared cue ("reading") to the field of the current step', () => {
    const r = parse(sm, 'naye meter ka serial 9233, reading zero point two', 'install');
    expect(r.values).toEqual({ new_meter_serial: '*9233', initial_reading: 0.2 });
  });

  it('reads several fields from one sentence', () => {
    const r = parse(sm, 'seal number seven seven eight two zero one, voltage two hundred thirty one, supply is on', 'seal_and_supply');
    expect(r.values).toEqual({ seal_number: '*778201', voltage: 231, supply_restored: true });
  });

  it('accepts a number said before its unit', () => {
    expect(parse(sm, '231 volt aa raha hai', 'seal_and_supply').values.voltage).toBe(231);
  });

  it('rejects an implausible value instead of recording it', () => {
    const r = parse(sm, 'voltage nau hazaar', 'seal_and_supply');
    expect(r.values.voltage).toBeUndefined();
    expect(r.rejected[0]).toMatchObject({ field: 'voltage', reason: 'implausible' });
  });
});

describe('negation and booleans', () => {
  it('lets negation reach every item of a list', () => {
    const r = parse(sm, 'earth wire laga hua hai aur cable mein koi kata ya jala nahi hai', 'site_observations');
    expect(r.values).toEqual({ earth_wire_present: true, cable_damage: false });
  });

  it('does not let a negation answer an unrelated question', () => {
    expect(parse(sm, 'earth wire nahi hai', 'site_observations').values).toEqual({ earth_wire_present: false });
  });

  it('takes a bare "nahi" as the answer when one yes/no question is open', () => {
    expect(parse(sm, 'nahi', 'site_observations', { focus: ['tamper_signs'] }).values).toEqual({ tamper_signs: false });
  });

  it('leaves a bare "haan" or "nahi" to the read-back while a value is being read back', () => {
    // "haan" to "service cable damage: no. Is that correct?" says the read-back is right, not that the cable is damaged
    expect(parse(sm, 'haan', 'site_observations', { focus: ['cable_damage'], confirming: 'cable_damage' }).values).toEqual({});
    expect(parse(sm, 'nahi', 'site_observations', { focus: ['earth_wire_present'], confirming: 'earth_wire_present' }).values).toEqual({});
    // nor does it answer the step's one yes/no question while a number is being read back
    expect(parse(sm, 'haan', 'seal_and_supply', { confirming: 'voltage' }).values).toEqual({});
    // a value the worker puts in words still counts
    expect(parse(sm, 'cable kati hui hai', 'site_observations', { confirming: 'cable_damage' }).values).toEqual({ cable_damage: true });
  });

  it('reads presence from the cue alone', () => {
    expect(parse(sm, 'koi tampering ke nishaan nahi hain', 'site_observations').values).toEqual({ tamper_signs: false });
    expect(parse(sm, 'bypass wire dikh raha hai', 'site_observations').values).toEqual({ tamper_signs: true });
  });

  it('reads conditions only with a condition word', () => {
    expect(parse(sm, 'supply chalu ho gayi', 'seal_and_supply').values.supply_restored).toBe(true);
    expect(parse(sm, 'supply abhi band hai', 'seal_and_supply').values.supply_restored).toBe(false);
  });
});

describe('rooftop survey', () => {
  it('maps local roof words to the right option', () => {
    expect(parse(rs, 'pakki chhat hai, lenter wali', 'roof').values).toEqual({ roof_type: 'rcc' });
    expect(parse(rs, 'tin ki chadar wali chhat hai', 'roof').values).toEqual({ roof_type: 'tin_sheet' });
  });

  it('reads Hindi fractions as measurements', () => {
    expect(parse(rs, 'lambai saade paanch meter aur chaudai chaar meter', 'area').values).toMatchObject({ shadow_free_length_m: 5.5, shadow_free_width_m: 4 });
  });
});

describe('intents', () => {
  it.each<[string, string]>([
    ['English mein bolo please', 'lang_en'],
    ['hindi mein bolo', 'lang_hi'],
    ['phir se bolo', 'repeat'],
    ['supervisor ko bulao', 'escalate'],
    ['ok finish, I am leaving the site', 'finish'],
    ['haan sahi hai', 'yes'],
  ])('"%s" -> %s', (text, intent) => {
    expect([...parse(sm, text, 'identify').intents]).toContain(intent);
  });
});

// Misses found by the held-out speech sets (eval/), kept here so they stay fixed.
describe('held-out regressions', () => {
  it('reads "point two" with no whole part as 0.2', () => {
    expect(parse(sm, 'smart meter last digits 9233, reading point two', 'install').values).toEqual({ new_meter_serial: '*9233', initial_reading: 0.2 });
  });
  it('reads "7 by 5" as length then width, and "shadow free" is not shade', () => {
    expect(parse(rs, 'shadow free area saat by paanch meter', 'area').values).toEqual({ shadow_free_length_m: 7, shadow_free_width_m: 5 });
  });
  it('ignores numbers that count people or minutes', () => {
    expect(parse(sm, 'abhi ghar pe 3 log hain', 'final_reading').values).toEqual({});
  });
  it('knows the damage-word family and "earthing"', () => {
    expect(parse(sm, 'earth wire hai, tamper nahi hai, cable mein koi kharabi nahi', 'site_observations').values).toEqual({ earth_wire_present: true, tamper_signs: false, cable_damage: false });
    expect(parse(sm, 'earthing ka taar laga hua hai', 'site_observations').values).toEqual({ earth_wire_present: true });
  });
  it('keeps a word inside another field\'s phrase out of this field', () => {
    expect(parse(sm, 'meter ki seal tooti hai', 'site_observations').values).toEqual({ tamper_signs: true });
  });
  it('reads "bijli nahi aayi" as supply not restored, and "231 volt aa raha hai" as a voltage only', () => {
    expect(parse(sm, 'abhi bijli nahi aayi', 'seal_and_supply').values).toEqual({ supply_restored: false });
    expect(parse(sm, '231 volt aa raha hai', 'seal_and_supply').values).toEqual({ voltage: 231 });
  });
});

// Found by the street-noise run (the transcripts came from a speech recogniser, not from us).
describe('noise-run regressions', () => {
  it('"aakhiri chaar ank" counts digits, it is not a reading', () => {
    expect(parse(sm, 'naye meter ke aakhiri chaar ank nau do teen teen', 'install').values).toEqual({ new_meter_serial: '*9233' });
    expect(parse(sm, 'नए मीटर के आखिरी चार अंक नौ दो तीन तीन', 'install').values).toEqual({ new_meter_serial: '*9233' });
    expect(parse(sm, 'last four digits nine two three three', 'install').values).toEqual({ new_meter_serial: '*9233' });
  });
  it('accepts common spellings of the -ees numbers', () => {
    expect(parse(sm, 'फाइनल रीडिंग चार हजार पांच सौ सताईस', 'final_reading').values).toEqual({ old_reading: 4527 });
    expect(parse(sm, 'रीडिंग चार हज़ार पांच सौ सत्ताइस', 'final_reading').values).toEqual({ old_reading: 4527 });
  });
  it('accepts words a recogniser joins or respells', () => {
    expect(parse(sm, 'अर्थवायर लगा है', 'site_observations').values).toEqual({ earth_wire_present: true });
    expect(parse(sm, 'मीटर के पास बाईपास तार दिखा है', 'site_observations').values).toEqual({ tamper_signs: true });
  });
});
