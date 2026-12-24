import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const migration = await readFile(path.resolve(here, "../migrations/0002_runtime_schema_alignment.sql"), "utf8");
const worker = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("database enforces at most one scheduled post for each non-null draft", () => {
  assert.ok(migration.includes("CREATE UNIQUE INDEX idx_scheduled_one_per_draft ON scheduled_posts(draft_id) WHERE draft_id IS NOT NULL"));
});

test("manual schedule endpoint uses an atomic ignore-on-conflict insert", () => {
  assert.ok(worker.includes("INSERT OR IGNORE INTO scheduled_posts (approval_id, draft_id, platform, scheduled_at, status) VALUES (?, ?, ?, ?, 'scheduled')"));
  assert.ok(worker.includes("schedule_insert_conflict_without_existing_row"));
});

test("source approval never schedules an unauthorized Reel and keeps the branded feed fallback", () => {
  const decisionStart = worker.indexOf("const approvalDecision =");
  const decisionEnd = worker.indexOf('if (request.method === "POST" && url.pathname === "/api/news/verify/batch")', decisionStart);
  const block = worker.slice(decisionStart, decisionEnd);
  assert.ok(block.includes('const format = chooseInstagramContentFormat("", {})'));
  assert.ok(block.includes('if (format === "REEL")'));
  assert.ok(block.includes('reason: "authorized_direct_video_asset_required"'));
  assert.ok(block.includes('contentFormat: "POST"'));
  assert.ok(block.includes("INSERT OR IGNORE INTO scheduled_posts"));
  assert.ok(worker.includes('stage: "meta_resumable_uploaded", creationId, mediaType: "REELS"'));
  assert.ok(worker.includes("only an authorized direct video asset may become a Reel"));
});

test("unsupported platforms stay draft-only instead of entering an unhandled scheduler queue", () => {
  const scheduleStart = worker.indexOf('if (request.method === "POST" && url.pathname === "/api/schedule")');
  const scheduleEnd = worker.indexOf("const manualRetry =", scheduleStart);
  const block = worker.slice(scheduleStart, scheduleEnd > scheduleStart ? scheduleEnd : scheduleStart + 8000);
  assert.ok(block.includes("Scheduling is currently enabled only for Instagram"));
  assert.ok(block.includes('status: "draft_only"'));
});
