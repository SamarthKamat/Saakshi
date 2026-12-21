// Tamper-evident audit trail: every session event is canonicalised and chained with SHA-256.
// The same module runs on the device and on the server, so the server can re-verify a dossier.
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export interface AuditEntry { seq: number; at: number; type: string; c: string; prev: string; hash: string }
export const GENESIS = '0'.repeat(64);

/** Stable JSON: sorted keys, no undefined, previews (thumb) excluded. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return '[' + v.map((x) => canonical(x === undefined ? null : x)).join(',') + ']';
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined && k !== 'thumb').sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}';
}

export const sha256hex = (s: string): string => bytesToHex(sha256(utf8ToBytes(s)));
export const sha256bytes = (b: Uint8Array): string => bytesToHex(sha256(b));

export function appendAudit(chain: AuditEntry[], ev: { t: string; at: number }): AuditEntry {
  const prev = chain.length ? chain[chain.length - 1].hash : GENESIS;
  const c = canonical(ev);
  const entry: AuditEntry = { seq: chain.length + 1, at: ev.at, type: ev.t, c, prev, hash: sha256hex(prev + '\n' + c) };
  chain.push(entry);
  return entry;
}

export function verifyAudit(chain: AuditEntry[]): { valid: boolean; brokenAt?: number; head: string } {
  let prev = GENESIS;
  for (const e of chain) {
    if (e.prev !== prev || sha256hex(prev + '\n' + e.c) !== e.hash) return { valid: false, brokenAt: e.seq, head: prev };
    prev = e.hash;
  }
  return { valid: true, head: prev };
}
