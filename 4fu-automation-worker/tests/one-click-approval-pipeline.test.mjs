import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("one source approval reuses an existing Instagram draft and prepares its Reel source", () => {
  const start = source.indexOf('if (request.method === "POST" && approvalDecision)');
  const end = source.indexOf('if (request.method === "POST" && url.pathname === "/api/news/verify/batch")', start);
  assert.ok(start > 0 && end > start, "approval decision route exists");
  const route = source.slice(start, end);
  assert.match(route, /SELECT id, status FROM ai_content_drafts WHERE approval_id = \\? AND platform = 'Instagram'(?: AND language = 'English')?/);
  assert.ok(route.includes("let draftId = existingDraft ? Number(existingDraft.id) : null"), "existing Instagram draft is reused");
  assert.match(route, /UPDATE ai_content_drafts SET status = 'approved'/);
  assert.match(route, /existingDraft \\? "existing_draft_auto_approved" : "generated_and_auto_approved"/);
  assert.match(route, /if \\(!verification\\?\\.assessed_at\\)/, "approval automatically runs AI verification when missing");
  assert.match(route, /const allowHumanReviewed = recommendation === "human_review"/, "explicit human approval completes human-review recommendations");
  assert.match(route, /recommendation === "reject"/, "AI-rejected or stale items remain blocked");
  assert.match(route, /allowHumanReviewed \\}/, "draft generation receives the explicit human-review override");
  assert.match(route, /nextApprovalRequired: false/);
});

test("one-click Instagram approval prepares a signed image source but waits for the local Reel render before queueing", () => {
  const start = source.indexOf('if (request.method === "POST" && approvalDecision)');
  const end = source.indexOf('if (request.method === "POST" && url.pathname === "/api/news/verify/batch")', start);
  const route = source.slice(start, end);
  assert.match(route, /signInstagramMediaDraft\\(draftId, env\\.TOKEN_ENCRYPTION_KEY\\)/);
  assert.match(route, /media_type = 'IMAGE'/);
  assert.match(route, /purpose: "local_reel_source"/);
  assert.match(route, /status: "awaiting_local_reel_render", requiresBrowserRender: true/);
  assert.doesNotMatch(route, /INSERT OR IGNORE INTO scheduled_posts/);
});

test("the cron checks due scheduled Instagram posts before starting the discovery pipeline", () => {
  const start = source.indexOf("async scheduled(controller, env, ctx)");
  const end = source.indexOf("\\n  },", start);
  const handler = source.slice(start, end);
  assert.ok(start > 0 && end > start, "scheduled handler exists");
  assert.ok(handler.indexOf("dispatchDueScheduledPosts") < handler.indexOf("runAutomationPipeline"));
});

test("signed public Instagram media route renders the approved draft as JPEG", () => {
  assert.match(source, /const publicInstagramMedia = url\\.pathname\\.match/);
  assert.match(source, /constantTimeTextEqual\\(suppliedSignature, expectedSignature\\)/);
  assert.match(source, /generateInstagramImageBytes\\(env, draft\\)/);
  assert.match(source, /"content-type": "image\\/jpeg"/);
});
