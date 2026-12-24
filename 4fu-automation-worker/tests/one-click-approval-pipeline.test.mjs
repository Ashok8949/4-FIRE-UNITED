import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

function approvalRoute() {
  const start = source.indexOf('if (request.method === "POST" && approvalDecision)');
  const end = source.indexOf('if (request.method === "POST" && url.pathname === "/api/news/verify/batch")', start);
  assert.ok(start > 0 && end > start, "approval decision route exists");
  return source.slice(start, end);
}

test("one source approval reuses an existing Instagram draft and completes human review", () => {
  const route = approvalRoute();
  assert.ok(route.includes("let draftId = existingDraft ? Number(existingDraft.id) : null"));
  assert.ok(route.includes("UPDATE ai_content_drafts SET status = 'approved'"));
  assert.ok(route.includes('existingDraft ? "existing_draft_auto_approved" : "generated_and_auto_approved"'));
  assert.ok(route.includes("if (!verification?.assessed_at)"));
  assert.ok(route.includes('const allowHumanReviewed = recommendation === "human_review"'));
  assert.ok(route.includes("recommendation === \"reject\""));
  assert.ok(route.includes("nextApprovalRequired: false"));
});

test("source approval prepares a signed branded image and schedules it as a feed post unless authorized video exists", () => {
  const route = approvalRoute();
  assert.ok(route.includes("signInstagramMediaDraft(draftId, env.TOKEN_ENCRYPTION_KEY)"));
  assert.ok(route.includes("media_type = 'IMAGE'"));
  assert.ok(route.includes('purpose: "local_reel_source"'));
  assert.ok(route.includes('const format = chooseInstagramContentFormat("", {})'));
  assert.ok(route.includes('if (format === "REEL")'));
  assert.ok(route.includes('reason: "authorized_direct_video_asset_required"'));
  assert.ok(route.includes('contentFormat: "POST"'));
  assert.ok(route.includes("INSERT OR IGNORE INTO scheduled_posts"));
  assert.ok(route.includes("only an authorized direct video asset may become a Reel"));
});

test("cron checks due Instagram posts before starting the discovery pipeline", () => {
  const start = source.indexOf("async scheduled(controller, env, ctx)");
  const end = source.indexOf("\n  },", start);
  const handler = source.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.ok(handler.indexOf("dispatchDueScheduledPosts") < handler.indexOf("runAutomationPipeline"));
});

test("signed public Instagram media route renders the approved draft as JPEG", () => {
  assert.ok(source.includes("constantTimeTextEqual(suppliedSignature, expectedSignature)"));
  assert.ok(source.includes("generateInstagramImageBytes(env, draft)"));
  assert.ok(source.includes('"content-type": "image/jpeg"'));
});
