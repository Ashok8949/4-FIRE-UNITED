import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const workerPath = path.resolve(here, "../src/index.js");
const source = await readFile(workerPath, "utf8");
const executable = source.replace("export default {", "globalThis.__worker = {").replace(/^import\\s.*;\\s*$/gm, "");
if (executable === source) throw new Error("Could not locate Worker module export");

const context = vm.createContext({
  URL,
  Request,
  Response,
  Headers,
  console,
  Date,
  crypto: globalThis.crypto
});
new vm.Script(executable, { filename: "src/index.js" }).runInContext(context);
const worker = context.__worker;

function makeEnv({ token = undefined, onDbPrepare = () => {} } = {}) {
  return {
    ADMIN_API_TOKEN: token,
    DB: {
      prepare(sql) {
        onDbPrepare(sql);
        return {
          bind() {
            return this;
          },
          async first() {
            return { total: 0 };
          },
          async all() {
            return { results: [] };
          },
          async run() {
            return { success: true };
          }
        };
      }
    }
  };
}

async function call(pathname, { method = "GET", authorization, env } = {}) {
  const headers = authorization ? { authorization } : {};
  const request = new Request("https://worker.test" + pathname, { method, headers });
  return worker.fetch(request, env || makeEnv());
}

const protectedRoutes = [
  ["GET", "/api/status"],
  ["GET", "/api/discoveries"],
  ["GET", "/api/approvals"],
  ["GET", "/api/sources"],
  ["POST", "/api/sources/seed"],
  ["POST", "/api/approvals/queue"],
  ["POST", "/api/approvals/1/decision"],
  ["POST", "/api/news/verify/4"],
  ["POST", "/api/news/verify/batch"],
  ["POST", "/api/ai/generate"],
  ["POST", "/api/schedule"],
  ["POST", "/api/discover"],
  ["POST", "/api/instagram/publish/1"],
  ["POST", "/api/meta/verify"]
];

for (const [method, pathname] of protectedRoutes) {
  test(`${method} ${pathname} rejects missing admin credentials before DB access`, async () => {
    let dbCalls = 0;
    const env = makeEnv({ onDbPrepare: () => { dbCalls += 1; } });
    const response = await call(pathname, { method, env });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { ok: false, error: "Unauthorized" });
    assert.equal(dbCalls, 0, "unauthorized requests must not reach D1");
  });
}

test("API routes fail closed when ADMIN_API_TOKEN is not configured", async () => {
  const response = await call("/api/status", { env: makeEnv() });
  assert.equal(response.status, 401);
});

test("a wrong bearer token is rejected", async () => {
  const response = await call("/api/status", {
    authorization: "Bearer wrong-token",
    env: makeEnv({ token: "expected-token" })
  });
  assert.equal(response.status, 401);
});

test("the configured bearer token permits an authenticated read-only status request", async () => {
  const response = await call("/api/status", {
    authorization: "Bearer expected-token",
    env: makeEnv({ token: "expected-token" })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.status.database, "connected");
});

test("health endpoint remains public and does not require admin credentials", async () => {
  const response = await call("/health", { env: makeEnv() });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});
