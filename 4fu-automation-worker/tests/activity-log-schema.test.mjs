import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.resolve(here, "../src/index.js");
const source = await readFile(workerPath, "utf8");
const executable = source.replace("export default {", "globalThis.__worker = {").replace(/^import\s.*;\s*$/gm, "");
if (executable === source) throw new Error("Could not locate Worker module export");

const context = vm.createContext({ console, Date, URL, fetch });
new vm.Script(
  executable + "\nglobalThis.__test = { writeLog };",
  { filename: "src/index.js" }
).runInContext(context);

test("activity log writes use the canonical metadata_json column", async () => {
  let capturedSql = "";
  let capturedValues = [];
  const DB = {
    prepare(sql) {
      if (sql === "PRAGMA table_info(activity_logs)") {
        return { all: async () => ({ results: [{ name: "metadata_json" }] }) };
      }
      capturedSql = sql;
      return {
        bind(...values) {
          capturedValues = values;
          return { run: async () => ({ success: true }) };
        }
      };
    }
  };

  await context.__test.writeLog(
    { DB },
    "test.event",
    "Test activity",
    { source: "unit-test" }
  );

  assert.match(capturedSql, /INSERT INTO activity_logs\s*\(event_type,\s*message,\s*metadata_json\)/i);
  assert.deepEqual(Array.from(capturedValues), [
    "test.event",
    "Test activity",
    JSON.stringify({ source: "unit-test" })
  ]);
});

test("activity API aliases the detected metadata column to the stable metadata response key", () => {
  assert.ok(source.includes("SELECT id, event_type, message, ${metadataColumn} AS metadata, created_at FROM activity_logs ORDER BY id DESC LIMIT ?"));
});
