// The review-ready dossier: everything a reviewer needs to accept, reject or send back a job
// without calling the worker. Every value lists the evidence behind it.
import type { ClaimValue, Lang, SessionEvent, SessionState, TaskPack } from './types';
import { analyze } from './analysis';
import { appendAudit, verifyAudit, type AuditEntry } from './audit';
import { fmtValue, roleLabel, tr } from './i18n';

export interface DossierSource { source: string; value: ClaimValue; display: string; quote?: string; ref: string; at: number; confidence: number; status: string; note?: string }

export interface Dossier {
  schema: 'saakshi.dossier/v1';
  generatedAt: number;
  job: {
    sessionId: string; pack: { id: string; version: string; title: string }; worker: { id: string; name: string };
    startedAt: number; closedAt: number | null; context: Record<string, unknown>; lang: Lang;
  };
  status: 'READY' | 'READY_WITH_ESCALATIONS' | 'NOT_READY';
  score: number;
  summary: { fields: number; corroborated: number; single: number; open: number; conflicts: number; conflictsResolved: number; escalations: number; evidenceAccepted: number; evidenceRejected: number; turns: number; exitAttempts: number };
  fields: { id: string; label: string; value: string | null; status: string; confidence: string; why: string; sources: DossierSource[]; history: DossierSource[] }[];
  calculations: { id: string; label: string; value: number | null; unit?: string; missing: string[] }[];
  rules: { id: string; description: string; severity: string; status: string; message: string; missing: string[] }[];
  conflicts: SessionState['conflicts'];
  escalations: (SessionState['escalations'][number] & { toLabel: string })[];
  opinions: SessionState['opinions'];
  evidence: { id: string; reqId: string; label: string; status: string; rejectReasons: string[]; flags: string[]; quality?: unknown; sha256: string; dhash?: string; geo?: unknown; capturedAt: number; vision?: { provider: string; legible: boolean; readings: unknown[]; checks: unknown[] }; thumb?: string }[];
  gate: ReturnType<typeof analyze>['gate'];
  transcript: { at: number; role: string; kind: string; text: string }[];
  audit: { count: number; head: string; valid: boolean; entries: AuditEntry[] };
  disclaimer: string;
}

export function auditFor(events: SessionEvent[]): AuditEntry[] {
  const chain: AuditEntry[] = [];
  for (const e of events) appendAudit(chain, e);
  return chain;
}

export function buildDossier(pack: TaskPack, s: SessionState, events: SessionEvent[], opts: { lang?: Lang; includeThumbs?: boolean; audit?: AuditEntry[]; now?: number } = {}): Dossier {
  const lang = opts.lang ?? 'en';
  const a = analyze(pack, s);
  const audit = opts.audit ?? auditFor(events);
  const v = verifyAudit(audit);
  const L = (b: { en: string; hi: string }) => tr(b, lang);
  const src = (c: SessionState['claims'][number]): DossierSource => {
    const f = pack.fields.find((x) => x.id === c.field)!;
    return { source: c.source, value: c.value, display: fmtValue(f, c.value, lang), quote: c.quote, ref: c.ref, at: c.at, confidence: Math.round(c.confidence * 100) / 100, status: c.status, note: c.note };
  };
  const fields = pack.fields.map((f) => {
    const st = a.fields[f.id];
    return {
      id: f.id, label: L(f.label), value: st.value === undefined ? null : fmtValue(f, st.value, lang),
      status: st.status, confidence: st.confidence, why: st.why, sources: st.claims.map(src), history: st.history.map(src),
    };
  });
  const lastGate = [...s.messages].reverse().find((m) => m.kind === 'gate');
  return {
    schema: 'saakshi.dossier/v1',
    generatedAt: opts.now ?? (events.length ? events[events.length - 1].at : s.startedAt),
    job: {
      sessionId: s.id, pack: { id: pack.id, version: pack.version, title: L(pack.title) }, worker: s.worker,
      startedAt: s.startedAt, closedAt: s.finished && lastGate ? lastGate.at : null, context: pack.context, lang,
    },
    status: a.gate.status,
    score: a.gate.score,
    summary: {
      fields: fields.length,
      corroborated: fields.filter((f) => f.status === 'corroborated').length,
      single: fields.filter((f) => f.status === 'single_source').length,
      open: fields.filter((f) => ['missing', 'pending_confirmation', 'conflict'].includes(f.status)).length,
      conflicts: s.conflicts.length,
      conflictsResolved: s.conflicts.filter((c) => c.resolvedAt).length,
      escalations: s.escalations.filter((e) => e.status === 'open').length,
      evidenceAccepted: s.evidence.filter((e) => e.status === 'accepted').length,
      evidenceRejected: s.evidence.filter((e) => e.status === 'rejected').length,
      turns: s.turns.length,
      exitAttempts: s.exitAttempts,
    },
    fields,
    calculations: a.calcs.map((c) => ({ id: c.id, label: L(c.label), value: c.value, unit: c.unit, missing: c.missing })),
    rules: a.rules.map((r) => ({ id: r.id, description: L(r.description), severity: r.severity, status: r.status, message: L(r.message), missing: r.missing })),
    conflicts: s.conflicts,
    escalations: s.escalations.map((e) => ({ ...e, toLabel: L(roleLabel(pack, e.to)) })),
    opinions: s.opinions,
    evidence: s.evidence.map((e) => ({
      id: e.id, reqId: e.reqId, label: L(pack.evidence.find((r) => r.id === e.reqId)?.label ?? { en: e.reqId, hi: e.reqId }),
      status: e.status, rejectReasons: e.rejectReasons, flags: e.flags ?? [], quality: e.quality, sha256: e.sha256, dhash: e.dhash, geo: e.geo, capturedAt: e.capturedAt,
      vision: e.vision ? { provider: e.vision.provider, legible: e.vision.legible, readings: e.vision.readings, checks: e.vision.checks } : undefined,
      thumb: opts.includeThumbs ? e.thumb : undefined,
    })),
    gate: a.gate,
    transcript: s.messages.map((m) => ({ at: m.at, role: m.role, kind: m.kind, text: tr(m.text, lang) })),
    audit: { count: audit.length, head: v.head, valid: v.valid, entries: audit },
    disclaimer: L(pack.disclaimer),
  };
}

// Printable HTML lives in its own file; re-exported here so callers keep one import.
export { renderDossierHTML } from './dossierHtml';
