// Start a site visit: pick the task pack, say who you are and which language to work in.
import { useEffect, useState } from 'react';
import { ArrowRight, ClockCounterClockwise, Trash } from '@phosphor-icons/react';
import type { Lang, TaskPack } from '../../engine/types';
import { PACKS } from '../../taskpacks';
import { useBackend, type SessionSummary } from '../backend';
import { GateStamp } from '../components/parts';
import { Go, useNav } from '../nav';
import { rememberStore, startSession } from '../store';
import { getStudioPack } from '../studio-pack';
import { L, dateOf, timeOf } from '../ui-text';

const WORKER_KEY = 'saakshi.worker.v1';

export function CopilotStart({ query }: { query?: URLSearchParams }) {
  const backend = useBackend();
  const nav = useNav();
  const [studio, setStudio] = useState<TaskPack | null>(null);
  const [packId, setPackId] = useState(PACKS[0].id);
  const [name, setName] = useState('');
  const [wid, setWid] = useState('');
  const [lang, setLang] = useState<Lang>('hi');
  const [recent, setRecent] = useState<SessionSummary[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sp = getStudioPack();
    setStudio(sp);
    const want = query?.get('pack');
    if (want === 'studio' && sp) setPackId('studio');
    else if (want && PACKS.some((p) => p.id === want)) setPackId(want);
    try {
      const w = JSON.parse(localStorage.getItem(WORKER_KEY) ?? 'null') as { name: string; id: string; lang: Lang } | null;
      if (w) { setName(w.name); setWid(w.id); setLang(w.lang); }
    } catch { /* first visit */ }
    backend.list().then((l) => setRecent(l.filter((x) => x.source === 'live'))).catch(() => setRecent([]));
  }, [backend, query]);

  const packs = studio ? [...PACKS, { ...studio, id: 'studio' } as TaskPack] : PACKS;
  const pack = packId === 'studio' && studio ? studio : PACKS.find((p) => p.id === packId) ?? PACKS[0];

  const start = async () => {
    setBusy(true);
    const worker = { name: name.trim() || 'Field worker', id: wid.trim() || 'W-0001' };
    localStorage.setItem(WORKER_KEY, JSON.stringify({ ...worker, lang }));
    const store = rememberStore(startSession(pack, { worker, lang, source: 'live', custom: packId === 'studio' }));
    await backend.save(store.rec, store.summary()).catch(() => {});
    nav.go(`/copilot/${store.rec.id}`);
  };

  const remove = async (id: string) => {
    await backend.remove(id);
    setRecent((r) => (r ?? []).filter((x) => x.id !== id));
  };

  return (
    <div className="sk-page">
      <h1 className="sk-h1">Start a site visit</h1>
      <p className="sk-lede">The copilot walks you through the job, listens in Hindi, English or both, reads photos on the phone and will not let you leave with a fact nobody can vouch for.</p>
      <div className="sk-start">
        <section className="sk-panel">
          <div className="sk-panel-head"><h2>Job</h2></div>
          <div className="sk-panel-body sk-form">
            <div className="sk-packpick" role="radiogroup" aria-label="Task pack">
              {packs.map((p) => (
                <label className="sk-packopt" key={p.id}>
                  <input type="radio" name="pack" value={p.id} checked={packId === p.id} onChange={() => setPackId(p.id)} />
                  <span>
                    <strong>{p.id === 'studio' ? `${p.title.en} (from the studio)` : p.title.en}</strong>
                    <span className="sk-hi" lang="hi" style={{ display: 'block', fontSize: 14, color: 'var(--sk-ink-2)' }}>{p.title.hi}</span>
                    <small>{p.summary.en}</small>
                  </span>
                </label>
              ))}
            </div>
            <div className="sk-form-row">
              <div className="sk-field">
                <label htmlFor="w-name">Your name</label>
                <input id="w-name" className="sk-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ravi" autoComplete="name" />
              </div>
              <div className="sk-field">
                <label htmlFor="w-id">Worker ID</label>
                <input id="w-id" className="sk-input" value={wid} onChange={(e) => setWid(e.target.value)} placeholder="W-1042" />
              </div>
            </div>
            <div className="sk-field">
              <span style={{ fontSize: 14, fontWeight: 550, color: 'var(--sk-ink-2)' }}>Language</span>
              <div className="sk-seg" role="group" aria-label="Language">
                <button type="button" aria-pressed={lang === 'hi'} onClick={() => setLang('hi')}>हिंदी + Hinglish</button>
                <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
              </div>
              <span className="sk-help">You can switch at any time, or just say "English mein bolo".</span>
            </div>
            <div>
              <button type="button" className="sk-tool" data-variant="accent" data-size="lg" onClick={start} disabled={busy}>
                Start the visit <ArrowRight size={18} weight="bold" />
              </button>
            </div>
          </div>
        </section>
        <section className="sk-panel">
          <div className="sk-panel-head"><h2><ClockCounterClockwise size={18} style={{ verticalAlign: '-3px' }} /> {backend.kind === 'server' ? 'Visits in this browser' : 'Visits on this device'}</h2></div>
          <div>
            {recent === null ? <div className="sk-empty">Loading</div> : recent.length === 0 ? (
              <div className="sk-empty"><strong>No visits yet</strong>Start one, or watch the <Go to="/demo">stress-test demo</Go> first.</div>
            ) : recent.map((r) => (
              <div className="sk-srow" key={r.id} style={{ cursor: 'default' }}>
                <span>
                  <Go to={r.finished ? `/dossier/${r.id}` : `/copilot/${r.id}`} style={{ fontWeight: 600, textDecoration: 'none' }}>{r.packTitle}</Go>
                  <small style={{ display: 'block' }}>{r.workOrder ?? r.id} · {r.worker} · {dateOf(r.updatedAt)} {timeOf(r.updatedAt)}</small>
                </span>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <GateStamp status={r.status} score={r.score} lang="en" />
                  <button type="button" className="sk-tool" data-variant="quiet" data-size="sm" onClick={() => remove(r.id)} aria-label={`Delete visit ${r.id}`}><Trash size={16} /></button>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
