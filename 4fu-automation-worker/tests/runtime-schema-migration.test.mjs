import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const migration = await readFile(path.resolve(here, "../migrations/0002_runtime_schema_alignment.sql"), "utf8");
const worker = await readFile(path.resolve(here, "../src/index.js"), "utf8");
const queueMigration = await readFile(path.resolve(here, "../migrations/0003_durable_automation_queue.sql"), "utf8");

test("runtime migration provides the columns queried by the active Worker", () => {
  const required = [
    ["source_registry", ["id INTEGER PRIMARY KEY", "source_type", "source_name", "source_url", "last_checked_at"]],
    ["discovered_items", ["id INTEGER PRIMARY KEY", "source_id INTEGER", "description TEXT", "content_url TEXT", "published_at TEXT", "status TEXT"]],
    ["approvals", ["id INTEGER PRIMARY KEY", "item_id INTEGER", "content TEXT", "platform TEXT", "approved_by TEXT"]],
    ["ai_content_drafts", ["id INTEGER PRIMARY KEY", "approval_id INTEGER", "platform TEXT", "language TEXT", "media_url TEXT"]],
    ["scheduled_posts", ["id INTEGER PRIMARY KEY", "approval_id INTEGER", "draft_id INTEGER", "scheduled_at TEXT", "attempt_count INTEGER", "platform_response TEXT"]],
    ["automation_runs", ["id INTEGER PRIMARY KEY", "job_name TEXT", "details TEXT"]],
    ["activity_logs", ["id INTEGER PRIMARY KEY", "metadata_json TEXT"]]
  ];
  for (const [table, columns] of required) {
    const start = migration.indexOf(`CREATE TABLE ${table}_v2`) >= 0
      ? migration.indexOf(`CREATE TABLE ${table}_v2`)
      : migration.indexOf(`CREATE TABLE ${table} (`);
    assert.ok(start >= 0, `missing runtime table definition: ${table}`);
    const end = migration.indexOf("\n);", start);
    assert.ok(end > start, `could not find end of ${table} definition`);
    const definition = migration.slice(start, end);
    for (const column of columns) assert.ok(definition.includes(column), `${table} missing ${column}`);
  }
});

test("legacy data copy completes before the bootstrap tables are dropped", () => {
  for (const table of ["source_registry", "discovered_items", "approvals", "scheduled_posts", "automation_runs", "activity_logs"]) {
    assert.ok(migration.includes(`INSERT INTO ${table}_v2`), `missing data copy for ${table}`);
    assert.ok(migration.includes(`DROP TABLE ${table};`), `missing legacy table replacement for ${table}`);
    assert.ok(
      migration.indexOf(`INSERT INTO ${table}_v2`) < migration.indexOf(`DROP TABLE ${table};`),
      `${table} must be copied before its legacy table is dropped`
    );
  }
  assert.match(migration, /legacy_telegram_user_id/);
  assert.match(migration, /legacy_item_id/);
});

test("migration creates the AI and Meta runtime tables and prevents duplicate draft schedules", () => {
  assert.match(migration, /CREATE TABLE ai_content_drafts/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS meta_oauth_states/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS platform_connections/);
  assert.match(migration, /CREATE UNIQUE INDEX idx_scheduled_one_per_draft ON scheduled_posts\(draft_id\) WHERE draft_id IS NOT NULL/);
});

test("Worker SQL contract is represented by the migrated runtime schema", () => {
  for (const column of ["description", "content_url", "published_at", "approval_id", "draft_id", "scheduled_at", "attempt_count", "platform_response", "job_name", "details"]) {
    assert.ok(worker.includes(column), `expected Worker contract column reference ${column}`);
    assert.ok(migration.includes(column), `migration does not include Worker contract column ${column}`);
  }
});

test("legacy in-flight publishing rows are quarantined for manual review during schema migration", () => {
  assert.match(migration, /WHEN s\.status = 'publishing' THEN 'failed'/);
  assert.match(migration, /legacy_publish_outcome_unknown/);
  assert.match(migration, /manualReviewRequired/);
  assert.match(migration, /WHERE[^;]*legacy\.status = 'publishing'/s);
});

test("runtime queue and cron-lock tables are supplied by the next migration", () => {
  assert.match(queueMigration, /CREATE TABLE IF NOT EXISTS automation_jobs/);
  assert.match(queueMigration, /CREATE TABLE IF NOT EXISTS automation_locks/);
  assert.match(queueMigration, /lease_expires_at/);
});
