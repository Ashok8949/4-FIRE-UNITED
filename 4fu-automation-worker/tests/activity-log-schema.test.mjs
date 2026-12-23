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

test("activity API exposes metadata_json under the stable metadata response key", () => {
  assert.match(
    source,
    /SELECT\s+id,\s*event_type,\s*message,\s*(?:metadata_json|metadata)\\s+AS\s+metadata,\s*created_at\s+FROM\s+activity_logs/i
  );
});
