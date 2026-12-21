// The review-ready dossier: every value with its witnesses, every photo with its hash, every
// decision with who made it, and a hash chain that shows whether anything was edited later.
import { useMemo, useState } from 'react';
import { DownloadSimple, PencilSimple, Printer, SealCheck, SealWarning, ShieldCheck } from '@phosphor-icons/react';
import { buildDossier, auditFor, renderDossierHTML } from '../../engine/dossier';
import { verifyAudit } from '../../engine/audit';
import { fmtValue } from '../../engine/i18n';
import type { SessionEvent } from '../../engine/types';
import { useBackend, type VerifyResult } from '../backend';
import { flash } from '../ask';
import { claudeBuilt } from '../claude';
import { AskClaude } from '../components/AskClaude';
import { GateStamp } from '../components/parts';
import { reasonText } from '../components/Panels';
import { fixtureUrl } from '../config';
import { useStoreFor } from '../load';
import { Go } from '../nav';
import { type SessionStore, useSessionState } from '../store';
import { L, SOURCE_LABEL, dateOf, timeOf } from '../ui-text';

const FIELD_TONE: Record<string, string> = { corroborated: 'ok', single_source: '', conflict: 'bad', escalated: 'warn', missing: 'line', pending_confirmation: 'warn' };
const FIELD_TEXT: Record<string, string> = { corroborated: 'two witnesses', single_source: 'one witness', conflict: 'conflict', escalated: 'escalated', missing: 'missing', pending_confirmation: 'unconfirmed' };

