// Two readers, one result. The on-device reader is exact when it reads at all (a decoded barcode,
// a segment display); Claude reads what it cannot: worn displays, real-world photos, and the
// yes/no visual checks. Each reading keeps the name of the reader it came from, and a
// disagreement between the two is written down, not hidden.
import type { EvidenceReq, VisionCheck, VisionReading, VisionResult } from '../engine/types';

export interface ClaudePhotoAnswer {
  subject_matches: boolean;
  subject_note: string;
  legible: boolean;
  readings: { field: string; value: string | null; confidence: number; seen_text: string }[];
  checks: { id: string; result: 'yes' | 'no' | 'unclear'; note: string }[];
  issues: string[];
  model: string;
  ms: number;
}

/** below this the engine ignores a reading, so it does not count as read */
const USABLE = 0.5;

const usable = (r: VisionReading | undefined) => !!r && r.value !== null && r.confidence >= USABLE;

/** Does this photo still need Claude after the on-device reader? */
export function needsClaude(device: VisionResult, req: EvidenceReq): boolean {
  if (req.checks?.length) return true;
  return (req.reads ?? []).some((fid) => !usable(device.readings.find((r) => r.field === fid)));
}

const norm = (v: string) => v.replace(/[\s,]/g, '').replace(/^0+(?=\d)/, '').toUpperCase();

export function mergeVision(device: VisionResult, claude: ClaudePhotoAnswer, req: EvidenceReq): VisionResult {
  const readings: VisionReading[] = [];
  const issues = [...(device.issues ?? [])];
  for (const fid of req.reads ?? []) {
    const d = device.readings.find((r) => r.field === fid);
    const c = claude.readings.find((r) => r.field === fid);
    if (usable(d)) {
      readings.push({ ...d!, by: 'on-device' });
      if (c && c.value !== null && c.confidence >= USABLE && norm(c.value) !== norm(d!.value!)) {
        issues.push(`${fid}: Claude read "${c.value}", the on-device reader read "${d!.value}"`);
      }
    } else if (c && c.value !== null) {
      readings.push({ field: fid, value: c.value, confidence: c.confidence, seen_text: c.seen_text ? `Claude saw "${c.seen_text}"` : 'read by Claude', by: claude.model });
    }
  }
  const asked = new Set((req.checks ?? []).map((x) => x.id));
  const checks: VisionCheck[] = claude.checks.filter((x) => asked.has(x.id)).map((x) => ({ id: x.id, result: x.result, note: x.note || undefined, by: claude.model }));
  for (const i of claude.issues) issues.push(`Claude: ${i}`);
  // a code the device decoded and matched to the expected format settles what the photo shows
  const subject = claude.subject_matches || device.readings.some((r) => usable(r) && /^(QR|CODE|EAN|UPC|DATA)/i.test(r.seen_text ?? ''));
  if (!subject && claude.subject_note) issues.push(`Claude: ${claude.subject_note}`);
  return {
    provider: 'on-device + claude',
    model: `${device.model ?? 'on-device reader'} · ${claude.model}`,
    legible: !(req.reads?.length) || readings.length > 0,
    subject_matches: subject,
    readings,
    checks,
    issues,
    latency_ms: (device.latency_ms ?? 0) + claude.ms,
  };
}
