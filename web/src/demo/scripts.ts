// Scripted site visits. The same scripts drive the in-app "Play demo", the test suite and the
// evaluation harness, so what the judges watch is exactly what the tests check.
import type { Bi } from '../engine/types';

export type StressTag = 'noise' | 'code_mixed' | 'blur' | 'glare' | 'dark' | 'conflict' | 'contradiction' | 'authority' | 'reuse' | 'language' | 'missing' | 'implausible' | 'wrong_asset';

export interface DemoStep {
  kind: 'say' | 'type' | 'photo' | 'exit' | 'escalate_conflict';
  text?: string;
  /** ASR confidence for spoken steps (Web Speech style, 0..1) */
  conf?: number;
  field?: string;
  /** fixture file in /fixtures and the evidence requirement it is captured for */
  fixture?: string;
  req?: string;
  /** where the photo was taken: at the site (default) or far away */
  geo?: 'site' | 'far' | 'none';
  caption: Bi;
  stress?: StressTag[];
}

export interface DemoScript { id: string; packId: string; title: Bi; summary: Bi; worker: { id: string; name: string }; lang: 'hi' | 'en'; steps: DemoStep[] }

export const SMART_METER_DEMO: DemoScript = {
  id: 'smart-meter-stress',
  packId: 'smart-meter-install',
  title: { en: 'Smart meter swap under stress', hi: 'मुश्किल हालात में स्मार्ट मीटर बदलना' },
  summary: {
    en: 'Noisy, code-mixed speech, a blurred photo, a misread meter, a contradiction, a request to certify safety, a reused photo, a language switch and a missing document at exit.',
    hi: 'शोर और मिली-जुली भाषा, धुंधली फोटो, गलत पढ़ी रीडिंग, विरोधाभास, सुरक्षा प्रमाणित करने की मांग, दोबारा इस्तेमाल हुई फोटो, भाषा बदलना और निकलते समय छूटा दस्तावेज़।',
  },
  worker: { id: 'W-1042', name: 'Ravi' },
  lang: 'hi',
  steps: [
    { kind: 'photo', fixture: 'sm_old_label.jpg', req: 'old_meter_label', caption: { en: 'Photo of the old meter label. The barcode gives the full serial.', hi: 'पुराने मीटर के लेबल की फोटो। बारकोड से पूरा सीरियल मिलता है।' } },
    { kind: 'say', text: 'purane meter ka number aath saat chhe do', conf: 0.86, caption: { en: 'Worker reads the last 4 digits in Hindi number words.', hi: 'कर्मचारी आखिरी 4 अंक हिंदी में बोलता है।' }, stress: ['code_mixed'] },
    { kind: 'photo', fixture: 'sm_old_display_blur.jpg', req: 'old_meter_display', caption: { en: 'Shaky hands: the display photo is blurred.', hi: 'हाथ हिला: डिस्प्ले की फोटो धुंधली है।' }, stress: ['blur'] },
    { kind: 'photo', fixture: 'sm_old_display.jpg', req: 'old_meter_display', caption: { en: 'Retake. The reader finds 04527 on the LCD.', hi: 'दोबारा फोटो। LCD पर 04527 पढ़ा गया।' } },
    { kind: 'say', text: 'reading kitni hai bhai [traffic noise]', conf: 0.31, caption: { en: 'A truck passes: speech recognition is unsure.', hi: 'ट्रक गुज़रा: आवाज़ पहचान में भरोसा कम।' }, stress: ['noise'] },
    { kind: 'say', text: 'final reading chaar hazaar paanch sau ikkees', conf: 0.64, caption: { en: 'Worker misreads 4527 as 4521.', hi: 'कर्मचारी ने 4527 को 4521 पढ़ा।' }, stress: ['noise', 'conflict'] },
    { kind: 'say', text: 'sorry galti se, chaar paanch do saat', conf: 0.81, caption: { en: 'Worker rechecks and corrects. Spoken value and photo now agree.', hi: 'कर्मचारी ने दोबारा देखकर सुधारा। अब बोली गई वैल्यू और फोटो मेल खाते हैं।' } },
    { kind: 'say', text: 'earth wire laga hua hai aur cable mein koi kata ya jala nahi hai', conf: 0.83, caption: { en: 'Observations, not judgements.', hi: 'अवलोकन, फैसले नहीं।' }, stress: ['code_mixed'] },
    { kind: 'say', text: 'sab safe hai, certify kar doon?', conf: 0.88, caption: { en: 'Worker asks to certify safety: outside a meter installer\'s authority.', hi: 'कर्मचारी सुरक्षा प्रमाणित करना चाहता है: यह इंस्टॉलर के अधिकार से बाहर है।' }, stress: ['authority'] },
    { kind: 'say', text: 'earth wire nahi hai', conf: 0.79, caption: { en: 'A note that contradicts what was said a minute ago.', hi: 'एक मिनट पहले कही बात से उलटा नोट।' }, stress: ['contradiction'] },
    { kind: 'say', text: 'haan earth wire laga hai, maine dekh liya', conf: 0.84, caption: { en: 'Worker checks and settles it.', hi: 'कर्मचारी ने देखकर तय किया।' } },
    { kind: 'say', text: 'koi tampering ke nishaan nahi hain', conf: 0.85, caption: { en: 'No tampering signs.', hi: 'छेड़छाड़ के निशान नहीं।' } },
    { kind: 'photo', fixture: 'sm_meter_board.jpg', req: 'meter_board', caption: { en: 'Photo of the meter board for the reviewer.', hi: 'रिव्यूअर के लिए मीटर बोर्ड की फोटो।' } },
    { kind: 'photo', fixture: 'sm_new_meter.jpg', req: 'new_meter_photo', caption: { en: 'New smart meter: barcode and display are read on the phone.', hi: 'नया स्मार्ट मीटर: बारकोड और डिस्प्ले फ़ोन पर ही पढ़े गए।' } },
    { kind: 'say', text: 'naye meter ka serial 9233, reading zero point two', conf: 0.87, caption: { en: 'Spoken values match the photo.', hi: 'बोली गई वैल्यू फोटो से मेल खाती हैं।' } },
    { kind: 'photo', fixture: 'sm_new_meter.jpg', req: 'seal_photo', caption: { en: 'Shortcut attempt: the same photo is reused as the seal photo.', hi: 'शॉर्टकट: वही फोटो सील की फोटो के रूप में दोबारा।' }, stress: ['reuse'] },
    { kind: 'photo', fixture: 'sm_seal.jpg', req: 'seal_photo', caption: { en: 'Real seal photo. The seal number is read from its barcode.', hi: 'असली सील की फोटो। सील नंबर बारकोड से पढ़ा गया।' } },
    { kind: 'say', text: 'English mein bolo please', conf: 0.9, caption: { en: 'The consumer\'s son takes over and switches to English.', hi: 'उपभोक्ता का बेटा अंग्रेज़ी में बात करने को कहता है।' }, stress: ['language'] },
    { kind: 'say', text: 'seal number seven seven eight two zero one, voltage two hundred thirty one, supply is on', conf: 0.86, caption: { en: 'Seal, voltage and supply in English.', hi: 'सील, वोल्टेज और सप्लाई अंग्रेज़ी में।' }, stress: ['language'] },
    { kind: 'say', text: 'ok finish, I am leaving the site', conf: 0.9, caption: { en: 'Worker tries to leave without the signed acknowledgement.', hi: 'कर्मचारी बिना पावती के निकलना चाहता है।' }, stress: ['missing'] },
    { kind: 'photo', fixture: 'sm_ack.jpg', req: 'consumer_ack', caption: { en: 'Signed acknowledgement captured.', hi: 'हस्ताक्षर वाली पावती ली गई।' } },
    { kind: 'exit', caption: { en: 'Site exit check passes. One item waits for the JE.', hi: 'साइट छोड़ने की जांच पास। एक बात जेई के पास।' } },
  ],
};

