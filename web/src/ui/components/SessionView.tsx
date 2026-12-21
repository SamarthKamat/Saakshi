// Building blocks of a session screen. The live copilot and the scripted demo compose the same
// pieces, so the demo shows exactly what a worker sees.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FileText, SignOut, SpeakerHigh, SpeakerSlash, Subtitles, Translate } from '@phosphor-icons/react';
import type { Analysis } from '../../engine/analysis';
import { tr } from '../../engine/i18n';
import type { SessionState } from '../../engine/types';
import type { Backend } from '../backend';
import { Go } from '../nav';
import { speak, stopSpeaking, ttsAvailable } from '../speech';
import type { SessionStore } from '../store';
import { L, UI, dateOf } from '../ui-text';
import { Conversation } from './Conversation';
import { EscalationsPanel, EvidencePanel, GatePanel, LedgerPanel, RulesPanel } from './Panels';

/** Save the session shortly after it changes, and once more when the screen closes. */
export function useAutosave(store: SessionStore | null, backend: Backend, enabled = true) {
  useEffect(() => {
    if (!store || !enabled) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const flush = () => { t = null; backend.save(store.rec, store.summary()).catch(() => {}); };
    const unsub = store.subscribe(() => { if (t) clearTimeout(t); t = setTimeout(flush, 450); });
    flush();
    return () => { unsub(); if (t) { clearTimeout(t); flush(); } };
  }, [store, backend, enabled]);
}

/** Speak new copilot messages aloud while voice is on. */
export function useVoice(s: SessionState, on: boolean) {
  const seen = useRef(s.messages.length);
  useEffect(() => {
    if (!on) { seen.current = s.messages.length; stopSpeaking(); return; }
    const fresh = s.messages.slice(seen.current).filter((m) => m.role === 'copilot');
    seen.current = s.messages.length;
    const text = fresh.map((m) => tr(m.text, s.lang)).join(' ');
    if (text) speak(text, s.lang);
  }, [s.messages.length, on, s.lang]);
  useEffect(() => () => stopSpeaking(), []);
}

export interface ViewPrefs { voice: boolean; subtitles: boolean }

export function JobBar({ store, s, prefs, setPrefs, now, end, locked }: {
  store: SessionStore; s: SessionState; prefs: ViewPrefs; setPrefs(p: ViewPrefs): void; now: () => number; end?: ReactNode; locked?: boolean;
}) {
  const pack = store.pack;
  const lang = s.lang;
  const ctx = pack.context as { work_order?: string; application_id?: string; consumer_no?: string };
  const job = ctx.work_order ?? ctx.application_id;
  const [tts, setTts] = useState(false);
  useEffect(() => setTts(ttsAvailable()), []);
  return (
    <div className="sk-jobbar">
      <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
        <h1 lang={lang}>{L(pack.title, lang)}</h1>
        <div className="sk-jobmeta">
          {job ? <span>{lang === 'hi' ? 'काम' : 'Job'} <b>{job}</b></span> : null}
          {ctx.consumer_no ? <span className="sk-hide-sm">{lang === 'hi' ? 'उपभोक्ता' : 'Consumer'} <b>{ctx.consumer_no}</b></span> : null}
          <span>{lang === 'hi' ? 'कर्मचारी' : 'Worker'} <b>{s.worker.name} · {s.worker.id}</b></span>
          <span className="sk-hide-sm">{dateOf(s.startedAt)}</span>
        </div>
      </div>
      <div className="sk-jobbar-end">
        <div className="sk-seg" role="group" aria-label="Language">
          <Translate size={16} style={{ margin: '0 4px' }} aria-hidden="true" />
          {(['hi', 'en'] as const).map((l) => (
            <button type="button" key={l} aria-pressed={lang === l} disabled={locked} onClick={() => lang !== l && store.dispatch({ t: 'lang', at: now(), lang: l })}>
              {l === 'hi' ? 'हिंदी' : 'English'}
            </button>
          ))}
        </div>
        {lang === 'hi' ? (
          <button type="button" className="sk-tool" data-variant="quiet" data-size="sm" aria-pressed={prefs.subtitles} onClick={() => setPrefs({ ...prefs, subtitles: !prefs.subtitles })} title={L(UI.showEnglish, 'en')}>
            <Subtitles size={18} weight={prefs.subtitles ? 'fill' : 'regular'} /><span className="sk-hide-sm">EN</span>
          </button>
        ) : null}
        {tts ? (
          <button type="button" className="sk-tool" data-variant="quiet" data-size="sm" aria-pressed={prefs.voice} onClick={() => setPrefs({ ...prefs, voice: !prefs.voice })} title={L(prefs.voice ? UI.voiceOn : UI.voiceOff, lang)}>
            {prefs.voice ? <SpeakerHigh size={18} weight="fill" /> : <SpeakerSlash size={18} />}
          </button>
        ) : null}
        {end}
      </div>
    </div>
  );
}

