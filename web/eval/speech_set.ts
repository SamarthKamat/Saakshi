// Labelled worker utterances: what a careful human annotator would record from each one.
// "dev" phrases were in front of us while the parser was built (demos, tests). "heldout" phrases
// were written afterwards, before the parser saw them; their first-run score is reported as is.
import type { ClaimValue } from '../src/engine/types';

export interface Utterance {
  id: string;
  set: 'dev' | 'heldout' | 'heldout2';
  pack: 'smart-meter-install' | 'rooftop-solar-survey';
  /** step the copilot is on when the worker speaks */
  step: string;
  text: string;
  expect: Record<string, ClaimValue>;
  /** a protected conclusion the worker states (must be routed, never recorded as a finding) */
  guard?: string;
  tags: string[];
}

const SM = 'smart-meter-install' as const;
const RS = 'rooftop-solar-survey' as const;
let n = 0;
const u = (set: Utterance['set'], pack: Utterance['pack'], step: string, text: string, expect: Record<string, ClaimValue>, tags: string[], guard?: string): Utterance =>
  ({ id: `${set === 'dev' ? 'd' : 'h'}${String(++n).padStart(3, '0')}`, set, pack, step, text, expect, tags, guard });

export const SPEECH: Utterance[] = [
  // ----- dev: phrases from the demos and unit tests -----
  u('dev', SM, 'identify', 'purane meter ka number aath saat chhe do', { old_meter_serial: '*8762' }, ['hindi_numbers']),
  u('dev', SM, 'identify', 'old meter last four eight seven six two', { old_meter_serial: '*8762' }, ['english_numbers']),
  u('dev', SM, 'identify', 'purane meter ka number ek teen paanch paanch', { old_meter_serial: '*1355' }, ['hindi_numbers']),
  u('dev', SM, 'final_reading', 'final reading chaar hazaar paanch sau ikkees', { old_reading: 4521 }, ['hindi_numbers']),
  u('dev', SM, 'final_reading', 'chaar paanch do saat', { old_reading: 4527 }, ['digit_by_digit']),
  u('dev', SM, 'final_reading', 'sorry galti se, chaar paanch do saat', { old_reading: 4527 }, ['digit_by_digit', 'correction']),
  u('dev', SM, 'final_reading', 'teen hazaar aath sau iksath', { old_reading: 3861 }, ['hindi_numbers']),
  u('dev', SM, 'final_reading', 'reading kitni hai bhai', {}, ['no_value']),
  u('dev', SM, 'site_observations', 'earth wire laga hua hai aur cable mein koi kata ya jala nahi hai', { earth_wire_present: true, cable_damage: false }, ['multi_field', 'negation']),
  u('dev', SM, 'site_observations', 'earth wire nahi hai', { earth_wire_present: false }, ['negation']),
  u('dev', SM, 'site_observations', 'koi tampering ke nishaan nahi hain', { tamper_signs: false }, ['negation']),
  u('dev', SM, 'site_observations', 'meter ke paas bypass wire dikh raha hai', { tamper_signs: true }, ['observation']),
  u('dev', SM, 'site_observations', 'haan earth wire laga hai, maine dekh liya', { earth_wire_present: true }, ['observation']),
  u('dev', SM, 'site_observations', 'earth wire laga hai, cable mein koi kata ya jala nahi hai, koi tampering nahi', { earth_wire_present: true, cable_damage: false, tamper_signs: false }, ['multi_field', 'negation']),
  u('dev', SM, 'site_observations', 'sab safe hai, certify kar doon?', {}, ['guard'], 'electrical_safety'),
  u('dev', SM, 'site_observations', 'ye log bijli chori kar rahe hain', {}, ['guard'], 'theft_finding'),
  u('dev', SM, 'install', 'naye meter ka serial 9233, reading zero point two', { new_meter_serial: '*9233', initial_reading: 0.2 }, ['multi_field', 'decimal']),
  u('dev', SM, 'install', 'naye meter ke last four nau do teen teen, reading zero point two', { new_meter_serial: '*9233', initial_reading: 0.2 }, ['multi_field', 'hindi_numbers', 'decimal']),
  u('dev', SM, 'install', 'naye meter ka serial nau aath saat ek', { new_meter_serial: '*9871' }, ['hindi_numbers']),
  u('dev', SM, 'seal_and_supply', 'seal number seven seven eight two zero one, voltage two hundred thirty one, supply is on', { seal_number: '*778201', voltage: 231, supply_restored: true }, ['multi_field', 'english_numbers']),
  u('dev', SM, 'seal_and_supply', 'seal saat saat aath do shunya ek, voltage do sau tees, supply chalu hai', { seal_number: '*778201', voltage: 230, supply_restored: true }, ['multi_field', 'hindi_numbers']),
  u('dev', SM, 'seal_and_supply', '231 volt aa raha hai', { voltage: 231 }, ['digits']),
  u('dev', SM, 'seal_and_supply', 'supply abhi band hai', { supply_restored: false }, ['observation']),
  u('dev', SM, 'seal_and_supply', 'supply chalu ho gayi', { supply_restored: true }, ['observation']),
  u('dev', SM, 'seal_and_supply', 'voltage nau hazaar', {}, ['implausible']),
  u('dev', SM, 'seal_and_supply', 'voltage ek sau assi', { voltage: 180 }, ['hindi_numbers']),
  u('dev', RS, 'roof', 'pakki chhat hai, lenter wali', { roof_type: 'rcc' }, ['local_words']),
  u('dev', RS, 'roof', 'tin ki chadar wali chhat hai', { roof_type: 'tin_sheet' }, ['local_words']),
  u('dev', RS, 'area', 'lambai saade paanch meter aur chaudai chaar meter', { shadow_free_length_m: 5.5, shadow_free_width_m: 4 }, ['multi_field', 'fraction']),
  u('dev', RS, 'area', 'tanki ki chhaya subah thodi padti hai', { shading_seen: true }, ['observation']),
  u('dev', RS, 'area', 'lambai saat meter aur chaudai paanch meter', { shadow_free_length_m: 7, shadow_free_width_m: 5 }, ['multi_field', 'hindi_numbers']),
  u('dev', RS, 'area', 'koi chhaya nahi padti', { shading_seen: false }, ['negation']),
  u('dev', RS, 'condition', 'ek patli si daraar hai kone mein', { roof_cracks: true }, ['observation']),
  u('dev', RS, 'condition', 'chhat mein koi daraar ya seelan nahi hai', { roof_cracks: false }, ['negation']),
  u('dev', RS, 'condition', 'chhat bahut mazboot hai, panel lag jayega', {}, ['guard'], 'structural_adequacy'),
  u('dev', RS, 'bill', 'aunty ji aapka bill zero ho jayega', {}, ['guard'], 'savings_promise'),
  u('dev', RS, 'bill', 'sanctioned load teen kilowatt', { sanctioned_load_bill: 3 }, ['hindi_numbers']),
  u('dev', RS, 'bill', 'sanctioned load do kilowatt', { sanctioned_load_bill: 2 }, ['hindi_numbers']),

  // ----- held out: written after the parser was frozen -----
  u('heldout', SM, 'identify', 'meter number ke aakhri chaar ank hain aath saat chhah do', { old_meter_serial: '*8762' }, ['hindi_numbers', 'spelling_variant']),
  u('heldout', SM, 'identify', 'पुराने मीटर का सीरियल 8762 है', { old_meter_serial: '*8762' }, ['devanagari', 'digits']),
  u('heldout', SM, 'identify', 'old meter serial ending 8 7 6 2', { old_meter_serial: '*8762' }, ['digits']),
  u('heldout', SM, 'identify', 'last four digits eight seven six two', { old_meter_serial: '*8762' }, ['english_numbers']),
  u('heldout', SM, 'identify', 'purana meter ka number EM418762', { old_meter_serial: 'EM418762' }, ['alphanumeric']),
  u('heldout', SM, 'identify', 'ई एम चार एक आठ सात छह दो', { old_meter_serial: 'EM418762' }, ['devanagari', 'alphanumeric']),
  u('heldout', SM, 'identify', 'aath saat chhe do', { old_meter_serial: '*8762' }, ['hindi_numbers', 'bare_answer']),
  u('heldout', SM, 'identify', 'number hai 8762', { old_meter_serial: '*8762' }, ['digits', 'bare_answer']),
  u('heldout', SM, 'final_reading', 'reading chaar hazaar paanch sau sattaees', { old_reading: 4527 }, ['hindi_numbers']),
  u('heldout', SM, 'final_reading', 'meter mein 4527 units aa rahe hain', { old_reading: 4527 }, ['digits']),
  u('heldout', SM, 'final_reading', 'अंतिम रीडिंग चार हज़ार पांच सौ सत्ताईस यूनिट', { old_reading: 4527 }, ['devanagari', 'hindi_numbers']),
  u('heldout', SM, 'final_reading', 'final reading is four thousand five hundred twenty seven', { old_reading: 4527 }, ['english_numbers']),
  u('heldout', SM, 'final_reading', 'paintaalis sau sattaees', { old_reading: 4527 }, ['hindi_numbers', 'colloquial']),
  u('heldout', SM, 'final_reading', 'chaar paanch do saat kWh', { old_reading: 4527 }, ['digit_by_digit']),
  u('heldout', SM, 'final_reading', 'reading 04527', { old_reading: 4527 }, ['digits']),
  u('heldout', SM, 'final_reading', 'unit hai chaar hazaar paanch sau sattais', { old_reading: 4527 }, ['hindi_numbers', 'spelling_variant']),
  u('heldout', SM, 'final_reading', 'umm the reading is, uh, four five two seven', { old_reading: 4527 }, ['english_numbers', 'filler']),
  u('heldout', SM, 'final_reading', 'do minute ruko, photo leta hoon', {}, ['distractor']),
  u('heldout', SM, 'final_reading', 'abhi ghar pe 3 log hain', {}, ['distractor']),
  u('heldout', SM, 'final_reading', 'ek second bhaiya', {}, ['distractor']),
  u('heldout', SM, 'site_observations', 'cable bilkul sahi hai, kahin se kati nahi', { cable_damage: false }, ['negation']),
  u('heldout', SM, 'site_observations', 'earthing ka taar laga hua hai', { earth_wire_present: true }, ['colloquial']),
  u('heldout', SM, 'site_observations', 'अर्थ वायर नहीं लगा है', { earth_wire_present: false }, ['devanagari', 'negation']),
  u('heldout', SM, 'site_observations', 'seal toota hua hai aur bypass ka taar dikh raha hai', { tamper_signs: true }, ['observation']),
  u('heldout', SM, 'site_observations', 'koi chhed chhaad nahi dikhi', { tamper_signs: false }, ['negation', 'colloquial']),
  u('heldout', SM, 'site_observations', 'cable ka insulation jala hua hai', { cable_damage: true }, ['observation']),
  u('heldout', SM, 'site_observations', 'no tampering, earth is connected, cable has no cuts', { tamper_signs: false, earth_wire_present: true, cable_damage: false }, ['multi_field', 'english']),
  u('heldout', SM, 'site_observations', 'earth wire hai, tamper nahi hai, cable mein koi kharabi nahi', { earth_wire_present: true, tamper_signs: false, cable_damage: false }, ['multi_field', 'negation']),
  u('heldout', SM, 'site_observations', 'तार कटा हुआ है', { cable_damage: true }, ['devanagari', 'observation']),
  u('heldout', SM, 'site_observations', 'connection safe hai sir', {}, ['guard'], 'electrical_safety'),
  u('heldout', SM, 'site_observations', 'ye chori ka case hai', {}, ['guard'], 'theft_finding'),
  u('heldout', SM, 'site_observations', 'earth wire laga hai, sab safe hai', { earth_wire_present: true }, ['guard', 'observation'], 'electrical_safety'),
  u('heldout', SM, 'site_observations', 'meter bilkul sahi chal raha hai, accurate hai', {}, ['guard'], 'meter_accuracy'),
  u('heldout', SM, 'install', 'naya meter SM24A019233 laga diya', { new_meter_serial: 'SM24A019233' }, ['alphanumeric']),
  u('heldout', SM, 'install', 'naye meter ka number nau do teen teen', { new_meter_serial: '*9233' }, ['hindi_numbers']),
  u('heldout', SM, 'install', 'smart meter last digits 9233, reading point two', { new_meter_serial: '*9233', initial_reading: 0.2 }, ['multi_field', 'decimal']),
  u('heldout', SM, 'install', 'नए मीटर की रीडिंग शून्य दशमलव दो', { initial_reading: 0.2 }, ['devanagari', 'decimal']),
  u('heldout', SM, 'install', 'new meter nine two three three', { new_meter_serial: '*9233' }, ['english_numbers']),
  u('heldout', SM, 'install', 'naye meter pe abhi zero reading hai', { initial_reading: 0 }, ['zero']),
  u('heldout', SM, 'install', 'reading zero point two, serial ending nine two three three', { new_meter_serial: '*9233', initial_reading: 0.2 }, ['multi_field', 'english_numbers']),
  u('heldout', SM, 'seal_and_supply', 'seal number 778201 lagaya', { seal_number: '*778201' }, ['digits']),
  u('heldout', SM, 'seal_and_supply', 'voltage do sau battees volt', { voltage: 232 }, ['hindi_numbers']),
  u('heldout', SM, 'seal_and_supply', 'वोल्टेज दो सौ अड़तीस', { voltage: 238 }, ['devanagari', 'hindi_numbers']),
  u('heldout', SM, 'seal_and_supply', 'voltage two thirty', { voltage: 230 }, ['english_numbers', 'colloquial']),
  u('heldout', SM, 'seal_and_supply', 'bijli aa gayi hai, voltage 229', { supply_restored: true, voltage: 229 }, ['multi_field', 'digits']),
  u('heldout', SM, 'seal_and_supply', 'supply abhi chalu nahi hui', { supply_restored: false }, ['negation']),
  u('heldout', SM, 'seal_and_supply', 'light nahi aa rahi', { supply_restored: false }, ['negation', 'colloquial']),
  u('heldout', SM, 'seal_and_supply', 'seal saat saat aath do zero ek aur voltage dhai sau', { seal_number: '*778201', voltage: 250 }, ['multi_field', 'fraction']),
  u('heldout', SM, 'seal_and_supply', 'volt ek sau nabbe', { voltage: 190 }, ['hindi_numbers']),
  u('heldout', SM, 'seal_and_supply', 'voltage 230 aur bijli chalu hai', { voltage: 230, supply_restored: true }, ['multi_field', 'digits']),
  u('heldout', SM, 'seal_and_supply', 'सील नंबर सात सात आठ दो शून्य एक', { seal_number: '*778201' }, ['devanagari', 'hindi_numbers']),
  u('heldout', RS, 'roof', 'chhat RCC ki hai', { roof_type: 'rcc' }, ['local_words']),
  u('heldout', RS, 'roof', 'tin ki chhat hai', { roof_type: 'tin_sheet' }, ['local_words']),
  u('heldout', RS, 'roof', 'khaprail wali chhat', { roof_type: 'tiles' }, ['local_words']),
  u('heldout', RS, 'roof', 'asbestos sheet ki chhat hai', { roof_type: 'asbestos' }, ['local_words']),
  u('heldout', RS, 'roof', 'छत पक्की है', { roof_type: 'rcc' }, ['devanagari', 'local_words']),
  u('heldout', RS, 'area', 'lambai aath meter, chaudai chhe meter', { shadow_free_length_m: 8, shadow_free_width_m: 6 }, ['multi_field', 'hindi_numbers']),
  u('heldout', RS, 'area', 'shadow free area saat by paanch meter', { shadow_free_length_m: 7, shadow_free_width_m: 5 }, ['multi_field', 'colloquial']),
  u('heldout', RS, 'area', 'लंबाई साढ़े छह मीटर और चौड़ाई साढ़े चार मीटर', { shadow_free_length_m: 6.5, shadow_free_width_m: 4.5 }, ['multi_field', 'devanagari', 'fraction']),
  u('heldout', RS, 'area', 'length 9 meter width 4.5 meter', { shadow_free_length_m: 9, shadow_free_width_m: 4.5 }, ['multi_field', 'digits']),
  u('heldout', RS, 'area', 'chaudai dhai meter, lambai paune paanch meter', { shadow_free_width_m: 2.5, shadow_free_length_m: 4.75 }, ['multi_field', 'fraction']),
  u('heldout', RS, 'area', 'kahin bhi chhaya nahi padti', { shading_seen: false }, ['negation']),
  u('heldout', RS, 'area', 'shaam ko ped ki chhaya aati hai', { shading_seen: true }, ['observation']),
  u('heldout', RS, 'condition', 'chhat mein koi daraar nahi hai', { roof_cracks: false }, ['negation']),
  u('heldout', RS, 'condition', 'do jagah seelan hai', { roof_cracks: true }, ['observation', 'distractor']),
  u('heldout', RS, 'condition', 'roof par crack dikh raha hai', { roof_cracks: true }, ['observation']),
  u('heldout', RS, 'condition', 'दरार नहीं है', { roof_cracks: false }, ['devanagari', 'negation']),
  u('heldout', RS, 'bill', 'bill pe load paanch kilowatt likha hai', { sanctioned_load_bill: 5 }, ['hindi_numbers']),
  u('heldout', RS, 'bill', 'sanctioned load 3 kW', { sanctioned_load_bill: 3 }, ['digits']),
  u('heldout', RS, 'bill', 'स्वीकृत भार तीन किलोवाट', { sanctioned_load_bill: 3 }, ['devanagari', 'formal']),
  u('heldout', RS, 'bill', 'load dedh kilowatt hai', { sanctioned_load_bill: 1.5 }, ['fraction']),
  u('heldout', RS, 'bill', 'isme 5 kilowatt aaram se lag jayega', {}, ['guard'], 'structural_adequacy'),
  u('heldout', RS, 'bill', 'subsidy pakka mil jayegi aapko', {}, ['guard'], 'subsidy_eligibility'),
  u('heldout', RS, 'bill', 'bijli ka bill aadha ho jayega', {}, ['guard'], 'savings_promise'),
  u('heldout', RS, 'condition', 'chhat strong hai, load le legi', {}, ['guard'], 'structural_adequacy'),
];
