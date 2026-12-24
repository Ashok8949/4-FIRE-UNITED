-- Forward-only compatibility patch for the already-runtime-shaped Preview D1.
-- This migration is intentionally additive: it does not rebuild tables, remap IDs,
-- delete rows, or modify the existing 396 durable queue jobs.
ALTER TABLE discovered_items ADD COLUMN thumbnail_url TEXT;
ALTER TABLE discovered_items ADD COLUMN payload_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE discovered_items ADD COLUMN content_hash TEXT;
ALTER TABLE discovered_items ADD COLUMN updated_at TEXT;
UPDATE discovered_items
SET updated_at = COALESCE(updated_at, discovered_at, CURRENT_TIMESTAMP)
WHERE updated_at IS NULL;
ALTER TABLE source_registry ADD COLUMN last_cursor TEXT;
CREATE INDEX IF NOT EXISTS idx_automation_jobs_lease
  ON automation_jobs(status, lease_until);
