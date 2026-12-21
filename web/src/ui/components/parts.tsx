// Small shared pieces: the brand mark, the exit-gate stamp, status chips.
import { useEffect, useRef } from 'react';
import { CheckCircle, Circle, MinusCircle, SealCheck, SealWarning, WarningCircle, XCircle } from '@phosphor-icons/react';
import type { FieldState, Lang, RuleResult } from '../../engine/types';
import { GATE_LABEL, L, STATUS_LABEL } from '../ui-text';

/** Two witness rings; where they overlap, the fact is established. */
export function Mark({ className = 'sk-mark', title = 'Saakshi' }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" role="img" aria-label={title}>
      <circle cx="12" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <circle cx="20" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M16 8.6a9 9 0 0 1 0 14.8a9 9 0 0 1 0-14.8z" fill="#17795e" />
    </svg>
  );
}

export function GateStamp({ status, score, lang }: { status: string; score: number; lang: Lang }) {
  const prev = useRef(status);
  const fresh = prev.current !== status;
  useEffect(() => { prev.current = status; }, [status]);
  const Icon = status === 'NOT_READY' ? SealWarning : SealCheck;
  return (
    <span className="sk-stamp" data-status={status} data-fresh={fresh} role="status">
      <Icon size={18} weight="bold" />
      {L(GATE_LABEL[status] ?? GATE_LABEL.NOT_READY, lang)}
      <span className="sk-score">{score}%</span>
    </span>
  );
}

const TONE: Record<string, string> = {
  missing: 'line', pending_confirmation: 'warn', single_source: '', corroborated: 'ok', conflict: 'bad', escalated: 'warn', photo_only: 'warn',
};

export function StatusChip({ st, photoOnly, lang }: { st: FieldState; photoOnly?: boolean; lang: Lang }) {
  const key = photoOnly ? 'photo_only' : st.status;
  return <span className="sk-chip" data-tone={TONE[key] || undefined}>{L(STATUS_LABEL[key], lang)}</span>;
}

export function RuleIcon({ r }: { r: RuleResult }) {
  const p = { size: 18, weight: 'fill' as const };
  if (r.status === 'pass') return <CheckCircle {...p} />;
  if (r.status === 'fail') return r.severity === 'block' ? <XCircle {...p} /> : <WarningCircle {...p} />;
  if (r.status === 'skipped') return <MinusCircle size={18} />;
  return <Circle size={18} />;
}
