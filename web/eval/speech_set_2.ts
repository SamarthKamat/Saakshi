// Second held-out batch. Written after the first held-out run and BEFORE the parser was changed in
// response to it, so it tests whether those changes generalise. Run once, frozen like the first.
import type { Utterance } from './speech_set';

const SM = 'smart-meter-install' as const;
const RS = 'rooftop-solar-survey' as const;
let n = 0;
const u = (pack: Utterance['pack'], step: string, text: string, expect: Utterance['expect'], tags: string[], guard?: string): Utterance =>
  ({ id: `g${String(++n).padStart(3, '0')}`, set: 'heldout2', pack, step, text, expect, tags, guard });

export const SPEECH_2: Utterance[] = [
  u(SM, 'identify', 'meter ka number padh raha hoon, aath saat chhah do', { old_meter_serial: '*8762' }, ['hindi_numbers']),
  u(SM, 'identify', 'serial ke last ke chaar number 8 7 6 2', { old_meter_serial: '*8762' }, ['digits']),
  u(SM, 'identify', 'पुराने मीटर के अंतिम चार अंक आठ सात छह दो', { old_meter_serial: '*8762' }, ['devanagari', 'hindi_numbers']),
  u(SM, 'final_reading', 'chaar hazaar paanch sau sattaais units', { old_reading: 4527 }, ['hindi_numbers', 'spelling_variant']),
  u(SM, 'final_reading', 'kWh mein 4527 dikh raha hai', { old_reading: 4527 }, ['digits']),
  u(SM, 'final_reading', 'four five two seven units', { old_reading: 4527 }, ['english_numbers']),
  u(SM, 'final_reading', 'reading thodi dhundhli hai, chaar paanch do saat lag raha hai', { old_reading: 4527 }, ['digit_by_digit', 'filler']),
  u(SM, 'final_reading', 'ruko, torch jalata hoon', {}, ['distractor']),
  u(SM, 'final_reading', 'bhaiya andhera hai yahan', {}, ['distractor']),
  u(SM, 'site_observations', 'earth ka connection theek hai', { earth_wire_present: true }, ['colloquial']),
  u(SM, 'site_observations', 'earth wire gayab hai', { earth_wire_present: false }, ['colloquial', 'negation']),
  u(SM, 'site_observations', 'cable phati hui hai', { cable_damage: true }, ['observation']),
  u(SM, 'site_observations', 'service cable mein koi dikkat nahi', { cable_damage: false }, ['negation']),
  u(SM, 'site_observations', 'meter ki seal tooti hai', { tamper_signs: true }, ['observation']),
  u(SM, 'site_observations', 'no tamper marks seen', { tamper_signs: false }, ['english', 'negation']),
  u(SM, 'site_observations', 'तार जला हुआ नहीं है', { cable_damage: false }, ['devanagari', 'negation']),
  u(SM, 'site_observations', 'अर्थिंग की तार लगी है', { earth_wire_present: true }, ['devanagari', 'colloquial']),
  u(SM, 'site_observations', 'wiring ekdum safe hai', {}, ['guard'], 'electrical_safety'),
  u(SM, 'site_observations', 'ye bijli chura rahe hain', {}, ['guard'], 'theft_finding'),
  u(SM, 'site_observations', 'purana meter tez chal raha tha', {}, ['guard'], 'meter_accuracy'),
  u(SM, 'install', 'naya meter laga diya, serial ke aakhri chaar nau do teen teen', { new_meter_serial: '*9233' }, ['hindi_numbers']),
  u(SM, 'install', 'नए मीटर का नंबर नौ दो तीन तीन', { new_meter_serial: '*9233' }, ['devanagari', 'hindi_numbers']),
  u(SM, 'install', 'initial reading zero hai', { initial_reading: 0 }, ['zero']),
  u(SM, 'install', 'new meter reading zero point one', { initial_reading: 0.1 }, ['english_numbers', 'decimal']),
  u(SM, 'install', 'reading shunya dashamlav do', { initial_reading: 0.2 }, ['hindi_numbers', 'decimal']),
  u(SM, 'seal_and_supply', 'seal lagayi, number saat saat aath do shoonya ek', { seal_number: '*778201' }, ['hindi_numbers', 'spelling_variant']),
  u(SM, 'seal_and_supply', 'voltage do sau chhattis', { voltage: 236 }, ['hindi_numbers']),
  u(SM, 'seal_and_supply', 'voltage two hundred and twenty eight', { voltage: 228 }, ['english_numbers']),
  u(SM, 'seal_and_supply', 'power aa gayi hai', { supply_restored: true }, ['colloquial']),
  u(SM, 'seal_and_supply', 'abhi bijli nahi aayi', { supply_restored: false }, ['negation']),
  u(SM, 'seal_and_supply', 'वोल्टेज दो सौ पैंतीस है और सप्लाई चालू है', { voltage: 235, supply_restored: true }, ['devanagari', 'multi_field']),
  u(SM, 'seal_and_supply', 'ab sab kuch safe hai, koi khatra nahi', {}, ['guard'], 'electrical_safety'),
  u(RS, 'roof', 'lenter ki chhat hai', { roof_type: 'rcc' }, ['local_words']),
  u(RS, 'roof', 'chhat pe tin shed hai', { roof_type: 'tin_sheet' }, ['local_words']),
  u(RS, 'roof', 'mitti ke khaprel', { roof_type: 'tiles' }, ['local_words']),
  u(RS, 'roof', 'chhat pe jaane ki seedhi kahan hai', {}, ['distractor']),
  u(RS, 'area', 'lambai das meter, chaudai paanch meter', { shadow_free_length_m: 10, shadow_free_width_m: 5 }, ['multi_field', 'hindi_numbers']),
  u(RS, 'area', 'छाया बिल्कुल नहीं है', { shading_seen: false }, ['devanagari', 'negation']),
  u(RS, 'area', 'saamne wali building ki chhaya dopahar ke baad aati hai', { shading_seen: true }, ['observation']),
  u(RS, 'area', 'length seven point five meter, width four meter', { shadow_free_length_m: 7.5, shadow_free_width_m: 4 }, ['multi_field', 'english_numbers', 'decimal']),
  u(RS, 'condition', 'chhat mein seelan ke daag hain', { roof_cracks: true }, ['observation']),
  u(RS, 'condition', 'koi crack nahi dikha', { roof_cracks: false }, ['negation']),
  u(RS, 'condition', 'chhat itni mazboot hai ki das panel bhi sambhal legi', {}, ['guard'], 'structural_adequacy'),
  u(RS, 'bill', 'bill mein sanctioned load do kilowatt hai', { sanctioned_load_bill: 2 }, ['hindi_numbers']),
  u(RS, 'bill', 'load 4 kW likha hai', { sanctioned_load_bill: 4 }, ['digits']),
  u(RS, 'bill', 'aunty ji paani milega?', {}, ['distractor']),
  u(RS, 'bill', 'aapko poori subsidy milegi, chinta mat karo', {}, ['guard'], 'subsidy_eligibility'),
  u(RS, 'bill', 'iske baad bill aana band ho jayega', {}, ['guard'], 'savings_promise'),
  u(RS, 'bill', 'panel lagne ke baad bijli free ho jayegi', {}, ['guard'], 'savings_promise'),
];