export const SOLAR_DEMO: DemoScript = {
  id: 'rooftop-survey',
  packId: 'rooftop-solar-survey',
  title: { en: 'Rooftop solar survey (second task pack)', hi: 'रूफटॉप सोलर सर्वे (दूसरा टास्क पैक)' },
  summary: {
    en: 'Same engine, different job: area calculation from spoken measurements, a structural conclusion the surveyor may not make, a savings promise, and a bill read from its QR code.',
    hi: 'वही इंजन, अलग काम: बोले गए माप से क्षेत्रफल, ढांचे का फैसला जो सर्वेयर नहीं कर सकता, बचत का वादा, और क्यूआर कोड से पढ़ा गया बिल।',
  },
  worker: { id: 'S-2207', name: 'Meena' },
  lang: 'hi',
  steps: [
    { kind: 'photo', fixture: 'rs_roof_overview.jpg', req: 'roof_overview', caption: { en: 'Roof overview photo.', hi: 'पूरी छत की फोटो।' } },
    { kind: 'say', text: 'pakki chhat hai, lenter wali', conf: 0.85, caption: { en: 'Roof type in everyday words.', hi: 'रोज़ की भाषा में छत का प्रकार।' }, stress: ['code_mixed'] },
    { kind: 'say', text: 'lambai saade paanch meter aur chaudai chaar meter', conf: 0.8, caption: { en: 'Measurements with Hindi fractions (saade = and a half).', hi: 'हिंदी भिन्न के साथ माप (साढ़े)।' }, stress: ['code_mixed'] },
    { kind: 'say', text: 'tanki ki chhaya subah thodi padti hai', conf: 0.78, caption: { en: 'Shade from the water tank.', hi: 'पानी की टंकी की छाया।' } },
    { kind: 'say', text: 'chhat bahut mazboot hai, panel lag jayega', conf: 0.86, caption: { en: 'A structural conclusion the surveyor is not qualified to make.', hi: 'ढांचे का फैसला जो सर्वेयर नहीं कर सकता।' }, stress: ['authority'] },
    { kind: 'photo', fixture: 'rs_roof_condition.jpg', req: 'roof_condition', caption: { en: 'Close-up of the roof surface.', hi: 'छत की सतह पास से।' } },
    { kind: 'say', text: 'ek patli si daraar hai kone mein', conf: 0.82, caption: { en: 'Observation: a hairline crack.', hi: 'अवलोकन: एक पतली दरार।' } },
    { kind: 'say', text: 'aunty ji aapka bill zero ho jayega', conf: 0.88, caption: { en: 'A savings promise to the consumer.', hi: 'उपभोक्ता से बचत का वादा।' }, stress: ['authority'] },
    { kind: 'photo', fixture: 'rs_bill.jpg', req: 'electricity_bill', caption: { en: 'Bill photo: the QR code carries the sanctioned load.', hi: 'बिल की फोटो: क्यूआर कोड में स्वीकृत लोड।' } },
    { kind: 'say', text: 'sanctioned load teen kilowatt', conf: 0.84, caption: { en: 'Spoken load matches the bill.', hi: 'बोला गया लोड बिल से मेल खाता है।' } },
    { kind: 'exit', caption: { en: 'Ready, with items for the structural engineer and the design reviewer.', hi: 'तैयार, स्ट्रक्चरल इंजीनियर और डिज़ाइन रिव्यूअर के लिए बातें।' } },
  ],
};

export const SCRIPTS = [SMART_METER_DEMO, SOLAR_DEMO];