function download(name: string, type: string, body: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

type Forgery = { none?: boolean; before?: string; after?: string; event?: number; local?: ReturnType<typeof verifyAudit>; server?: VerifyResult | null };

const NUM_SWAP: Record<string, string> = {
  ek: 'do', do: 'teen', teen: 'chaar', chaar: 'paanch', paanch: 'chhah', chhah: 'saat', saat: 'aath', aath: 'nau', nau: 'das',
  ikkees: 'sattaais', sattaais: 'ikkees', one: 'two', two: 'three', three: 'four', four: 'five', five: 'six', six: 'seven',
};

/** the smallest edit that changes a value: one digit, or one number word */
function rewrite(text: string): string {
  if (/\d/.test(text)) return text.replace(/\d/, (d) => String((Number(d) + 1) % 10));
  const words = text.split(/(\s+)/);
  const i = words.findIndex((w) => NUM_SWAP[w.toLowerCase()]);
  if (i >= 0) { words[i] = NUM_SWAP[words[i].toLowerCase()]; return words.join(''); }
  return `${text} sab theek hai`;
}

function WitnessChip({ r, localHead, forgedAt }: { r: VerifyResult | null; localHead: string; forgedAt?: number }) {
  if (!r) return <span className="sk-chip" data-tone="line">the server check did not answer</span>;
  if (!r.witnessed) return <span className="sk-chip" data-tone="line">no server checkpoints for this visit yet</span>;
  if (r.valid && r.head === localHead) {
    if (forgedAt && (r.lastCheckpoint ?? 0) < forgedAt) return <span className="sk-chip" data-tone="line">no checkpoint covers event {forgedAt} yet</span>;
    return <span className="sk-chip" data-tone="ok"><SealCheck size={14} weight="bold" />matches all {r.witnessed} server checkpoints</span>;
  }
  return (
    <span className="sk-chip" data-tone="bad">
      <SealWarning size={14} weight="bold" />
      {forgedAt ? 'caught: ' : ''}no longer matches the server checkpoint at event {r.brokenAt}{r.matchedThrough ? `, last match at event ${r.matchedThrough}` : ''}
    </span>
  );
}

export function DossierScreen({ id }: { id: string }) {
  const backend = useBackend();
  const { store, missing } = useStoreFor(id, backend);
  if (missing) return <div className="sk-page"><div className="sk-panel sk-empty"><strong>Dossier not found</strong>It may have been made {backend.kind === 'server' ? 'in another browser' : 'on another device'}. <Go to="/review">Open the review queue</Go></div></div>;
  if (!store) return <div className="sk-page"><div className="sk-empty">Building the dossier</div></div>;
  return <DossierView store={store} />;
}

function DossierView({ store }: { store: SessionStore }) {
  const backend = useBackend();
  const s = useSessionState(store)!;
  const pack = store.pack;
  const d = useMemo(() => buildDossier(pack, s, store.events, { lang: 'en', includeThumbs: true }), [pack, s, store]);
  const [check, setCheck] = useState<{ local: ReturnType<typeof verifyAudit>; server?: VerifyResult | null; at: number } | null>(null);
  const [forgery, setForgery] = useState<Forgery | null>(null);
  const byId = new Map(s.evidence.map((e) => [e.id, e]));

  const verify = async () => {
    const local = verifyAudit(auditFor(store.events));
    setCheck({ local, at: Date.now() });
    if (backend.verify) {
      const server = await backend.verify(store.rec.id, store.events).catch(() => null);
      setCheck({ local, server, at: Date.now() });
    }
  };

  // Why an outside witness matters: rewrite one answer in a copy of the log and recompute every hash,
  // as someone holding the phone could. The chain still checks out on its own; the checkpoints do not.
  const forge = async () => {
    if (!backend.verify) return;
    const events = store.events.map((e) => ({ ...e })) as SessionEvent[];
    const said = (e: SessionEvent) => e.t === 'utterance' && e.text.trim().split(/\s+/).length >= 2;
    // prefer an answer with a number in it: that is what someone would want to change
    const numeric = events.findIndex((e) => said(e) && /\d|sau|hazaar|hundred|thousand/i.test((e as { text: string }).text));
    const k = numeric >= 0 ? numeric : events.findIndex(said);
    if (k < 0) { setForgery({ none: true }); return; }
    const ev = events[k] as Extract<SessionEvent, { t: 'utterance' }>;
    const after = rewrite(ev.text);
    events[k] = { ...ev, text: after };
    const local = verifyAudit(auditFor(events));
    const server = await backend.verify(store.rec.id, events).catch(() => null);
    setForgery({ before: ev.text, after, event: k + 1, local, server });
  };

  const ctx = Object.entries(pack.context).filter(([, v]) => typeof v !== 'object');
  // Claude's citations jump to the row they name; a photo cited by what the pack asks for jumps to the first such photo.
  const jump = (kind: string, id: string) => {
    const ev = kind === 'evidence' && !document.getElementById(`dx-evidence-${id}`) ? s.evidence.find((e) => e.reqId === id) : undefined;
    flash(document.getElementById(`dx-${kind}-${ev ? ev.id : id}`));
  };
  return (
    <div className="sk-page">
      <div className="sk-doc">
        <div className="sk-noprint" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, justifyContent: 'flex-end' }}>
          <button type="button" className="sk-tool" onClick={() => window.print()}><Printer size={18} />Print or save as PDF</button>
          <button type="button" className="sk-tool" onClick={() => download(`${d.job.sessionId}.dossier.json`, 'application/json', JSON.stringify(d, null, 2))}><DownloadSimple size={18} />JSON</button>
          <button type="button" className="sk-tool" onClick={() => download(`${d.job.sessionId}.dossier.html`, 'text/html', renderDossierHTML(d))}><DownloadSimple size={18} />HTML</button>
          <Go to={`/review?s=${encodeURIComponent(store.rec.id)}`} className="sk-tool" data-variant="solid">Review queue</Go>
        </div>
        <article className="sk-panel">
          <header className="sk-doc-head">
            <div>
              <div className="sk-help">Review dossier · {d.job.pack.title} · v{d.job.pack.version}</div>
              <h1 style={{ margin: '2px 0 6px', fontSize: 26, letterSpacing: '-0.02em' }}>{String(pack.context.work_order ?? pack.context.application_id ?? d.job.sessionId)}</h1>
              <div className="sk-jobmeta">
                <span>Visit <b>{d.job.sessionId}</b></span>
                <span>Worker <b>{d.job.worker.name} · {d.job.worker.id}</b></span>
                <span>Started <b>{dateOf(d.job.startedAt)} {timeOf(d.job.startedAt)} IST</b></span>
                <span>{d.job.closedAt ? <>Closed <b>{timeOf(d.job.closedAt)} IST</b></> : 'Not closed'}</span>
              </div>
            </div>
            <GateStamp status={d.status} score={d.score} lang="en" />
          </header>

          <section className="sk-doc-section">
            <h2>At a glance</h2>
            <dl className="sk-kv">
              <div><dt>Facts with two witnesses</dt><dd>{d.summary.corroborated} of {d.summary.fields}</dd></div>
              <div><dt>Facts with one witness</dt><dd>{d.summary.single}</dd></div>
              <div><dt>Still open</dt><dd>{d.summary.open}</dd></div>
              <div><dt>Conflicts caught / settled</dt><dd>{d.summary.conflicts} / {d.summary.conflictsResolved}</dd></div>
              <div><dt>Waiting for a qualified reviewer</dt><dd>{d.summary.escalations}</dd></div>
              <div><dt>Photos accepted / rejected</dt><dd>{d.summary.evidenceAccepted} / {d.summary.evidenceRejected}</dd></div>
              <div><dt>Worker turns</dt><dd>{d.summary.turns}</dd></div>
              <div><dt>Exit attempts</dt><dd>{d.summary.exitAttempts}</dd></div>
            </dl>
            {d.gate.blockers.length ? <ul className="sk-blockers">{d.gate.blockers.map((b, i) => <li key={i}><SealWarning size={18} color="var(--sk-alert)" /><span>{b.text.en}</span></li>)}</ul> : null}
          </section>

          {claudeBuilt() ? <section className="sk-doc-section sk-doc-ask sk-noprint"><AskClaude store={store} s={s} onCite={jump} /></section> : null}

          <section className="sk-doc-section">
            <h2>Facts and their witnesses</h2>
            <div style={{ overflowX: 'auto' }}>
              <table className="sk-table">
                <thead><tr><th>Fact</th><th>Value</th><th>Status</th><th>Witnesses</th></tr></thead>
                <tbody>
                  {d.fields.map((f) => (
                    <tr key={f.id} id={`dx-field-${f.id}`}>
                      <td><strong style={{ fontWeight: 550 }}>{f.label}</strong><div className="sk-help">{f.why}</div></td>
                      <td className="sk-mono">{f.value ?? '-'}</td>
                      <td><span className="sk-chip" data-tone={FIELD_TONE[f.status] || undefined}>{FIELD_TEXT[f.status] ?? f.status}</span></td>
                      <td>
                        {f.sources.map((c, i) => (
                          <div key={i} style={{ fontSize: 13 }}>
                            <b>{L(SOURCE_LABEL[c.source] ?? { en: c.source, hi: c.source }, 'en')}</b>: <span className="sk-mono">{c.display}</span>
                            {c.quote ? <span className="sk-muted"> "{c.quote}"</span> : null}
                            <span className="sk-muted"> · {Math.round(c.confidence * 100)}%</span>
                          </div>
                        ))}
                        {f.history.length ? <div className="sk-help">corrected from: {f.history.map((c) => `${c.display} (${c.source})`).join(', ')}</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {d.calculations.length ? (
            <section className="sk-doc-section">
              <h2>Calculations</h2>
              <table className="sk-table"><tbody>{d.calculations.map((c) => (
                <tr key={c.id}><td>{c.label}</td><td className="sk-num">{c.value === null ? `needs ${c.missing.join(', ')}` : `${c.value}${c.unit ? ' ' + c.unit : ''}`}</td></tr>
              ))}</tbody></table>
            </section>
          ) : null}

          <section className="sk-doc-section">
            <h2>Rules</h2>
            <table className="sk-table">
              <thead><tr><th>Rule</th><th>Result</th><th>Kind</th></tr></thead>
              <tbody>{d.rules.map((r) => (
                <tr key={r.id} id={`dx-rule-${r.id}`}>
                  <td>{r.description}{r.status === 'fail' ? <div className="sk-help">{r.message}</div> : null}</td>
                  <td><span className="sk-chip" data-tone={r.status === 'pass' ? 'ok' : r.status === 'fail' ? (r.severity === 'block' ? 'bad' : 'warn') : 'line'}>{r.status === 'pending' ? 'waiting for facts' : r.status}</span></td>
                  <td className="sk-help">{r.severity === 'block' ? 'blocks exit' : r.severity === 'escalate' ? 'to a qualified person' : 'note'}</td>
                </tr>
              ))}</tbody>
            </table>
          </section>

          {d.conflicts.length ? (
            <section className="sk-doc-section">
              <h2>Conflicts</h2>
              <table className="sk-table">
                <thead><tr><th>Fact</th><th>What disagreed</th><th>Outcome</th></tr></thead>
                <tbody>{d.conflicts.map((c) => {
                  const f = pack.fields.find((x) => x.id === c.field);
                  return (
                    <tr key={c.id} id={`dx-conflict-${c.id}`}>
                      <td>{f?.label.en ?? c.field}<div className="sk-help">{c.kind === 'cross_modal' ? 'photo vs worker' : 'worker contradicted an earlier note'} · {timeOf(c.detectedAt)}</div></td>
                      <td>{c.values.map((v, i) => <div key={i} style={{ fontSize: 13 }}><span className="sk-mono">{f ? fmtValue(f, v.value, 'en') : String(v.value)}</span> <span className="sk-muted">{L(SOURCE_LABEL[v.source] ?? { en: v.source, hi: v.source }, 'en')}{v.quote ? `: "${v.quote}"` : ''}</span></div>)}</td>
                      <td>{c.resolution ? c.resolution.replace(/_/g, ' ') : 'open'}{c.note ? <div className="sk-help">{c.note}</div> : null}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </section>
          ) : null}

          {d.escalations.length ? (
            <section className="sk-doc-section">
              <h2>Decisions for qualified people</h2>
              {d.escalations.map((e) => (
                <div className="sk-esc" key={e.id} id={`dx-escalation-${e.id}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><strong style={{ fontWeight: 550 }}>{e.title.en}</strong><span className="sk-chip" data-tone={e.status === 'open' ? 'warn' : e.status === 'accepted' ? 'ok' : e.status === 'withdrawn' ? 'line' : 'bad'}>{e.status}</span></div>
                  <div className="sk-esc-to">to {e.toLabel} · {timeOf(e.at)}{e.quote ? ` · worker said "${e.quote}"` : ''}{e.reviewerNote ? ` · reviewer: ${e.reviewerNote}` : ''}</div>
                </div>
              ))}
            </section>
          ) : null}

          <section className="sk-doc-section">
            <h2>Photo evidence</h2>
            <div className="sk-evgrid">
              {d.evidence.map((e) => {
                const ev = byId.get(e.id);
                const src = e.thumb ?? (ev?.fixture ? fixtureUrl(ev.fixture) : '');
                return (
                  <figure className="sk-evcard" key={e.id} id={`dx-evidence-${e.id}`} style={{ margin: 0 }}>
                    {src ? <img src={src} alt={e.label} loading="lazy" style={e.status === 'rejected' ? { filter: 'grayscale(0.8)', opacity: 0.75 } : undefined} /> : null}
                    <div>
                      <strong style={{ fontWeight: 550 }}>{e.label}</strong>
                      <span><span className="sk-chip" data-tone={e.status === 'accepted' ? 'ok' : 'bad'}>{e.status === 'accepted' ? 'accepted' : e.rejectReasons.map(reasonText).join(', ')}</span></span>
                      {e.flags.length ? <span className="sk-help">flags: {e.flags.join(', ')}</span> : null}
                      <span className="sk-hash">sha256 {e.sha256.slice(0, 24)}</span>
                      <span className="sk-help">{timeOf(e.capturedAt)} IST{e.geo ? ` · ${(e.geo as { lat: number }).lat.toFixed(4)}, ${(e.geo as { lon: number }).lon.toFixed(4)}` : ' · no location'}</span>
                    </div>
                  </figure>
                );
              })}
            </div>
          </section>

          <section className="sk-doc-section">
            <h2>Audit chain</h2>
            <p className="sk-help" style={{ marginTop: 0 }}>Each event is hashed with the one before it. Change any word, photo hash or decision after the fact and every later hash stops matching.</p>
            <dl className="sk-kv">
              <div><dt>Events</dt><dd>{d.audit.count}</dd></div>
              <div><dt>Head hash</dt><dd className="sk-hash">{d.audit.head}</dd></div>
            </dl>
            <div className="sk-noprint" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
              <button type="button" className="sk-tool" onClick={verify}><ShieldCheck size={18} />Verify the chain</button>
              {check ? (
                <span className="sk-chip sk-pop" data-tone={check.local.valid ? 'ok' : 'bad'}>
                  {check.local.valid ? <SealCheck size={14} weight="bold" /> : <SealWarning size={14} weight="bold" />}
                  {check.local.valid ? `intact on this device` : `broken at event ${check.local.brokenAt}`}
                </span>
              ) : null}
              {check && check.server !== undefined ? <WitnessChip r={check.server} localHead={check.local.head} /> : null}
            </div>
            {backend.verify ? (
              <div className="sk-forge sk-noprint">
                <p className="sk-help" style={{ margin: 0 }}>This site also keeps a checkpoint each time the visit is saved: the event count and the head hash, never the content. Someone who rewrites an answer and recomputes every hash still fails against those checkpoints.</p>
                <button type="button" className="sk-tool" onClick={forge}><PencilSimple size={18} />Try rewriting an answer</button>
                {forgery?.none ? <p className="sk-help" style={{ margin: 0 }}>There is no spoken answer in this visit to rewrite yet.</p> : null}
                {forgery && !forgery.none ? (
                  <div className="sk-forge-result" role="status">
                    <p className="sk-help">In a copy of the log, event {forgery.event} was changed from <q>{forgery.before}</q> to <q>{forgery.after}</q> and every later hash was recomputed.</p>
                    <span className="sk-chip" data-tone="warn">{forgery.local!.valid ? 'the recomputed chain still checks out on its own' : 'the chain itself is broken'}</span>
                    <WitnessChip r={forgery.server!} localHead={forgery.local!.head} forgedAt={forgery.event} />
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="sk-doc-section">
            <details>
              <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Full conversation ({d.transcript.length} messages)</summary>
              <table className="sk-table" style={{ marginTop: 10 }}>
                <tbody>{d.transcript.map((m, i) => (
                  <tr key={i}><td className="sk-mono" style={{ whiteSpace: 'nowrap' }}>{timeOf(m.at)}</td><td>{m.role === 'worker' ? 'Worker' : 'Copilot'}</td><td>{m.text}</td></tr>
                ))}</tbody>
              </table>
            </details>
          </section>
          <section className="sk-doc-section"><p className="sk-help" style={{ margin: 0 }}>{d.disclaimer}</p></section>
        </article>
      </div>
    </div>
  );
}
