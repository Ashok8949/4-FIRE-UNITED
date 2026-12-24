import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("Instagram publishing retries only safe pre-publication failures", () => {
  assert.ok(source.includes("let publishRequestStarted = false"));
  assert.ok(source.includes("const safeToRetry = !publishRequestStarted && !hasPreuploadedReel && attempt < 3"));
  assert.ok(source.includes("delayMinutes = attempt === 1 ? 5 : 15"));
  assert.ok(source.includes("manualReviewRequired: publishRequestStarted"));
});

test("ambiguous media_publish failures and preuploaded Reel failures are never downgraded or blindly retried", () => {
  const start = source.indexOf("publishRequestStarted = true;");
  const end = source.indexOf("const publishedAt =", start);
  assert.ok(start > 0 && end > start, "media_publish request boundary exists");
  const publishingBlock = source.slice(start, end);
  assert.ok(publishingBlock.includes("/media_publish"));
  assert.ok(!publishingBlock.includes("retryScheduled"));
  assert.ok(source.includes("!publishRequestStarted && !hasPreuploadedReel && attempt < 3"));
});