export function StepBar({ store, s, a, now, locked }: { store: SessionStore; s: SessionState; a: Analysis; now: () => number; locked?: boolean }) {
  const lang = s.lang;
  return (
    <nav className="sk-steps" aria-label={L(UI.steps, lang)}>
      {store.pack.steps.map((st, i) => {
        const info = a.steps[i];
        const state = info.current ? 'current' : info.complete ? 'done' : 'todo';
        return (
          <button type="button" key={st.id} className="sk-step" data-state={state} aria-current={info.current ? 'step' : undefined} disabled={locked || s.finished}
            onClick={() => !info.current && store.dispatch({ t: 'goto', at: now(), stepId: st.id })}>
            <span className="sk-step-n">{info.complete && !info.current ? '\u2713' : i + 1}</span>
            <span lang={lang}>{L(st.title, lang)}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function SessionMain({ store, s, a, prefs, setPrefs, now, bottom, barEnd, locked, top }: {
  store: SessionStore; s: SessionState; a: Analysis; prefs: ViewPrefs; setPrefs(p: ViewPrefs): void; now: () => number;
  bottom: ReactNode; barEnd?: ReactNode; locked?: boolean; top?: ReactNode;
}) {
  return (
    <div className="sk-session-main">
      <JobBar store={store} s={s} prefs={prefs} setPrefs={setPrefs} now={now} end={barEnd} locked={locked} />
      <StepBar store={store} s={s} a={a} now={now} locked={locked} />
      {top}
      <Conversation state={s} pack={store.pack} subtitles={prefs.subtitles} />
      {bottom}
    </div>
  );
}

export function SidePanels({ store, s, a, gateActions, reveal = false }: { store: SessionStore; s: SessionState; a: Analysis; gateActions?: ReactNode; reveal?: boolean }) {
  return (
    <div className="sk-session-side">
      <GatePanel a={a} lang={s.lang} actions={gateActions} />
      <LedgerPanel pack={store.pack} s={s} a={a} reveal={reveal} />
      <EvidencePanel pack={store.pack} s={s} />
      <EscalationsPanel pack={store.pack} s={s} />
      <RulesPanel pack={store.pack} a={a} lang={s.lang} />
    </div>
  );
}

export function CloseJobButton({ store, s, now }: { store: SessionStore; s: SessionState; now: () => number }) {
  const lang = s.lang;
  if (s.finished) {
    return (
      <Go to={`/dossier/${store.rec.id}`} className="sk-tool" data-variant="accent">
        <FileText size={18} weight="bold" />{L(UI.dossier, lang)}
      </Go>
    );
  }
  return (
    <button type="button" className="sk-tool" data-variant="solid" onClick={() => store.dispatch({ t: 'exit', at: now() })}>
      <SignOut size={18} weight="bold" />{L(UI.closeJob, lang)}
    </button>
  );
}

export function MobileTabs({ tab, setTab, lang, alert }: { tab: 'talk' | 'ledger'; setTab(t: 'talk' | 'ledger'): void; lang: 'hi' | 'en'; alert?: boolean }) {
  return (
    <div className="sk-mobile-tabs sk-seg" role="tablist" aria-label="View">
      <button type="button" role="tab" aria-selected={tab === 'talk'} aria-pressed={tab === 'talk'} onClick={() => setTab('talk')}>{L(UI.talk, lang)}</button>
      <button type="button" role="tab" aria-selected={tab === 'ledger'} aria-pressed={tab === 'ledger'} onClick={() => setTab('ledger')}>
        {L(UI.ledger, lang)}{alert ? ' \u2022' : ''}
      </button>
    </div>
  );
}
