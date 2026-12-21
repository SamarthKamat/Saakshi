// The side of the session screen: exit check, witness ledger, evidence, rules, escalations.
import { Camera, FileText, Keyboard, Lock, MapPin, Microphone, WarningCircle } from '@phosphor-icons/react';
import { agree, needsWorker } from '../../engine/analysis';
import { fmtValue, roleLabel } from '../../engine/i18n';
import type { Analysis } from '../../engine/analysis';
import type { Claim, Evidence, Lang, SessionState, TaskPack } from '../../engine/types';
import { fixtureUrl } from '../config';
import { L, SOURCE_LABEL, UI } from '../ui-text';
import { GateStamp, RuleIcon, StatusChip } from './parts';

export const evidenceSrc = (ev: Evidence) => ev.thumb ?? (ev.fixture ? fixtureUrl(ev.fixture) : '');

const WIT = { voice: Microphone, keypad: Keyboard, photo: Camera, document: FileText, taskpack: FileText } as const;

const REASON: Record<string, string> = {
  blurred: 'blurred', glare: 'glare', too_dark: 'too dark', too_bright: 'too bright', low_res: 'too small',
  wrong_subject: 'wrong subject', unreadable: 'not readable', unknown_requirement: 'unknown',
};
export const reasonText = (r: string) => (r.startsWith('reused_photo') ? 'reused photo' : r.startsWith('reused_from_job') ? `used on ${r.split(':')[1]}` : REASON[r] ?? r);

export function QualityLine({ ev }: { ev: Evidence }) {
  const q = ev.quality;
  return (
    <div className="sk-qbar">
      {q ? (<><span>sharp</span><b>{q.sharpness}</b><span>light</span><b>{q.brightness}</b><span>glare</span><b>{q.glare}</b></>) : null}
      <span>sha256</span><b>{ev.sha256.slice(0, 10)}</b>
      {ev.status === 'rejected' ? (<><span>result</span><b style={{ color: 'var(--sk-alert)' }}>{ev.rejectReasons.map(reasonText).join(', ')}</b></>) : null}
      {ev.flags?.length ? (<><span>flags</span><b>{ev.flags.join(', ')}</b></>) : null}
      {ev.fixture ? (<><span>source</span><b>sample photo</b></>) : null}
    </div>
  );
}

export function GatePanel({ a, lang, actions }: { a: Analysis; lang: Lang; actions?: React.ReactNode }) {
  const g = a.gate;
  return (
    <section className="sk-panel" aria-label={L(UI.exitCheck, lang)}>
      <div className="sk-panel-head"><h2>{L(UI.exitCheck, lang)}</h2><GateStamp status={g.status} score={g.score} lang={lang} /></div>
      <div className="sk-panel-body">
        <div className="sk-meter" data-status={g.status}><span style={{ width: `${g.score}%` }} /></div>
        {g.blockers.length ? (
          <ul className="sk-blockers">
            {g.blockers.slice(0, 6).map((b, i) => (
              <li key={i}><WarningCircle size={18} weight="fill" color="var(--sk-alert)" /><span>{L(b.text, lang)}</span></li>
            ))}
          </ul>
        ) : null}
        {g.warnings.length ? (
          <ul className="sk-blockers">
            {g.warnings.slice(0, 4).map((b, i) => (
              <li key={i}><WarningCircle size={18} color="var(--sk-warn)" /><span className="sk-muted">{L(b.text, lang)}</span></li>
            ))}
          </ul>
        ) : null}
        {actions ? <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>{actions}</div> : null}
      </div>
    </section>
  );
}

