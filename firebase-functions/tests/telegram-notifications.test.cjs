const test = require("node:test");
const assert = require("node:assert/strict");
const { clean, buildChallengeRegistrationMessage } = require("../telegram-format");

test("challenge registration message contains only operational fields", () => {
  const message = buildChallengeRegistrationMessage({
    leaderName: "Ashok\nInjected",
    challengeType: "4V4",
    teamName: "BlizereXE",
    leaderUID: "123456789",
    whatsapp: "+910000000000",
    email: "private@example.test",
    message: "personal note"
  }, "reg-123");
  assert.match(message, /4FU NEW CHALLENGE REGISTRATION/);
  assert.match(message, /Challenge: 4V4/);
  assert.match(message, /Registration ID: reg-123/);
  assert.doesNotMatch(message, /whatsapp|private@example|personal note/i);
  assert.match(message, /Player: Ashok Injected/);
  assert.doesNotMatch(message, /\\nPlayer:/);
});

test("message fields are bounded and control characters are removed", () => {
  assert.equal(clean("A\nB\u0000C", 10), "A B C");
  const message = buildChallengeRegistrationMessage({ leaderName: "x".repeat(500), challengeType: "4V4" }, "id");
  assert.ok(message.length <= 1200);
});
