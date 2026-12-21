// Web Speech API: recognition in hi-IN / en-IN and spoken prompts. Everything is feature-checked
// at call time (never at import), so server rendering and unsupported browsers are safe.
import type { Lang } from '../engine/types';

interface RecResult { isFinal: boolean; 0: { transcript: string; confidence: number } }
interface RecEvent { resultIndex: number; results: ArrayLike<RecResult> }
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecCtor = new () => Recognition;

function ctor(): RecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const asrAvailable = () => !!ctor();
export const ttsAvailable = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export interface ListenHandle { stop(): void; abort(): void }

export function listen(lang: Lang, on: { interim?(t: string): void; final(t: string, confidence: number): void; error?(code: string): void; end?(): void }): ListenHandle | null {
  const C = ctor();
  if (!C) return null;
  const r = new C();
  r.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  r.interimResults = true;
  r.maxAlternatives = 1;
  r.continuous = false;
  let text = '', conf = 0, got = false;
  r.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) { text += res[0].transcript; conf = res[0].confidence; got = true; }
      else interim += res[0].transcript;
    }
    on.interim?.((text + ' ' + interim).trim());
  };
  r.onerror = (e) => on.error?.(e.error);
  r.onend = () => { if (got && text.trim()) on.final(text.trim(), conf); on.end?.(); };
  try { r.start(); } catch { return null; }
  return { stop: () => r.stop(), abort: () => r.abort() };
}

export function speak(text: string, lang: Lang) {
  if (!ttsAvailable() || !text) return;
  const synth = window.speechSynthesis;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  const voice = synth.getVoices().find((v) => v.lang === u.lang) ?? synth.getVoices().find((v) => v.lang.startsWith(lang));
  if (voice) u.voice = voice;
  u.rate = lang === 'hi' ? 0.95 : 1;
  synth.cancel();
  synth.speak(u);
}

export function stopSpeaking() {
  if (ttsAvailable()) window.speechSynthesis.cancel();
}
