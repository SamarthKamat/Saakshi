// The conversation between the copilot and the worker, with photos shown where they were taken.
import { useEffect, useRef } from 'react';
import {
  ArrowBendUpRight, Camera, ChatCircleText, CheckCircle, Info, Keyboard, Microphone, Question, Scales, SealCheck, ShieldCheck, WarningCircle,
} from '@phosphor-icons/react';
import { tr } from '../../engine/i18n';
import type { Evidence, Lang, Message, SessionState, TaskPack } from '../../engine/types';
import { timeOf } from '../ui-text';
import { evidenceSrc, QualityLine } from './Panels';

const ICON: Record<Message['kind'], typeof Info> = {
  prompt: ChatCircleText, ack: CheckCircle, confirm: Question, conflict: Scales, guard: ShieldCheck, quality: Camera,
  info: Info, gate: SealCheck, error: WarningCircle, speech: Microphone, escalation: ArrowBendUpRight,
};

export function Conversation({ state, pack, subtitles }: { state: SessionState; pack: TaskPack; subtitles: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const count = state.messages.length;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);
  const byId = new Map(state.evidence.map((e) => [e.id, e]));
  const shown = new Set<string>();
  return (
    <div className="sk-convo" ref={ref} aria-live="polite" aria-relevant="additions">
      {state.messages.map((m) => {
        const ev = (m.refs ?? []).map((r) => byId.get(r)).find((e): e is Evidence => !!e && !shown.has(e.id));
        if (ev) shown.add(ev.id);
        return <MessageView key={m.id} m={m} lang={state.lang} subtitles={subtitles} ev={ev} pack={pack} />;
      })}
    </div>
  );
}

function MessageView({ m, lang, subtitles, ev, pack }: { m: Message; lang: Lang; subtitles: boolean; ev?: Evidence; pack: TaskPack }) {
  const worker = m.role === 'worker';
  const raw = 'raw' in m.text;
  const text = tr(m.text, lang);
  const sub = !raw && subtitles && lang === 'hi' ? tr(m.text, 'en') : '';
  const meta = m.meta ?? {};
  const source = meta.source as string | undefined;
  const Icon = worker ? (source === 'voice' ? Microphone : Keyboard) : ICON[m.kind];
  const bad = m.kind === 'quality' && ev?.status === 'rejected';
  return (
    <div className="sk-msg" data-role={m.role} data-kind={m.kind} data-bad={bad || undefined}>
      <div className="sk-msg-icon" aria-hidden="true"><Icon size={16} weight={worker ? 'regular' : 'bold'} /></div>
      <div className="sk-msg-body">
        <div className="sk-msg-text" lang={raw ? undefined : lang}>{text}</div>
        {sub && sub !== text ? <div className="sk-msg-sub" lang="en">{sub}</div> : null}
        {ev ? <PhotoInline ev={ev} pack={pack} lang={lang} /> : null}
        <div className="sk-msg-meta">
          <span className="sk-mono">{timeOf(m.at)}</span>
          {worker && source === 'voice' && typeof meta.asrConfidence === 'number' ? (
            <span>speech {Math.round((meta.asrConfidence as number) * 100)}%</span>
          ) : null}
          {worker && source !== 'voice' ? <span>typed</span> : null}
          {typeof meta.latency_ms === 'number' ? (
            String(meta.provider ?? '').includes('claude')
              ? <span className="sk-claude-tag">read on device + Claude in {((meta.latency_ms as number) / 1000).toFixed(1)} s</span>
              : <span>read on device in {String(meta.latency_ms)} ms</span>
          ) : null}
          {typeof meta.by === 'string' ? (
            <span className="sk-claude-tag">
              {m.kind === 'confirm'
                ? lang === 'hi' ? 'Claude ने समझा · आपकी पुष्टि ज़रूरी' : 'understood by Claude · needs your yes'
                : lang === 'hi' ? 'Claude ने जाँचा' : 'checked by Claude'}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function PhotoInline({ ev, pack, lang }: { ev: Evidence; pack: TaskPack; lang: Lang }) {
  const req = pack.evidence.find((r) => r.id === ev.reqId);
  return (
    <div className="sk-msg-photo" data-rejected={ev.status === 'rejected'}>
      <span className="sk-scan"><img src={evidenceSrc(ev)} alt={req ? (lang === 'hi' ? req.label.hi : req.label.en) : ev.name} loading="lazy" /></span>
      <QualityLine ev={ev} />
    </div>
  );
}
