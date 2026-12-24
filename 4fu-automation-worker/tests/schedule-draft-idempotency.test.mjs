import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const migration = await readFile(path.resolve(here, "../migrations/0002_runtime_schema_alignment.sql"), "utf8");
const worker = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("database enforces at most one scheduled post for each non-null draft", () => {
  assert.match(
    migration,
    /CREATE UNIQUE INDEX idx_scheduled_one_per_draft ON scheduled_posts\\(draft_id\\) WHERE draft_id IS NOT NULL/i
  );
});

test("schedule endpoint uses an atomic ignore-on-conflict insert and reports an existing queue record", () => {
  assert.match(
    worker,
    /INSERT OR IGNORE INTO scheduled_posts \\(approval_id, draft_id, platform, scheduled_at, status\\) VALUES \\(\\?, \\?, \\?, \\?, 'scheduled'\\)/i
  );
  assert.match(
    worker,
    /if \\(\\(created\\.meta\\?\\.changes \\?\\? 0\\) !== 1\\) \\{[\\s\\S]{0,500}SELECT id, status FROM scheduled_posts WHERE draft_id = \\? LIMIT 1[\\s\\S]{0,500}return json\\([\\s\\S]{0,300}409\\);/i
  );
});

test("manual schedule insertion remains atomic and duplicate-safe", () => {
  assert.match(worker, /INSERT OR IGNORE INTO scheduled_posts \\(approval_id, draft_id, platform, scheduled_at, status\\) VALUES \\(\\?, \\?, \\'Instagram\\', \\?, \\'scheduled\\'\\)/);
  assert.match(worker, /schedule_insert_conflict_without_existing_row/);
  assert.match(worker, /status: "already_queued", scheduledPostId: raced\\.id/);
});

test("one-click source approval prepares the image but queues only after the local Reel upload", () => {
  const decisionStart = worker.indexOf("const approvalDecision =");
  const decisionEnd = worker.indexOf('if (request.method === "POST" && url.pathname === "/api/news/verify/batch")', decisionStart);
  const block = worker.slice(decisionStart, decisionEnd);
  assert.match(block, /status: "awaiting_local_reel_render", requiresBrowserRender: true/);
  assert.doesNotMatch(block, /INSERT OR IGNORE INTO scheduled_posts/);
  assert.match(worker, /stage: "meta_resumable_uploaded", creationId, mediaType: "REELS"/);
});

test("unsupported platforms stay draft-only instead of entering an unhandled scheduler queue", () => {
  const scheduleStart = worker.indexOf('if (request.method === "POST" && url.pathname === "/api/schedule")');
  const scheduleEnd = worker.indexOf('const manualRetry =', scheduleStart);
  const block = worker.slice(scheduleStart, scheduleEnd > scheduleStart ? scheduleEnd : scheduleStart + 8000);
  assert.match(block, /Scheduling is currently enabled only for Instagram/);
  assert.match(block, /status: "draft_only"/);
});