export function LedgerPanel({ pack, s, a, reveal }: { pack: TaskPack; s: SessionState; a: Analysis; reveal: boolean }) {
  const lang = s.lang;
  return (
    <section className="sk-panel" aria-label={L(UI.ledger, lang)}>
      <div className="sk-panel-head"><h2>{L(UI.ledger, lang)}</h2><span className="sk-help">{lang === 'hi' ? 'हर तथ्य के गवाह' : 'who vouches for each fact'}</span></div>
      <div className="sk-panel-body">
        {pack.steps.filter((st) => st.fields.length).map((st) => (
          <div key={st.id}>
            <div className="sk-ledger-step">{L(st.title, lang)}</div>
            {st.fields.map((fid) => {
              const f = pack.fields.find((x) => x.id === fid)!;
              const fs = a.fields[fid];
              const held = needsWorker(f, fs);
              const masked = held && !reveal;
              const valueText = fs.value === undefined ? (lang === 'hi' ? 'अभी नहीं' : 'not yet') : fmtValue(f, fs.value, lang);
              return (
                <div className="sk-ledger-row" key={fid}>
                  <div>
                    <div className="sk-ledger-label">{L(f.label, lang)}{f.critical ? <span className="sk-muted"> *</span> : null}</div>
                    <div className="sk-ledger-value" data-masked={masked || fs.value === undefined} key={masked ? 'held' : valueText}>
                      {masked ? (<><Lock size={13} weight="bold" /> {L(UI.heldBack, lang)}</>) : valueText}
                    </div>
                    {held && reveal ? <span className="sk-chip" data-tone="warn" style={{ marginTop: 4 }}><Lock size={12} weight="bold" />{L(UI.heldBack, lang)}</span> : null}
                  </div>
                  <div style={{ display: 'grid', gap: 6, justifyItems: 'end', alignContent: 'start' }}>
                    <StatusChip st={fs} photoOnly={held} lang={lang} />
                    <div className="sk-ledger-wit">
                      {fs.claims.map((c) => <Witness key={c.id} c={c} agrees={fs.value === undefined ? undefined : agree(f, c.value, fs.value)} lang={lang} />)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <p className="sk-help" style={{ margin: '10px 0 0' }}>* {lang === 'hi' ? 'ज़रूरी: फोटो और कर्मचारी, दोनों गवाह चाहिए' : 'critical: needs the photo and the worker as two witnesses'}</p>
      </div>
    </section>
  );
}

function Witness({ c, agrees, lang }: { c: Claim; agrees?: boolean; lang: Lang }) {
  const Icon = WIT[c.source] ?? FileText;
  const label = `${L(SOURCE_LABEL[c.source] ?? { en: c.source, hi: c.source }, lang)}: "${c.quote}"${c.status === 'pending_confirmation' ? ' (waiting for read-back)' : ''}`;
  return <span className="sk-wit" data-agree={agrees} title={label} aria-label={label}><Icon size={14} weight="bold" /></span>;
}

export function EvidencePanel({ pack, s }: { pack: TaskPack; s: SessionState }) {
  const lang = s.lang;
  if (!s.evidence.length) return null;
  return (
    <section className="sk-panel" aria-label={L(UI.evidence, lang)}>
      <div className="sk-panel-head"><h2>{L(UI.evidence, lang)}</h2><span className="sk-help">{s.evidence.filter((e) => e.status === 'accepted').length} / {s.evidence.length}</span></div>
      <div className="sk-panel-body">
        <div className="sk-thumbs">
          {s.evidence.map((e) => {
            const req = pack.evidence.find((r) => r.id === e.reqId);
            return (
              <figure className="sk-thumb" key={e.id} data-status={e.status} style={{ margin: 0 }} title={req ? L(req.label, lang) : e.name}>
                <img src={evidenceSrc(e)} alt={req ? L(req.label, lang) : e.name} loading="lazy" />
                <figcaption>
                  <span className="sk-chip" data-tone={e.status === 'accepted' ? 'ok' : e.status === 'rejected' ? 'bad' : 'warn'}>
                    {e.status === 'accepted' ? 'ok' : e.status === 'rejected' ? reasonText(e.rejectReasons[0] ?? '') : 'reading'}
                  </span>
                  {e.flags?.some((f) => f.startsWith('outside_geofence')) ? <span className="sk-chip" data-tone="warn"><MapPin size={12} /></span> : null}
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function RulesPanel({ pack, a, lang }: { pack: TaskPack; a: Analysis; lang: Lang }) {
  return (
    <section className="sk-panel" aria-label={L(UI.rules, lang)}>
      <div className="sk-panel-head"><h2>{L(UI.rules, lang)}</h2><span className="sk-help">{a.rules.filter((r) => r.status === 'pass').length} / {a.rules.length}</span></div>
      <div className="sk-panel-body">
        {a.rules.map((r) => {
          const def = pack.rules.find((x) => x.id === r.id);
          return (
            <div className="sk-rule" key={r.id} data-status={r.status}>
              <span className="sk-rule-icon" data-status={r.status} data-sev={r.severity}><RuleIcon r={r} /></span>
              <span>
                {L(r.description, lang)}
                {r.status === 'fail' ? (
                  <span style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                    <span className="sk-chip" data-tone={r.severity === 'block' ? 'bad' : 'warn'}>{r.severity === 'block' ? 'blocks exit' : r.severity === 'escalate' ? `to ${L(roleLabel(pack, def?.escalate_to ?? pack.review_role ?? 'reviewer'), 'en')}` : 'note'}</span>
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function EscalationsPanel({ pack, s }: { pack: TaskPack; s: SessionState }) {
  const lang = s.lang;
  if (!s.escalations.length) return null;
  const order = { open: 0, revisit: 1, accepted: 2, rejected: 3, withdrawn: 4 } as const;
  const list = [...s.escalations].sort((x, y) => order[x.status] - order[y.status]);
  return (
    <section className="sk-panel" aria-label={L(UI.escalations, lang)}>
      <div className="sk-panel-head"><h2>{L(UI.escalations, lang)}</h2><span className="sk-help">{s.escalations.filter((e) => e.status === 'open').length} open</span></div>
      <div className="sk-panel-body">
        {list.map((e) => (
          <div className="sk-esc" key={e.id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontWeight: 550 }}>{L(e.title, lang)}</span>
              <span className="sk-chip" data-tone={e.status === 'open' ? 'warn' : e.status === 'withdrawn' ? 'line' : e.status === 'accepted' ? 'ok' : 'bad'}>{e.status}</span>
            </div>
            <div className="sk-esc-to">{lang === 'hi' ? 'भेजा गया' : 'to'} {L(roleLabel(pack, e.to), lang)} · {e.kind.replace('_', ' ')}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
