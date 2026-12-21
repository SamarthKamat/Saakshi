// Turns scripted demo steps into session events. Photo handling is injected so the browser
// (canvas) and Node (tests, evaluation) share every other line of the pipeline.
import type { EvidenceReq, QualityReport, SessionEvent, SessionState, TaskPack, VisionResult } from '../engine/types';
import { applyEvent } from '../engine/session';
import type { DemoScript, DemoStep } from './scripts';

export interface ProcessedPhoto {
  sha256: string;
  dhash: string;
  quality: QualityReport;
  thumb?: string;
  /** set when the backend has seen this photo on another job */
  priorMatch?: { job: string; distance: number } | null;
  /** reader result for the photo, computed only if the engine asks for it */
  read: () => Promise<VisionResult> | VisionResult;
}

export type PhotoFn = (fixture: string, req: EvidenceReq) => Promise<ProcessedPhoto>;

export interface Player {
  pack: TaskPack;
  state: SessionState;
  events: SessionEvent[];
  clock: number;
  evidenceSeq: number;
}

export function startPlayer(pack: TaskPack, script: Pick<DemoScript, 'worker' | 'lang' | 'id'>, t0 = Date.UTC(2026, 11, 20, 5, 30)): Player {
  const ev: SessionEvent = { t: 'start', at: t0, sessionId: `S-${script.id}-${t0.toString(36)}`, worker: script.worker, lang: script.lang };
  return { pack, state: applyEvent(pack, null, ev), events: [ev], clock: t0, evidenceSeq: 0 };
}

export function dispatch(p: Player, ev: SessionEvent): SessionState {
  p.state = applyEvent(p.pack, p.state, ev);
  p.events.push(ev);
  return p.state;
}

const tick = (p: Player, ms: number) => (p.clock += ms);

function siteGeo(pack: TaskPack, kind: DemoStep['geo']) {
  const site = (pack.context as { site?: { lat: number; lon: number } }).site;
  if (kind === 'none' || !site) return null;
  if (kind === 'far') return { lat: site.lat + 0.05, lon: site.lon, accuracy: 12 };
  return { lat: site.lat + 0.00012, lon: site.lon - 0.00008, accuracy: 9 };
}

/** Play one scripted step: speech, typing, a photo (with on-device reading) or the exit check. */
export async function playStep(p: Player, step: DemoStep, photo: PhotoFn): Promise<SessionEvent[]> {
  const start = p.events.length;
  if (step.kind === 'say' || step.kind === 'type') {
    dispatch(p, { t: 'utterance', at: tick(p, 9000), text: step.text ?? '', source: step.kind === 'say' ? 'voice' : 'typed', asrConfidence: step.kind === 'say' ? step.conf ?? 0.85 : undefined, asrProvider: step.kind === 'say' ? 'scripted' : undefined, fieldHint: step.field });
  } else if (step.kind === 'photo') {
    const req = p.pack.evidence.find((e) => e.id === step.req);
    if (!req) throw new Error(`Unknown evidence requirement ${step.req}`);
    const ph = await photo(step.fixture!, req);
    const id = `ev${++p.evidenceSeq}`;
    const at = tick(p, 15000);
    const st = p.pack.steps.find((s) => s.evidence.includes(req.id));
    dispatch(p, {
      t: 'evidence', at,
      evidence: { id, reqId: req.id, stepId: st?.id ?? '', kind: req.kind, name: step.fixture!, capturedAt: at, sha256: ph.sha256, dhash: ph.dhash, geo: siteGeo(p.pack, step.geo), quality: ph.quality, thumb: ph.thumb, fixture: step.fixture, priorMatch: ph.priorMatch ?? undefined },
    });
    const e = p.state.evidence.find((x) => x.id === id);
    if (e?.status === 'awaiting_vision') {
      const result = await ph.read();
      dispatch(p, { t: 'vision', at: tick(p, Math.max(400, result.latency_ms ?? 400)), evidenceId: id, result });
    }
  } else if (step.kind === 'exit') {
    dispatch(p, { t: 'exit', at: tick(p, 5000) });
  } else if (step.kind === 'escalate_conflict') {
    dispatch(p, { t: 'escalate_conflict', at: tick(p, 4000), field: step.field! });
  }
  return p.events.slice(start);
}

export async function playScript(pack: TaskPack, script: DemoScript, photo: PhotoFn, upto = script.steps.length): Promise<Player> {
  const p = startPlayer(pack, script);
  for (const step of script.steps.slice(0, upto)) await playStep(p, step, photo);
  return p;
}
