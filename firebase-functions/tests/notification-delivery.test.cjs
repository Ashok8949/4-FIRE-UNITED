const test = require("node:test");
const assert = require("node:assert/strict");
const {chunkTokens, summarizeFcmResponses, MAX_FCM_MULTICAST_TOKENS} = require("../notification-delivery");

test("FCM token batching respects the 500-token multicast limit", () => {
  const batches = chunkTokens(Array.from({length: 1101}, (_, i) => "token-" + i));
  assert.deepEqual(batches.map(batch => batch.length), [500, 500, 101]);
  assert.ok(batches.every(batch => batch.length <= MAX_FCM_MULTICAST_TOKENS));
});

test("FCM delivery summary reports sent, partial, failed and skipped", () => {
  assert.equal(summarizeFcmResponses([{success: true}, {success: true}]).status, "sent");
  const partial = summarizeFcmResponses([{success: true}, {success: false, error: {code: "messaging/invalid-registration-token"}}]);
  assert.equal(partial.status, "partial");
  assert.equal(partial.successCount, 1);
  assert.equal(partial.errorCodes["messaging/invalid-registration-token"], 1);
  assert.equal(summarizeFcmResponses([{success: false}]).status, "failed");
  assert.equal(summarizeFcmResponses([]).status, "skipped");
});

test("admin push input is bounded and only accepts safe same-site paths", () => {
  const {validateAdminPushInput} = require("../notification-delivery");
  assert.deepEqual(validateAdminPushInput({title:"  Update  ",message:"  Match starts soon ",link:"/tournaments.html"}), {
    title:"Update", message:"Match starts soon", link:"/tournaments.html", target:"ALL"
  });
  assert.throws(() => validateAdminPushInput({title:"",message:"hello"}), /title-required/);
  assert.throws(() => validateAdminPushInput({title:"hello",message:""}), /message-required/);
  assert.throws(() => validateAdminPushInput({title:"hello",message:"ok",link:"//evil.example"}), /invalid-link/);
  assert.throws(() => validateAdminPushInput({title:"hello",message:"ok",link:"javascript:alert(1)"}), /invalid-link/);
});
