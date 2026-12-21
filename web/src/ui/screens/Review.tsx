// The reviewer's queue: only what a qualified person has to decide, with the evidence beside it.
import { useEffect, useMemo, useState } from 'react';
import { ArrowBendUpLeft, Check, FileText, X } from '@phosphor-icons/react';
import { analyze, type Analysis } from '../../engine/analysis';
import { compile, identifiers } from '../../engine/expr';
import { fmtValue, roleLabel } from '../../engine/i18n';
import type { ClaimValue, Escalation, SessionState } from '../../engine/types';
import { useBackend, type SessionSummary } from '../backend';
import { flash } from '../ask';
import { claudeBuilt } from '../claude';
import { AskClaude } from '../components/AskClaude';
import { evidenceSrc } from '../components/Panels';
import { GateStamp, StatusChip } from '../components/parts';
import { useStoreFor } from '../load';
import { Go, useNav } from '../nav';
import { type SessionStore, useSessionState } from '../store';
import { L, SOURCE_LABEL, dateOf, timeOf } from '../ui-text';

const REVIEWER_KEY = 'saakshi.reviewer.v1';

export function Review({ query }: { query?: URLSearchParams }) {
  const backend = useBackend();
  const nav = useNav();
  const [list, setList] = useState<SessionSummary[] | null>(null);
  const sel = query?.get('s') ?? null;
  const { store, missing } = useStoreFor(sel, backend);
  const [reviewer, setReviewer] = useState('');

  useEffect(() => {
    setReviewer(localStorage.getItem(REVIEWER_KEY) ?? 'A. Verma, JE');
    backend.list().then(setList).catch(() => setList([]));
  }, [backend]);

  useEffect(() => {
    if (!sel && list && list.length) {
      const first = list.find((x) => x.openEscalations > 0) ?? list[0];
      nav.go(`/review?s=${encodeURIComponent(first.id)}`);
    }
  }, [sel, list, nav]);

  const refresh = (sum: SessionSummary) => setList((l) => (l ?? []).map((x) => (x.id === sum.id ? sum : x)));

  return (
    <div className="sk-page">
      <h1 className="sk-h1">Review queue</h1>
      <p className="sk-lede">A reviewer sees only what needs a qualified decision: opinions the worker was not allowed to give, rules that call for an inspection, and conflicts the site could not settle.</p>
      <div className="sk-review">
        <section className="sk-panel" aria-label="Visits">
          <div className="sk-panel-head">
            <h2>Visits</h2>
            <label className="sk-help" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              Reviewing as
              <input className="sk-input" style={{ minHeight: 32, padding: '4px 8px', width: 150, fontSize: 13 }} value={reviewer}
                onChange={(e) => { setReviewer(e.target.value); localStorage.setItem(REVIEWER_KEY, e.target.value); }} />
            </label>
          </div>
          <div>
            {list === null ? <div className="sk-empty">Loading</div> : list.length === 0 ? (
              <div className="sk-empty"><strong>Nothing to review yet</strong>Run the <Go to="/demo">demo</Go> or a <Go to="/copilot">site visit</Go>.</div>
            ) : list.map((x) => (
              <button type="button" key={x.id} className="sk-srow" aria-current={x.id === sel ? 'true' : undefined}
                style={x.id === sel ? { background: 'var(--sk-accent-soft)' } : undefined} onClick={() => nav.go(`/review?s=${encodeURIComponent(x.id)}`)}>
                <span>
                  <strong style={{ display: 'block', fontSize: 15 }}>{x.packTitle}</strong>
                  <small>{x.workOrder ?? x.id} · {x.worker}{x.source === 'demo' ? ' · demo' : ''}</small>
                  <small style={{ display: 'block' }}>{dateOf(x.updatedAt)} {timeOf(x.updatedAt)}</small>
                </span>
                <span style={{ display: 'grid', justifyItems: 'end', alignContent: 'start', gap: 4 }}>
                  <span className="sk-chip" data-tone={x.status === 'NOT_READY' ? 'bad' : x.openEscalations ? 'warn' : 'ok'}>
                    {x.status === 'NOT_READY' ? 'not ready' : x.openEscalations ? `${x.openEscalations} to decide` : 'clear'}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
        <div>
          {missing ? <div className="sk-panel sk-empty"><strong>Visit not found</strong></div> :
            store ? <Cases store={store} reviewer={reviewer || 'Reviewer'} onChange={refresh} /> :
            sel ? <div className="sk-panel sk-empty">Opening</div> : null}
        </div>
      </div>
    </div>
  );
}

/** Claude's citations to a case on this screen scroll to it; the rest are explained by their tooltip. */
function jumpToCase(_kind: string, id: string) {
  flash(document.getElementById(`dx-escalation-${id}`));
}

function Cases({ store, reviewer, onChange }: { store: SessionStore; reviewer: string; onChange(s: SessionSummary): void }) {
  const backend = useBackend();
  const s = useSessionState(store)!;
  const a = useMemo(() => analyze(store.pack, s), [store.pack, s]);
  const pack = store.pack;
  const order = { open: 0, revisit: 1, accepted: 2, rejected: 3, withdrawn: 4 } as const;
  const cases = [...s.escalations].filter((e) => e.status !== 'withdrawn').sort((x, y) => order[x.status] - order[y.status]);

  const decide = async (e: Escalation, decision: 'accepted' | 'rejected' | 'revisit', note: string, chooseValue?: ClaimValue) => {
    store.dispatch({ t: 'review', at: Math.max(Date.now(), store.clock + 1), escalationId: e.id, decision, note: note || undefined, reviewer, chooseValue });
    const sum = store.summary();
    await backend.save(store.rec, sum).catch(() => {});
    onChange(sum);
  };

  return (
    <section className="sk-panel">
      <div className="sk-doc-head">
        <div>
          <h2 style={{ margin: 0, fontSize: 20 }}>{pack.title.en}</h2>
          <div className="sk-jobmeta" style={{ marginTop: 4 }}>
            <span>Visit <b>{store.rec.id}</b></span><span>Worker <b>{s.worker.name} · {s.worker.id}</b></span>
            <span>{s.finished ? 'closed' : 'still on site'}</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <GateStamp status={a.gate.status} score={a.gate.score} lang="en" />
          <Go to={`/dossier/${store.rec.id}`} className="sk-tool"><FileText size={18} />Dossier</Go>
        </div>
      </div>
      {a.gate.blockers.length ? (
        <div className="sk-case">
          <h3>Open on site</h3>
          <ul className="sk-blockers" style={{ margin: 0 }}>{a.gate.blockers.map((b, i) => <li key={i}><X size={16} color="var(--sk-alert)" /><span>{b.text.en}</span></li>)}</ul>
        </div>
      ) : null}
      {claudeBuilt() ? <div className="sk-case sk-case-ask"><AskClaude key={store.rec.id} store={store} s={s} onCite={jumpToCase} jumpable={['escalation']} /></div> : null}
      {cases.length === 0 ? <div className="sk-empty"><strong>Nothing for a reviewer</strong>Every fact on this visit has its witnesses and no rule asked for a qualified decision.</div> : null}
      {cases.map((e) => <Case key={e.id} store={store} s={s} a={a} e={e} onDecide={decide} />)}
    </section>
  );
}

function Case({ store, s, a, e, onDecide }: { store: SessionStore; s: SessionState; a: Analysis; e: Escalation; onDecide(e: Escalation, d: 'accepted' | 'rejected' | 'revisit', note: string, v?: ClaimValue): void }) {
  const pack = store.pack;
  const [note, setNote] = useState('');
  const open = e.status === 'open';
  const conflict = e.kind === 'conflict' ? s.conflicts.find((c) => e.refs.includes(c.id)) : undefined;
  const conclusion = e.conclusionId ? pack.authority.protected_conclusions.find((p) => p.id === e.conclusionId) : undefined;
  const rule = e.ruleId ? pack.rules.find((r) => r.id === e.ruleId) : undefined;
  const ruleFields = rule ? [...new Set([...identifiers(compile(rule.assert)), ...(rule.when ? identifiers(compile(rule.when)) : [])])].filter((id) => pack.fields.some((f) => f.id === id)) : [];
  const photos = s.evidence.filter((ev) => e.refs.includes(ev.id) || (conflict && conflict.values.some((v) => v.ref === ev.id)));
  const field = conflict ? pack.fields.find((f) => f.id === conflict.field) : undefined;
  return (
    <article className="sk-case" id={`dx-escalation-${e.id}`} aria-label={e.title.en}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }}>
        <h3>{e.title.en}</h3>
        <span className="sk-chip" data-tone={open ? 'warn' : e.status === 'accepted' ? 'ok' : 'bad'}>{open ? 'to decide' : e.status === 'revisit' ? 'sent back' : e.status}</span>
      </div>
      <div className="sk-esc-to">For the {L(roleLabel(pack, e.to), 'en')} · {e.kind === 'authority' ? 'conclusion outside the worker\'s authority' : e.kind === 'rule' ? 'rule in the task pack' : e.kind === 'conflict' ? 'evidence conflict' : 'worker asked for help'} · {timeOf(e.at)}</div>
      <p style={{ margin: 0 }}>{e.detail.en}</p>
      {e.quote ? <blockquote>"{e.quote}"</blockquote> : null}
      {conclusion ? <p className="sk-help" style={{ margin: 0 }}>The copilot asked the worker to record observations instead: {conclusion.observe_instead.en}</p> : null}
      {ruleFields.length ? (
        <table className="sk-table">
          <thead><tr><th>Fact the rule used</th><th>Value</th><th>Witnesses</th></tr></thead>
          <tbody>
            {ruleFields.map((fid) => {
              const f = pack.fields.find((x) => x.id === fid)!;
              const st = a.fields[fid];
              return (
                <tr key={fid}>
                  <td>{f.label.en}</td>
                  <td className="sk-mono">{st.value === undefined ? 'none' : fmtValue(f, st.value, 'en')}</td>
                  <td><StatusChip st={st} lang="en" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {conflict && field ? (
        <div style={{ display: 'grid', gap: 8 }}>
          {conflict.values.map((v, i) => (
            <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="sk-mono" style={{ fontSize: 16, fontWeight: 600 }}>{fmtValue(field, v.value, 'en')}</span>
              <span className="sk-help">{L(SOURCE_LABEL[v.source] ?? { en: v.source, hi: v.source }, 'en')}{v.quote ? `: "${v.quote}"` : ''}</span>
              {open ? <button type="button" className="sk-tool" data-size="sm" onClick={() => onDecide(e, 'accepted', note, v.value)}><Check size={16} />Use this value</button> : null}
            </div>
          ))}
        </div>
      ) : null}
      {photos.length ? (
        <div className="sk-thumbs">
          {photos.map((ev) => <figure key={ev.id} className="sk-thumb" style={{ margin: 0 }}><img src={evidenceSrc(ev)} alt={ev.reqId} /></figure>)}
        </div>
      ) : null}
      {open ? (
        <div className="sk-case-actions">
          <input className="sk-input" style={{ flex: '1 1 220px' }} placeholder="Note for the record (optional)" value={note} onChange={(ev) => setNote(ev.target.value)} aria-label="Reviewer note" />
          {!conflict ? <button type="button" className="sk-tool" data-variant="accent" onClick={() => onDecide(e, 'accepted', note)}><Check size={18} weight="bold" />Approve</button> : null}
          <button type="button" className="sk-tool" onClick={() => onDecide(e, 'rejected', note)}><X size={18} />Reject</button>
          <button type="button" className="sk-tool" data-variant="quiet" onClick={() => onDecide(e, 'revisit', note)}><ArrowBendUpLeft size={18} />Send back to site</button>
        </div>
      ) : (
        <div className="sk-decision">Decided: <b>{e.status === 'revisit' ? 'sent back to site' : e.status}</b>{e.reviewerNote ? `, "${e.reviewerNote}"` : ''}{conflict?.note ? ` (${conflict.note})` : ''}</div>
      )}
    </article>
  );
}
