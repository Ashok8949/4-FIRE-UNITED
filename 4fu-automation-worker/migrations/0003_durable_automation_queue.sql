-- Durable queue state and renewable pipeline locks.
-- Apply only after 0002_runtime_schema_alignment.sql on the Preview database.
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
  lease_expires_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_automation_jobs_dispatch
  ON automation_jobs(status, available_at, queue_sent_at, created_at);
CREATE INDEX IF NOT EXISTS idx_automation_jobs_lease
  ON automation_jobs(status, lease_expires_at);
CREATE INDEX IF NOT EXISTS idx_automation_locks_expiry
  ON automation_locks(expires_at);
