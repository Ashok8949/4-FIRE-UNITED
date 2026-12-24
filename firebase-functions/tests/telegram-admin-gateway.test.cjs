const test = require("node:test");
const assert = require("node:assert/strict");
const {isAllowedTelegramAdmin, buildTelegramAdminRequest} = require("../telegram-admin-gateway");

test("only verified allowlisted Firebase users are administrators", () => {
  const auth = {uid: "u1", token: {email: "ADMIN@example.com", email_verified: true}};
  assert.equal(isAllowedTelegramAdmin(auth, "admin@example.com,other@example.com"), true);
  assert.equal(isAllowedTelegramAdmin({...auth, token: {...auth.token, email_verified: false}}, "admin@example.com"), false);
  assert.equal(isAllowedTelegramAdmin({...auth, token: {...auth.token, email: "attacker@example.com"}}, "admin@example.com"), false);
  assert.equal(isAllowedTelegramAdmin(null, "admin@example.com"), false);
});

test("gateway validates safe list filters and bounds result count", () => {
  assert.deepEqual(buildTelegramAdminRequest({action: "list", status: "failed", limit: 999}), {method: "GET", path: "/api/telegram/deliveries?status=failed&limit=100"});
  assert.match(buildTelegramAdminRequest({action: "list", status: "invalid", limit: -5}).path, /status=all&limit=1$/);
});

test("manual retry accepts only positive integer delivery IDs", () => {
  assert.deepEqual(buildTelegramAdminRequest({action: "retry", deliveryId: "42"}), {method: "POST", path: "/api/telegram/deliveries/42/retry"});
  assert.throws(() => buildTelegramAdminRequest({action: "retry", deliveryId: "42/other"}));
  assert.throws(() => buildTelegramAdminRequest({action: "retry", deliveryId: 0}));
});

test("dispatch requires explicit confirmation", () => {
  assert.throws(() => buildTelegramAdminRequest({action: "dispatch"}), /dispatch-confirmation-required/);
  assert.deepEqual(buildTelegramAdminRequest({action: "dispatch", confirm: true}), {method: "POST", path: "/api/telegram/dispatch"});
});
