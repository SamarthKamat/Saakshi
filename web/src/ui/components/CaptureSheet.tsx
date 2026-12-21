// Capturing evidence: the phone camera, a file, or one of the sample photos for people
// trying the copilot without a meter in front of them.
import { useMemo, useRef, useState } from 'react';
import { Camera, FolderOpen, X } from '@phosphor-icons/react';
import type { EvidenceReq, SessionState, TaskPack } from '../../engine/types';
import FIXTURES from '../../demo/fixtures.json';
import { fixtureUrl } from '../config';
import { L, UI } from '../ui-text';

type Manifest = Record<string, { req: string; truth: Record<string, string | number>; note: string }>;
const MANIFEST = FIXTURES as Manifest;

export function CaptureSheet({ pack, s, initialReq, busy, busyText, onClose, onPick }: {
  pack: TaskPack; s: SessionState; initialReq?: string; busy: boolean; busyText?: string;
  onClose(): void; onPick(req: EvidenceReq, src: { blob?: Blob; url?: string; name: string; sample?: string }): void;
}) {
  const lang = s.lang;
  const [reqId, setReqId] = useState(initialReq ?? pack.evidence[0]?.id);
  const req = pack.evidence.find((r) => r.id === reqId) ?? pack.evidence[0];
  const cam = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const samples = useMemo(() => {
    const ids = new Set(pack.evidence.map((r) => r.id));
    const mine = Object.entries(MANIFEST).filter(([, m]) => ids.has(m.req));
    return [...mine.filter(([, m]) => m.req === req?.id), ...mine.filter(([, m]) => m.req !== req?.id)];
  }, [pack, req?.id]);
  if (!req) return null;
  const pickFile = (f?: File | null) => { if (f) onPick(req, { blob: f, name: f.name || 'photo.jpg' }); };
  return (
    <div className="sk-sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="sk-cap-title" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="sk-sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div>
            <h2 id="sk-cap-title">{L(UI.capture, lang)}</h2>
            <p className="sk-muted" style={{ margin: 0 }}>{L(req.instructions, lang)}</p>
          </div>
          <button type="button" className="sk-tool" data-variant="quiet" data-size="sm" onClick={onClose} disabled={busy} aria-label={L(UI.cancel, lang)}><X size={18} /></button>
        </div>
        <div className="sk-seg" role="group" aria-label="Evidence" style={{ marginTop: 14, flexWrap: 'wrap' }}>
          {pack.evidence.map((r) => {
            const have = s.evidence.some((e) => e.reqId === r.id && e.status === 'accepted');
            return (
              <button type="button" key={r.id} aria-pressed={r.id === req.id} onClick={() => setReqId(r.id)}>
                {L(r.label, lang)}{have ? ' \u2713' : ''}
              </button>
            );
          })}
        </div>
        <div className="sk-sheet-actions">
          <button type="button" className="sk-tool" data-variant="accent" onClick={() => cam.current?.click()} disabled={busy}><Camera size={20} weight="bold" />{L(UI.takePhoto, lang)}</button>
          <button type="button" className="sk-tool" onClick={() => file.current?.click()} disabled={busy}><FolderOpen size={20} />{L(UI.fromGallery, lang)}</button>
          <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
          {busy ? <span className="sk-chip" data-tone={busyText ? 'claude' : 'warn'} role="status">{busyText ?? L(UI.checking, lang)}</span> : null}
        </div>
        <h3 style={{ fontSize: 15, margin: '6px 0 10px' }}>{L(UI.samples, lang)}</h3>
        <div className="sk-samples">
          {samples.map(([name, m]) => (
            <button type="button" key={name} className="sk-sample" disabled={busy} onClick={() => onPick(req, { url: fixtureUrl(name), name, sample: name })}>
              <img src={fixtureUrl(name)} alt="" loading="lazy" />
              <span>{m.note}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
