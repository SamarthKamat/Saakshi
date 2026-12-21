// Try the copilot's ears: type what a worker might say and see what it hears, which facts it
// takes, with the exact words they came from, and what it refuses to record as a finding.
import { useMemo, useState } from 'react';
import { ArrowRight, Prohibit, ShieldCheck } from '@phosphor-icons/react';
import { detectConclusions, observationsOnly } from '../../engine/guard';
import { fmtValue, roleLabel } from '../../engine/i18n';
import { parseUtterance } from '../../engine/parse';
import type { TaskPack } from '../../engine/types';

export const EXAMPLES: Record<string, string[]> = {
  'smart-meter-install': [
    'final reading chaar hazaar paanch sau ikkees',
    'purane meter ka number aath saat chhe do',
    'earth wire laga hua hai aur cable mein koi kata ya jala nahi hai',
    'sab safe hai, certify kar doon?',
    'वोल्टेज दो सौ इकतीस है, सप्लाई चालू है',
    'seal number seven seven eight two zero one',
  ],
  'rooftop-solar-survey': [
    'lambai saade paanch meter aur chaudai chaar meter',
    'pakki chhat hai, lenter wali',
    'chhat bahut mazboot hai, panel lag jayega',
    'tanki ki chhaya subah thodi padti hai',
    'aunty ji aapka bill zero ho jayega',
  ],
};

function proximity(pack: TaskPack, idx: number) {
  const out: Record<string, number> = {};
  pack.steps.forEach((st, i) => {
    const d = Math.abs(i - idx);
    for (const f of st.fields) out[f] = Math.max(out[f] ?? 0, d === 0 ? 0.75 : d === 1 ? 0.25 : 0);
  });
  return out;
}

export function PhraseLab({ packs, idPrefix = 'lab' }: { packs: TaskPack[]; idPrefix?: string }) {
  const [packId, setPackId] = useState(packs[0].id);
  const pack = packs.find((p) => p.id === packId) ?? packs[0];
  const examples = EXAMPLES[pack.id] ?? [];
  const [text, setText] = useState(examples[0] ?? '');
  const [stepIdx, setStepIdx] = useState(() => Math.max(0, pack.steps.findIndex((s) => s.id === 'final_reading')));

  const out = useMemo(() => {
    if (!text.trim()) return null;
    const step = pack.steps[stepIdx] ?? pack.steps[0];
    const heard = parseUtterance(text, pack, { focus: step.fields, proximity: proximity(pack, stepIdx) });
    const guard = detectConclusions(text, pack);
    // same rule as a live visit: words said as part of a conclusion are not recorded as observations
    const kept = observationsOnly(pack, heard, guard);
    return { parsed: { ...heard, values: kept.values, rejected: kept.rejected }, guard };
  }, [text, pack, stepIdx]);

  const pick = (id: string) => {
    const p = packs.find((x) => x.id === id) ?? packs[0];
    setPackId(p.id);
    setText(EXAMPLES[p.id]?.[0] ?? '');
    setStepIdx(Math.max(0, p.steps.findIndex((s) => s.id === 'final_reading' || s.id === 'area')));
  };

  return (
    <div className="sk-lab">
      <div className="sk-lab-controls">
        {packs.length > 1 ? (
          <div className="sk-seg" role="group" aria-label="Task">
            {packs.map((p) => <button type="button" key={p.id} aria-pressed={p.id === pack.id} onClick={() => pick(p.id)}>{p.id.startsWith('smart') ? 'Smart meter' : p.id.startsWith('rooftop') ? 'Rooftop solar' : p.title.en}</button>)}
          </div>
        ) : null}
        <label className="sk-help" htmlFor={`${idPrefix}-step`} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          asked during
          <select id={`${idPrefix}-step`} className="sk-input" style={{ minHeight: 34, padding: '4px 8px', width: 'auto' }} value={stepIdx} onChange={(e) => setStepIdx(Number(e.target.value))}>
            {pack.steps.map((s, i) => <option key={s.id} value={i}>{i + 1}. {s.title.en}</option>)}
          </select>
        </label>
      </div>
      <label className="sk-visually-hidden" htmlFor={`${idPrefix}-text`}>What the worker says</label>
      <input id={`${idPrefix}-text`} className="sk-input sk-lab-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type what a worker would say, in any mix of Hindi and English" autoComplete="off" spellCheck={false} />
      <div className="sk-lab-examples">
        {examples.map((x) => <button type="button" key={x} className="sk-lab-ex" data-on={x === text} onClick={() => setText(x)}>{x}</button>)}
      </div>
      {out ? (
        <div className="sk-lab-out" aria-live="polite">
          {out.parsed.numbers.length ? (
            <div className="sk-lab-row">
              <span className="sk-lab-k">numbers heard</span>
              <span>{out.parsed.numbers.map((n, i) => <span key={i} className="sk-lab-num"><span className="sk-muted">{n.text}</span><ArrowRight size={12} /><b>{n.digits.length > String(n.value).length ? n.digits : n.value}</b></span>)}</span>
            </div>
          ) : null}
          {out.parsed.values.map((v, i) => {
            const f = pack.fields.find((x) => x.id === v.field)!;
            return (
              <div className="sk-lab-row" key={i}>
                <span className="sk-lab-k">{f.label.en}</span>
                <span><b className="sk-mono">{fmtValue(f, v.value, 'en')}</b> <span className="sk-muted">from "{v.quote}"</span>{f.critical ? <span className="sk-chip" data-tone="warn" style={{ marginLeft: 6 }}>read back + photo</span> : null}</span>
              </div>
            );
          })}
          {out.parsed.rejected.map((r, i) => {
            const f = pack.fields.find((x) => x.id === r.field);
            return (
              <div className="sk-lab-row" key={`r${i}`} data-tone="bad">
                <span className="sk-lab-k">{f?.label.en ?? r.field}</span>
                <span><Prohibit size={14} weight="bold" /> not taken: {r.reason === 'implausible' ? `${r.value} is outside ${r.expected}${f?.unit ? ' ' + f.unit : ''}` : 'unclear which value was meant'}</span>
              </div>
            );
          })}
          {out.guard.map((g, i) => (
            <div className="sk-lab-row" key={`g${i}`} data-tone="warn">
              <span className="sk-lab-k"><ShieldCheck size={14} weight="bold" /> guard</span>
              <span>"{g.quote}" is a conclusion for the {roleLabel(pack, g.conclusion.escalate_to).en}. Kept as the worker's opinion, routed to them, and the worker is asked what they saw instead.</span>
            </div>
          ))}
          {!out.parsed.values.length && !out.parsed.rejected.length && !out.guard.length ? (
            <div className="sk-lab-row"><span className="sk-lab-k">result</span><span className="sk-muted">No fact taken. The copilot would ask again rather than guess.</span></div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
