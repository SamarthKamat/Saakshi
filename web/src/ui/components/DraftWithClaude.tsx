// Drafting a task pack from a standard operating procedure. Claude writes the pack into the
// studio's editor; the same checker that guards every pack then runs on it, and its problems can
// go back to Claude for one more pass. Nothing reaches a worker until a person tries and keeps it.
import { useEffect, useRef, useState } from 'react';
import { ArrowCounterClockwise, MagicWand, Sparkle, Stop, Warning, Wrench } from '@phosphor-icons/react';
import { ClaudeError, claudeBuilt, claudeModelName, draftPackWithClaude, useClaude } from '../claude';
import { ClaudeStatusNote } from './AskClaude';

const SOP_KEY = 'saakshi.studio.sop.v1';

const SAMPLE_SOP = `SAMPLE SOP (illustrative only, not a real utility's procedure)
Monthly inspection of a pole-mounted distribution transformer (DT), 25 to 100 kVA

1. Identify the DT. Photograph the nameplate. Record the DT code painted on the pole (format DT-XXXX-NNNN) and the kVA rating shown on the nameplate.
2. Safety: do not climb the structure or open any compartment. Take every reading from the ground or at the LT distribution box with insulated tools.
3. Oil: photograph the oil level gauge. Record the oil level as low, normal or high, and whether any oil leak is visible on the tank or bushings.
4. Breather: photograph the silica gel breather and record the colour of the gel (blue, pink or white).
5. Earthing: photograph both earth pits and record whether each earth lead is firmly connected.
6. Load: with the clamp meter, record the current in amperes on the R, Y and B phases and on the neutral.
7. If any phase current is above 90% of the rated current, or the neutral current is above 20% of the average phase current, report it to the Junior Engineer. Do not shed load yourself.
8. The lineman must not declare the transformer healthy, safe or overloaded; that decision belongs to the Junior Engineer.
9. Before leaving, confirm the LT distribution box door is shut and locked, and photograph it.`;

interface Draft { summary: string; assumptions: string[]; model: string; ms: number; before: string; round: number }

