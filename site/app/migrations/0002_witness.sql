-- The witness service: checkpoints of each visit's hash chain and photo fingerprints.
-- No visit content, photo or location is stored. Additive only.

CREATE TABLE IF NOT EXISTS checkpoints (
  owner TEXT NOT NULL,          -- random browser id from an HttpOnly cookie
  session_id TEXT NOT NULL,
  n INTEGER NOT NULL,           -- number of events covered
  head TEXT NOT NULL,           -- SHA-256 head of the chain after n events
  pack_id TEXT NOT NULL,
  source TEXT NOT NULL,         -- live or demo
  created_at INTEGER NOT NULL,  -- ms since epoch, server clock
  PRIMARY KEY (owner, session_id, n)
);

CREATE TABLE IF NOT EXISTS photo_prints (
  owner TEXT NOT NULL,          -- browser id, or 'registry' for photos already on record
  sha256 TEXT NOT NULL,
  dhash TEXT NOT NULL DEFAULT '',
  job TEXT NOT NULL,
  session_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner, sha256, session_id)
);

CREATE INDEX IF NOT EXISTS photo_prints_by_owner ON photo_prints (owner, created_at);

-- A photo from an earlier job, so the cross-job reuse check can be tried with the sample photos.
INSERT OR IGNORE INTO photo_prints (owner, sha256, dhash, job, session_id, created_at)
VALUES ('registry', '28c9e69f26f7c3aacf7fe616a4dc267c1ff0e387fb9008ea65847cc85d739a45', '', 'WO-2026-117355', 'S-prior-117355', 0);
