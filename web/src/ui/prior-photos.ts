// Photos already on record from earlier jobs. The hosted site keeps this registry in its
// database; the standalone build ships one known entry so the cross-job check can be tried.
// Matching on these is exact (same file), because the sample photos share one template.
export interface PriorPhoto { sha256: string; dhash: string; job: string; sessionId: string }

export const SEEDED_PRIOR_PHOTOS: PriorPhoto[] = [
  { sha256: '28c9e69f26f7c3aacf7fe616a4dc267c1ff0e387fb9008ea65847cc85d739a45', dhash: '', job: 'WO-2026-117355', sessionId: 'S-prior-117355' },
];
