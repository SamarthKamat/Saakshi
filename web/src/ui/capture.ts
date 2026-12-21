// Turning a photo into evidence: hash and quality on the device, a cross-job reuse check against
// the backend, then the on-device reader if the engine asks for a reading.
import type { EvidenceReq, TaskPack } from '../engine/types';
import type { Backend } from './backend';
import { nextPaint, processPhoto, readPhoto } from './photo';
import type { SessionStore } from './store';

export type Geo = { lat: number; lon: number; accuracy?: number } | null;

export function siteGeo(pack: TaskPack): Geo {
  const site = (pack.context as { site?: { lat: number; lon: number } }).site;
  return site ? { lat: site.lat + 0.00012, lon: site.lon - 0.00008, accuracy: 9 } : null;
}

export function currentGeo(timeoutMs = 6000): Promise<Geo> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export async function captureEvidence(store: SessionStore, backend: Backend, req: EvidenceReq, src: { blob: Blob; name: string; sample?: string }, now = () => Date.now()) {
  const pack = store.pack;
  const photo = await processPhoto(src.blob, src.name);
  // sample photos stand in for a visit at the job's address, so they carry the site location
  const geo = src.sample ? siteGeo(pack) : await currentGeo();
  const prior = await backend.photoSeen({ sha256: photo.sha256, dhash: photo.dhash, sessionId: store.rec.id, reqId: req.id, sample: !!src.sample }).catch(() => null);
  const at = now();
  const id = store.nextEvidenceId();
  const step = pack.steps.find((s) => s.evidence.includes(req.id));
  store.dispatch({
    t: 'evidence', at,
    evidence: {
      id, reqId: req.id, stepId: step?.id ?? '', kind: req.kind, name: src.name, capturedAt: at,
      sha256: photo.sha256, dhash: photo.dhash, geo, quality: photo.quality, thumb: photo.thumb, fixture: src.sample, priorMatch: prior,
    },
  });
  const e = store.state.evidence.find((x) => x.id === id);
  if (e?.status === 'awaiting_vision') {
    await nextPaint();
    const result = readPhoto(photo, req, pack);
    store.dispatch({ t: 'vision', at: Math.max(now(), at + 1), evidenceId: id, result });
  }
}
