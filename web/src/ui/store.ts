// A live session: the event log is the source of truth and the state is replayed from it.
// The store also satisfies the demo runner's Player shape, so the scripted stress test drives
// exactly the code path a worker drives.
import { useSyncExternalStore } from 'react';
import { analyze } from '../engine/analysis';
import { auditFor } from '../engine/dossier';
import { applyEvent, replay } from '../engine/session';
import type { Lang, SessionEvent, SessionState, TaskPack } from '../engine/types';
import type { Player } from '../demo/runner';
import { packById } from '../taskpacks';
import type { SessionRecord, SessionSummary } from './backend';

export class SessionStore implements Player {
  readonly pack: TaskPack;
  readonly rec: SessionRecord;
  state: SessionState;
  clock: number;
  evidenceSeq: number;
  private version = 0;
  private listeners = new Set<() => void>();

  constructor(pack: TaskPack, rec: SessionRecord) {
    this.pack = pack;
    this.rec = rec;
    this.state = replay(pack, rec.events);
    this.clock = rec.events[rec.events.length - 1]?.at ?? Date.now();
    this.evidenceSeq = rec.events.filter((e) => e.t === 'evidence').length;
  }

  get events(): SessionEvent[] {
    return this.rec.events;
  }

  dispatch(ev: SessionEvent) {
    this.state = applyEvent(this.pack, this.state, ev);
    this.rec.events.push(ev);
    this.clock = Math.max(this.clock, ev.at);
    this.touch();
  }

  /** notify after the demo runner changed state directly */
  touch() {
    this.version++;
    for (const f of this.listeners) f();
  }

  nextEvidenceId() {
    return `ev${++this.evidenceSeq}`;
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => { this.listeners.delete(f); };
  };

  snapshot = () => this.version;

  summary(): SessionSummary {
    const a = analyze(this.pack, this.state);
    const chain = auditFor(this.rec.events);
    const open = this.state.escalations.filter((e) => e.status === 'open');
    const ctx = this.pack.context as { work_order?: string; application_id?: string };
    return {
      id: this.rec.id,
      packId: this.pack.id,
      packTitle: this.pack.title.en,
      workOrder: ctx.work_order ?? ctx.application_id,
      worker: `${this.state.worker.name} (${this.state.worker.id})`,
      startedAt: this.state.startedAt,
      updatedAt: this.clock,
      status: a.gate.status,
      score: a.gate.score,
      finished: this.state.finished,
      openEscalations: open.length,
      roles: [...new Set(open.map((e) => e.to))],
      source: this.rec.source,
      head: chain[chain.length - 1]?.hash ?? '',
    };
  }
}

export function newSessionId(pack: TaskPack, at: number): string {
  const short = pack.id.split('-').map((w) => w[0]).join('').toUpperCase().slice(0, 3);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `S-${short}-${at.toString(36).toUpperCase()}-${rand}`;
}

export function startSession(pack: TaskPack, opts: { worker: { id: string; name: string }; lang: Lang; source: 'live' | 'demo'; custom?: boolean; at?: number; id?: string }): SessionStore {
  const at = opts.at ?? Date.now();
  const id = opts.id ?? newSessionId(pack, at);
  const ev: SessionEvent = { t: 'start', at, sessionId: id, worker: opts.worker, lang: opts.lang };
  return new SessionStore(pack, { id, packId: pack.id, pack: opts.custom ? pack : undefined, source: opts.source, events: [ev] });
}

export function packForRecord(rec: SessionRecord): TaskPack | undefined {
  return rec.pack ?? packById(rec.packId);
}

export function useSessionState(store: SessionStore | null): SessionState | null {
  useSyncExternalStore(store ? store.subscribe : noopSub, store ? store.snapshot : zero, store ? store.snapshot : zero);
  return store ? store.state : null;
}
const noopSub = () => () => {};
const zero = () => 0;

/** Sessions opened in this tab, so moving between screens never waits on (or races) a save. */
const openStores = new Map<string, SessionStore>();
export const rememberStore = (s: SessionStore) => { if (typeof window !== 'undefined') openStores.set(s.rec.id, s); return s; };
export const openStore = (id: string) => openStores.get(id) ?? null;
export const forgetStore = (id: string) => { openStores.delete(id); };
