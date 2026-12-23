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
).replace(/^import\\s.*;\\s*$/gm, "");
if (executable === original) throw new Error("Could not locate Worker module export");
const context = vm.createContext({ console, Date });
new vm.Script(
  executable + "\nglobalThis.__test = { queueNewDiscoveries };",
  { filename: "src/index.js" }
).runInContext(context);

function makeQueueDb({ discoveries, initialApprovalIds = [] }) {
  const approvals = new Set(initialApprovalIds);
  const statements = [];
  const activityLogs = [];
  return {
    approvals,
    statements,
    activityLogs,
    prepare(sql) {
      statements.push(sql);
      const execute = async values => {
        if (sql.includes("INSERT INTO approvals")) {
          let changes = 0;
          for (const item of discoveries) {
            if (item.status !== "new" || approvals.has(item.id)) continue;
            approvals.add(item.id);
            changes += 1;
          }
          return { success: true, meta: { changes } };
        }
        if (sql.includes("INSERT INTO activity_logs")) {
          activityLogs.push(values);
          return { success: true, meta: { changes: 1 } };
        }
        throw new Error("Unexpected SQL in queue test: " + sql);
      };
      return {
        bind(...values) {
          return { run: () => execute(values) };
        },
        run() {
          return execute([]);
        }
      };
    }
  };
}

test("approval queue uses a single insert-select with a NOT EXISTS duplicate guard", async () => {
  const db = makeQueueDb({
    discoveries: [{ id: 1, status: "new" }, { id: 2, status: "new" }]
  });
  const added = await context.__test.queueNewDiscoveries({ DB: db });
  assert.equal(added, 2);
  const insert = db.statements.find(sql => sql.includes("INSERT INTO approvals"));
  assert.ok(insert, "queue must use one database-side insert-select");
  assert.match(insert, /WHERE\s+d\.status\s*=\s*'new'/i);
  assert.match(insert, /NOT EXISTS\s*\(\s*SELECT 1 FROM approvals a WHERE a\.item_id = d\.id\s*\)/i);
  assert.deepEqual([...db.approvals].sort(), [1, 2]);
});

test("re-running approval queue does not create duplicate approvals", async () => {
  const db = makeQueueDb({
    discoveries: [
      { id: 10, status: "new" },
      { id: 11, status: "new" },
      { id: 12, status: "approved" }
    ],
    initialApprovalIds: [10]
  });
  const env = { DB: db };
  const first = await context.__test.queueNewDiscoveries(env);
  const second = await context.__test.queueNewDiscoveries(env);
  assert.equal(first, 1);
  assert.equal(second, 0);
  assert.deepEqual([...db.approvals].sort(), [10, 11]);
  assert.equal(db.activityLogs.length, 1, "log only when new approvals were added");
});

test("already queued and non-new discoveries are left untouched", async () => {
  const db = makeQueueDb({
    discoveries: [
      { id: 20, status: "new" },
      { id: 21, status: "rejected" },
      { id: 22, status: "archived" }
    ],
    initialApprovalIds: [20]
  });
  const added = await context.__test.queueNewDiscoveries({ DB: db });
  assert.equal(added, 0);
  assert.deepEqual([...db.approvals], [20]);
  assert.equal(db.activityLogs.length, 0);
});