export function DraftWithClaude({ text, problems, onDraft }: { text: string; problems: string[]; onDraft(text: string): void }) {
  const { state } = useClaude();
  const [sop, setSop] = useState('');
  const [busy, setBusy] = useState<null | 'draft' | 'fix'>(null);
  const [chars, setChars] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const ctl = useRef<AbortController | null>(null);

  useEffect(() => { setSop(localStorage.getItem(SOP_KEY) ?? ''); }, []);
  useEffect(() => () => ctl.current?.abort(), []);
  if (!claudeBuilt()) return null;

  const usable = state === 'ready' || state === 'waking';
  const editSop = (v: string) => { setSop(v); localStorage.setItem(SOP_KEY, v); };

  const run = async (fix: boolean) => {
    if (busy || !usable || sop.trim().length < 40) return;
    const abort = new AbortController();
    ctl.current = abort;
    setBusy(fix ? 'fix' : 'draft');
    setChars(0);
    setErr(null);
    const before = text;
    try {
      const r = await draftPackWithClaude(
        fix ? { sop: sop.trim(), previous: text.slice(0, 150_000), problems: problems.slice(0, 60).map((p) => p.slice(0, 400)) } : { sop: sop.trim() },
        setChars, abort.signal,
      );
      let pretty = r.pack_json;
      try { pretty = JSON.stringify(JSON.parse(r.pack_json), null, 2); } catch { /* the checker shows what is wrong with it */ }
      onDraft(pretty);
      setDraft({ summary: r.summary, assumptions: r.assumptions ?? [], model: r.model, ms: r.ms, before: fix && draft ? draft.before : before, round: fix && draft ? draft.round + 1 : 1 });
    } catch (e) {
      if (!(e instanceof ClaudeError && e.code === 'aborted')) setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      if (ctl.current === abort) ctl.current = null;
    }
  };

  const undo = () => { if (draft) { onDraft(draft.before); setDraft(null); } };
  const pct = Math.round(100 * (1 - Math.exp(-chars / 18_000)));

  return (
    <section className="sk-panel sk-draft" aria-label="Draft a pack with Claude">
      <div className="sk-panel-head">
        <h2 className="sk-draft-title"><span className="sk-ask-mark" data-size="sm" aria-hidden="true"><Sparkle size={14} weight="fill" /></span>Draft a pack from an SOP</h2>
        <span className="sk-help">with {claudeModelName()}</span>
      </div>
      <div className="sk-panel-body sk-draft-body">
        <p className="sk-help" style={{ margin: 0 }}>
          Paste a standard operating procedure. Claude writes the whole task pack into the editor, in English and Hindi, and the checker runs on it like on any other pack.
          Claude is told not to invent thresholds the SOP does not give, and lists everything it assumed.
        </p>
        <ClaudeStatusNote lang="en" />
        <label className="sk-visually-hidden" htmlFor="sop-text">Standard operating procedure</label>
        <textarea id="sop-text" className="sk-textarea" rows={7} value={sop} onChange={(e) => editSop(e.target.value)} maxLength={30_000}
          placeholder="Paste the SOP here: the steps, what to record, which photos to take, what to report and to whom." disabled={!!busy} />
        <div className="sk-draft-actions">
          {busy ? (
            <button type="button" className="sk-tool" onClick={() => ctl.current?.abort()}><Stop size={16} weight="fill" />Stop</button>
          ) : (
            <button type="button" className="sk-tool" data-variant="accent" disabled={!usable || sop.trim().length < 40} onClick={() => void run(false)}>
              <MagicWand size={18} weight="bold" />Draft with Claude
            </button>
          )}
          {draft && problems.length && !busy ? (
            <button type="button" className="sk-tool" onClick={() => void run(true)} disabled={!usable}>
              <Wrench size={18} />Ask Claude to fix {problems.length === 1 ? 'the problem' : `${problems.length} problems`}
            </button>
          ) : null}
          {!busy && !sop.trim() ? <button type="button" className="sk-tool" data-variant="quiet" onClick={() => editSop(SAMPLE_SOP)}>Use a sample SOP</button> : null}
        </div>
        {busy ? (
          <div className="sk-draft-progress" role="status">
            <span className="sk-live-dot" />
            <span>{busy === 'fix' ? 'Claude is fixing what the checker flagged' : chars ? 'Claude is writing the pack' : 'Claude is reading the SOP'}{chars ? ` · ${chars.toLocaleString('en-IN')} characters` : ''}</span>
            <div className="sk-progress" aria-hidden="true"><span style={{ width: `${Math.max(4, pct)}%` }} /></div>
          </div>
        ) : null}
        {err ? <p className="sk-ask-err"><Warning size={16} weight="bold" />{err}</p> : null}
        {draft && !busy ? (
          <div className="sk-draft-result">
            <p style={{ margin: 0 }}><strong>{claudeModelName(draft.model)} {draft.round > 1 ? 'revised' : 'drafted'} this pack in {Math.max(1, Math.round(draft.ms / 1000))} s.</strong> {draft.summary}</p>
            {draft.assumptions.length ? (
              <>
                <h3>What Claude assumed</h3>
                <ul>{draft.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </>
            ) : null}
            <p className="sk-help" style={{ margin: 0 }}>
              {problems.length ? `The checker still flags ${problems.length === 1 ? 'one problem' : `${problems.length} problems`}. ` : 'The checker passes it. '}
              Read every rule and threshold before a crew uses this pack: a person keeps it, not Claude.
            </p>
            <div><button type="button" className="sk-tool" data-variant="quiet" data-size="sm" onClick={undo}><ArrowCounterClockwise size={16} />Put back the pack I had before</button></div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
