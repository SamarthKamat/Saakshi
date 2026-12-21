// "Ask Claude" for reviewers: questions about one visit, answered from its dossier, with every
// citation checked against the record. Claude explains the record; it does not decide anything,
// and nothing said here changes the record or is saved to it.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowClockwise, ArrowsLeftRight, Camera, Gavel, Hash, PaperPlaneRight, Scales, Sparkle, Stop, Warning, WarningCircle, type Icon } from '@phosphor-icons/react';
import type { Lang, SessionState } from '../../engine/types';
import { CITE_KINDS, answerBlocks, citeLookup, dossierForClaude, withoutOpenCite, type Cite, type CiteKind, type CiteLookup, type Segment } from '../ask';
import { askClaude, ClaudeError, claudeBuilt, claudeModelName, probeClaude, useClaude } from '../claude';
import type { SessionStore } from '../store';

interface Turn { q: string; a: string; busy: boolean; model?: string; error?: string }

type PromptKey = 'decide' | 'conflicts' | 'photos' | 'brief' | 'single' | 'gate';

const COPY = {
  en: {
    title: 'Ask Claude about this visit',
    sub: 'Claude answers from this visit\'s record and points to what it used. It explains the record; it does not approve jobs, and nothing here is saved to the record.',
    placeholder: 'Ask about a fact, a photo, a rule or a decision',
    ask: 'Ask', stop: 'Stop', retry: 'Try again',
    waking: 'Waking Claude. The free server sleeps when idle, so the first answer can take up to a minute.',
    noKey: 'Claude is not set up on the server yet: its ANTHROPIC_API_KEY setting is missing.',
    down: 'The Claude service is not answering right now.',
    reading: 'Claude is reading the record',
    stopped: 'Stopped.',
    notInRecord: 'not in this visit\'s record',
    by: (m: string) => `${m} · answered from this visit's record`,
    prompts: {
      decide: 'What does a reviewer still have to decide here, and why?',
      conflicts: 'Explain each conflict and what evidence would settle it.',
      photos: 'Which photos were rejected, and why?',
      brief: 'Give me a short brief of this visit.',
      single: 'Which facts rest on only one witness?',
      gate: 'Why does the exit gate say what it says?',
    } as Record<PromptKey, string>,
  },
  hi: {
    title: 'इस विज़िट के बारे में Claude से पूछिए',
    sub: 'Claude इसी विज़िट के रिकॉर्ड से जवाब देता है और बताता है कि उसने क्या देखा। वह रिकॉर्ड समझाता है; काम को मंज़ूरी नहीं देता, और यहाँ की बातचीत रिकॉर्ड में नहीं जुड़ती।',
    placeholder: 'किसी तथ्य, फ़ोटो, नियम या फ़ैसले के बारे में पूछिए',
    ask: 'पूछिए', stop: 'रोकिए', retry: 'फिर कोशिश करें',
    waking: 'Claude को जगाया जा रहा है। मुफ़्त सर्वर खाली होने पर सो जाता है, इसलिए पहला जवाब आने में एक मिनट तक लग सकता है।',
    noKey: 'सर्वर पर Claude अभी सेट नहीं है: ANTHROPIC_API_KEY नहीं मिली।',
    down: 'Claude सेवा अभी जवाब नहीं दे रही है।',
    reading: 'Claude रिकॉर्ड पढ़ रहा है',
    stopped: 'रोक दिया गया।',
    notInRecord: 'इस विज़िट के रिकॉर्ड में नहीं है',
    by: (m: string) => `${m} · इसी विज़िट के रिकॉर्ड से`,
    prompts: {
      decide: 'यहाँ समीक्षक को अभी क्या तय करना है, और क्यों?',
      conflicts: 'हर टकराव समझाइए, और कौन-सा सबूत उसे सुलझाएगा?',
      photos: 'कौन-सी फ़ोटो अस्वीकार हुईं, और क्यों?',
      brief: 'इस विज़िट का छोटा सार बताइए।',
      single: 'कौन-से तथ्य सिर्फ़ एक गवाह पर टिके हैं?',
      gate: 'एग्ज़िट गेट का नतीजा ऐसा क्यों है?',
    } as Record<PromptKey, string>,
  },
};

