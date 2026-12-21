// Interface labels for the worker screens, in both languages. Copilot speech lives in engine/i18n.
import type { Bi, FieldState, Lang } from '../engine/types';

export const L = (b: Bi, lang: Lang) => (lang === 'hi' ? b.hi || b.en : b.en);

export const UI = {
  typeHere: { en: 'Type what you would say', hi: 'जो बोलना है वह लिखिए' },
  send: { en: 'Send', hi: 'भेजें' },
  speak: { en: 'Tap to speak', hi: 'बोलने के लिए दबाएं' },
  listening: { en: 'Listening', hi: 'सुन रहा हूं' },
  noMic: { en: 'Speech input is not available in this browser. Type instead.', hi: 'इस ब्राउज़र में आवाज़ इनपुट नहीं है। लिखकर भेजिए।' },
  photo: { en: 'Photo', hi: 'फोटो' },
  keypad: { en: 'Keypad', hi: 'कीपैड' },
  voiceOn: { en: 'Voice on', hi: 'आवाज़ चालू' },
  voiceOff: { en: 'Voice off', hi: 'आवाज़ बंद' },
  closeJob: { en: 'Close job', hi: 'काम बंद करें' },
  dossier: { en: 'Dossier', hi: 'डोसियर' },
  ledger: { en: 'Witness ledger', hi: 'गवाह खाता' },
  rules: { en: 'Rules', hi: 'नियम' },
  exitCheck: { en: 'Site exit check', hi: 'साइट से निकलने की जांच' },
  escalations: { en: 'Sent to reviewers', hi: 'समीक्षक को भेजा' },
  conflicts: { en: 'Conflicts', hi: 'विरोधाभास' },
  evidence: { en: 'Evidence', hi: 'सबूत' },
  talk: { en: 'Talk', hi: 'बात' },
  steps: { en: 'Steps', hi: 'चरण' },
  capture: { en: 'Capture evidence', hi: 'सबूत की फोटो' },
  takePhoto: { en: 'Take photo', hi: 'फोटो लें' },
  fromGallery: { en: 'Choose file', hi: 'फाइल चुनें' },
  samples: { en: 'No meter at hand? Use a sample photo', hi: 'मीटर पास नहीं? नमूना फोटो लें' },
  checking: { en: 'Checking the photo', hi: 'फोटो जांच रहा हूं' },
  cancel: { en: 'Cancel', hi: 'रद्द करें' },
  heldBack: { en: 'Held back until the worker reads it', hi: 'कर्मचारी के पढ़ने तक छिपा' },
  showEnglish: { en: 'English subtitles', hi: 'अंग्रेज़ी सबटाइटल' },
} satisfies Record<string, Bi>;

export const STATUS_LABEL: Record<FieldState['status'] | 'photo_only', Bi> = {
  missing: { en: 'Waiting', hi: 'बाकी' },
  pending_confirmation: { en: 'Read-back', hi: 'पुष्टि बाकी' },
  single_source: { en: 'One witness', hi: 'एक गवाह' },
  corroborated: { en: 'Two witnesses', hi: 'दो गवाह' },
  conflict: { en: 'Conflict', hi: 'विरोधाभास' },
  escalated: { en: 'Escalated', hi: 'आगे भेजा' },
  photo_only: { en: 'Photo only', hi: 'सिर्फ फोटो' },
};

export const GATE_LABEL: Record<string, Bi> = {
  READY: { en: 'Ready', hi: 'तैयार' },
  READY_WITH_ESCALATIONS: { en: 'Ready, reviewers notified', hi: 'तैयार, समीक्षक को सूचना' },
  NOT_READY: { en: 'Not ready', hi: 'अभी नहीं' },
};

export const SOURCE_LABEL: Record<string, Bi> = {
  voice: { en: 'said by worker', hi: 'कर्मचारी ने बोला' },
  keypad: { en: 'typed by worker', hi: 'कर्मचारी ने लिखा' },
  photo: { en: 'read from photo', hi: 'फोटो से पढ़ा' },
  document: { en: 'read from document', hi: 'दस्तावेज़ से पढ़ा' },
};

/** Times are shown in IST whatever the device zone, so server and browser render the same text. */
const IST = 330 * 60000;
export function timeOf(at: number) {
  const d = new Date(at + IST);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
export function dateOf(at: number) {
  return new Date(at + IST).toISOString().slice(0, 10);
}
