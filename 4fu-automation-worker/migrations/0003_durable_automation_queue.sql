-- Durable queue state and renewable pipeline locks.
-- Compatible with the existing Preview queue table (id + job_key + lease_until).
-- CREATE TABLE IF NOT EXISTS preserves an already-created queue and lock table.
CREATE TABLE IF NOT EXISTS automation_locks (
  lock_name TEXT PRIMARY KEY,
  owner_token TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_jobs (
  job_key TEXT PRIMARY KEY,
  job_type TEXT NOT NULL CHECK (job_type IN ('news_verify_batch','ai_draft_batch')),
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','retry','completed','dead')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  available_at TEXT NOT NULL,
  queue_sent_at TEXT,
  lease_token TEXT,
  lease_until TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_jobs_dispatch
  ON automation_jobs(status, available_at, queue_sent_at, created_at);
CREATE INDEX IF NOT EXISTS idx_automation_jobs_lease
  ON automation_jobs(status, lease_until);
CREATE INDEX IF NOT EXISTS idx_automation_locks_expiry
  ON automation_locks(expires_at);
