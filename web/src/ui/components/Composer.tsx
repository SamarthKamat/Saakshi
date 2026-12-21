// How the worker talks to the copilot: speech, typing, a photo, or the keypad when speech fails.
import { useEffect, useRef, useState } from 'react';
import { Backspace, Camera, DotsNine, Microphone, PaperPlaneRight, Sparkle, Stop, X } from '@phosphor-icons/react';
import { analyze, isResolved } from '../../engine/analysis';
import type { FieldDef, SessionState } from '../../engine/types';
import { claudeReady, interpretSpeech, useClaude } from '../claude';
import { asrAvailable, listen, type ListenHandle } from '../speech';
import type { SessionStore } from '../store';
import { L, UI } from '../ui-text';

export function Composer({ store, s, onPhoto, now = () => Date.now() }: { store: SessionStore; s: SessionState; onPhoto(): void; now?: () => number }) {
  const lang = s.lang;
  const [text, setText] = useState('');
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState('');
  const [asr, setAsr] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const dismissed = useRef<string | undefined>(undefined);
  const handle = useRef<ListenHandle | null>(null);
  const [claudeTurn, setClaudeTurn] = useState<string | null>(null);
  useClaude();

  useEffect(() => setAsr(asrAvailable()), []);
  useEffect(() => {
    if (s.keypadFor && dismissed.current !== s.keypadFor) setKeypadOpen(true);
  }, [s.keypadFor]);
  useEffect(() => () => handle.current?.abort(), []);

  const say = (t: string, source: 'voice' | 'typed', conf?: number, fieldHint?: string) => {
    if (!t.trim() || s.finished) return;
    store.dispatch({ t: 'utterance', at: now(), text: t.trim(), source, asrConfidence: conf, asrProvider: source === 'voice' ? 'web-speech' : undefined, fieldHint });
    void askClaudeToInterpret();
  };

  // When the rule-based parser finds no value, Claude gets one try at the same words. What it hears
  // is read back to the worker and recorded only after a "yes", so it is never a witness on its own.
  const askClaudeToInterpret = async () => {
    if (!claudeReady()) return;
    const st = store.state;
    const turn = st.turns[st.turns.length - 1];
    if (!turn || !st.messages.some((m) => m.role === 'copilot' && m.meta?.notUnderstood && m.refs?.includes(turn.id))) return;
    const pack = store.pack;
    const step = pack.steps[st.stepIndex];
    const a = analyze(pack, st);
    const byId = (id: string) => pack.fields.find((f) => f.id === id);
    const here = step.fields.map(byId).filter((f): f is FieldDef => !!f);
    const open = pack.fields.filter((f) => !here.includes(f) && !isResolved(a.fields[f.id]));
    setClaudeTurn(turn.id);
    try {
      const r = await interpretSpeech({ lang: st.lang, text: turn.text, step: { title: step.title.en, prompt: step.prompt.en }, fields: [...here, ...open].slice(0, 16) });
      store.dispatch({ t: 'interpret', at: now(), turn: turn.id, by: r.model, values: r.values });
    } catch (e) {
      setNotice((lang === 'hi' ? 'Claude मदद नहीं कर सका: ' : 'Claude could not help with that: ') + (e instanceof Error ? e.message : String(e)));
    } finally {
      setClaudeTurn(null);
    }
  };

  const toggleMic = () => {
    if (listening) { handle.current?.stop(); return; }
    if (!asr) { setNotice(L(UI.noMic, lang)); return; }
    setNotice('');
    const h = listen(lang, {
      interim: (t) => setInterim(t),
      final: (t, c) => { setInterim(''); say(t, 'voice', c); },
      error: (code) => setNotice(code === 'not-allowed' ? (lang === 'hi' ? 'माइक की अनुमति नहीं मिली।' : 'Microphone permission was denied.') : code === 'no-speech' ? (lang === 'hi' ? 'कुछ सुनाई नहीं दिया।' : 'No speech was heard.') : `Speech error: ${code}`),
      end: () => { setListening(false); setInterim(''); handle.current = null; },
    });
    if (h) { handle.current = h; setListening(true); }
    else setNotice(L(UI.noMic, lang));
  };

  const keypadField = s.keypadFor;
  return (
    <>
      {interim ? <div className="sk-interim" aria-live="polite">{interim}</div> : null}
      {claudeTurn ? <div className="sk-interim sk-claude-line" role="status"><Sparkle size={16} weight="fill" />{lang === 'hi' ? 'Claude समझने की कोशिश कर रहा है…' : 'Claude is reading what you said…'}</div> : null}
      {notice ? <div className="sk-interim" role="status">{notice}</div> : null}
      {keypadOpen ? (
        <Keypad
          label={keypadField ? store.pack.fields.find((f) => f.id === keypadField)?.label : undefined}
          lang={lang}
          onSend={(digits) => { say(digits, 'typed', undefined, keypadField); setKeypadOpen(false); dismissed.current = keypadField; }}
          onClose={() => { setKeypadOpen(false); dismissed.current = keypadField; }}
        />
      ) : null}
      <div className="sk-composer">
        <button type="button" className="sk-tool" onClick={onPhoto} disabled={s.finished} aria-label={L(UI.photo, lang)}>
          <Camera size={20} weight="bold" /><span className="sk-hide-sm">{L(UI.photo, lang)}</span>
        </button>
        <button type="button" className="sk-tool" data-variant="quiet" onClick={() => setKeypadOpen((o) => !o)} disabled={s.finished} aria-label={L(UI.keypad, lang)} title={L(UI.keypad, lang)}>
          <DotsNine size={20} weight="bold" />
        </button>
        <form onSubmit={(e) => { e.preventDefault(); say(text, 'typed'); setText(''); }}>
          <label className="sk-visually-hidden" htmlFor="sk-say">{L(UI.typeHere, lang)}</label>
          <input id="sk-say" className="sk-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={L(UI.typeHere, lang)} autoComplete="off" disabled={s.finished} lang={lang} />
          <button type="submit" className="sk-tool" data-variant="solid" disabled={!text.trim() || s.finished} aria-label={L(UI.send, lang)}><PaperPlaneRight size={18} weight="fill" /></button>
        </form>
        <button type="button" className="sk-mic" data-on={listening} onClick={toggleMic} disabled={s.finished} aria-pressed={listening} aria-label={listening ? L(UI.listening, lang) : L(UI.speak, lang)} title={listening ? L(UI.listening, lang) : L(UI.speak, lang)}>
          {listening ? <Stop size={24} weight="fill" /> : <Microphone size={26} weight="fill" />}
        </button>
      </div>
    </>
  );
}

function Keypad({ label, lang, onSend, onClose }: { label?: { en: string; hi: string }; lang: 'hi' | 'en'; onSend(d: string): void; onClose(): void }) {
  const [d, setD] = useState('');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0'];
  return (
    <div className="sk-keypad" role="group" aria-label={L(UI.keypad, lang)}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong style={{ fontSize: 14 }}>{L(UI.keypad, lang)}{label ? `: ${L(label, lang)}` : ''}</strong>
        <button type="button" className="sk-tool" data-variant="quiet" data-size="sm" onClick={onClose} aria-label={L(UI.cancel, lang)}><X size={16} /></button>
      </div>
      <div className="sk-keypad-display" aria-live="polite">{d || '\u00a0'}</div>
      <div className="sk-keypad-grid">
        {keys.map((k) => <button type="button" key={k} onClick={() => setD((x) => (x + k).slice(0, 14))}>{k}</button>)}
        <button type="button" onClick={() => setD((x) => x.slice(0, -1))} aria-label="Backspace"><Backspace size={20} style={{ margin: '0 auto' }} /></button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
        <button type="button" className="sk-tool" data-variant="accent" disabled={!d} onClick={() => onSend(d)}>{L(UI.send, lang)}</button>
      </div>
    </div>
  );
}
