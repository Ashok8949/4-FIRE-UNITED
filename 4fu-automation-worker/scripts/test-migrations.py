from pathlib import Path
import json
import sqlite3
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:")
db.row_factory = sqlite3.Row
now = datetime.now(timezone.utc).isoformat()

# Start from the exact legacy bootstrap schema and seed representative records.
db.executescript((ROOT / "migrations" / "0001_initial.sql").read_text(encoding="utf-8"))
db.execute(
    "INSERT INTO source_registry (id,source_type,source_name,source_url,region) VALUES (?,?,?,?,?)",
    ("legacy-source-1", "rss", "Legacy test source", "https://example.test/feed.xml", "India"),
)
db.execute(
    """INSERT INTO discovered_items
       (id,source_id,external_id,item_type,region,title,summary,source_url,content_hash,status)
       VALUES (?,?,?,?,?,?,?,?,?,?)""",
    ("legacy-item-1", "legacy-source-1", "external-1", "news", "India",
     "Legacy Free Fire news", "Preserved summary", "https://example.test/story",
     "legacy-hash-1", "pending_approval"),
)
db.execute(
    "INSERT INTO approvals (id,item_id,telegram_user_id,action,note) VALUES (?,?,?,?,?)",
    ("legacy-approval-1", "legacy-item-1", "6176431029", "approve", "legacy note"),
)
db.execute(
    """INSERT INTO scheduled_posts (id,item_id,platform,scheduled_for,status,last_error)
       VALUES (?,?,?,?,?,?)""",
    ("legacy-post-publishing", "legacy-item-1", "Instagram", now, "publishing", "legacy worker stopped"),
)
db.execute(
    "INSERT INTO scheduled_posts (id,item_id,platform,scheduled_for,status) VALUES (?,?,?,?,?)",
    ("legacy-post-queued", "legacy-item-1", "Instagram", now, "queued"),
)
db.execute(
    "INSERT INTO activity_logs (id,event_type,message,metadata_json) VALUES (?,?,?,?)",
    ("legacy-log-1", "legacy.test", "legacy activity", "{}"),
)
db.execute(
    "INSERT INTO automation_runs (id,task_name,status,started_at,message) VALUES (?,?,?,?,?)",
    ("legacy-run-1", "legacy-task", "success", now, "legacy run"),
)
db.commit()

# Apply the new forward migrations in order.
db.executescript((ROOT / "migrations" / "0002_runtime_schema_alignment.sql").read_text(encoding="utf-8"))
db.executescript((ROOT / "migrations" / "0003_durable_automation_queue.sql").read_text(encoding="utf-8"))

source = db.execute("SELECT id, source_name FROM source_registry").fetchone()
item = db.execute("SELECT id, source_id, title, description, content_url, status FROM discovered_items").fetchone()
approval = db.execute("SELECT id, item_id, status, approved_by, content FROM approvals").fetchone()
publishing = db.execute("SELECT status, error_message, platform_response, legacy_item_id FROM scheduled_posts WHERE id=1").fetchone()
queued = db.execute("SELECT status, legacy_item_id FROM scheduled_posts WHERE id=2").fetchone()
log = db.execute("SELECT id, event_type FROM activity_logs").fetchone()
run = db.execute("SELECT job_name, status, details FROM automation_runs").fetchone()

assert source and isinstance(source["id"], int) and source["source_name"] == "Legacy test source"
assert item and isinstance(item["id"], int) and item["source_id"] == source["id"]
assert item["description"] == "Preserved summary" and item["content_url"] == "https://example.test/story"
assert item["status"] == "new"
assert approval and approval["status"] == "approved" and approval["approved_by"] == "legacy_migration"
approval_content = json.loads(approval["content"])
assert approval_content["legacy_telegram_user_id"] == "6176431029"
assert approval_content["legacy_note"] == "legacy note"
assert publishing and publishing["status"] == "failed"
assert publishing["legacy_item_id"] == item["id"]
assert "manual review required" in publishing["error_message"].lower()
assert json.loads(publishing["platform_response"])["manualReviewRequired"] is True
assert queued and queued["status"] == "scheduled" and queued["legacy_item_id"] == item["id"]
assert log and isinstance(log["id"], int) and log["event_type"] == "legacy.test"
assert run and run["job_name"] == "legacy-task" and run["status"] == "success" and run["details"] == "legacy run"

