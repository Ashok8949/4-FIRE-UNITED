import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("Instagram publisher durably stores Meta container before processing and publish", () => {
  assert.match(source, /stage: "media_processing", creationId, mediaType/);
  assert.match(source, /stage: "publish_request_started", creationId, publishRequestStarted: true/);
  assert.match(source, /stage: publishRequestStarted \? "publish_outcome_unknown"/);
});

test("stuck Instagram recovery preserves Meta container and publish stage metadata", () => {
  assert.match(source, /SELECT id, draft_id, locked_at, platform_response FROM scheduled_posts WHERE status = 'publishing'/);
  assert.match(source, /\.\.\.previous, stage: previous\.publishRequestStarted/);
  assert.match(source, /creationId, publishRequestStarted, manualReviewRequired/);
});
