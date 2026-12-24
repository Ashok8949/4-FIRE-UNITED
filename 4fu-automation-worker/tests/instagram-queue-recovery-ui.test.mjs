import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = await readFile(path.resolve(here, "../src/index.js"), "utf8");

test("publishing queue labels automatic retry and manual-review recovery states", () => {
  assert.match(source, /AUTOMATIC RETRY QUEUED/);
  assert.match(source, /MANUAL REVIEW REQUIRED/);
  assert.match(source, /Meta publishing outcome is uncertain/);
  assert.match(source, /Worker claim was stale and safely moved to review/);
});

test("publishing queue hides manual retry for ambiguous Meta outcomes", () => {
  assert.match(source, /!manualReview\?'<div class="actions"><button class="primary" data-retry-post=/);
});