db.execute(
    """INSERT INTO automation_jobs
       (job_key,job_type,payload_json,status,attempts,max_attempts,available_at,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?)""",
    ("migration-smoke-job", "news_verify_batch", "{}", "queued", 0, 5, now, now, now),
)
db.execute(
    "INSERT INTO automation_locks (lock_name,owner_token,expires_at,created_at,updated_at) VALUES (?,?,?,?,?)",
    ("migration-smoke-lock", "owner", now, now, now),
)
assert db.execute("SELECT status FROM automation_jobs WHERE job_key='migration-smoke-job'").fetchone()["status"] == "queued"
assert db.execute("SELECT owner_token FROM automation_locks WHERE lock_name='migration-smoke-lock'").fetchone()["owner_token"] == "owner"

print("PASS: 0001 → 0002 → 0003 migrations preserve legacy records and quarantine unknown publishing outcomes.")


# Also validate the real Preview shape reported by the operator on 2026-12-24.
# This is deliberately a separate database: it proves the additive migration
# preserves runtime IDs, existing rows, queue leases, and all 396 queue jobs.
preview = sqlite3.connect(":memory:")
preview.row_factory = sqlite3.Row
preview.executescript("""
CREATE TABLE source_registry (
  id INTEGER PRIMARY KEY AUTOINCREMENT, source_name TEXT NOT NULL,
  source_type TEXT NOT NULL, region TEXT, source_url TEXT NOT NULL,
  enabled INTEGER DEFAULT 1, last_checked_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE discovered_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, source_id INTEGER, external_id TEXT,
  item_type TEXT NOT NULL, region TEXT, title TEXT NOT NULL,
  description TEXT, content_url TEXT, published_at TEXT,
  discovered_at TEXT DEFAULT CURRENT_TIMESTAMP, status TEXT DEFAULT 'new',
  UNIQUE(source_id, external_id)
);
CREATE TABLE approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, item_id INTEGER, content TEXT NOT NULL,
  platform TEXT, status TEXT DEFAULT 'pending', approved_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE scheduled_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT, approval_id INTEGER, platform TEXT NOT NULL,
  scheduled_at TEXT NOT NULL, published_at TEXT, status TEXT DEFAULT 'scheduled',
  external_post_id TEXT, error_message TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  draft_id INTEGER, attempt_count INTEGER NOT NULL DEFAULT 0, last_attempt_at TEXT,
  next_attempt_at TEXT, locked_at TEXT, platform_response TEXT
);
CREATE TABLE automation_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, job_key TEXT NOT NULL UNIQUE,
  job_type TEXT NOT NULL, payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued', attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5, available_at TEXT NOT NULL,
  queue_sent_at TEXT, lease_until TEXT, last_error TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, completed_at TEXT, lease_token TEXT
);
CREATE TABLE automation_locks (
  lock_name TEXT PRIMARY KEY, owner_token TEXT NOT NULL, expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
""")
preview.executemany(
    "INSERT INTO source_registry (source_name,source_type,source_url,region) VALUES (?,?,?,?)",
    [(f"source-{i}", "youtube_rss", f"https://example.test/{i}", "India") for i in range(13)],
)
preview.executemany(
    "INSERT INTO discovered_items (source_id,external_id,item_type,title,content_url) VALUES (?,?,?,?,?)",
    [(1, f"ext-{i}", "news", f"story-{i}", f"https://example.test/story/{i}") for i in range(94)],
)
preview.executemany(
    """INSERT INTO automation_jobs
       (job_key,job_type,payload_json,status,attempts,max_attempts,available_at,lease_until,lease_token,created_at,updated_at)
       VALUES (?, 'news_verify_batch', '{}', 'queued', 0, 5, ?, ?, ?, ?, ?)""",
    [(f"existing-job-{i}", now, None, None, now, now) for i in range(396)],
)
preview.commit()
preview.executescript((ROOT / "migrations-preview" / "0005_preview_runtime_compat.sql").read_text(encoding="utf-8"))
assert preview.execute("SELECT COUNT(*) FROM source_registry").fetchone()[0] == 13
assert preview.execute("SELECT COUNT(*) FROM discovered_items").fetchone()[0] == 94
assert preview.execute("SELECT COUNT(*) FROM automation_jobs").fetchone()[0] == 396
columns = {row["name"] for row in preview.execute("PRAGMA table_info(discovered_items)")}
assert {"thumbnail_url", "payload_json", "content_hash", "updated_at"}.issubset(columns)
source_columns = {row["name"] for row in preview.execute("PRAGMA table_info(source_registry)")}
assert "last_cursor" in source_columns
assert preview.execute("SELECT COUNT(*) FROM automation_jobs WHERE lease_until IS NULL").fetchone()[0] == 396
print("PASS: additive Preview compatibility migration preserves 13 sources, 94 discoveries, and all 396 queue jobs.")