const CITE_ICON: Record<CiteKind, Icon> = { field: Hash, rule: Scales, evidence: Camera, escalation: Gavel, conflict: ArrowsLeftRight };

/** `onCite` makes citations of the `jumpable` kinds (all of them by default) into links to that part of the page. */
export function AskClaude({ store, s, onCite, jumpable }: { store: SessionStore; s: SessionState; onCite?: (kind: CiteKind, id: string) => void; jumpable?: readonly CiteKind[] }) {
  const status = useClaude();
  const [lang, setLang] = useState<Lang>('en');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const cite = useMemo(() => citeLookup(store.pack, s, lang), [store.pack, s, lang]);
  const jump = onCite ? { onCite, kinds: jumpable ?? CITE_KINDS } : undefined;

  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => { const el = log.current; if (el) el.scrollTop = el.scrollHeight; }, [turns]);

  if (!claudeBuilt()) return null;
  const c = COPY[lang];
  const busy = turns.length > 0 && turns[turns.length - 1].busy;
  const usable = status.state === 'ready' || status.state === 'waking';
  const asked = new Set(turns.map((t) => t.q));
  const prompts = ([
    s.escalations.some((e) => e.status === 'open') && 'decide',
    s.conflicts.length > 0 && 'conflicts',
    s.evidence.some((e) => e.status === 'rejected') && 'photos',
    'brief', 'single', 'gate',
  ].filter(Boolean) as PromptKey[]).map((k) => c.prompts[k]).filter((p) => !asked.has(p)).slice(0, 4);

  const patchLast = (f: (t: Turn) => Turn) => setTurns((ts) => ts.map((t, i) => (i === ts.length - 1 ? f(t) : t)));

  const send = async (question: string) => {
    const q = question.trim().slice(0, 2000);
    if (!q || busy || !usable) return;
    // earlier answers go back as context, newest last; the service takes at most 16 messages
    const history = turns.filter((t) => t.a && !t.error).slice(-7)
      .flatMap((t) => [{ role: 'user' as const, content: t.q }, { role: 'assistant' as const, content: t.a.slice(0, 4000) }]);
    const dossier = dossierForClaude(store.pack, store.state, store.events, lang);
    const abort = new AbortController();
    ctl.current = abort;
    setInput('');
    setTurns((ts) => [...ts, { q, a: '', busy: true }]);
    try {
      for await (const part of askClaude({ lang, dossier, messages: [...history, { role: 'user', content: q }] }, abort.signal)) {
        if (part.t === 'text') patchLast((t) => ({ ...t, a: t.a + part.v }));
        else if (part.t === 'reset') patchLast((t) => ({ ...t, a: '' }));
        else if (part.t === 'done') patchLast((t) => ({ ...t, model: part.model }));
        else patchLast((t) => ({ ...t, error: part.message }));
      }
    } catch (e) {
      const stopped = e instanceof ClaudeError && e.code === 'aborted';
      patchLast((t) => ({ ...t, error: stopped ? (t.a ? undefined : c.stopped) : e instanceof Error ? e.message : String(e) }));
    } finally {
      patchLast((t) => ({ ...t, busy: false }));
      if (ctl.current === abort) ctl.current = null;
    }
  };

  return (
    <section className="sk-ask" aria-label={c.title}>
      <div className="sk-ask-head">
        <span className="sk-ask-mark" aria-hidden="true"><Sparkle size={18} weight="fill" /></span>
        <div className="sk-ask-titles">
          <h3>{c.title}</h3>
          <p>{c.sub}</p>
        </div>
        <div className="sk-seg" role="group" aria-label="Answer language">
          <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
          <button type="button" aria-pressed={lang === 'hi'} onClick={() => setLang('hi')} lang="hi">हिन्दी</button>
        </div>
      </div>

      <ClaudeStatusNote lang={lang} />

      {turns.length ? (
        <div className="sk-ask-log" ref={log} aria-live="polite">
          {turns.map((t, i) => (
            <div className="sk-ask-turn" key={i}>
              <p className="sk-ask-q" lang={lang}>{t.q}</p>
              <div className="sk-ask-a" data-busy={t.busy ? 'true' : undefined}>
                {t.a ? <AnswerText text={t.busy ? withoutOpenCite(t.a) : t.a} cite={cite} jump={jump} notInRecord={c.notInRecord} /> : null}
                {t.busy && !t.a ? <p className="sk-ask-wait"><span className="sk-dots" aria-hidden="true"><i /><i /><i /></span>{c.reading}</p> : null}
                {t.error ? <p className="sk-ask-err"><Warning size={16} weight="bold" />{t.error}</p> : null}
                {t.model && !t.busy && !t.error ? <p className="sk-ask-by"><Sparkle size={12} weight="fill" />{c.by(claudeModelName(t.model))}</p> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {!busy && prompts.length ? (
        <div className="sk-ask-suggest">
          {prompts.map((p) => <button type="button" key={p} className="sk-ask-chip" lang={lang} disabled={!usable} onClick={() => void send(p)}>{p}</button>)}
        </div>
      ) : null}

      <form className="sk-ask-form" onSubmit={(e) => { e.preventDefault(); void send(input); }}>
        <input className="sk-input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={c.placeholder}
          aria-label={c.title} disabled={!usable} maxLength={2000} lang={lang} />
        {busy ? (
          <button type="button" className="sk-tool" onClick={() => ctl.current?.abort()}><Stop size={16} weight="fill" />{c.stop}</button>
        ) : (
          <button type="submit" className="sk-tool" data-variant="solid" disabled={!usable || !input.trim()}><PaperPlaneRight size={16} weight="fill" />{c.ask}</button>
        )}
      </form>
    </section>
  );
}

/** Why Claude cannot answer yet, if it cannot: waking from sleep, no API key on the server, or not answering. */
export function ClaudeStatusNote({ lang }: { lang: Lang }) {
  const { state } = useClaude();
  const c = COPY[lang];
  if (state === 'waking') return <p className="sk-ask-note" role="status"><span className="sk-live-dot" />{c.waking}</p>;
  if (state === 'no_key') return <p className="sk-ask-note" data-tone="bad"><WarningCircle size={16} weight="bold" />{c.noKey}</p>;
  if (state === 'down') {
    return (
      <p className="sk-ask-note" data-tone="bad">
        <WarningCircle size={16} weight="bold" />{c.down}
        <button type="button" className="sk-tool" data-size="sm" onClick={() => void probeClaude(true)}><ArrowClockwise size={15} />{c.retry}</button>
      </p>
    );
  }
  return null;
}

type Jump = { onCite: (kind: CiteKind, id: string) => void; kinds: readonly CiteKind[] };

function AnswerText({ text, cite, jump, notInRecord }: { text: string; cite: CiteLookup; jump?: Jump; notInRecord: string }) {
  const segs = (items: Segment[]) => items.map((x, i) => (
    x.t === 'text' ? <Fragment key={i}>{x.v}</Fragment>
      : x.t === 'strong' ? <strong key={i}>{x.v}</strong>
      : <CiteChip key={i} c={x.cite} jump={jump} notInRecord={notInRecord} />
  ));
  return (
    <>
      {answerBlocks(text, cite).map((b, i) => (b.list
        ? <ul key={i}>{b.items.map((it, j) => <li key={j}>{segs(it)}</li>)}</ul>
        : <p key={i}>{segs(b.items[0])}</p>))}
    </>
  );
}

function CiteChip({ c, jump, notInRecord }: { c: Cite; jump?: Jump; notInRecord: string }) {
  const I = c.known ? CITE_ICON[c.kind] : WarningCircle;
  const title = c.known ? `${c.kind} ${c.id}` : `${c.kind} ${c.id}: ${notInRecord}`;
  const body = <><I size={13} weight="bold" aria-hidden="true" /><span>{c.label}</span></>;
  if (c.known && jump?.kinds.includes(c.kind)) return <button type="button" className="sk-cite" data-kind={c.kind} title={title} onClick={() => jump.onCite(c.kind, c.id)}>{body}</button>;
  return <span className="sk-cite" data-kind={c.kind} data-known={c.known ? undefined : 'false'} title={title}>{body}</span>;
}
