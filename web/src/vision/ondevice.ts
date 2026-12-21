// On-device evidence reader: barcodes/QR codes (ZXing) and seven-segment displays.
// Deterministic and offline. Returns what it could read and nothing else: no guesses.
import type { EvidenceReq, TaskPack, VisionReading, VisionResult } from '../engine/types';
import { decodeBarcode, parseKeyValues } from './barcode';
import { readSevenSegment, type Gray } from './sevenseg';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function readOnDevice(g: Gray, req: EvidenceReq, pack: TaskPack): VisionResult {
  const t0 = now();
  const fields = (req.reads ?? []).map((id) => pack.fields.find((f) => f.id === id)).filter((f): f is NonNullable<typeof f> => !!f);
  const readings: VisionReading[] = [];
  const issues: string[] = [];
  const wantsCode = fields.some((f) => f.type === 'id') || !!req.qr_keys;
  const code = wantsCode ? decodeBarcode(g) : null;
  if (code) {
    const kv = parseKeyValues(code.text);
    for (const f of fields) {
      if (f.type === 'id') {
        const v = code.text.trim().toUpperCase().replace(/\s+/g, '');
        if (!f.pattern || new RegExp(f.pattern, 'i').test(v)) readings.push({ field: f.id, value: v, confidence: 0.99, seen_text: `${code.format} ${code.text}` });
        else issues.push(`barcode "${code.text}" does not look like a ${f.label.en}`);
      }
      const key = Object.entries(req.qr_keys ?? {}).find(([, fid]) => fid === f.id)?.[0];
      if (key && kv[key] !== undefined) readings.push({ field: f.id, value: kv[key], confidence: 0.98, seen_text: `QR ${key}=${kv[key]}` });
    }
  } else if (wantsCode) issues.push('no barcode or QR code found');
  const numField = fields.find((f) => f.type === 'number' && !readings.some((r) => r.field === f.id));
  if (numField) {
    const ss = readSevenSegment(g, req.display_roi);
    if (ss) readings.push({ field: numField.id, value: ss.text, confidence: ss.confidence, seen_text: `LCD ${ss.text}` });
    else issues.push('display digits not readable');
  }
  return {
    provider: 'on-device',
    model: 'zxing + seven-segment reader',
    legible: fields.length === 0 || readings.length > 0,
    subject_matches: true,
    readings,
    checks: [],
    issues,
    latency_ms: Math.round(now() - t0),
  };
}

export type { Gray };
