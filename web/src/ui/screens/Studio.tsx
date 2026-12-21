// Task pack studio: an organiser defines a new checklist as data, sees every broken reference
// before a worker ever runs it, tests phrases against it, then tries it in the copilot.
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle, WarningCircle, XCircle } from '@phosphor-icons/react';
import { validatePack } from '../../engine/packs';
import type { TaskPack } from '../../engine/types';
import { PACKS } from '../../taskpacks';
import { DraftWithClaude } from '../components/DraftWithClaude';
import { PhraseLab } from '../components/PhraseLab';
import { claudeBuilt } from '../claude';
import { useNav } from '../nav';
import { getStudioDraft, setStudioDraft, setStudioPack } from '../studio-pack';

export function Studio() {
  const nav = useNav();
  const [text, setText] = useState(() => JSON.stringify(PACKS[0], null, 2));
  useEffect(() => { const d = getStudioDraft(); if (d) setText(d); }, []);

  const parsed = useMemo((): { pack: TaskPack | null; error?: string } => {
    try { return { pack: JSON.parse(text) as TaskPack }; } catch (e) { return { pack: null, error: e instanceof Error ? e.message : String(e) }; }
  }, [text]);
  const issues = useMemo(() => (parsed.pack ? validatePack(parsed.pack) : []), [parsed.pack]);
  const errors = issues.filter((i) => i.level === 'error');
  const ok = !!parsed.pack && errors.length === 0;

  const edit = (t: string) => { setText(t); setStudioDraft(t); };
  const load = (p: TaskPack) => edit(JSON.stringify(p, null, 2));
  const tryIt = () => { if (ok && parsed.pack) { setStudioPack(parsed.pack); nav.go('/copilot?pack=studio'); } };
  const pack = ok ? parsed.pack! : null;
  // what Claude is asked to fix when a draft does not pass the checker
  const problems = parsed.error ? [`The pack is not valid JSON: ${parsed.error}`] : errors.map((i) => `${i.path}: ${i.message}`);

  return (
    <div className="sk-page">
      <h1 className="sk-h1">Task pack studio</h1>
      <p className="sk-lede">A new job type is a JSON file, not a software release: steps, the facts each step needs, which witnesses count, the rules, and the conclusions a worker may not make. Edit it here{claudeBuilt() ? ' or have Claude draft it from your SOP' : ''}, fix what the checker flags, then try it in the copilot.</p>
      <div className="sk-studio">
        <section className="sk-panel">
          <div className="sk-panel-head">
            <h2>Pack</h2>
            <div className="sk-seg" role="group" aria-label="Start from">
              {PACKS.map((p) => <button type="button" key={p.id} onClick={() => load(p)}>{p.id.startsWith('smart') ? 'Smart meter' : 'Rooftop solar'}</button>)}
            </div>
          </div>
          <div className="sk-panel-body">
            <label className="sk-visually-hidden" htmlFor="pack-json">Task pack JSON</label>
            <textarea id="pack-json" className="sk-textarea sk-code" value={text} onChange={(e) => edit(e.target.value)} spellCheck={false} />
          </div>
        </section>
        <div style={{ display: 'grid', gap: 16 }}>
          <DraftWithClaude text={text} problems={problems} onDraft={edit} />
          <section className="sk-panel">
            <div className="sk-panel-head">
              <h2>Checker</h2>
              <span className="sk-chip" data-tone={ok ? 'ok' : 'bad'}>{parsed.error ? 'not valid JSON' : ok ? `ready · ${issues.length} warnings` : `${errors.length} ${errors.length === 1 ? 'error' : 'errors'}`}</span>
            </div>
            <div className="sk-panel-body">
              {parsed.error ? <div className="sk-issue"><XCircle size={18} color="var(--sk-alert)" weight="fill" /><span>{parsed.error}</span></div> : null}
              {!parsed.error && issues.length === 0 ? <div className="sk-issue"><CheckCircle size={18} color="var(--sk-accent)" weight="fill" /><span>Every step, field, evidence item, rule, role and calculation resolves.</span></div> : null}
              {issues.slice(0, 40).map((i, k) => (
                <div className="sk-issue" key={k}>
                  {i.level === 'error' ? <XCircle size={18} color="var(--sk-alert)" weight="fill" /> : <WarningCircle size={18} color="var(--sk-warn)" weight="fill" />}
                  <span>{i.message}<br /><code>{i.path}</code></span>
                </div>
              ))}
              <div style={{ marginTop: 12 }}>
                <button type="button" className="sk-tool" data-variant="accent" disabled={!ok} onClick={tryIt}>Try this pack in the copilot <ArrowRight size={18} weight="bold" /></button>
              </div>
            </div>
          </section>
          {pack ? (
            <section className="sk-panel">
              <div className="sk-panel-head"><h2>Phrase test</h2><span className="sk-help">against this pack</span></div>
              <div className="sk-panel-body"><PhraseLab key={pack.id + pack.version + text.length} packs={[pack]} idPrefix="studio" /></div>
            </section>
          ) : null}
          {pack ? (
            <section className="sk-panel">
              <div className="sk-panel-head"><h2>Outline</h2><span className="sk-help">{pack.steps.length} steps · {pack.fields.length} facts · {pack.rules.length} rules</span></div>
              <div className="sk-panel-body">
                <ul className="sk-tree">
                  {pack.steps.map((st, i) => (
                    <li key={st.id}>
                      <strong>{i + 1}. {st.title.en}</strong> <span className="sk-muted" lang="hi">{st.title.hi}</span>
                      <ul>
                        {st.fields.map((fid) => {
                          const f = pack.fields.find((x) => x.id === fid);
                          return <li key={fid}>{f?.label.en ?? fid}{f?.critical ? ' (critical)' : ''} <span className="sk-muted">· {f?.sources.join(' + ')}</span></li>;
                        })}
                        {st.evidence.map((eid) => <li key={eid}>photo: {pack.evidence.find((e) => e.id === eid)?.label.en ?? eid}</li>)}
                      </ul>
                    </li>
                  ))}
                </ul>
                <p className="sk-help" style={{ marginBottom: 0 }}>Protected conclusions: {pack.authority.protected_conclusions.map((c) => `${c.label.en} (${c.escalate_to})`).join(', ')}</p>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
