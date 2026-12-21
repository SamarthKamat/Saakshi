// Where sessions live. Both builds keep every visit in the browser; the hosted site adds a witness
// service that keeps checkpoints of each visit's hash chain. Screens only ever see this interface.
import { createContext, useContext } from 'react';
import type { SessionEvent, TaskPack } from '../engine/types';

export interface SessionSummary {
  id: string;
  packId: string;
  packTitle: string;
  workOrder?: string;
  worker: string;
  startedAt: number;
  updatedAt: number;
  status: 'READY' | 'READY_WITH_ESCALATIONS' | 'NOT_READY';
  score: number;
  finished: boolean;
  openEscalations: number;
  roles: string[];
  source: 'live' | 'demo';
  head: string;
}

export interface SessionRecord {
  id: string;
  packId: string;
  /** a pack edited in the studio travels with its sessions */
  pack?: TaskPack;
  source: 'live' | 'demo';
  events: SessionEvent[];
}

export interface PhotoQuery { sha256: string; dhash: string; sessionId: string; reqId: string; sample: boolean }
export interface PriorMatch { job: string; distance: number }
export interface VerifyResult {
  valid: boolean;
  /** head of the log that was checked */
  head: string;
  /** latest head the witness holds */
  storedHead?: string;
  /** first checkpoint (event count) the log no longer matches */
  brokenAt?: number;
  /** last checkpoint it still matches */
  matchedThrough?: number;
  /** how many checkpoints the witness holds, and the event count of the latest */
  witnessed?: number;
  lastCheckpoint?: number;
  where: 'device' | 'server';
}

export interface Backend {
  kind: 'device' | 'server';
  save(rec: SessionRecord, summary: SessionSummary): Promise<void>;
  list(): Promise<SessionSummary[]>;
  load(id: string): Promise<SessionRecord | null>;
  remove(id: string): Promise<void>;
  /** has this photo been used on another job? */
  photoSeen(q: PhotoQuery): Promise<PriorMatch | null>;
  /** check a log against an independent witness (the hosted site's checkpoints) */
  verify?(id: string, events?: SessionEvent[]): Promise<VerifyResult>;
}

export const BackendContext = createContext<Backend | null>(null);
export function useBackend(): Backend {
  const b = useContext(BackendContext);
  if (!b) throw new Error('BackendContext is missing');
  return b;
}
