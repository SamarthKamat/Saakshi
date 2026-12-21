// The scripted stress test, played through the real engine and the real on-device photo reader.
// Every step is an ordinary session event, so the result can be opened as a normal dossier.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowCounterClockwise, FastForward, FileText, Pause, Play, SkipForward } from '@phosphor-icons/react';
import { analyze } from '../../engine/analysis';
import type { EvidenceReq } from '../../engine/types';
import { playStep, type PhotoFn } from '../../demo/runner';
import { SMART_METER_DEMO, SOLAR_DEMO, type DemoScript, type StressTag } from '../../demo/scripts';
import { packById } from '../../taskpacks';
import { useBackend } from '../backend';
import { SessionMain, SidePanels, useVoice, type ViewPrefs } from '../components/SessionView';
import { fixtureUrl } from '../config';
import { Go, useNav } from '../nav';
import { fetchBlob, nextPaint, processPhoto, readPhoto } from '../photo';
import { SessionStore, rememberStore, startSession, useSessionState } from '../store';
import { L } from '../ui-text';

export const SCRIPTS: DemoScript[] = [SMART_METER_DEMO, SOLAR_DEMO];
const T0 = Date.UTC(2026, 11, 20, 5, 30);

const TAG: Record<StressTag, string> = {
  noise: 'street noise', code_mixed: 'Hinglish', blur: 'blurred photo', glare: 'glare', dark: 'dark photo', conflict: 'photo vs speech',
  contradiction: 'contradiction', authority: 'authority', reuse: 'reused photo', language: 'language switch', missing: 'missing evidence',
  implausible: 'implausible value', wrong_asset: 'wrong asset',
};

// Not registered with the tab yet: a replay in progress must not stand in for the finished visit.
function freshStore(script: DemoScript) {
  const pack = packById(script.packId)!;
  return startSession(pack, { worker: script.worker, lang: script.lang, source: 'demo', at: T0, id: `DEMO-${script.id}` });
}

function photoFnFor(store: SessionStore): PhotoFn {
  return async (fixture: string, req: EvidenceReq) => {
    const p = await processPhoto(await fetchBlob(fixtureUrl(fixture)), fixture);
    return {
      sha256: p.sha256, dhash: p.dhash, quality: p.quality, thumb: p.thumb,
      read: async () => { store.touch(); await nextPaint(); return readPhoto(p, req, store.pack); },
    };
  };
}

export function DemoPlayer({ scriptId }: { scriptId?: string }) {
  const script = SCRIPTS.find((x) => x.id === scriptId) ?? SCRIPTS[0];
  return <Player key={script.id} script={script} />;
}

