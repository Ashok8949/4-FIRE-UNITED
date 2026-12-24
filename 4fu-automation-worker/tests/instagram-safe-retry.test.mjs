import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("Instagram publishing retries only failures known to happen before media_publish", () => {
  assert.match(source, /let publishRequestStarted = false/);
  assert.match(source, /publishRequestStarted = true;[\\s\\S]{0,1400}const publishResponse = await fetch/);
  assert.match(source, /const safeToRetry = !publishRequestStarted && !hasPreuploadedReel && attempt < 3/);
  assert.match(source, /delayMinutes = attempt === 1 \\? 5 : 15/);
  assert.match(source, /manualReviewRequired: publishRequestStarted/);
});

test("Instagram publishing does not auto-retry ambiguous media_publish failures or downgrade a preuploaded Reel", () => {
  const start = source.indexOf('publishRequestStarted = true;');
  const end = source.indexOf('const publishedAt =', start);
  assert.ok(start > 0 && end > start, "media_publish request boundary exists");
  const publishingBlock = source.slice(start, end);
  assert.match(publishingBlock, /\\/media_publish/);
  assert.doesNotMatch(publishingBlock, /retryScheduled/);
  assert.match(source, /!publishRequestStarted && !hasPreuploadedReel && attempt < 3/);
});
