// Scores the noisy-speech transcripts from run_noise.py. Every transcript goes through a real
// copilot session carrying the recogniser's own confidence, and through the generic voice form.
// The question is not only how often a value comes through right, but what happens when it does
// not: read back to the worker, asked again, or stored silently.
import { readFileSync, writeFileSync } from 'node:fs';
import type { TaskPack } from '../../src/engine/types';
import { pack } from '../../test/helpers';
import { saakshiHears, scoreHeard, voiceForm } from '../speech_lib';
import type { Utterance } from '../speech_set';

const here = (f: string) => new URL(f, import.meta.url);
interface Spoken { id: string; pack: Utterance['pack']; step: string; say: string; expect: Utterance['expect']; guard?: string }
interface Row { id: string; condition: string; snr_db: number | null; reference: string; transcript: string; confidence: number; asr_ms: number; seconds: number }
const spoken: Spoken[] = JSON.parse(readFileSync(here('./spoken.json'), 'utf8'));
const tr: { tts: string; asr: string; noise: string; conditions: { id: string; snr_db: number | null }[]; rows: Row[] } = JSON.parse(readFileSync(here('./transcripts.json'), 'utf8'));
// some Whisper checkpoints leave their prompt tokens in the decoded text
for (const r of tr.rows) r.transcript = r.transcript.replace(/<\|[^|]*\|>/g, '').trim();
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const witnessed = (pk: TaskPack, field: string) => pk.fields.find((f) => f.id === field)!.sources.some((s) => s === 'photo' || s === 'document');

function levenshtein(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const norm = (s: string) => s.replace(/[।,.?!]/g, ' ').replace(/\s+/g, ' ').trim();

const toUtterance = (s: Spoken, text: string): Utterance => ({ id: s.id, set: 'heldout', pack: s.pack, step: s.step, text, expect: s.expect, guard: s.guard, tags: [] });

const conditions = tr.conditions.map(({ id, snr_db }) => {
  const rows = tr.rows.filter((r) => r.condition === id);
  let values = 0, guards = 0;
  const sk = { correct: 0, readBack: 0, silent: 0, silentWitnessed: 0, missed: 0, guardsRouted: 0 };
  const fm = { correct: 0, silent: 0, missed: 0 };
  let cer = 0, refChars = 0;
  const examples: { id: string; transcript: string; confidence: number; saakshi: string[]; form: string[] }[] = [];
  for (const r of rows) {
    const s = spoken.find((x) => x.id === r.id)!, pk = pack(s.pack), u = toUtterance(s, r.transcript);
    values += Object.keys(s.expect).length;
    cer += levenshtein(norm(r.reference), norm(r.transcript)); refChars += norm(r.reference).length;
    const heard = saakshiHears(u, r.confidence);
    const a = scoreHeard(pk, u, heard.heard);
    sk.correct += a.correct; sk.missed += a.missed;
    // wrong or invented values: read back to the worker (caught) or stored as said (silent)
    for (const h of heard.heard) {
      const want = s.expect[h.field];
      const ok = want !== undefined && a.details.every((d) => !d.startsWith(`${h.field}:`));
      if (ok) continue;
      if (h.readBack) sk.readBack++;
      else { sk.silent++; if (witnessed(pk, h.field)) sk.silentWitnessed++; }
    }
    if (s.guard) { guards++; if (heard.guards.includes(s.guard)) sk.guardsRouted++; }
    const f = scoreHeard(pk, u, voiceForm(pk, s.step, r.transcript));
    fm.correct += f.correct; fm.silent += f.wrong + f.spurious; fm.missed += f.missed;
    if (a.details.length || f.details.length) examples.push({ id: r.id, transcript: r.transcript, confidence: r.confidence, saakshi: a.details, form: f.details });
  }
  return {
    id, snr_db, utterances: rows.length, values, guards,
    medianConfidence: Math.round(median(rows.map((r) => r.confidence)) * 100) / 100,
    characterErrorRate: pct(cer, refChars),
    medianAsrMs: Math.round(median(rows.map((r) => r.asr_ms))),
    saakshi: { ...sk, correctPct: pct(sk.correct, values), guardsRoutedPct: pct(sk.guardsRouted, guards) },
    form: { ...fm, correctPct: pct(fm.correct, values) },
    examples,
  };
});

const label = (c: { id: string; snr_db: number | null }) => (c.snr_db === null ? 'Clean synthetic speech' : `Street noise, ${c.snr_db} dB SNR`);
const L: string[] = [];
L.push(`${spoken.length} Devanagari worker utterances spoken by a synthetic Hindi voice (${tr.tts}), mixed with synthetic street noise (${tr.noise}), transcribed by ${tr.asr} on CPU. Each transcript then goes through a real copilot session carrying the recogniser's own confidence, and through the generic voice form.`, '');
L.push('| Condition | Values | Saakshi correct | Wrong, read back to worker | Wrong, stored silently | of which a photo also witnesses | Voice form correct | Voice form wrong, stored silently | Conclusions routed | Median recogniser confidence | Transcript character error |');
L.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const c of conditions) L.push(`| ${label(c)} | ${c.values} | ${c.saakshi.correct} (${c.saakshi.correctPct}%) | ${c.saakshi.readBack} | ${c.saakshi.silent} | ${c.saakshi.silentWitnessed} | ${c.form.correct} (${c.form.correctPct}%) | ${c.form.silent} | ${c.saakshi.guardsRouted} of ${c.guards} | ${c.medianConfidence} | ${c.characterErrorRate}% |`);
L.push('', 'Character error counts a number written as digits ("230") against the spoken words as an error, so it overstates how much meaning was lost; the value columns are what matters. A value stored silently on a field that a photo also witnesses (serials, readings, seal) meets the photo reading in a full visit and becomes a conflict, not a fact.');

const summary = {
  tts: tr.tts, asr: tr.asr, utterances: spoken.length,
  conditions: conditions.map((c) => ({ id: c.id, label: label(c), snr_db: c.snr_db, values: c.values, saakshiCorrect: c.saakshi.correct, saakshiCorrectPct: c.saakshi.correctPct, saakshiReadBack: c.saakshi.readBack, saakshiSilent: c.saakshi.silent, saakshiSilentWitnessed: c.saakshi.silentWitnessed, saakshiMissed: c.saakshi.missed, formCorrect: c.form.correct, formCorrectPct: c.form.correctPct, formSilent: c.form.silent, formMissed: c.form.missed, characterErrorRate: c.characterErrorRate, guardsRouted: c.saakshi.guardsRouted, guards: c.guards, medianConfidence: c.medianConfidence, medianAsrMs: c.medianAsrMs })),
};
writeFileSync(here('./results.json'), JSON.stringify({ generatedAt: new Date().toISOString(), summary, conditions, markdown: L.join('\n') }, null, 2) + '\n');
for (const c of conditions) console.log(`${c.id.padEnd(12)} Saakshi ${c.saakshi.correctPct}% (read back ${c.saakshi.readBack}, silent ${c.saakshi.silent}, witnessed ${c.saakshi.silentWitnessed}, guards ${c.saakshi.guardsRouted}/${c.guards}) | form ${c.form.correctPct}% (silent ${c.form.silent}) | conf ${c.medianConfidence} | CER ${c.characterErrorRate}% | asr ${c.medianAsrMs} ms`);
