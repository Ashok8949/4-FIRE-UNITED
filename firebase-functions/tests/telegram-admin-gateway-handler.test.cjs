const test = require("node:test");
const assert = require("node:assert/strict");
const {createTelegramAdminGatewayHandler} = require("../telegram-admin-gateway-handler");

class TestHttpsError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const adminAuth = {uid: "admin-uid", token: {email: "admin@example.com", email_verified: true}};
const config = (overrides = {}) => ({
  getAllowlist: () => "admin@example.com",
  getBaseUrl: () => "https://preview-worker.example.workers.dev/",
  getToken: () => "preview-secret-never-returned",
  HttpsError: TestHttpsError,
  ...overrides,
});

test("verified allowlisted admin reaches the Worker with server-side bearer token", async () => {
  let captured;
  const handler = createTelegramAdminGatewayHandler(config({
    fetchImpl: async (url, options) => {
      captured = {url, options};
      return {ok: true, status: 200, json: async () => ({ok: true, enabled: false, deliveries: {sent: 2}})};
    },
  }));
  const result = await handler({auth: adminAuth, data: {action: "status"}});
  assert.deepEqual(result, {ok: true, enabled: false, deliveries: {sent: 2}});
  assert.equal(captured.url, "https://preview-worker.example.workers.dev/api/telegram/status");
  assert.equal(captured.options.headers.Authorization, "Bearer preview-secret-never-returned");
  assert.equal(captured.options.method, "GET");
  assert.equal(JSON.stringify(result).includes("preview-secret-never-returned"), false);
});

test("unverified and non-allowlisted users are rejected before upstream fetch", async () => {
  let calls = 0;
  const handler = createTelegramAdminGatewayHandler(config({fetchImpl: async () => { calls++; }}));
  await assert.rejects(handler({auth: {...adminAuth, token: {...adminAuth.token, email_verified: false}}, data: {action: "status"}}), {code: "permission-denied"});
  await assert.rejects(handler({auth: {...adminAuth, token: {...adminAuth.token, email: "intruder@example.com"}}, data: {action: "status"}}), {code: "permission-denied"});
  assert.equal(calls, 0);
});

test("dispatch cannot reach the Worker without explicit confirmation", async () => {
  let calls = 0;
  const handler = createTelegramAdminGatewayHandler(config({fetchImpl: async () => { calls++; }}));
  await assert.rejects(handler({auth: adminAuth, data: {action: "dispatch"}}), {code: "failed-precondition"});
  assert.equal(calls, 0);
});

test("missing token and non-HTTPS Worker URLs fail closed", async () => {
  const noToken = createTelegramAdminGatewayHandler(config({getToken: () => ""}));
  await assert.rejects(noToken({auth: adminAuth, data: {action: "status"}}), {code: "failed-precondition"});
  const insecureUrl = createTelegramAdminGatewayHandler(config({getBaseUrl: () => "http://worker.example"}));
  await assert.rejects(insecureUrl({auth: adminAuth, data: {action: "status"}}), {code: "failed-precondition"});
});

test("Worker authentication failures map to permission-denied without leaking credentials", async () => {
  const handler = createTelegramAdminGatewayHandler(config({
    fetchImpl: async () => ({ok: false, status: 401, json: async () => ({ok: false, error: "Unauthorized"})}),
  }));
  await assert.rejects(handler({auth: adminAuth, data: {action: "status"}}), (error) => {
    assert.equal(error.code, "permission-denied");
    assert.equal(error.message, "Unauthorized");
    assert.equal(error.message.includes("preview-secret"), false);
    return true;
  });
});

test("upstream network errors return a safe unavailable error", async () => {
  const handler = createTelegramAdminGatewayHandler(config({fetchImpl: async () => { throw new Error("socket failure with secret"); }}));
  await assert.rejects(handler({auth: adminAuth, data: {action: "status"}}), (error) => error.code === "unavailable" && !error.message.includes("secret"));
});
