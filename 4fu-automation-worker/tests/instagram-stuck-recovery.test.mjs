import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("stale Instagram publishing claims are moved to manual review, never rescheduled", () => {
  const start = source.indexOf("async function recoverStuckInstagramPublishes");
  const end = source.indexOf("// Scheduled Instagram publishing is fail-closed.", start);
  assert.ok(start >= 0 && end > start, "recovery function exists");
  const block = source.slice(start, end);
  assert.match(block, /status = 'publishing'.*locked_at IS NOT NULL/);
  assert.match(block, /status = 'failed'/);
  assert.match(block, /manualReviewRequired: true/);
  assert.doesNotMatch(block, /status = 'scheduled'/);
});

test("ambiguous Meta outcomes are blocked from manual retry", () => {
  assert.match(source, /SELECT s\.id, s\.draft_id, s\.platform, s\.status, s\.external_post_id, s\.platform_response/);
  assert.match(source, /if \(previousResponse\.manualReviewRequired\) return json/);
});

test("scheduled worker runs stale-publish recovery before due-post dispatch", () => {
  const start = source.indexOf("async scheduled(controller, env, ctx)");
  const end = source.indexOf("\n  },", start);
  const block = source.slice(start, end);
  assert.ok(block.indexOf("recoverStuckInstagramPublishes") >= 0);
  assert.ok(block.indexOf("recoverStuckInstagramPublishes") < block.indexOf("dispatchDueScheduledPosts"));
});