function Player({ script }: { script: DemoScript }) {
  const backend = useBackend();
  const nav = useNav();
  const [store, setStore] = useState(() => freshStore(script));
  const [pos, setPos] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [working, setWorking] = useState<'' | 'step' | 'jump'>('');
  const [error, setError] = useState('');
  const [prefs, setPrefs] = useState<ViewPrefs>({ voice: false, subtitles: true });
  const gen = useRef(0);
  const s = useSessionState(store)!;
  const a = useMemo(() => analyze(store.pack, s), [store.pack, s]);
  useVoice(s, prefs.voice);
  const n = script.steps.length;
  const done = pos >= n;

  const runSteps = useCallback(async (st: SessionStore, from: number, to: number, g: number) => {
    const fn = photoFnFor(st);
    for (let i = from; i < to; i++) {
      if (gen.current !== g) return false;
      await playStep(st, script.steps[i], fn);
      st.touch();
    }
    return gen.current === g;
  }, [script]);

  const step = useCallback(async () => {
    if (working || done) return;
    const g = gen.current;
    setWorking('step');
    setError('');
    try {
      if (await runSteps(store, pos, pos + 1, g)) setPos(pos + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPlaying(false);
    } finally {
      if (gen.current === g) setWorking('');
    }
  }, [working, done, runSteps, store, pos]);

  const jump = useCallback(async (to: number) => {
    const g = ++gen.current;
    setPlaying(false);
    setWorking('jump');
    setError('');
    const st = freshStore(script);
    setStore(st);
    setPos(0);
    try {
      if (await runSteps(st, 0, to, g)) setPos(to);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (gen.current === g) setWorking('');
    }
  }, [runSteps, script]);

  // autoplay: give people time to read each caption
  useEffect(() => {
    if (!playing || working) return;
    if (done) { setPlaying(false); return; }
    const kind = script.steps[pos].kind;
    const wait = (pos === 0 ? 600 : kind === 'photo' ? 3400 : 2800) / speed;
    const t = setTimeout(step, wait);
    return () => clearTimeout(t);
  }, [playing, working, done, pos, speed, step, script]);

  // the finished visit is saved like any other, so it shows up for reviewers,
  // and this tab opens exactly this run when someone follows "Open the dossier"
  useEffect(() => {
    if (!done || working) return;
    rememberStore(store);
    backend.save(store.rec, store.summary()).catch(() => {});
  }, [done, working, backend, store]);

  const cur = pos > 0 ? script.steps[pos - 1] : null;
  const caption = (
    <div className="sk-caption" aria-live="polite">
      <span className="sk-caption-step">{cur ? `STEP ${pos} OF ${n}` : `${n} STEPS`}{working === 'jump' ? ' · FAST-FORWARDING' : ''}</span>
      <span className="sk-caption-text" key={`en-${pos}`}>{cur ? cur.caption.en : script.summary.en}</span>
      <span className="sk-caption-hi" lang="hi" key={`hi-${pos}`}>{cur ? cur.caption.hi : script.summary.hi}</span>
    </div>
  );
  const controls = (
    <div className="sk-controls">
      {playing ? (
        <button type="button" className="sk-tool" data-variant="solid" onClick={() => setPlaying(false)}><Pause size={18} weight="fill" />Pause</button>
      ) : (
        <button type="button" className="sk-tool" data-variant="accent" onClick={() => setPlaying(true)} disabled={done || working === 'jump'}><Play size={18} weight="fill" />{pos === 0 ? 'Play the visit' : 'Resume'}</button>
      )}
      <button type="button" className="sk-tool" onClick={step} disabled={done || !!working || playing}><SkipForward size={18} />Next step</button>
      <button type="button" className="sk-tool" data-variant="quiet" onClick={() => jump(n)} disabled={done || !!working} title="Play every step at once"><FastForward size={18} />To the end</button>
      <button type="button" className="sk-tool" data-variant="quiet" onClick={() => jump(0)} disabled={pos === 0 && !working} title="Start over"><ArrowCounterClockwise size={18} /></button>
      <div className="sk-seg" role="group" aria-label="Speed">
        {[1, 2].map((x) => <button type="button" key={x} aria-pressed={speed === x} onClick={() => setSpeed(x)}>{x}x</button>)}
      </div>
      <div className="sk-progress" aria-hidden="true"><span style={{ width: `${(100 * pos) / n}%` }} /></div>
      {done ? <Go to={`/dossier/${store.rec.id}`} className="sk-tool" data-variant="accent"><FileText size={18} weight="bold" />Open the dossier</Go> : null}
      {error ? <span className="sk-chip" data-tone="bad" role="alert">{error}</span> : null}
    </div>
  );

  return (
    <div className="sk-page">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
        <div>
          <h1 className="sk-h1">Stress test: {script.title.en}</h1>
          <p className="sk-lede" style={{ margin: 0 }}>Scripted worker input, real engine, real photos read on this device. Nothing below is pre-rendered.</p>
        </div>
        <div className="sk-seg" role="group" aria-label="Scenario">
          {SCRIPTS.map((x) => (
            <button type="button" key={x.id} aria-pressed={x.id === script.id} onClick={() => nav.go(`/demo/${x.id}`)}>{x.id === SMART_METER_DEMO.id ? 'Smart meter' : 'Rooftop solar'}</button>
          ))}
        </div>
      </div>
      <div className="sk-demo">
        <aside className="sk-demo-side sk-panel" aria-label="Script">
          <div className="sk-panel-head"><h2>Script</h2><span className="sk-help">click a step to jump</span></div>
          <ol className="sk-timeline">
            {script.steps.map((st, i) => (
              <li key={i} className="sk-tl" data-state={i === pos - 1 ? 'current' : i < pos ? 'done' : 'todo'} onClick={() => !working && jump(i + 1)}
                onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !working) { e.preventDefault(); jump(i + 1); } }} tabIndex={0} role="button" aria-label={`Jump to step ${i + 1}`}>
                <span className="sk-tl-n">{String(i + 1).padStart(2, '0')}</span>
                <span>
                  <span className="sk-tl-text">{stepLabel(script, st)}</span>
                  {st.stress?.length ? <span className="sk-tl-tags">{st.stress.map((t) => <span key={t} className="sk-chip" data-tone="warn">{TAG[t]}</span>)}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </aside>
        <SessionMain store={store} s={s} a={a} prefs={prefs} setPrefs={setPrefs} now={() => store.clock} locked top={caption} bottom={controls} />
        <SidePanels store={store} s={s} a={a} />
      </div>
    </div>
  );
}

export const scriptLabel = (sc: DemoScript, lang: 'hi' | 'en') => L(sc.title, lang);

function stepLabel(script: DemoScript, st: DemoScript['steps'][number]): string {
  if (st.kind === 'say') return `"${st.text}"`;
  if (st.kind === 'type') return `typed "${st.text}"`;
  if (st.kind === 'exit') return 'Site exit check';
  if (st.kind === 'photo') {
    const req = packById(script.packId)?.evidence.find((e) => e.id === st.req);
    return `Photo: ${req ? req.label.en : st.fixture}`;
  }
  return `Escalate ${st.field}`;
}
