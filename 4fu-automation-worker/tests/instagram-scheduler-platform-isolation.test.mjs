import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.resolve(here, "../src/index.js");
const original = await readFile(workerPath, "utf8");
const executable = original.replace(
  "export default {",
  "globalThis.__worker = {"
).replace(/^import\s.*;\s*$/gm, "");
const context = vm.createContext({ console, Date });
new vm.Script(
  executable + "\nglobalThis.__test = { dispatchDueScheduledPosts };",
  { filename: "src/index.js" }
).runInContext(context);

test("Instagram scheduler only selects Instagram posts so unsupported platforms cannot starve it", async () => {
  let capturedSql = "";
  const rows = [{ id: 42, platform: "Instagram", scheduled_at: "2026-12-23T00:00:00.000Z", status: "scheduled" }];
  const env = {
    DB: {
      prepare(sql) {
        capturedSql = sql;
        return { bind() { return { all: async () => ({ results: rows }) }; } };
      }
    },
    INSTAGRAM_AUTO_PUBLISH_ENABLED: "false",
    INSTAGRAM_LIVE_PUBLISH: "false"
  };
  const result = await context.__test.dispatchDueScheduledPosts(env, { limit: 5 });
  assert.match(capturedSql, /lower\(platform\)\s*=\s*'instagram'/i);
  assert.equal(result.mode, "dry_run");
  assert.equal(result.due, 1);
  assert.equal(result.published, 0);
  assert.equal(result.skipped, "live_publishing_disabled");
});
