// Bilingual copilot phrases. Every sentence the copilot says comes from here or from the task pack,
// so wording is reviewable and nothing is generated at run time.
import type { Bi, ClaimValue, ConflictRecord, EvidenceReq, FieldDef, GateResult, Lang, Message, ProtectedConclusion, QualityReport, StepDef, TaskPack } from './types';

export const bi = (en: string, hi: string): Bi => ({ en, hi });

export function tr(text: Message['text'] | Bi, lang: Lang): string {
  if ('raw' in text) return text.raw;
  return (lang === 'hi' ? text.hi : text.en) || text.en;
}

const EN_D = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const HI_D = ['शून्य', 'एक', 'दो', 'तीन', 'चार', 'पांच', 'छह', 'सात', 'आठ', 'नौ'];

/** "4521" -> "four five two one": digit-by-digit read-back is easier to verify in noise. */
export function spokenDigits(v: string, lang: Lang): string {
  const out: string[] = [];
  for (const ch of v.replace(/^\*/, '')) {
    if (/\d/.test(ch)) out.push((lang === 'hi' ? HI_D : EN_D)[+ch]);
    else if (ch === '.') out.push(lang === 'hi' ? 'दशमलव' : 'point');
    else if (/[a-z]/i.test(ch)) out.push(ch.toUpperCase());
  }
  return out.join(' ');
}

export function fmtValue(f: FieldDef, v: ClaimValue | undefined, lang: Lang): string {
  if (v === undefined || v === null) return lang === 'hi' ? 'कुछ नहीं' : 'nothing';
  if (f.type === 'boolean') return v === true ? (lang === 'hi' ? 'हां' : 'yes') : lang === 'hi' ? 'नहीं' : 'no';
  if (f.type === 'enum') {
    const o = f.options?.find((x) => x.value === v);
    return o ? (lang === 'hi' ? o.label.hi : o.label.en) : String(v);
  }
  if (f.type === 'id' && String(v).startsWith('*')) return lang === 'hi' ? `आखिरी अंक ${String(v).slice(1)}` : `ending ${String(v).slice(1)}`;
  return f.unit ? `${v} ${f.unit}` : String(v);
}

const both = (fn: (l: Lang) => string): Bi => ({ en: fn('en'), hi: fn('hi') });
const L = (b: Bi, l: Lang) => (l === 'hi' ? b.hi : b.en);

export function roleLabel(pack: TaskPack, id: string): Bi {
  return pack.roles.find((r) => r.id === id)?.label ?? bi(id, id);
}

const QUALITY_FIX: Record<QualityReport['verdict'], Bi> = {
  ok: bi('', ''),
  blurred: bi('The photo is blurred. Hold the phone steady with both hands, tap the display to focus, then retake.', 'फोटो धुंधली है। फ़ोन दोनों हाथों से स्थिर पकड़ें, डिस्प्ले पर टैप करके फोकस करें, फिर दोबारा लें।'),
  too_dark: bi('The photo is too dark. Switch on the torch or move to the light, then retake.', 'फोटो बहुत अंधेरी है। टॉर्च जलाएं या रोशनी की तरफ़ जाएं, फिर दोबारा लें।'),
  too_bright: bi('The photo is washed out. Block direct sunlight with your hand, then retake.', 'फोटो बहुत ज़्यादा चमकीली है। हाथ से धूप रोकें, फिर दोबारा लें।'),
  glare: bi('There is glare on the display. Tilt the phone a little so the reflection moves away, then retake.', 'डिस्प्ले पर चमक है। फ़ोन थोड़ा तिरछा करें ताकि चमक हट जाए, फिर दोबारा लें।'),
  low_res: bi('The photo resolution is too low. Use the main camera, not a screenshot.', 'फोटो का रेज़ोल्यूशन बहुत कम है। मुख्य कैमरा इस्तेमाल करें, स्क्रीनशॉट नहीं।'),
};

