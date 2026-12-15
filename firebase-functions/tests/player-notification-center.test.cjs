const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeNotificationPreference,
  normalizeNotificationIds,
  filterPlayerNotifications,
} = require("../player-notification-center");

test("player notification preferences default to enabled and can disable push", () => {
  assert.deepEqual(normalizeNotificationPreference({}), {pushEnabled: true});
  assert.deepEqual(normalizeNotificationPreference({pushEnabled: false}), {pushEnabled: false});
});

test("notification state IDs are bounded, unique and validated", () => {
  assert.deepEqual(normalizeNotificationIds(["abc", "abc", "n-2"]), ["abc", "n-2"]);
  assert.throws(() => normalizeNotificationIds([]), /invalid-notification-ids/);
  assert.throws(() => normalizeNotificationIds(["bad/id"]), /invalid-notification-id/);
});

test("player inbox only includes broadcast or that player's targeted notifications", () => {
  const result = filterPlayerNotifications([
    {id:"all", data:{target:"ALL",title:"News"},createdAt:100},
    {id:"mine", data:{target:"player-1",title:"Mine"},createdAt:90},
    {id:"other", data:{target:"player-2",title:"Private"},createdAt:80},
  ], "player-1", {all:{isRead:true}});
  assert.deepEqual(result.map(item => item.id), ["all", "mine"]);
  assert.equal(result[0].isRead, true);
  assert.equal(result[1].isRead, false);
});