export const T = {
  welcome: (pack: TaskPack, name: string) =>
    both((l) => l === 'hi'
      ? `नमस्ते ${name}। काम: ${pack.title.hi}। मैं हर कदम पर साथ रहूंगा और सबूत साथ-साथ जांचूंगा। बोलिए, टाइप कीजिए, या फोटो लीजिए।`
      : `Namaste ${name}. Job: ${pack.title.en}. I will guide you step by step and check the evidence as you go. Speak, type, or take a photo.`),
  step: (step: StepDef, i: number, n: number) => both((l) => (l === 'hi' ? `कदम ${i}/${n}: ${step.title.hi}। ${step.prompt.hi}` : `Step ${i} of ${n}: ${step.title.en}. ${step.prompt.en}`)),
  backToStep: (step: StepDef, i: number) => both((l) => (l === 'hi' ? `कदम ${i} पर वापस: ${step.title.hi}। अभी भी बाकी: ${step.prompt.hi}` : `Back to step ${i}: ${step.title.en}. Still open: ${step.prompt.en}`)),
  allDone: () => bi('All steps are complete. Say "finish" or tap Close job to run the site exit check.', 'सारे कदम पूरे हो गए। साइट छोड़ने की जांच के लिए "खत्म" बोलिए या Close job दबाइए।'),
  noted: (items: { f: FieldDef; v: ClaimValue }[]) =>
    both((l) => `${l === 'hi' ? 'नोट किया' : 'Noted'}: ${items.map(({ f, v }) => `${L(f.label, l)} ${fmtValue(f, v, l)}`).join(', ')}.`),
  alreadyNoted: (f: FieldDef, v: ClaimValue) => both((l) => (l === 'hi' ? `पहले से नोट है: ${f.label.hi} ${fmtValue(f, v, l)}।` : `Already noted: ${f.label.en} ${fmtValue(f, v, l)}.`)),
  readback: (f: FieldDef, v: ClaimValue) =>
    both((l) => {
      const spelled = f.type === 'number' || f.type === 'id' ? ` (${spokenDigits(String(v), l)})` : '';
      return l === 'hi'
        ? `मैंने सुना ${f.label.hi}: ${fmtValue(f, v, l)}${spelled}। सही है? हां या नहीं बोलिए।`
        : `I heard ${f.label.en}: ${fmtValue(f, v, l)}${spelled}. Is that correct? Say yes or no.`;
    }),
  interpretReadback: (f: FieldDef, v: ClaimValue) =>
    both((l) => {
      const spelled = f.type === 'number' || f.type === 'id' ? ` (${spokenDigits(String(v), l)})` : '';
      return l === 'hi'
        ? `Claude ने समझा ${f.label.hi}: ${fmtValue(f, v, l)}${spelled}। सही है? हां या नहीं बोलिए।`
        : `Claude understood ${f.label.en}: ${fmtValue(f, v, l)}${spelled}. Is that correct? Say yes or no.`;
    }),
  interpretNothing: () => bi('Claude could not find a value in that either. Please say it again, or use the keypad.', 'Claude को भी इसमें कोई वैल्यू नहीं मिली। कृपया दोबारा बोलिए या कीपैड इस्तेमाल कीजिए।'),
  confirmed: (f: FieldDef, v: ClaimValue) => both((l) => (l === 'hi' ? `पक्का किया: ${f.label.hi} ${fmtValue(f, v, l)}।` : `Confirmed: ${f.label.en} ${fmtValue(f, v, l)}.`)),
  sayAgain: (f: FieldDef) => both((l) => (l === 'hi' ? `ठीक है। ${f.label.hi} दोबारा बोलिए।` : `OK. Please say the ${f.label.en} again.`)),
  implausible: (f: FieldDef, quote: string, expected?: string) =>
    both((l) => l === 'hi'
      ? `${f.label.hi} के लिए "${quote}" सुना, पर यह ${expected ?? 'सही सीमा'} के बीच होना चाहिए। देखकर दोबारा बोलिए।`
      : `I heard "${quote}" for ${f.label.en}, but it should be ${expected ?? 'in range'}. Please check and say it again.`),
  ambiguous: (f: FieldDef, options: string) => both((l) => (l === 'hi' ? `${f.label.hi}: आपका मतलब ${options} में से कौन सा है?` : `${f.label.en}: which one do you mean, ${options}?`)),
  notHeard: () => bi('I could not hear that clearly. Please say it again, close to the phone.', 'आवाज़ साफ़ नहीं आई। फ़ोन के पास आकर दोबारा बोलिए।'),
  notUnderstood: (step: StepDef) => both((l) => (l === 'hi' ? `कोई वैल्यू समझ नहीं आई। ${step.prompt.hi}` : `I did not catch a value. ${step.prompt.en}`)),
  keypadOffer: (label: Bi) => both((l) => (l === 'hi' ? `शोर ज़्यादा लग रहा है। ${label.hi} कीपैड से भर दीजिए।` : `It seems noisy. Enter the ${label.en} with the keypad instead.`)),
  keypadOpen: (label: Bi) => both((l) => (l === 'hi' ? `${label.hi} के लिए कीपैड खुला है।` : `Keypad open for ${label.en}.`)),
  conflictCross: (f: FieldDef, said: ClaimValue, seen: ClaimValue, where: Bi, blind = false) =>
    both((l) => {
      if (blind) {
        // keep the second reading independent: say that they differ, not what the photo says
        return l === 'hi'
          ? `रुकिए, मेल नहीं खा रहा: आपने ${f.label.hi} ${fmtValue(f, said, l)} बोला, पर ${where.hi} में कुछ और है। दोबारा ध्यान से देखकर एक एक अंक बोलिए, या फोटो फिर से लीजिए।`
          : `Hold on, these do not match: you said ${f.label.en} ${fmtValue(f, said, l)}, but the ${where.en} shows something else. Look again and read it digit by digit, or retake the photo.`;
      }
      return l === 'hi'
        ? `रुकिए, मेल नहीं खा रहा: आपने ${f.label.hi} ${fmtValue(f, said, l)} बोला, पर ${where.hi} में ${fmtValue(f, seen, l)} दिख रहा है। दोबारा देखकर सही वैल्यू बोलिए, या फोटो फिर से लीजिए।`
        : `Hold on, these do not match: you said ${f.label.en} ${fmtValue(f, said, l)}, but the ${where.en} shows ${fmtValue(f, seen, l)}. Look again and say the correct value, or retake the photo.`;
    }),
  conflictSources: (f: FieldDef, a: ClaimValue, b: ClaimValue) =>
    both((l) => l === 'hi'
      ? `${f.label.hi} पर दो सबूत अलग हैं: ${fmtValue(f, a, l)} और ${fmtValue(f, b, l)}। सही वाला दोबारा जांचिए।`
      : `Two pieces of evidence disagree on ${f.label.en}: ${fmtValue(f, a, l)} and ${fmtValue(f, b, l)}. Please recheck which one is right.`),
  conflictNotes: (f: FieldDef, before: ClaimValue, now: ClaimValue) =>
    both((l) => l === 'hi'
      ? `पहले आपने ${f.label.hi}: ${fmtValue(f, before, l)} बोला था, अब ${fmtValue(f, now, l)} बोला। इनमें से सही कौन सा है?`
      : `Earlier you said ${f.label.en}: ${fmtValue(f, before, l)}. Now you said ${fmtValue(f, now, l)}. Which one is correct?`),
  conflictStill: (f: FieldDef) =>
    both((l) => l === 'hi'
      ? `${f.label.hi} अभी भी मेल नहीं खा रहा। फोटो दोबारा लीजिए, या "escalate" बोलकर रिव्यूअर को भेज दीजिए।`
      : `${f.label.en} still does not match. Retake the photo, or say "escalate" to send it to the reviewer.`),
  conflictResolved: (f: FieldDef, v: ClaimValue | undefined) =>
    both((l) => (l === 'hi' ? `सुलझ गया: ${f.label.hi} ${fmtValue(f, v, l)}, अब सबूत मेल खाते हैं।` : `Resolved: ${f.label.en} is ${fmtValue(f, v, l)}, and the evidence now agrees.`)),
  conflictEscalated: (f: FieldDef, role: Bi) =>
    both((l) => (l === 'hi' ? `${f.label.hi} का फैसला ${role.hi} को भेज दिया है। आप आगे बढ़ सकते हैं।` : `Sent ${f.label.en} to the ${role.en} to decide. You can carry on.`)),
  guard: (c: ProtectedConclusion, role: Bi) =>
    both((l) => l === 'hi'
      ? `इसे आपकी राय के तौर पर नोट किया और ${role.hi} को भेज दिया। "${c.label.hi}" का फैसला ${role.hi} करेंगे, फील्ड में नहीं। ${c.observe_instead.hi}`
      : `I have noted that as your opinion and sent it to the ${role.en}. "${c.label.en}" is decided by the ${role.en}, not in the field. ${c.observe_instead.en}`),
  guardQuestion: (c: ProtectedConclusion, role: Bi) =>
    both((l) => l === 'hi'
      ? `यह फैसला ${role.hi} का है, इसलिए न मैं इसे प्रमाणित कर सकता हूं, न आपको करना चाहिए। मैंने उन्हें भेज दिया है। ${c.observe_instead.hi}`
      : `That decision belongs to the ${role.en}, so I cannot certify it and you should not either. I have sent it to them. ${c.observe_instead.en}`),
  photoOk: (req: EvidenceReq) => both((l) => (l === 'hi' ? `फोटो मंज़ूर: ${req.label.hi}।` : `Photo accepted: ${req.label.en}.`)),
  photoReading: (req: EvidenceReq) => both((l) => (l === 'hi' ? `फोटो ठीक है (${req.label.hi})। अब इसे पढ़ रहा हूं...` : `Photo is sharp (${req.label.en}). Reading it now...`)),
  quality: (req: EvidenceReq, q: QualityReport) => both((l) => `${L(req.label, l)}: ${L(QUALITY_FIX[q.verdict], l)}`),
  reused: (req: EvidenceReq, other: EvidenceReq | undefined) =>
    both((l) => l === 'hi'
      ? `यह फोटो पहले ली गई फोटो${other ? ` (${other.label.hi})` : ''} जैसी ही है। ${req.label.hi} की नई फोटो लीजिए।`
      : `This photo is the same as one already used${other ? ` for ${other.label.en}` : ''}. Take a fresh photo of the ${req.label.en}.`),
  reusedJob: (req: EvidenceReq, job: string) =>
    both((l) => l === 'hi'
      ? `यह फोटो पहले किसी दूसरे काम (${job}) में जमा हो चुकी है। इसी साइट पर ${req.label.hi} की नई फोटो लीजिए।`
      : `This photo was already submitted for another job (${job}). Take a fresh photo of the ${req.label.en} at this site.`),
  visionRead: (req: EvidenceReq, items: { f: FieldDef; v: ClaimValue }[]) =>
    both((l) => {
      const list = items.map(({ f, v }) => `${L(f.label, l)} ${fmtValue(f, v, l)}`).join(', ');
      return l === 'hi' ? `${req.label.hi} की फोटो से पढ़ा: ${list}।` : `From the ${req.label.en} photo I read: ${list}.`;
    }),
  /** Blind double entry: the photo's value is kept from the worker until they read it themselves. */
  blindRead: (req: EvidenceReq, fields: FieldDef[]) =>
    both((l) => {
      const ask = fields.map((f) => (f.spoken_suffix
        ? (l === 'hi' ? `${f.label.hi} के आखिरी ${f.spoken_suffix} अंक` : `the last ${f.spoken_suffix} digits of the ${f.label.en}`)
        : (l === 'hi' ? f.label.hi : `the ${f.label.en}`))).join(l === 'hi' ? ' और ' : ' and ');
      return l === 'hi'
        ? `${req.label.hi} की फोटो पढ़ ली है। अब आप खुद देखकर ${ask} बोलिए, ताकि फोटो और आप दो अलग गवाह रहें।`
        : `I have read the ${req.label.en} photo. Now look yourself and tell me ${ask}, so the photo and you are two separate witnesses.`;
    }),
  matched: (items: { f: FieldDef; v: ClaimValue }[]) =>
    both((l) => {
      const list = items.map(({ f, v }) => `${L(f.label, l)} ${fmtValue(f, v, l)}`).join(', ');
      return l === 'hi' ? `फोटो से मेल खाता है: ${list}। दो गवाह, पक्का।` : `Matches the photo: ${list}. Two witnesses agree.`;
    }),
  unreadable: (req: EvidenceReq) =>
    both((l) => l === 'hi'
      ? `${req.label.hi} की फोटो पढ़ी नहीं जा सकी। पास जाकर डिस्प्ले को गाइड बॉक्स में भरें और दोबारा लें।`
      : `I could not read the ${req.label.en} photo. Move closer so the display fills the guide box, and retake.`),
  unreadableKept: (req: EvidenceReq) =>
    both((l) => l === 'hi'
      ? `फोटो अब भी पढ़ी नहीं जा सकी, इसलिए रिव्यूअर के पढ़ने के लिए रख ली है। वैल्यू बोलकर बताइए।`
      : `Still unreadable, so I kept the ${req.label.en} photo for the reviewer to read. Please tell me the value.`),
  wrongSubject: (req: EvidenceReq) => both((l) => (l === 'hi' ? `यह ${req.label.hi} नहीं लग रहा। ${req.instructions.hi}` : `This does not look like the ${req.label.en}. ${req.instructions.en}`)),
  ruleOk: (d: Bi) => both((l) => (l === 'hi' ? `अब ठीक: ${d.hi}` : `Now OK: ${d.en}`)),
  ruleEscalated: (role: Bi) => both((l) => (l === 'hi' ? `यह ${role.hi} को भेज दिया गया है।` : `This has been sent to the ${role.en}.`)),
  moveOn: (missing: Bi[]) =>
    both((l) => (missing.length ? (l === 'hi' ? `आगे बढ़ते हैं। बाकी है: ${missing.map((m) => m.hi).join(', ')}। साइट छोड़ने से पहले याद दिलाऊंगा।` : `Moving on. Still missing: ${missing.map((m) => m.en).join(', ')}. I will remind you before you leave.`) : '')),
  gateBlocked: (g: GateResult) =>
    both((l) => {
      const items = g.blockers.slice(0, 3).map((b) => L(b.text, l)).join('; ');
      const more = g.blockers.length > 3 ? (l === 'hi' ? ` और ${g.blockers.length - 3} बाकी` : ` and ${g.blockers.length - 3} more`) : '';
      return l === 'hi' ? `अभी साइट नहीं छोड़ सकते। ${g.blockers.length} चीज़ें बाकी: ${items}${more}।` : `You cannot close this job yet. ${g.blockers.length} open item(s): ${items}${more}.`;
    }),
  gateReady: (g: GateResult) =>
    both((l) => g.escalations.length
      ? (l === 'hi' ? `साइट छोड़ सकते हैं। ${g.escalations.length} बात(ें) योग्य रिव्यूअर को भेजी गई हैं, फैसला वे करेंगे। डोज़ियर तैयार है।` : `You can leave the site. ${g.escalations.length} item(s) went to qualified reviewers, who will decide them. The dossier is ready.`)
      : (l === 'hi' ? 'सारी जांच पास। डोज़ियर रिव्यू के लिए तैयार है।' : 'All checks passed. The dossier is ready for review.')),
  escalatedByWorker: (role: Bi) => both((l) => (l === 'hi' ? `${role.hi} को भेज दिया। अगले कदम पर चलिए।` : `Sent to the ${role.en}. Carry on with the next step.`)),
  langSwitched: (lang: Lang) => (lang === 'hi' ? bi('Switched to Hindi.', 'अब हिंदी में बात करेंगे।') : bi('Switched to English.', 'Switched to English.')),
  closed: () => bi('This job is closed. Start a new job to record more.', 'यह काम बंद हो चुका है। और दर्ज करने के लिए नया काम शुरू करें।'),
  review: (decision: string, title: Bi, reviewer: string) => both((l) => (l === 'hi' ? `रिव्यू (${reviewer}): ${title.hi} -> ${decision}` : `Review (${reviewer}): ${title.en} -> ${decision}`)),
  conflictWhere: (c: ConflictRecord) => c.kind,
};
